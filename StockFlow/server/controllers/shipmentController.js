const Shipment = require('../models/Shipment');
const Product = require('../models/Product');
const Location = require('../models/Location');
const { processStockIn, processStockOut } = require('../services/stockService');
const {
  addInventoryToLocation,
  removeInventoryFromLocation,
} = require('./locationController');
const { parseLineItemsFile } = require('../utils/parseSpreadsheet');
const {
  AppError,
  assertValidObjectId,
  sanitizeRegex,
} = require('../utils/validators');

const populateShipment = (query) =>
  query
    .populate('productId', 'name sku unit quantity minStockLevel purchasePrice sellingPrice location')
    .populate('supplierId', 'supplierName companyName')
    .populate('locationId', 'code name zone aisle rack bin capacity')
    .populate('securityUser', 'name email role')
    .populate('managerUser', 'name email role')
    .populate('transactionId', 'transactionType quantity previousQuantity updatedQuantity createdAt');

const buildFileMeta = (file) => {
  if (!file) return null;
  return {
    originalName: file.originalname,
    filename: file.filename,
    mimeType: file.mimetype,
    size: file.size,
    url: `/uploads/${file.filename}`,
    uploadedAt: new Date(),
  };
};

/**
 * @desc    List inbound/outbound shipments with filtering
 * @route   GET /api/shipments
 * @access  Private (Admin, Manager, Security)
 */
