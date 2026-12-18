const { processStockIn, processStockOut } = require('../services/stockService');

/**
 * @desc    Record incoming stock (Stock In)
 * @route   POST /api/stock/in
 * @access  Private (Admin, Staff)
 */
const stockIn = async (req, res, next) => {
  try {
    const {
      productId,
      quantity,
      supplierId,
      purchasePrice,
      referenceNumber,
      notes,
    } = req.body;

    const result = await processStockIn({
      productId,
      quantity,
      supplierId,
      purchasePrice,
      referenceNumber,
      notes,
      userId: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: `Stock-in recorded: +${result.transaction.quantity} units (${result.transaction.previousQuantity} -> ${result.transaction.updatedQuantity})`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Record outgoing stock (Stock Out)
 * @route   POST /api/stock/out
 * @access  Private (Admin, Staff)
 */
const stockOut = async (req, res, next) => {
  try {
    const {
      productId,
      quantity,
      reason,
      referenceNumber,
      notes,
    } = req.body;

    const result = await processStockOut({
      productId,
      quantity,
      reason,
      referenceNumber,
      notes,
      userId: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: `Stock-out recorded: -${result.transaction.quantity} units (${result.transaction.previousQuantity} -> ${result.transaction.updatedQuantity})`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  stockIn,
  stockOut,
};
