const express = require('express');
const {
  getInventoryReport,
  getStockMovementReport,
  getCategorySummaryReport,
} = require('../controllers/reportController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect, authorize('admin', 'manager'));

router.get('/inventory', getInventoryReport);
router.get('/stock-movement', getStockMovementReport);
router.get('/category-summary', getCategorySummaryReport);

module.exports = router;