const getShipments = async (req, res, next) => {
  try {
    const { direction, status, search } = req.query;
    const filter = {};

    if (direction && ['inbound', 'outbound'].includes(direction)) {
      filter.direction = direction;
    }

    if (
      status &&
      [
        'at_gate',
        'at_dock',
        'awaiting_stock_in',
        'pick_pending',
        'awaiting_security_check',
        'completed',
      ].includes(status)
    ) {
      filter.status = status;
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(sanitizeRegex(String(search).trim()), 'i');
      filter.$or = [
        { vehicleNumber: regex },
        { driverName: regex },
        { productName: regex },
        { productSku: regex },
        { referenceNumber: regex },
        { gateNumber: regex },
        { dockNumber: regex },
        { locationCode: regex },
      ];
    }

    const shipments = await populateShipment(
      Shipment.find(filter).sort({ createdAt: -1 }).limit(200)
    );

    res.status(200).json({
      success: true,
      data: shipments,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single shipment by ID
 * @route   GET /api/shipments/:id
 * @access  Private (Admin, Manager, Security)
 */
const getShipmentById = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Shipment');
    const shipment = await populateShipment(Shipment.findById(req.params.id));
    if (!shipment) {
      throw new AppError('Shipment record not found', 404);
    }

    res.status(200).json({
      success: true,
      data: shipment,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    INBOUND STEP 1 — Security logs arriving vehicle details (with optional supplier invoice upload)
 * @route   POST /api/shipments/inbound/vehicle
 * @access  Private (Security, Admin)
 */
const createInboundVehicleEntry = async (req, res, next) => {
  try {
    const {
      vehicleNumber,
      driverName,
      driverPhone = '',
      gateNumber = '',
      referenceNumber = '',
      securityNotes = '',
    } = req.body;

    if (!vehicleNumber || !String(vehicleNumber).trim()) {
      throw new AppError('Vehicle number is required', 400);
    }
    if (!driverName || !String(driverName).trim()) {
      throw new AppError('Driver name is required', 400);
    }

    let invoiceFile = null;
    let invoiceItems = [];
    if (req.file) {
      invoiceFile = buildFileMeta(req.file);
      invoiceItems = parseLineItemsFile(req.file.path);
    }

    const derivedRef =
      String(referenceNumber || '').trim() ||
      (invoiceItems[0] && invoiceItems[0].referenceNumber) ||
      '';

    const shipment = await Shipment.create({
      direction: 'inbound',
      status: 'at_gate',
      vehicleNumber: String(vehicleNumber).trim().toUpperCase(),
      driverName: String(driverName).trim(),
      driverPhone: String(driverPhone).trim(),
      gateNumber: String(gateNumber).trim(),
      referenceNumber: derivedRef,
      securityNotes: String(securityNotes).trim(),
      securityUser: req.user._id,
      securityVerifiedAt: new Date(),
      invoiceFile,
      invoiceItems,
    });

    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(201).json({
      success: true,
      message: `Vehicle ${populated.vehicleNumber} logged at gate.${
        invoiceItems.length > 0 ? ` Parsed ${invoiceItems.length} invoice line item(s).` : ''
      }`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    INBOUND — Upload or replace Supplier Invoice on an existing inbound shipment
 * @route   POST /api/shipments/inbound/:id/invoice
 * @access  Private (Security, Manager, Admin)
 */
const uploadInboundInvoice = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Shipment');
    if (!req.file) {
      throw new AppError('Please attach a supplier invoice file (.xlsx, .csv, .pdf, .png, .jpg)', 400);
    }

    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      throw new AppError('Inbound shipment not found', 404);
    }
    if (shipment.direction !== 'inbound') {
      throw new AppError('Invoice upload is only valid for inbound shipments', 400);
    }

    const invoiceFile = buildFileMeta(req.file);
    const invoiceItems = parseLineItemsFile(req.file.path);

    shipment.invoiceFile = invoiceFile;
    shipment.invoiceItems = invoiceItems;
    if (!shipment.referenceNumber && invoiceItems[0]?.referenceNumber) {
      shipment.referenceNumber = invoiceItems[0].referenceNumber;
    }

    await shipment.save();
    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(200).json({
      success: true,
      message: `Supplier invoice uploaded${
        invoiceItems.length > 0 ? ` (${invoiceItems.length} line items parsed)` : ''
      }.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    INBOUND STEP 2 — Vehicle enters the warehouse dock (status: at_dock)
 * @route   POST /api/shipments/inbound/:id/dock
 * @access  Private (Security, Admin)
 */
const moveInboundToDock = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Shipment');
    const { dockNumber = '', securityNotes } = req.body;

    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      throw new AppError('Inbound shipment not found', 404);
    }
    if (shipment.direction !== 'inbound') {
      throw new AppError('This record is not an inbound shipment', 400);
    }
    if (!['at_gate', 'awaiting_stock_in'].includes(shipment.status)) {
      throw new AppError(`Cannot move vehicle to dock from status "${shipment.status}"`, 409);
    }

    shipment.status = 'at_dock';
    shipment.dockNumber = String(dockNumber || 'Dock 1').trim();
    shipment.dockEnteredAt = new Date();
    if (securityNotes !== undefined && String(securityNotes).trim()) {
      shipment.securityNotes = String(securityNotes).trim();
    }

    await shipment.save();
    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(200).json({
      success: true,
      message: `Vehicle ${populated.vehicleNumber} entered ${populated.dockNumber}. Ready for Manager verification & location allocation.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    INBOUND STEP 3 — Manager verifies inventory vs. invoice, allocates warehouse location & completes Stock In
 * @route   POST /api/shipments/inbound/:id/stock-in
 * @access  Private (Manager, Admin)
 */
const completeInboundStockIn = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Shipment');

    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      throw new AppError('Inbound shipment not found', 404);
    }
    if (shipment.direction !== 'inbound') {
      throw new AppError('This record is not an inbound shipment', 400);
    }
    if (shipment.status === 'completed') {
      throw new AppError('Stock-in has already been completed for this vehicle', 409);
    }
    if (shipment.status === 'at_gate') {
      throw new AppError('Vehicle must enter the dock before Manager can verify and put away stock', 400);
    }

    const {
      productId,
      quantity,
      supplierId,
      purchasePrice,
      locationId,
      referenceNumber,
      invoiceValidated = true,
      notes = '',
    } = req.body;

    let allocatedLocation = null;
    if (locationId) {
      assertValidObjectId(locationId, 'Location');
      allocatedLocation = await Location.findById(locationId);
      if (!allocatedLocation) {
        throw new AppError('Selected warehouse location not found', 404);
      }
    }

    const effectiveRef =
      referenceNumber !== undefined && String(referenceNumber).trim()
        ? String(referenceNumber).trim()
        : shipment.referenceNumber;

    const stockResult = await processStockIn({
      productId,
      quantity,
      supplierId,
      purchasePrice,
      referenceNumber: effectiveRef,
      notes:
        notes ||
        `Inbound Vehicle: ${shipment.vehicleNumber} (${shipment.dockNumber || 'Dock'})${
          allocatedLocation ? ` -> Allocated to ${allocatedLocation.code}` : ''
        }`,
      userId: req.user._id,
    });

    if (allocatedLocation) {
      await addInventoryToLocation(
        allocatedLocation._id,
        stockResult.product._id,
        stockResult.transaction.quantity
      );
      shipment.locationId = allocatedLocation._id;
      shipment.locationCode = allocatedLocation.code;
    }

    shipment.status = 'completed';
    shipment.productId = stockResult.product._id;
    shipment.productName = stockResult.product.name;
    shipment.productSku = stockResult.product.sku;
    shipment.quantity = stockResult.transaction.quantity;
    shipment.unitPrice = stockResult.transaction.unitPrice;
    shipment.supplierId = stockResult.transaction.supplierId || null;
    shipment.supplierName = stockResult.transaction.supplierName || '';
    shipment.referenceNumber = effectiveRef;
    shipment.invoiceValidated = Boolean(invoiceValidated);
    shipment.managerNotes = String(notes || '').trim();
    shipment.managerUser = req.user._id;
    shipment.managerProcessedAt = new Date();
    shipment.transactionId = stockResult.transaction._id;
    shipment.completedAt = new Date();

    await shipment.save();

    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(200).json({
      success: true,
      message: `Verified & stored +${populated.quantity} ${stockResult.product.unit} of ${populated.productName}${
        allocatedLocation ? ` at ${allocatedLocation.code}` : ''
      }.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    OUTBOUND — Upload Excel/CSV pick list to tell the system what inventory to pick
 * @route   POST /api/shipments/outbound/upload-picklist
 * @access  Private (Manager, Admin)
 */
const uploadOutboundPickList = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError('Please upload an Excel (.xlsx/.xls) or CSV pick-list file', 400);
    }

    const pickListFile = buildFileMeta(req.file);
    const parsedItems = parseLineItemsFile(req.file.path);

    if (parsedItems.length === 0) {
      throw new AppError(
        'No valid pick-list rows found in the uploaded file. Include columns: SKU, Product Name, Quantity, Reason, Reference.',
        400
      );
    }

    // Match rows against Products in MongoDB and create pick_pending shipment entries
    const allProducts = await Product.find().select('name sku quantity unit location');
    const createdShipments = [];

    for (const item of parsedItems) {
      const matchedProduct = allProducts.find(
        (p) =>
          (item.sku && p.sku.toUpperCase() === item.sku.toUpperCase()) ||
          (item.productName && p.name.toLowerCase() === item.productName.toLowerCase())
      );

      // Suggest a location that holds this product
      let suggestedLoc = null;
      if (matchedProduct) {
        suggestedLoc = await Location.findOne({
          inventory: {
            $elemMatch: {
              productId: matchedProduct._id,
              quantity: { $gt: 0 },
            },
          },
        }).select('code');
      }

      const shipment = await Shipment.create({
        direction: 'outbound',
        status: 'pick_pending',
        productId: matchedProduct ? matchedProduct._id : null,
        productName: matchedProduct ? matchedProduct.name : item.productName,
        productSku: matchedProduct ? matchedProduct.sku : item.sku,
        quantity: item.quantity > 0 ? item.quantity : 1,
        reason: item.reason || 'Outbound Pick List Dispatch',
        referenceNumber: item.referenceNumber || '',
        locationCode: item.locationCode || (suggestedLoc ? suggestedLoc.code : ''),
        managerNotes: `Imported from pick list: ${req.file.originalname}`,
        managerUser: req.user._id,
        pickListFile,
        pickListItems: [
          {
            ...item,
            locationCode: item.locationCode || (suggestedLoc ? suggestedLoc.code : ''),
            picked: false,
          },
        ],
      });

      const populated = await populateShipment(Shipment.findById(shipment._id));
      createdShipments.push(populated);
    }

    res.status(201).json({
      success: true,
      message: `Uploaded pick list "${req.file.originalname}" and created ${createdShipments.length} outbound pick task(s).`,
      data: createdShipments,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    OUTBOUND STEP 1 — Manager picks inventory from a warehouse location (either new or from pick_pending task)
 * @route   POST /api/shipments/outbound/stock-out
 * @access  Private (Manager, Admin)
 */
const createOutboundStockOut = async (req, res, next) => {
  try {
    const {
      shipmentId,
      productId,
      quantity,
      locationId,
      reason,
      referenceNumber = '',
      notes = '',
    } = req.body;

    // Validate & deduct from selected warehouse location first if provided
    let pickedLocation = null;
    if (locationId) {
      assertValidObjectId(locationId, 'Location');
      pickedLocation = await Location.findById(locationId);
      if (!pickedLocation) {
        throw new AppError('Selected warehouse location not found', 404);
      }
      await removeInventoryFromLocation(pickedLocation._id, productId, Number(quantity));
    }

    let stockResult;
    try {
      stockResult = await processStockOut({
        productId,
        quantity,
        reason,
        referenceNumber,
        notes:
          notes ||
          (pickedLocation ? `Picked from location ${pickedLocation.code}` : ''),
        userId: req.user._id,
      });
    } catch (stockErr) {
      // Roll back location deduction if product stock-out fails
      if (pickedLocation) {
        await addInventoryToLocation(pickedLocation._id, productId, Number(quantity));
      }
      throw stockErr;
    }

    let shipment;
    if (shipmentId) {
      assertValidObjectId(shipmentId, 'Shipment');
      shipment = await Shipment.findById(shipmentId);
      if (!shipment) throw new AppError('Outbound pick task not found', 404);
      if (shipment.status !== 'pick_pending') {
        throw new AppError('This outbound task has already been picked', 409);
      }

      shipment.status = 'awaiting_security_check';
      shipment.productId = stockResult.product._id;
      shipment.productName = stockResult.product.name;
      shipment.productSku = stockResult.product.sku;
      shipment.quantity = stockResult.transaction.quantity;
      shipment.unitPrice = stockResult.transaction.unitPrice;
      shipment.reason = String(reason || shipment.reason || 'Outbound Dispatch').trim();
      shipment.referenceNumber = String(referenceNumber || shipment.referenceNumber || '').trim();
      shipment.managerNotes = String(notes || shipment.managerNotes || '').trim();
      shipment.managerUser = req.user._id;
      shipment.managerProcessedAt = new Date();
      shipment.transactionId = stockResult.transaction._id;
      if (pickedLocation) {
        shipment.locationId = pickedLocation._id;
        shipment.locationCode = pickedLocation.code;
      }
      if (shipment.pickListItems && shipment.pickListItems.length > 0) {
        shipment.pickListItems = shipment.pickListItems.map((i) => ({ ...i.toObject(), picked: true }));
      }
      await shipment.save();
    } else {
      shipment = await Shipment.create({
        direction: 'outbound',
        status: 'awaiting_security_check',
        productId: stockResult.product._id,
        productName: stockResult.product.name,
        productSku: stockResult.product.sku,
        quantity: stockResult.transaction.quantity,
        unitPrice: stockResult.transaction.unitPrice,
        reason: String(reason || '').trim(),
        referenceNumber: String(referenceNumber || '').trim(),
        managerNotes: String(notes || '').trim(),
        managerUser: req.user._id,
        managerProcessedAt: new Date(),
        transactionId: stockResult.transaction._id,
        locationId: pickedLocation ? pickedLocation._id : null,
        locationCode: pickedLocation ? pickedLocation.code : '',
      });
    }

    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(shipmentId ? 200 : 201).json({
      success: true,
      message: `Picked -${populated.quantity} ${stockResult.product.unit} of ${populated.productName}${
        pickedLocation ? ` from ${pickedLocation.code}` : ''
      }. Sent to Security for vehicle check.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    OUTBOUND STEP 2 — Security rechecks vehicle details & completes Outbound
 * @route   POST /api/shipments/outbound/:id/complete
 * @access  Private (Security, Admin)
 */
const completeOutboundSecurityCheck = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Shipment');

    const shipment = await Shipment.findById(req.params.id);
    if (!shipment) {
      throw new AppError('Outbound shipment not found', 404);
    }
    if (shipment.direction !== 'outbound') {
      throw new AppError('This record is not an outbound shipment', 400);
    }
    if (shipment.status !== 'awaiting_security_check') {
      throw new AppError(
        shipment.status === 'pick_pending'
          ? 'Manager must pick the inventory before Security can complete outbound'
          : 'Outbound security check has already been completed',
        409
      );
    }

    const {
      vehicleNumber,
      driverName,
      driverPhone = '',
      gateNumber = '',
      securityNotes = '',
    } = req.body;

    if (!vehicleNumber || !String(vehicleNumber).trim()) {
      throw new AppError('Vehicle number is required to complete outbound', 400);
    }
    if (!driverName || !String(driverName).trim()) {
      throw new AppError('Driver name is required to complete outbound', 400);
    }

    shipment.status = 'completed';
    shipment.vehicleNumber = String(vehicleNumber).trim().toUpperCase();
    shipment.driverName = String(driverName).trim();
    shipment.driverPhone = String(driverPhone).trim();
    shipment.gateNumber = String(gateNumber).trim();
    shipment.securityNotes = String(securityNotes).trim();
    shipment.securityUser = req.user._id;
    shipment.securityVerifiedAt = new Date();
    shipment.completedAt = new Date();

    await shipment.save();

    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(200).json({
      success: true,
      message: `Outbound completed! Vehicle ${populated.vehicleNumber} cleared for dispatch.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getShipments,
  getShipmentById,
  createInboundVehicleEntry,
  uploadInboundInvoice,
  moveInboundToDock,
  completeInboundStockIn,
  uploadOutboundPickList,
  createOutboundStockOut,
  completeOutboundSecurityCheck,
};
