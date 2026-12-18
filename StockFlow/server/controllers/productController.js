const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const {
  AppError,
  assertValidObjectId,
  parsePositiveNumber,
  sanitizeRegex,
  parsePagination,
} = require('../utils/validators');

const validateProductRelations = async (categoryId, supplierId) => {
  if (categoryId) {
    assertValidObjectId(categoryId, 'Category');
    const categoryExists = await Category.exists({ _id: categoryId });
    if (!categoryExists) {
      throw new AppError('Selected category does not exist', 404);
    }
  }
  if (supplierId) {
    assertValidObjectId(supplierId, 'Supplier');
    const supplierExists = await Supplier.exists({ _id: supplierId });
    if (!supplierExists) {
      throw new AppError('Selected supplier does not exist', 404);
    }
  }
};

/**
 * @desc    Create a new product
 * @route   POST /api/products
 * @access  Private (Admin)
 */
const createProduct = async (req, res, next) => {
  try {
    const {
      name,
      sku,
      description,
      categoryId,
      supplierId,
      unit,
      quantity,
      minStockLevel,
      purchasePrice,
      sellingPrice,
      location,
    } = req.body;

    if (!name || !String(name).trim()) {
      throw new AppError('Product name is required', 400);
    }
    if (!sku || !String(sku).trim()) {
      throw new AppError('SKU is required', 400);
    }
    if (!categoryId) {
      throw new AppError('Category is required', 400);
    }
    if (!supplierId) {
      throw new AppError('Supplier is required', 400);
    }

    await validateProductRelations(categoryId, supplierId);

    const normalizedSku = String(sku).trim().toUpperCase();
    const duplicateSku = await Product.findOne({ sku: normalizedSku });
    if (duplicateSku) {
      throw new AppError(`SKU "${normalizedSku}" already exists`, 409);
    }

    const parsedQty = parsePositiveNumber(quantity ?? 0, 'Quantity', { allowZero: true, integer: true });
    const parsedMinStock = parsePositiveNumber(minStockLevel ?? 10, 'Minimum stock level', {
      allowZero: true,
      integer: true,
    });
    const parsedPurchasePrice = parsePositiveNumber(purchasePrice, 'Purchase price', { allowZero: true });
    const parsedSellingPrice = parsePositiveNumber(sellingPrice, 'Selling price', { allowZero: true });

    const product = await Product.create({
      name: String(name).trim(),
      sku: normalizedSku,
      description: String(description || '').trim(),
      categoryId,
      supplierId,
      unit: String(unit || 'pcs').trim(),
      quantity: parsedQty,
      minStockLevel: parsedMinStock,
      purchasePrice: parsedPurchasePrice,
      sellingPrice: parsedSellingPrice,
      location: String(location || '').trim(),
    });

    const populated = await Product.findById(product._id)
      .populate('categoryId', 'name')
      .populate('supplierId', 'supplierName companyName');

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: populated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get products with search, filtering, sorting, and pagination
 * @route   GET /api/products
 * @access  Private (Admin, Staff)
 */
const getProducts = async (req, res, next) => {
  try {
    const {
      search,
      categoryId,
      supplierId,
      stockStatus,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      all,
    } = req.query;

    const filter = {};

    if (search && String(search).trim()) {
      const regex = new RegExp(sanitizeRegex(String(search).trim()), 'i');
      filter.$or = [
        { name: regex },
        { sku: regex },
        { location: regex },
        { description: regex },
      ];
    }

    if (categoryId) {
      assertValidObjectId(categoryId, 'Category');
      filter.categoryId = categoryId;
    }

    if (supplierId) {
      assertValidObjectId(supplierId, 'Supplier');
      filter.supplierId = supplierId;
    }

    if (stockStatus) {
      const normalized = String(stockStatus).toLowerCase().replace(/\s+/g, '_');
      if (normalized === 'out_of_stock') {
        filter.quantity = { $lte: 0 };
      } else if (normalized === 'low_stock') {
        filter.quantity = { $gt: 0 };
        filter.$expr = { $lte: ['$quantity', '$minStockLevel'] };
      } else if (normalized === 'in_stock') {
        filter.$expr = { $gt: ['$quantity', '$minStockLevel'] };
      }
    }

    const allowedSortFields = [
      'name',
      'sku',
      'quantity',
      'minStockLevel',
      'purchasePrice',
      'sellingPrice',
      'createdAt',
      'updatedAt',
    ];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const sortDirection = sortOrder === 'asc' ? 1 : -1;

    if (all === 'true') {
      const products = await Product.find(filter)
        .populate('categoryId', 'name')
        .populate('supplierId', 'supplierName companyName')
        .sort({ [sortField]: sortDirection })
        .limit(500);

      return res.status(200).json({
        success: true,
        data: products,
        pagination: {
          total: products.length,
          page: 1,
          limit: products.length,
          pages: 1,
        },
      });
    }

    const { page, limit, skip } = parsePagination(req.query);

    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate('categoryId', 'name')
        .populate('supplierId', 'supplierName companyName')
        .sort({ [sortField]: sortDirection })
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: products,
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
 * @desc    Get single product by ID
 * @route   GET /api/products/:id
 * @access  Private (Admin, Staff)
 */
const getProductById = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Product');

    const product = await Product.findById(req.params.id)
      .populate('categoryId', 'name description')
      .populate('supplierId', 'supplierName companyName email phone contactPerson');

    if (!product) {
      throw new AppError('Product not found', 404);
    }

    res.status(200).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update product by ID
 * @route   PUT /api/products/:id
 * @access  Private (Admin)
 */
const updateProduct = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Product');

    const existing = await Product.findById(req.params.id);
    if (!existing) {
      throw new AppError('Product not found', 404);
    }

    const {
      name,
      sku,
      description,
      categoryId,
      supplierId,
      unit,
      quantity,
      minStockLevel,
      purchasePrice,
      sellingPrice,
      location,
    } = req.body;

    await validateProductRelations(categoryId, supplierId);

    const updates = {};

    if (name !== undefined) {
      if (!String(name).trim()) {
        throw new AppError('Product name cannot be empty', 400);
      }
      updates.name = String(name).trim();
    }

    if (sku !== undefined) {
      const normalizedSku = String(sku).trim().toUpperCase();
      if (!normalizedSku) {
        throw new AppError('SKU cannot be empty', 400);
      }
      if (normalizedSku !== existing.sku) {
        const duplicate = await Product.findOne({ sku: normalizedSku, _id: { $ne: existing._id } });
        if (duplicate) {
          throw new AppError(`SKU "${normalizedSku}" already exists`, 409);
        }
      }
      updates.sku = normalizedSku;
    }

    if (description !== undefined) updates.description = String(description).trim();
    if (categoryId !== undefined) updates.categoryId = categoryId;
    if (supplierId !== undefined) updates.supplierId = supplierId;
    if (unit !== undefined) updates.unit = String(unit).trim() || 'pcs';
    if (location !== undefined) updates.location = String(location).trim();

    if (quantity !== undefined) {
      updates.quantity = parsePositiveNumber(quantity, 'Quantity', { allowZero: true, integer: true });
    }
    if (minStockLevel !== undefined) {
      updates.minStockLevel = parsePositiveNumber(minStockLevel, 'Minimum stock level', {
        allowZero: true,
        integer: true,
      });
    }
    if (purchasePrice !== undefined) {
      updates.purchasePrice = parsePositiveNumber(purchasePrice, 'Purchase price', { allowZero: true });
    }
    if (sellingPrice !== undefined) {
      updates.sellingPrice = parsePositiveNumber(sellingPrice, 'Selling price', { allowZero: true });
    }

    const updated = await Product.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    })
      .populate('categoryId', 'name')
      .populate('supplierId', 'supplierName companyName');

    res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete product by ID (preserves transaction audit records)
 * @route   DELETE /api/products/:id
 * @access  Private (Admin)
 */
const deleteProduct = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Product');

    const product = await Product.findById(req.params.id);
    if (!product) {
      throw new AppError('Product not found', 404);
    }

    await Product.deleteOne({ _id: product._id });

    res.status(200).json({
      success: true,
      message: 'Product deleted successfully. Historical stock transactions have been preserved.',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
