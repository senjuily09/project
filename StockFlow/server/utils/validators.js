const mongoose = require('mongoose');

class AppError extends Error {
  constructor(message, statusCode = 400, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const assertValidObjectId = (id, label = 'Resource') => {
  if (!isValidObjectId(id)) {
    throw new AppError(`Invalid ${label} ID format`, 400);
  }
};

const parsePositiveNumber = (val, fieldName, { allowZero = false, integer = false } = {}) => {
  if (val === undefined || val === null || val === '') {
    throw new AppError(`${fieldName} is required`, 400);
  }
  const num = Number(val);
  if (!Number.isFinite(num)) {
    throw new AppError(`${fieldName} must be a valid number`, 400);
  }
  if (integer && !Number.isInteger(num)) {
    throw new AppError(`${fieldName} must be a whole number`, 400);
  }
  if (allowZero ? num < 0 : num <= 0) {
    throw new AppError(
      allowZero ? `${fieldName} cannot be negative` : `${fieldName} must be greater than zero`,
      400
    );
  }
  return num;
};

const sanitizeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

const isValidEmail = (email) => /^\S+@\S+\.\S+$/.test(String(email || '').trim());

module.exports = {
  AppError,
  isValidObjectId,
  assertValidObjectId,
  parsePositiveNumber,
  sanitizeRegex,
  parsePagination,
  isValidEmail,
};
