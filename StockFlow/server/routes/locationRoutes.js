const express = require('express');
const {
  getLocations,
  createLocation,
  updateLocation,
  deleteLocation,
} = require('../controllers/locationController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.use(protect);

router
  .route('/')
  .get(authorize('admin', 'manager', 'security'), getLocations)
  .post(authorize('admin', 'manager'), createLocation);

router
  .route('/:id')
  .put(authorize('admin', 'manager'), updateLocation)
  .delete(authorize('admin'), deleteLocation);

module.exports = router;
