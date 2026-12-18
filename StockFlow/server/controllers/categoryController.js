const Category = require('../models/Category');
const Product = require('../models/Product');
const { AppError, assertValidObjectId, sanitizeRegex } = require('../utils/validators');

/**
 * @desc    Create a new category
 * @route   POST /api/categories
 * @access  Private (Admin)
 */
const createCategory = async (req, res, next) => {
  try {
    const { name, description } = req.body;

    if (!name || !String(name).trim()) {
      throw new AppError('Category name is required', 400);
    }

    const trimmedName = String(name).trim();
    const existing = await Category.findOne({
      name: new RegExp(`^${sanitizeRegex(trimmedName)}$`, 'i'),
    });

    if (existing) {
      throw new AppError(`Category "${trimmedName}" already exists`, 409);
    }

    const category = await Category.create({
      name: trimmedName,
      description: String(description || '').trim(),
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: { ...category.toObject(), productCount: 0 },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all categories with product counts and optional search
 * @route   GET /api/categories
 * @access  Private (Admin, Staff)
 */
const getCategories = async (req, res, next) => {
  try {
    const { search } = req.query;
    const match = {};

    if (search && String(search).trim()) {
      const regex = new RegExp(sanitizeRegex(String(search).trim()), 'i');
      match.$or = [{ name: regex }, { description: regex }];
    }

    const [categories, productCounts] = await Promise.all([
      Category.find(match).sort({ name: 1 }).lean(),
      Product.aggregate([
        { $group: { _id: '$categoryId', count: { $sum: 1 }, totalUnits: { $sum: '$quantity' } } },
      ]),
    ]);

    const countMap = new Map(
      productCounts.map((item) => [String(item._id), { count: item.count, totalUnits: item.totalUnits }])
    );

    const enriched = categories.map((cat) => {
      const stats = countMap.get(String(cat._id)) || { count: 0, totalUnits: 0 };
      return {
        ...cat,
        productCount: stats.count,
        totalUnits: stats.totalUnits,
      };
    });

    res.status(200).json({
      success: true,
      data: enriched,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a category
 * @route   PUT /api/categories/:id
 * @access  Private (Admin)
 */
const updateCategory = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Category');
    const { name, description } = req.body;

    const category = await Category.findById(req.params.id);
    if (!category) {
      throw new AppError('Category not found', 404);
    }

    if (name !== undefined) {
      const trimmedName = String(name).trim();
      if (!trimmedName) {
        throw new AppError('Category name cannot be empty', 400);
      }
      const duplicate = await Category.findOne({
        name: new RegExp(`^${sanitizeRegex(trimmedName)}$`, 'i'),
        _id: { $ne: category._id },
      });
      if (duplicate) {
        throw new AppError(`Category "${trimmedName}" already exists`, 409);
      }
      category.name = trimmedName;
    }

    if (description !== undefined) {
      category.description = String(description).trim();
    }

    await category.save();
    const productCount = await Product.countDocuments({ categoryId: category._id });

    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      data: { ...category.toObject(), productCount },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a category (blocked if products are still assigned)
 * @route   DELETE /api/categories/:id
 * @access  Private (Admin)
 */
const deleteCategory = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Category');

    const category = await Category.findById(req.params.id);
    if (!category) {
      throw new AppError('Category not found', 404);
    }

    const associatedCount = await Product.countDocuments({ categoryId: category._id });
    if (associatedCount > 0) {
      throw new AppError(
        `Cannot delete category "${category.name}" because ${associatedCount} product(s) are still assigned to it. Reassign or delete those products first.`,
        409
      );
    }

    await Category.deleteOne({ _id: category._id });

    res.status(200).json({
      success: true,
      message: 'Category deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createCategory,
  getCategories,
  updateCategory,
  deleteCategory,
};
