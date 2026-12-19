const express = require('express');
const {
  getShipments,
  getShipmentById,
  createInboundVehicleEntry,
  uploadInboundInvoice,
  moveInboundToDock,
  completeInboundStockIn,
  uploadOutboundPickList,
  createOutboundStockOut,
  completeOutboundSecurityCheck,
} = require('../controllers/shipmentController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const { upload } = require('../middleware/uploadMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', authorize('admin', 'manager', 'security'), getShipments);
router.get('/:id', authorize('admin', 'manager', 'security'), getShipmentById);

// Inbound workflow:
// 1. Security logs arriving vehicle (+ optional supplier invoice upload) -> status: at_gate
// 2. Security moves vehicle to dock -> status: at_dock
// 3. Manager verifies inventory vs invoice, allocates location & performs Stock In -> status: completed
router.post(
  '/inbound/vehicle',
  authorize('security', 'admin'),
  upload.single('invoice'),
  createInboundVehicleEntry
);
router.post(
  '/inbound/:id/invoice',
  authorize('security', 'manager', 'admin'),
  upload.single('invoice'),
  uploadInboundInvoice
);
router.post('/inbound/:id/dock', authorize('security', 'admin'), moveInboundToDock);
router.post('/inbound/:id/stock-in', authorize('manager', 'admin'), completeInboundStockIn);

// Outbound workflow:
// 0. Manager uploads Excel/CSV pick list -> status: pick_pending
// 1. Manager picks inventory from warehouse location(s) -> status: awaiting_security_check
// 2. Security rechecks vehicle details & completes Outbound -> status: completed
router.post(
  '/outbound/upload-picklist',
  authorize('manager', 'admin'),
  upload.single('picklist'),
  uploadOutboundPickList
);
router.post('/outbound/stock-out', authorize('manager', 'admin'), createOutboundStockOut);
router.post('/outbound/:id/complete', authorize('security', 'admin'), completeOutboundSecurityCheck);

module.exports = router;
