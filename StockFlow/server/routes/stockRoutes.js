const express = require('express');
const { stockIn, stockOut } = require('../controllers/stockController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.post('/in', authorize('admin', 'manager', 'security'), stockIn);
router.post('/out', authorize('admin', 'manager', 'security'), stockOut);

module.exports = router;
