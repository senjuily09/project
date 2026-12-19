const Location = require('../models/Location');
const Product = require('../models/Product');
const { AppError, assertValidObjectId, sanitizeRegex } = require('../utils/validators');

/**
 * @desc    List all warehouse locations with populated inventory
 * @route   GET /api/locations
 * @access  Private (Admin, Manager, Security)
 */
const getLocations = async (req, res, next) => {
  try {
    const { search, zone, productId, activeOnly } = req.query;
    const filter = {};

    if (search && String(search).trim()) {
      const regex = new RegExp(sanitizeRegex(String(search).trim()), 'i');
      filter.$or = [
        { code: regex },
        { name: regex },
        { zone: regex },
        { aisle: regex },
        { rack: regex },
        { bin: regex },
      ];
    }

    if (zone && String(zone).trim()) {
      filter.zone = new RegExp(`^${sanitizeRegex(String(zone).trim())}$`, 'i');
    }

    if (activeOnly === 'true') {
      filter.isActive = true;
    }

    if (productId) {
      assertValidObjectId(productId, 'Product');
      filter.inventory = {
        $elemMatch: {
          productId,
          quantity: { $gt: 0 },
        },
      };
    }

    const locations = await Location.find(filter)
      .populate('inventory.productId', 'name sku unit quantity minStockLevel')
      .sort({ zone: 1, code: 1 });

    res.status(200).json({
      success: true,
      data: locations,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new warehouse storage location
 * @route   POST /api/locations
 * @access  Private (Admin, Manager)
 */
const createLocation = async (req, res, next) => {
  try {
    const { code, name, zone, aisle, rack, bin, capacity, notes } = req.body;

    if (!code || !String(code).trim()) {
      throw new AppError('Location code is required', 400);
    }
    if (!zone || !String(zone).trim()) {
      throw new AppError('Zone is required', 400);
    }

    const normalizedCode = String(code).trim().toUpperCase();
    const existing = await Location.findOne({ code: normalizedCode });
    if (existing) {
      throw new AppError(`Location code "${normalizedCode}" already exists`, 409);
    }

    const parsedCapacity =
      capacity !== undefined && capacity !== '' ? Number(capacity) : 500;
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 0) {
      throw new AppError('Capacity cannot be negative', 400);
    }

    const location = await Location.create({
      code: normalizedCode,
      name: String(name || '').trim(),
      zone: String(zone).trim(),
      aisle: String(aisle || '').trim(),
      rack: String(rack || '').trim(),
      bin: String(bin || '').trim(),
      capacity: parsedCapacity,
      notes: String(notes || '').trim(),
    });

    res.status(201).json({
      success: true,
      message: `Location "${location.code}" created successfully`,
      data: location,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a warehouse location
 * @route   PUT /api/locations/:id
 * @access  Private (Admin, Manager)
 */
const updateLocation = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Location');
    const location = await Location.findById(req.params.id);
    if (!location) {
      throw new AppError('Location not found', 404);
    }

    const { code, name, zone, aisle, rack, bin, capacity, isActive, notes } = req.body;

    if (code !== undefined) {
      const normalizedCode = String(code).trim().toUpperCase();
      if (!normalizedCode) throw new AppError('Location code cannot be empty', 400);
      if (normalizedCode !== location.code) {
        const dup = await Location.findOne({ code: normalizedCode, _id: { $ne: location._id } });
        if (dup) throw new AppError(`Location code "${normalizedCode}" already exists`, 409);
      }
      location.code = normalizedCode;
    }

    if (zone !== undefined) {
      if (!String(zone).trim()) throw new AppError('Zone cannot be empty', 400);
      location.zone = String(zone).trim();
    }
    if (name !== undefined) location.name = String(name).trim();
    if (aisle !== undefined) location.aisle = String(aisle).trim();
    if (rack !== undefined) location.rack = String(rack).trim();
    if (bin !== undefined) location.bin = String(bin).trim();
    if (notes !== undefined) location.notes = String(notes).trim();
    if (isActive !== undefined) location.isActive = Boolean(isActive);

    if (capacity !== undefined && capacity !== '') {
      const parsedCap = Number(capacity);
      if (!Number.isFinite(parsedCap) || parsedCap < 0) {
        throw new AppError('Capacity cannot be negative', 400);
      }
      location.capacity = parsedCap;
    }

    await location.save();
    await location.populate('inventory.productId', 'name sku unit quantity minStockLevel');

    res.status(200).json({
      success: true,
      message: `Location "${location.code}" updated successfully`,
      data: location,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a warehouse location (blocked if it still holds inventory)
 * @route   DELETE /api/locations/:id
 * @access  Private (Admin)
 */
const deleteLocation = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Location');
    const location = await Location.findById(req.params.id);
    if (!location) {
      throw new AppError('Location not found', 404);
    }

    const totalStored = (location.inventory || []).reduce(
      (sum, item) => sum + (Number(item.quantity) || 0),
      0
    );
    if (totalStored > 0) {
      throw new AppError(
        `Cannot delete location "${location.code}" while it holds ${totalStored} unit(s) of inventory.`,
        409
      );
    }

    await Location.deleteOne({ _id: location._id });

    res.status(200).json({
      success: true,
      message: `Location "${location.code}" deleted successfully`,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper: increment inventory at a location for a given product.
 */
const addInventoryToLocation = async (locationId, productId, quantity) => {
  assertValidObjectId(locationId, 'Location');
  assertValidObjectId(productId, 'Product');

  const location = await Location.findById(locationId);
  if (!location) {
    throw new AppError('Selected warehouse location not found', 404);
  }

  const existingEntry = location.inventory.find(
    (entry) => String(entry.productId) === String(productId)
  );
  if (existingEntry) {
    existingEntry.quantity += quantity;
  } else {
    location.inventory.push({ productId, quantity });
  }

  await location.save();

  // Keep product.location label in sync with the most recently allocated bin
  await Product.findByIdAndUpdate(productId, { location: location.code });

  return location;
};

/**
 * Helper: decrement inventory at a location safely (never allowing negative).
 */
const removeInventoryFromLocation = async (locationId, productId, quantity) => {
  assertValidObjectId(locationId, 'Location');
  assertValidObjectId(productId, 'Product');

  const location = await Location.findById(locationId);
  if (!location) {
    throw new AppError('Selected warehouse location not found', 404);
  }

  const existingEntry = location.inventory.find(
    (entry) => String(entry.productId) === String(productId)
  );
  const available = existingEntry ? existingEntry.quantity : 0;
  if (available < quantity) {
    throw new AppError(
      `Insufficient stock in location ${location.code}. Available: ${available}, Requested: ${quantity}`,
      400
    );
  }

  existingEntry.quantity -= quantity;
  if (existingEntry.quantity === 0) {
    location.inventory = location.inventory.filter(
      (entry) => String(entry.productId) !== String(productId)
    );
  }

  await location.save();
  return location;
};

module.exports = {
  getLocations,
  createLocation,
  updateLocation,
  deleteLocation,
  addInventoryToLocation,
  removeInventoryFromLocation,
};
