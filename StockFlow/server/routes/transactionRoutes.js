const express = require('express');
const { getTransactions, getTransactionById } = require('../controllers/transactionController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorize('admin', 'manager', 'security'));

router.get('/', getTransactions);
router.get('/:id', getTransactionById);

module.exports = router;
