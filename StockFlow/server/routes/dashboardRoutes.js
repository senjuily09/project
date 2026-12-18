const express = require('express');
const {
  getDashboardStats,
  getRecentTransactions,
  getLowStockAlerts,
} = require('../controllers/dashboardController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/stats', getDashboardStats);
router.get('/recent-transactions', getRecentTransactions);
router.get('/low-stock', getLowStockAlerts);

module.exports = router;
