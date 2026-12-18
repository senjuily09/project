const StockTransaction = require('../models/StockTransaction');
const {
  AppError,
  assertValidObjectId,
  sanitizeRegex,
  parsePagination,
} = require('../utils/validators');

/**
 * @desc    Get stock transactions with search, type/product/date filters, sorting, pagination
 * @route   GET /api/transactions
 * @access  Private (Admin, Staff)
 */
const getTransactions = async (req, res, next) => {
  try {
    const {
      search,
      transactionType,
      productId,
      startDate,
      endDate,
      sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (search && String(search).trim()) {
      const regex = new RegExp(sanitizeRegex(String(search).trim()), 'i');
      filter.$or = [
        { productName: regex },
        { productSku: regex },
        { referenceNumber: regex },
        { reason: regex },
        { supplierName: regex },
        { notes: regex },
      ];
    }

    if (transactionType && ['stock_in', 'stock_out'].includes(transactionType)) {
      filter.transactionType = transactionType;
    }

    if (productId) {
      assertValidObjectId(productId, 'Product');
      filter.productId = productId;
    }

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) {
        const start = new Date(startDate);
        if (!Number.isNaN(start.getTime())) {
          filter.createdAt.$gte = start;
        }
      }
      if (endDate) {
        const end = new Date(endDate);
        if (!Number.isNaN(end.getTime())) {
          // Include full end day if date-only string provided
          if (String(endDate).length <= 10) {
            end.setHours(23, 59, 59, 999);
          }
          filter.createdAt.$lte = end;
        }
      }
      if (Object.keys(filter.createdAt).length === 0) {
        delete filter.createdAt;
      }
    }

    const { page, limit, skip } = parsePagination(req.query);
    const sortDir = sortOrder === 'asc' ? 1 : -1;

    const [transactions, total] = await Promise.all([
      StockTransaction.find(filter)
        .populate('productId', 'name sku unit')
        .populate('supplierId', 'supplierName companyName')
        .populate('performedBy', 'name email role')
        .sort({ createdAt: sortDir })
        .skip(skip)
        .limit(limit),
      StockTransaction.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: transactions,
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
 * @desc    Get single stock transaction details
 * @route   GET /api/transactions/:id
 * @access  Private (Admin, Staff)
 */
const getTransactionById = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'Transaction');

    const transaction = await StockTransaction.findById(req.params.id)
      .populate('productId', 'name sku unit location quantity minStockLevel')
      .populate('supplierId', 'supplierName companyName email phone')
      .populate('performedBy', 'name email role');

    if (!transaction) {
      throw new AppError('Transaction record not found', 404);
    }

    res.status(200).json({
      success: true,
      data: transaction,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getTransactions,
  getTransactionById,
};
