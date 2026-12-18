const Product = require('../models/Product');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const StockTransaction = require('../models/StockTransaction');

/**
 * @desc    Get dashboard KPI statistics and chart aggregations from MongoDB
 * @route   GET /api/dashboard/stats
 * @access  Private (Admin, Staff)
 */
const getDashboardStats = async (req, res, next) => {
  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 13);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      productAgg,
      totalCategories,
      totalSuppliers,
      categoryDistribution,
      movementTrend,
    ] = await Promise.all([
      Product.aggregate([
        {
          $group: {
            _id: null,
            totalProducts: { $sum: 1 },
            totalStockUnits: { $sum: '$quantity' },
            totalInventoryValue: {
              $sum: { $multiply: ['$quantity', '$purchasePrice'] },
            },
            totalPotentialRevenue: {
              $sum: { $multiply: ['$quantity', '$sellingPrice'] },
            },
            outOfStockProducts: {
              $sum: { $cond: [{ $lte: ['$quantity', 0] }, 1, 0] },
            },
            lowStockProducts: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gt: ['$quantity', 0] },
                      { $lte: ['$quantity', '$minStockLevel'] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      Category.countDocuments(),
      Supplier.countDocuments(),
      Product.aggregate([
        {
          $group: {
            _id: '$categoryId',
            productCount: { $sum: 1 },
            totalUnits: { $sum: '$quantity' },
            totalValue: { $sum: { $multiply: ['$quantity', '$purchasePrice'] } },
          },
        },
        {
          $lookup: {
            from: 'categories',
            localField: '_id',
            foreignField: '_id',
            as: 'category',
          },
        },
        {
          $unwind: { path: '$category', preserveNullAndEmptyArrays: true },
        },
        {
          $project: {
            _id: 1,
            name: { $ifNull: ['$category.name', 'Uncategorized'] },
            productCount: 1,
            totalUnits: 1,
            totalValue: 1,
          },
        },
        { $sort: { totalUnits: -1 } },
      ]),
      StockTransaction.aggregate([
        { $match: { createdAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
              type: '$transactionType',
            },
            totalQuantity: { $sum: '$quantity' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.date': 1 } },
      ]),
    ]);

    const summary = productAgg[0] || {
      totalProducts: 0,
      totalStockUnits: 0,
      totalInventoryValue: 0,
      totalPotentialRevenue: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0,
    };

    // Build daily series for the last 14 days so chart renders a continuous timeline
    const movementMap = new Map();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      movementMap.set(key, { date: key, stockIn: 0, stockOut: 0 });
    }

    movementTrend.forEach((entry) => {
      const dateKey = entry._id.date;
      if (!movementMap.has(dateKey)) {
        movementMap.set(dateKey, { date: dateKey, stockIn: 0, stockOut: 0 });
      }
      const bucket = movementMap.get(dateKey);
      if (entry._id.type === 'stock_in') {
        bucket.stockIn += entry.totalQuantity;
      } else if (entry._id.type === 'stock_out') {
        bucket.stockOut += entry.totalQuantity;
      }
    });

    res.status(200).json({
      success: true,
      data: {
        kpis: {
          totalProducts: summary.totalProducts,
          totalStockUnits: summary.totalStockUnits,
          totalCategories,
          totalSuppliers,
          lowStockProducts: summary.lowStockProducts,
          outOfStockProducts: summary.outOfStockProducts,
          totalInventoryValue: Number(summary.totalInventoryValue.toFixed(2)),
          totalPotentialRevenue: Number(summary.totalPotentialRevenue.toFixed(2)),
        },
        categoryDistribution,
        stockMovementChart: Array.from(movementMap.values()),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get recent stock transactions for dashboard
 * @route   GET /api/dashboard/recent-transactions
 * @access  Private (Admin, Staff)
 */
const getRecentTransactions = async (req, res, next) => {
  try {
    const limit = Math.min(25, Math.max(1, parseInt(req.query.limit, 10) || 8));

    const transactions = await StockTransaction.find()
      .populate('productId', 'name sku unit')
      .populate('supplierId', 'companyName supplierName')
      .populate('performedBy', 'name role')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.status(200).json({
      success: true,
      data: transactions,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get low-stock and out-of-stock products for dashboard alerts
 * @route   GET /api/dashboard/low-stock
 * @access  Private (Admin, Staff)
 */
const getLowStockAlerts = async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const alerts = await Product.find({
      $expr: { $lte: ['$quantity', '$minStockLevel'] },
    })
      .populate('categoryId', 'name')
      .populate('supplierId', 'companyName supplierName')
      .sort({ quantity: 1, minStockLevel: -1 })
      .limit(limit);

    res.status(200).json({
      success: true,
      data: alerts,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardStats,
  getRecentTransactions,
  getLowStockAlerts,
};
