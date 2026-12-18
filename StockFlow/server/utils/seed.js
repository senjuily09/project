const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const connectDB = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const StockTransaction = require('../models/StockTransaction');

/**
 * Optional demo seed script (`npm run seed`) to populate sample warehouse records
 * for evaluation or local demonstration.
 */
const seedDatabase = async () => {
  try {
    await connectDB();

    await Promise.all([
      StockTransaction.deleteMany({}),
      Product.deleteMany({}),
      Supplier.deleteMany({}),
      Category.deleteMany({}),
      User.deleteMany({}),
    ]);

    const admin = await User.create({
      name: 'Alex Mercer',
      email: 'admin@stockflow.io',
      password: 'Password123!',
      role: 'admin',
    });

    const manager = await User.create({
      name: 'Maya Patel',
      email: 'manager@stockflow.io',
      password: 'Password123!',
      role: 'manager',
    });

    const security = await User.create({
      name: 'Jordan Lee',
      email: 'security@stockflow.io',
      password: 'Password123!',
      role: 'security',
    });

    const categories = await Category.insertMany([
      { name: 'Electronics & Peripherals', description: 'Monitors, barcode scanners, docking stations, and cables' },
      { name: 'Packaging & Shipping', description: 'Corrugated boxes, bubble wrap, packing tape, and pallets' },
      { name: 'Safety & PPE', description: 'High-vis vests, steel-toe gear, gloves, and helmets' },
      { name: 'Material Handling', description: 'Pallet jacks, hand trucks, shelving bins, and straps' },
    ]);

    const suppliers = await Supplier.insertMany([
      {
        supplierName: 'Marcus Vance',
        companyName: 'Apex Industrial Supply Co.',
        email: 'orders@apexindustrial.example.com',
        phone: '+1 (555) 234-8910',
        address: '420 Logistics Pkwy, Chicago, IL 60607',
        contactPerson: 'Marcus Vance',
        notes: 'Primary supplier for material handling & PPE.',
      },
      {
        supplierName: 'Elena Rostova',
        companyName: 'NovaTech Hardware Distributors',
        email: 'sales@novatechdist.example.com',
        phone: '+1 (555) 398-4412',
        address: '890 Silicon Way, Austin, TX 78701',
        contactPerson: 'Elena Rostova',
        notes: '2-day SLA on electronics orders.',
      },
      {
        supplierName: 'David Chen',
        companyName: 'PackRight Packaging Solutions',
        email: 'supply@packright.example.com',
        phone: '+1 (555) 612-7740',
        address: '155 Harbor Freight Rd, Newark, NJ 07105',
        contactPerson: 'David Chen',
        notes: 'Bulk discounts on palletized corrugated cartons.',
      },
    ]);

    const products = await Product.insertMany([
      {
        name: 'Wireless 2D Barcode Scanner',
        sku: 'ELEC-SCN-001',
        description: 'Bluetooth handheld 2D/QR warehouse scanner with charging cradle.',
        categoryId: categories[0]._id,
        supplierId: suppliers[1]._id,
        unit: 'pcs',
        quantity: 42,
        minStockLevel: 15,
        purchasePrice: 68.5,
        sellingPrice: 119.0,
        location: 'Aisle A - Bin 04',
      },
      {
        name: 'Heavy-Duty Corrugated Box (18x14x12)',
        sku: 'PKG-BOX-018',
        description: 'Double-wall 44 ECT shipping cartons, bundle of 25.',
        categoryId: categories[1]._id,
        supplierId: suppliers[2]._id,
        unit: 'pack',
        quantity: 12,
        minStockLevel: 20,
        purchasePrice: 24.0,
        sellingPrice: 39.5,
        location: 'Zone B - Bay 11',
      },
      {
        name: 'ANSI Class 2 High-Vis Safety Vest',
        sku: 'PPE-VST-102',
        description: 'Breathable mesh reflective vest with ID pocket (Large).',
        categoryId: categories[2]._id,
        supplierId: suppliers[0]._id,
        unit: 'pcs',
        quantity: 85,
        minStockLevel: 25,
        purchasePrice: 9.25,
        sellingPrice: 18.0,
        location: 'Aisle C - Shelf 02',
      },
      {
        name: 'Cut-Resistant Nitrile Work Gloves',
        sku: 'PPE-GLV-204',
        description: 'ANSI A4 cut-resistant warehouse handling gloves.',
        categoryId: categories[2]._id,
        supplierId: suppliers[0]._id,
        unit: 'pair',
        quantity: 0,
        minStockLevel: 30,
        purchasePrice: 6.5,
        sellingPrice: 14.0,
        location: 'Aisle C - Shelf 03',
      },
      {
        name: 'Hydraulic Pallet Jack (5500 lb)',
        sku: 'MHE-PJK-500',
        description: 'Standard 48x27 polyurethane wheel pallet truck.',
        categoryId: categories[3]._id,
        supplierId: suppliers[0]._id,
        unit: 'unit',
        quantity: 6,
        minStockLevel: 3,
        purchasePrice: 340.0,
        sellingPrice: 525.0,
        location: 'Dock 2 - Staging',
      },
      {
        name: 'Thermal Shipping Label Rolls (4x6)',
        sku: 'PKG-LBL-406',
        description: 'Direct thermal labels, 500 labels per roll.',
        categoryId: categories[1]._id,
        supplierId: suppliers[2]._id,
        unit: 'roll',
        quantity: 140,
        minStockLevel: 40,
        purchasePrice: 7.8,
        sellingPrice: 15.5,
        location: 'Zone B - Bay 03',
      },
    ]);

    const now = Date.now();
    const daysAgo = (d) => new Date(now - d * 24 * 60 * 60 * 1000);

    await StockTransaction.insertMany([
      {
        productId: products[0]._id,
        productName: products[0].name,
        productSku: products[0].sku,
        transactionType: 'stock_in',
        quantity: 50,
        previousQuantity: 0,
        updatedQuantity: 50,
        unitPrice: 68.5,
        supplierId: suppliers[1]._id,
        supplierName: suppliers[1].companyName,
        reason: 'Initial Purchase Order',
        referenceNumber: 'PO-2026-101',
        notes: 'Received in good condition at Dock 1.',
        performedBy: admin._id,
        createdAt: daysAgo(5),
      },
      {
        productId: products[0]._id,
        productName: products[0].name,
        productSku: products[0].sku,
        transactionType: 'stock_out',
        quantity: 8,
        previousQuantity: 50,
        updatedQuantity: 42,
        unitPrice: 119.0,
        reason: 'Branch Dispatch - East Hub',
        referenceNumber: 'REQ-8841',
        notes: 'Assigned to outbound fulfillment team.',
        performedBy: manager._id,
        createdAt: daysAgo(2),
      },
      {
        productId: products[1]._id,
        productName: products[1].name,
        productSku: products[1].sku,
        transactionType: 'stock_in',
        quantity: 30,
        previousQuantity: 0,
        updatedQuantity: 30,
        unitPrice: 24.0,
        supplierId: suppliers[2]._id,
        supplierName: suppliers[2].companyName,
        reason: 'Restock Delivery',
        referenceNumber: 'PO-2026-108',
        performedBy: admin._id,
        createdAt: daysAgo(4),
      },
      {
        productId: products[1]._id,
        productName: products[1].name,
        productSku: products[1].sku,
        transactionType: 'stock_out',
        quantity: 18,
        previousQuantity: 30,
        updatedQuantity: 12,
        unitPrice: 39.5,
        reason: 'Order Fulfillment',
        referenceNumber: 'ORD-5512',
        performedBy: security._id,
        createdAt: daysAgo(1),
      },
      {
        productId: products[5]._id,
        productName: products[5].name,
        productSku: products[5].sku,
        transactionType: 'stock_in',
        quantity: 140,
        previousQuantity: 0,
        updatedQuantity: 140,
        unitPrice: 7.8,
        supplierId: suppliers[2]._id,
        supplierName: suppliers[2].companyName,
        reason: 'Monthly Replenishment',
        referenceNumber: 'PO-2026-114',
        performedBy: security._id,
        createdAt: daysAgo(0),
      },
    ]);

    console.log('StockFlow demo data seeded successfully.');
    console.log('Admin account:    admin@stockflow.io / Password123!');
    console.log('Manager account:  manager@stockflow.io / Password123!');
    console.log('Security account: security@stockflow.io / Password123!');
    await mongoose.connection.close();
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
};

seedDatabase();
