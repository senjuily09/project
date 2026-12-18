const Shipment = require('../models/Shipment');
const { processStockIn, processStockOut } = require('../services/stockService');
const {
  AppError,
  assertValidObjectId,
  sanitizeRegex,
} = require('../utils/validators');

const populateShipment = (query) =>
  query
    .populate('productId', 'name sku unit quantity minStockLevel purchasePrice sellingPrice')
    .populate('supplierId', 'supplierName companyName')
    .populate('securityUser', 'name email role')
    .populate('managerUser', 'name email role')
    .populate('transactionId', 'transactionType quantity previousQuantity updatedQuantity createdAt');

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
      ['awaiting_stock_in', 'awaiting_security_check', 'completed'].includes(status)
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
 * @desc    INBOUND STEP 1 — Security logs arriving vehicle details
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

    const shipment = await Shipment.create({
      direction: 'inbound',
      status: 'awaiting_stock_in',
      vehicleNumber: String(vehicleNumber).trim().toUpperCase(),
      driverName: String(driverName).trim(),
      driverPhone: String(driverPhone).trim(),
      gateNumber: String(gateNumber).trim(),
      referenceNumber: String(referenceNumber).trim(),
      securityNotes: String(securityNotes).trim(),
      securityUser: req.user._id,
      securityVerifiedAt: new Date(),
    });

    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(201).json({
      success: true,
      message: `Inbound vehicle ${populated.vehicleNumber} logged. Ready for Manager Stock In.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    INBOUND STEP 2 — Manager completes Stock In for a logged arriving vehicle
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
    if (shipment.status !== 'awaiting_stock_in') {
      throw new AppError('Stock-in has already been completed for this vehicle', 409);
    }

    const {
      productId,
      quantity,
      supplierId,
      purchasePrice,
      referenceNumber,
      notes = '',
    } = req.body;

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
      notes: notes || `Inbound Vehicle: ${shipment.vehicleNumber} (Driver: ${shipment.driverName})`,
      userId: req.user._id,
    });

    shipment.status = 'completed';
    shipment.productId = stockResult.product._id;
    shipment.productName = stockResult.product.name;
    shipment.productSku = stockResult.product.sku;
    shipment.quantity = stockResult.transaction.quantity;
    shipment.unitPrice = stockResult.transaction.unitPrice;
    shipment.supplierId = stockResult.transaction.supplierId || null;
    shipment.supplierName = stockResult.transaction.supplierName || '';
    shipment.referenceNumber = effectiveRef;
    shipment.managerNotes = String(notes || '').trim();
    shipment.managerUser = req.user._id;
    shipment.managerProcessedAt = new Date();
    shipment.transactionId = stockResult.transaction._id;
    shipment.completedAt = new Date();

    await shipment.save();

    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(200).json({
      success: true,
      message: `Stock-in completed for ${populated.vehicleNumber}: +${populated.quantity} ${stockResult.product.unit} of ${populated.productName}`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    OUTBOUND STEP 1 — Manager reviews & records Stock Out (sends to Security for vehicle check)
 * @route   POST /api/shipments/outbound/stock-out
 * @access  Private (Manager, Admin)
 */
const createOutboundStockOut = async (req, res, next) => {
  try {
    const {
      productId,
      quantity,
      reason,
      referenceNumber = '',
      notes = '',
    } = req.body;

    const stockResult = await processStockOut({
      productId,
      quantity,
      reason,
      referenceNumber,
      notes,
      userId: req.user._id,
    });

    const shipment = await Shipment.create({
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
    });

    const populated = await populateShipment(Shipment.findById(shipment._id));

    res.status(201).json({
      success: true,
      message: `Stock-out reviewed: -${populated.quantity} ${stockResult.product.unit} of ${populated.productName}. Sent to Security for vehicle check.`,
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    OUTBOUND STEP 2 — Security checks vehicle details & completes Outbound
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
      throw new AppError('Outbound security check has already been completed', 409);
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
  completeInboundStockIn,
  createOutboundStockOut,
  completeOutboundSecurityCheck,
};
