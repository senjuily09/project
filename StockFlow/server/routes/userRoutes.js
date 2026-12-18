const express = require('express');
const { getUsers, updateUser } = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorize('admin'));

router.route('/').get(getUsers);
router.route('/:id').put(updateUser);

module.exports = router;
