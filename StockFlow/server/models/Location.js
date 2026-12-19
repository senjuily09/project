const mongoose = require('mongoose');

const locationInventorySchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [0, 'Location quantity cannot be negative'],
      default: 0,
    },
  },
  { _id: false }
);

const locationSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Location code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [40, 'Location code cannot exceed 40 characters'],
    },
    name: {
      type: String,
      trim: true,
      maxlength: [100, 'Location name cannot exceed 100 characters'],
      default: '',
    },
    zone: {
      type: String,
      required: [true, 'Zone is required'],
      trim: true,
      maxlength: [40, 'Zone cannot exceed 40 characters'],
    },
    aisle: {
      type: String,
      trim: true,
      maxlength: [30, 'Aisle cannot exceed 30 characters'],
      default: '',
    },
    rack: {
      type: String,
      trim: true,
      maxlength: [30, 'Rack cannot exceed 30 characters'],
      default: '',
    },
    bin: {
      type: String,
      trim: true,
      maxlength: [30, 'Bin cannot exceed 30 characters'],
      default: '',
    },
    capacity: {
      type: Number,
      default: 500,
      min: [0, 'Capacity cannot be negative'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    inventory: {
      type: [locationInventorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

locationSchema.virtual('totalUnits').get(function getTotalUnits() {
  return (this.inventory || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
});

locationSchema.index({ zone: 1, aisle: 1 });
locationSchema.index({ 'inventory.productId': 1 });

module.exports = mongoose.model('Location', locationSchema);
