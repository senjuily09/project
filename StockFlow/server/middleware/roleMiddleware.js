const { AppError } = require('../utils/validators');

/**
 * Restrict route access to specified user roles.
 * Must be placed after authMiddleware.protect.
 */
const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required', 401));
  }

  if (!allowedRoles.includes(req.user.role)) {
    return next(
      new AppError(
        `Access denied: requires ${allowedRoles.join(' or ')} privileges`,
        403
      )
    );
  }

  next();
};

module.exports = { authorize };
