const mongoose = require('mongoose');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const StockTransaction = require('../models/StockTransaction');
const { AppError, assertValidObjectId, parsePositiveNumber } = require('../utils/validators');

/**
 * Determine whether an error indicates MongoDB does not support multi-document
 * transactions (e.g., standalone local mongod instead of a replica set / Atlas).
 */
const isTransactionUnsupportedError = (error) => {
  if (!error) return false;
  const msg = String(error.message || '');
  return (
    error.code === 20 ||
    error.codeName === 'IllegalOperation' ||
    msg.includes('Transaction numbers are only allowed on a replica set member')
  );
};

/**
 * Execute an incoming stock operation (Stock In).
 * Uses a MongoDB transaction when supported, with atomic fallback + compensating
 * rollback for standalone MongoDB instances.
 */
const processStockIn = async ({
  productId,
  quantity,
  supplierId,
  purchasePrice,
  referenceNumber = '',
  notes = '',
  userId,
}) => {
  assertValidObjectId(productId, 'Product');
  const qty = parsePositiveNumber(quantity, 'Quantity', { integer: true });

  let resolvedSupplierId = supplierId || null;
  let supplierDoc = null;
  if (resolvedSupplierId) {
    assertValidObjectId(resolvedSupplierId, 'Supplier');
    supplierDoc = await Supplier.findById(resolvedSupplierId);
    if (!supplierDoc) {
      throw new AppError('Selected supplier not found', 404);
    }
  }

  let parsedPurchasePrice;
  if (purchasePrice !== undefined && purchasePrice !== null && purchasePrice !== '') {
    parsedPurchasePrice = parsePositiveNumber(purchasePrice, 'Purchase price', { allowZero: true });
  }

  const executeOperation = async (session = null) => {
    const queryOpts = session ? { session } : {};
    const existingProduct = await Product.findById(productId, null, queryOpts);
    if (!existingProduct) {
      throw new AppError('Product not found', 404);
    }

    if (!resolvedSupplierId && existingProduct.supplierId) {
      resolvedSupplierId = existingProduct.supplierId;
      supplierDoc = await Supplier.findById(resolvedSupplierId, null, queryOpts);
    }

    const updateFields = { $inc: { quantity: qty } };
    if (parsedPurchasePrice !== undefined) {
      updateFields.$set = { purchasePrice: parsedPurchasePrice };
    }

    const updatedProduct = await Product.findOneAndUpdate(
      { _id: productId },
      updateFields,
      { new: true, runValidators: true, ...queryOpts }
    );

    const previousQuantity = updatedProduct.quantity - qty;
    const updatedQuantity = updatedProduct.quantity;
    const unitPrice =
      parsedPurchasePrice !== undefined ? parsedPurchasePrice : updatedProduct.purchasePrice;

    const txPayload = {
      productId: updatedProduct._id,
      productName: updatedProduct.name,
      productSku: updatedProduct.sku,
      transactionType: 'stock_in',
      quantity: qty,
      previousQuantity,
      updatedQuantity,
      unitPrice,
      supplierId: supplierDoc ? supplierDoc._id : resolvedSupplierId,
      supplierName: supplierDoc ? supplierDoc.companyName || supplierDoc.supplierName : '',
      reason: 'Incoming Stock',
      referenceNumber: String(referenceNumber || '').trim(),
      notes: String(notes || '').trim(),
      performedBy: userId,
    };

    let createdTx;
    try {
      const docs = await StockTransaction.create([txPayload], session ? { session } : undefined);
      createdTx = docs[0];
    } catch (txError) {
      // Compensating rollback if running without multi-document transactions
      if (!session) {
        await Product.findByIdAndUpdate(productId, { $inc: { quantity: -qty } });
      }
      throw txError;
    }

    return { product: updatedProduct, transaction: createdTx };
  };

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await executeOperation(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return executeOperation(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

/**
 * Execute an outgoing stock operation (Stock Out).
 * Enforces concurrency-safe atomic conditional update (`quantity >= qty`) so
 * simultaneous requests can never drive inventory negative.
 */
const processStockOut = async ({
  productId,
  quantity,
  reason,
  referenceNumber = '',
  notes = '',
  userId,
}) => {
  assertValidObjectId(productId, 'Product');
  const qty = parsePositiveNumber(quantity, 'Quantity', { integer: true });

  const trimmedReason = String(reason || '').trim();
  if (!trimmedReason) {
    throw new AppError('Reason for stock-out is required', 400);
  }

  const executeOperation = async (session = null) => {
    const queryOpts = session ? { session } : {};
    const existingProduct = await Product.findById(productId, null, queryOpts);
    if (!existingProduct) {
      throw new AppError('Product not found', 404);
    }

    // Atomic conditional decrement: succeeds ONLY if available quantity >= qty
    const updatedProduct = await Product.findOneAndUpdate(
      { _id: productId, quantity: { $gte: qty } },
      { $inc: { quantity: -qty } },
      { new: true, runValidators: true, ...queryOpts }
    );

    if (!updatedProduct) {
      const latest = await Product.findById(productId, 'quantity name', queryOpts);
      const available = latest ? latest.quantity : 0;
      throw new AppError(
        `Insufficient stock. Available: ${available}, Requested: ${qty}`,
        400
      );
    }

    const updatedQuantity = updatedProduct.quantity;
    const previousQuantity = updatedQuantity + qty;

    const txPayload = {
      productId: updatedProduct._id,
      productName: updatedProduct.name,
      productSku: updatedProduct.sku,
      transactionType: 'stock_out',
      quantity: qty,
      previousQuantity,
      updatedQuantity,
      unitPrice: updatedProduct.sellingPrice,
      supplierId: null,
      supplierName: '',
      reason: trimmedReason,
      referenceNumber: String(referenceNumber || '').trim(),
      notes: String(notes || '').trim(),
      performedBy: userId,
    };

    let createdTx;
    try {
      const docs = await StockTransaction.create([txPayload], session ? { session } : undefined);
      createdTx = docs[0];
    } catch (txError) {
      if (!session) {
        await Product.findByIdAndUpdate(productId, { $inc: { quantity: qty } });
      }
      throw txError;
    }

    return { product: updatedProduct, transaction: createdTx };
  };

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await executeOperation(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return executeOperation(null);
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  processStockIn,
  processStockOut,
};
