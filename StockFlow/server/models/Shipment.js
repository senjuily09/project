const mongoose = require('mongoose');

const uploadedFileSchema = new mongoose.Schema(
  {
    originalName: { type: String, default: '' },
    filename: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    size: { type: Number, default: 0 },
    url: { type: String, default: '' },
    uploadedAt: { type: Date, default: null },
  },
  { _id: false }
);

const invoiceLineItemSchema = new mongoose.Schema(
  {
    sku: { type: String, trim: true, uppercase: true, default: '' },
    productName: { type: String, trim: true, default: '' },
    quantity: { type: Number, default: 0 },
    unitPrice: { type: Number, default: null },
    referenceNumber: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const pickLineItemSchema = new mongoose.Schema(
  {
    sku: { type: String, trim: true, uppercase: true, default: '' },
    productName: { type: String, trim: true, default: '' },
    quantity: { type: Number, default: 0 },
    reason: { type: String, trim: true, default: '' },
    referenceNumber: { type: String, trim: true, default: '' },
    locationCode: { type: String, trim: true, uppercase: true, default: '' },
    picked: { type: Boolean, default: false },
  },
  { _id: false }
);

const shipmentSchema = new mongoose.Schema(
  {
    direction: {
      type: String,
      enum: {
        values: ['inbound', 'outbound'],
        message: 'Direction must be inbound or outbound',
      },
      required: true,
    },
    status: {
      type: String,
      enum: {
        values: [
          'at_gate',
          'at_dock',
          'awaiting_stock_in',
          'pick_pending',
          'awaiting_security_check',
          'completed',
        ],
        message: 'Invalid shipment status',
      },
      required: true,
    },

    // Vehicle / Gate / Dock Details (entered by Security)
    vehicleNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      maxlength: [40, 'Vehicle number cannot exceed 40 characters'],
    },
    driverName: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Driver name cannot exceed 100 characters'],
    },
    driverPhone: {
      type: String,
      trim: true,
      default: '',
      maxlength: [30, 'Driver phone cannot exceed 30 characters'],
    },
    gateNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: [40, 'Gate number cannot exceed 40 characters'],
    },
    dockNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: [40, 'Dock bay cannot exceed 40 characters'],
    },
    dockEnteredAt: {
      type: Date,
      default: null,
    },
    securityNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Security notes cannot exceed 500 characters'],
    },
    securityVerifiedAt: {
      type: Date,
      default: null,
    },
    securityUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // Uploaded Supplier Invoice (Inbound)
    invoiceFile: {
      type: uploadedFileSchema,
      default: null,
    },
    invoiceItems: {
      type: [invoiceLineItemSchema],
      default: [],
    },
    invoiceValidated: {
      type: Boolean,
      default: false,
    },

    // Uploaded Outbound Pick-List Excel (Outbound)
    pickListFile: {
      type: uploadedFileSchema,
      default: null,
    },
    pickListItems: {
      type: [pickLineItemSchema],
      default: [],
    },

    // Warehouse Location Allocation / Picking
    locationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Location',
      default: null,
    },
    locationCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },

    // Stock Operation Details (entered / verified by Manager)
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    productName: {
      type: String,
      trim: true,
      default: '',
    },
    productSku: {
      type: String,
      trim: true,
      default: '',
    },
    quantity: {
      type: Number,
      default: null,
      min: [1, 'Quantity must be at least 1'],
    },
    unitPrice: {
      type: Number,
      default: null,
      min: [0, 'Unit price cannot be negative'],
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null,
    },
    supplierName: {
      type: String,
      trim: true,
      default: '',
    },
    reason: {
      type: String,
      trim: true,
      default: '',
      maxlength: [300, 'Reason cannot exceed 300 characters'],
    },
    referenceNumber: {
      type: String,
      trim: true,
      default: '',
      maxlength: [100, 'Reference number cannot exceed 100 characters'],
    },
    managerNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Manager notes cannot exceed 500 characters'],
    },
    managerProcessedAt: {
      type: Date,
      default: null,
    },
    managerUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // Linked StockTransaction audit entry
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StockTransaction',
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

shipmentSchema.index({ direction: 1, status: 1, createdAt: -1 });
shipmentSchema.index({ vehicleNumber: 1 });
shipmentSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Shipment', shipmentSchema);
