const express = require('express');
const {
  getShipments,
  getShipmentById,
  createInboundVehicleEntry,
  completeInboundStockIn,
  createOutboundStockOut,
  completeOutboundSecurityCheck,
} = require('../controllers/shipmentController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', authorize('admin', 'manager', 'security'), getShipments);
router.get('/:id', authorize('admin', 'manager', 'security'), getShipmentById);

// Inbound workflow: Security logs arriving vehicle -> Manager completes Stock In
router.post('/inbound/vehicle', authorize('security', 'admin'), createInboundVehicleEntry);
router.post('/inbound/:id/stock-in', authorize('manager', 'admin'), completeInboundStockIn);

// Outbound workflow: Manager reviews Stock Out -> Security checks vehicle & completes Outbound
router.post('/outbound/stock-out', authorize('manager', 'admin'), createOutboundStockOut);
router.post('/outbound/:id/complete', authorize('security', 'admin'), completeOutboundSecurityCheck);

module.exports = router;
