const User = require('../models/User');
const { AppError, assertValidObjectId } = require('../utils/validators');

/**
 * @desc    List all users (Admin only)
 * @route   GET /api/users
 * @access  Private (Admin)
 */
const getUsers = async (req, res, next) => {
  try {
    const users = await User.find()
      .select('-password')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: users,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update user role, name, or active status (Admin only)
 * @route   PUT /api/users/:id
 * @access  Private (Admin)
 */
const updateUser = async (req, res, next) => {
  try {
    assertValidObjectId(req.params.id, 'User');
    const { name, role, isActive } = req.body;

    const user = await User.findById(req.params.id).select('-password');
    if (!user) {
      throw new AppError('User not found', 404);
    }

    // Prevent an admin from accidentally locking themselves out
    if (String(user._id) === String(req.user._id)) {
      if (role && role !== 'admin') {
        throw new AppError('You cannot downgrade your own admin role', 400);
      }
      if (isActive === false) {
        throw new AppError('You cannot deactivate your own account', 400);
      }
    }

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (trimmed.length < 2) {
        throw new AppError('Name must be at least 2 characters', 400);
      }
      user.name = trimmed;
    }

    if (role !== undefined) {
      if (!['admin', 'manager', 'security'].includes(role)) {
        throw new AppError('Role must be admin, manager, or security', 400);
      }
      user.role = role;
    }

    if (isActive !== undefined) {
      user.isActive = Boolean(isActive);
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: 'User updated successfully',
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getUsers,
  updateUser,
};
