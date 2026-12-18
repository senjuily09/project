const Product = require('../models/Product');
const StockTransaction = require('../models/StockTransaction');
const { assertValidObjectId } = require('../utils/validators');

const buildDateRangeFilter = (startDate, endDate) => {
  if (!startDate && !endDate) return {};
  const range = {};
  if (startDate) {
    const start = new Date(startDate);
    if (!Number.isNaN(start.getTime())) range.$gte = start;
  }
  if (endDate) {
    const end = new Date(endDate);
    if (!Number.isNaN(end.getTime())) {
      if (String(endDate).length <= 10) {
        end.setHours(23, 59, 59, 999);
      }
      range.$lte = end;
    }
  }
  return Object.keys(range).length > 0 ? { createdAt: range } : {};
};

/**
 * @desc    Get comprehensive inventory valuation, low-stock, and out-of-stock report
 * @route   GET /api/reports/inventory
 * @access  Private (Admin, Staff)
 */
const getInventoryReport = async (req, res, next) => {
  try {
    const { categoryId } = req.query;
    const filter = {};
    if (categoryId) {
      assertValidObjectId(categoryId, 'Category');
      filter.categoryId = categoryId;
    }

    const products = await Product.find(filter)
      .populate('categoryId', 'name')
      .populate('supplierId', 'supplierName companyName')
      .sort({ name: 1 });

    let totalQuantity = 0;
    let totalPurchaseValue = 0;
    let totalSellingValue = 0;
    const lowStockItems = [];
    const outOfStockItems = [];

    products.forEach((product) => {
      totalQuantity += product.quantity;
      totalPurchaseValue += product.quantity * product.purchasePrice;
      totalSellingValue += product.quantity * product.sellingPrice;

      if (product.quantity <= 0) {
        outOfStockItems.push(product);
      } else if (product.quantity <= product.minStockLevel) {
        lowStockItems.push(product);
      }
    });

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalProducts: products.length,
          totalQuantity,
          totalPurchaseValue: Number(totalPurchaseValue.toFixed(2)),
          totalSellingValue: Number(totalSellingValue.toFixed(2)),
          lowStockCount: lowStockItems.length,
          outOfStockCount: outOfStockItems.length,
        },
        lowStockItems,
        outOfStockItems,
        products,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get stock movement analytics & summary within optional date range
 * @route   GET /api/reports/stock-movement
 * @access  Private (Admin, Staff)
 */
const getStockMovementReport = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const dateFilter = buildDateRangeFilter(startDate, endDate);

    const [totalsByType, dailyMovement, recentTransactions] = await Promise.all([
      StockTransaction.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: '$transactionType',
            transactionCount: { $sum: 1 },
            totalUnits: { $sum: '$quantity' },
            totalValue: { $sum: { $multiply: ['$quantity', '$unitPrice'] } },
          },
        },
      ]),
      StockTransaction.aggregate([
        { $match: dateFilter },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
              type: '$transactionType',
            },
            units: { $sum: '$quantity' },
            count: { $sum: 1 },
          },
        },
        { $sort: { '_id.date': 1 } },
      ]),
      StockTransaction.find(dateFilter)
        .populate('productId', 'name sku unit')
        .populate('supplierId', 'companyName supplierName')
        .populate('performedBy', 'name role')
        .sort({ createdAt: -1 })
        .limit(200),
    ]);

    const summary = {
      stockInCount: 0,
      stockInUnits: 0,
      stockInValue: 0,
      stockOutCount: 0,
      stockOutUnits: 0,
      stockOutValue: 0,
    };

    totalsByType.forEach((row) => {
      if (row._id === 'stock_in') {
        summary.stockInCount = row.transactionCount;
        summary.stockInUnits = row.totalUnits;
        summary.stockInValue = Number((row.totalValue || 0).toFixed(2));
      } else if (row._id === 'stock_out') {
        summary.stockOutCount = row.transactionCount;
        summary.stockOutUnits = row.totalUnits;
        summary.stockOutValue = Number((row.totalValue || 0).toFixed(2));
      }
    });

    const timelineMap = new Map();
    dailyMovement.forEach((item) => {
      const date = item._id.date;
      if (!timelineMap.has(date)) {
        timelineMap.set(date, { date, stockIn: 0, stockOut: 0 });
      }
      const bucket = timelineMap.get(date);
      if (item._id.type === 'stock_in') bucket.stockIn += item.units;
      if (item._id.type === 'stock_out') bucket.stockOut += item.units;
    });

    res.status(200).json({
      success: true,
      data: {
        summary,
        timeline: Array.from(timelineMap.values()),
        transactions: recentTransactions,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get category-wise inventory distribution and valuation summary
 * @route   GET /api/reports/category-summary
 * @access  Private (Admin, Staff)
 */
const getCategorySummaryReport = async (req, res, next) => {
  try {
    const categories = await Product.aggregate([
      {
        $group: {
          _id: '$categoryId',
          productCount: { $sum: 1 },
          totalUnits: { $sum: '$quantity' },
          purchaseValue: { $sum: { $multiply: ['$quantity', '$purchasePrice'] } },
          sellingValue: { $sum: { $multiply: ['$quantity', '$sellingPrice'] } },
          lowStockCount: {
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
          outOfStockCount: {
            $sum: { $cond: [{ $lte: ['$quantity', 0] }, 1, 0] },
          },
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
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          categoryName: { $ifNull: ['$category.name', 'Uncategorized'] },
          productCount: 1,
          totalUnits: 1,
          purchaseValue: { $round: ['$purchaseValue', 2] },
          sellingValue: { $round: ['$sellingValue', 2] },
          lowStockCount: 1,
          outOfStockCount: 1,
        },
      },
      { $sort: { purchaseValue: -1 } },
    ]);

    res.status(200).json({
      success: true,
      data: categories,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getInventoryReport,
  getStockMovementReport,
  getCategorySummaryReport,
};
