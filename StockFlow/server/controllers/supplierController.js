const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const {
  AppError,
  assertValidObjectId,
  sanitizeRegex,
  parsePagination,
  isValidEmail,
} = require('../utils/validators');

/**
 * @desc    Create a new supplier
 * @route   POST /api/suppliers
 * @access  Private (Admin)
 */
const createSupplier = async (req, res, next) => {
  try {
    const {
      supplierName,
      companyName,
      email,
      phone,
      address,
      contactPerson,
      notes,
    } = req.body;

    if (!supplierName || !String(supplierName).trim()) {
      throw new AppError('Supplier name is required', 400);
    }
    if (!companyName || !String(companyName).trim()) {
      throw new AppError('Company name is required', 400);
    }
    if (!email || !isValidEmail(email)) {
      throw new AppError('A valid email address is required', 400);
    }
    if (!phone || !String(phone).trim()) {
      throw new AppError('Phone number is required', 400);
    }

    const supplier = await Supplier.create({
      supplierName: String(supplierName).trim(),
      companyName: String(companyName).trim(),
      email: String(email).trim().toLowerCase(),
      phone: String(phone).trim(),
      address: String(address || '').trim(),
      contactPerson: String(contactPerson || '').trim(),
      notes: String(notes || '').trim(),
    });

    res.status(201).json({
      success: true,
      message: 'Supplier created successfully',
      data: { ...supplier.toObject(), productCount: 0 },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get suppliers with search and pagination
 * @route   GET /api/suppliers
 * @access  Private (Admin, Staff)
 */
const getSuppliers = async (req, res, next) => {
  try {
    const { search, all } = req.query;
    const filter = {};

    if (search && String(search).trim()) {
      const regex = new RegExp(sanitizeRegex(String(search).trim()), 'i');
      filter.$or = [
        { supplierName: regex },
        { companyName: regex },
        { email: regex },
        { phone: regex },
        { contactPerson: regex },
      ];
    }

    const productCounts = await Product.aggregate([
      { $group: { _id: '$supplierId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(productCounts.map((p) => [String(p._id), p.count]));

    if (all === 'true') {
      const suppliers = await Supplier.find(filter).sort({ companyName: 1 }).lean();
      return res.status(200).json({
        success: true,
        data: suppliers.map((s) => ({ ...s, productCount: countMap.get(String(s._id)) || 0 })),
        pagination: {
          total: suppliers.length,
          page: 1,
          limit: suppliers.length,
          pages: 1,
        },
      });
    }

    const { page, limit, skip } = parsePagination(req.query);
    const [suppliers, total] = await Promise.all([
      Supplier.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Supplier.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: suppliers.map((s) => ({ ...s, productCount: countMap.get(String(s._id)) || 0 })),
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single supplier by ID (includes supplied products)
 * @route   GET /api/suppliers/:id
 * @access  Private (Admin, Staff)
 */
const getSupplierById = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Supplier');

    const supplier = await Supplier.findById(req.params.id).lean();
    if (!supplier) {
      throw new AppError('Supplier not found', 404);
    }

    const products = await Product.find({ supplierId: supplier._id })
      .populate('categoryId', 'name')
      .select('name sku quantity minStockLevel unit purchasePrice sellingPrice categoryId')
      .sort({ name: 1 });

    res.status(200).json({
      success: true,
      data: {
        ...supplier,
        productCount: products.length,
        products,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update supplier by ID
 * @route   PUT /api/suppliers/:id
 * @access  Private (Admin)
 */
const updateSupplier = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Supplier');

    const existing = await Supplier.findById(req.params.id);
    if (!existing) {
      throw new AppError('Supplier not found', 404);
    }

    const {
      supplierName,
      companyName,
      email,
      phone,
      address,
      contactPerson,
      notes,
    } = req.body;

    if (supplierName !== undefined) {
      if (!String(supplierName).trim()) throw new AppError('Supplier name cannot be empty', 400);
      existing.supplierName = String(supplierName).trim();
    }
    if (companyName !== undefined) {
      if (!String(companyName).trim()) throw new AppError('Company name cannot be empty', 400);
      existing.companyName = String(companyName).trim();
    }
    if (email !== undefined) {
      if (!isValidEmail(email)) throw new AppError('A valid email address is required', 400);
      existing.email = String(email).trim().toLowerCase();
    }
    if (phone !== undefined) {
      if (!String(phone).trim()) throw new AppError('Phone number cannot be empty', 400);
      existing.phone = String(phone).trim();
    }
    if (address !== undefined) existing.address = String(address).trim();
    if (contactPerson !== undefined) existing.contactPerson = String(contactPerson).trim();
    if (notes !== undefined) existing.notes = String(notes).trim();

    await existing.save();
    const productCount = await Product.countDocuments({ supplierId: existing._id });

    res.status(200).json({
      success: true,
      message: 'Supplier updated successfully',
      data: { ...existing.toObject(), productCount },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete supplier by ID (blocked if products still reference it)
 * @route   DELETE /api/suppliers/:id
 * @access  Private (Admin)
 */
const deleteSupplier = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Supplier');

    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) {
      throw new AppError('Supplier not found', 404);
    }

    const associatedCount = await Product.countDocuments({ supplierId: supplier._id });
    if (associatedCount > 0) {
      throw new AppError(
        `Cannot delete supplier "${supplier.companyName}" because ${associatedCount} product(s) are still linked to it. Reassign those products first.`,
        409
      );
    }

    await Supplier.deleteOne({ _id: supplier._id });

    res.status(200).json({
      success: true,
      message: 'Supplier deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createSupplier,
  getSuppliers,
  getSupplierById,
  updateSupplier,
  deleteSupplier,
};
