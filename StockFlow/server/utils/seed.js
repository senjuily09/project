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
const Shipment = require('../models/Shipment');
const Location = require('../models/Location');

/**
 * Seed script (`npm run seed`) to populate ALL MongoDB collections with
 * realistic test records so every dashboard KPI, chart, alert, table,
 * and inbound/outbound workflow runs strictly against live MongoDB data.
 */
const seedDatabase = async () => {
  try {
    await connectDB();

    await Promise.all([
      Shipment.deleteMany({}),
      StockTransaction.deleteMany({}),
      Location.deleteMany({}),
      Product.deleteMany({}),
      Supplier.deleteMany({}),
      Category.deleteMany({}),
      User.deleteMany({}),
    ]);

    // 1. Users (admin, manager, security)
    const admin = await User.create({
      name: 'Alex Mercer',
      email: 'admin@logistra.io',
      password: 'Password123!',
      role: 'admin',
    });

    const manager = await User.create({
      name: 'Maya Patel',
      email: 'manager@logistra.io',
      password: 'Password123!',
      role: 'manager',
    });

    const security = await User.create({
      name: 'Jordan Lee',
      email: 'security@logistra.io',
      password: 'Password123!',
      role: 'security',
    });

    // 2. Categories
    const categories = await Category.insertMany([
      { name: 'Electronics & Peripherals', description: 'Monitors, barcode scanners, docking stations, and cables' },
      { name: 'Packaging & Shipping', description: 'Corrugated boxes, bubble wrap, packing tape, and pallets' },
      { name: 'Safety & PPE', description: 'High-vis vests, steel-toe gear, gloves, and helmets' },
      { name: 'Material Handling', description: 'Pallet jacks, hand trucks, shelving bins, and straps' },
      { name: 'Cold Chain & Storage', description: 'Insulated liners, gel packs, and temperature loggers' },
    ]);

    // 3. Suppliers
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
      {
        supplierName: 'Priya Nair',
        companyName: 'ArcticGuard Cold Logistics',
        email: 'dispatch@arcticguard.example.com',
        phone: '+1 (555) 741-3302',
        address: '720 Freezer Ln, Dallas, TX 75201',
        contactPerson: 'Priya Nair',
        notes: 'Certified cold-chain consumables supplier.',
      },
    ]);

    // 4. Products (In Stock, Low Stock, and Out of Stock mix)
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
        name: 'Thermal Label Printer (Desktop)',
        sku: 'ELEC-PRN-012',
        description: '4x6 direct thermal USB/Ethernet shipping label printer.',
        categoryId: categories[0]._id,
        supplierId: suppliers[1]._id,
        unit: 'unit',
        quantity: 9,
        minStockLevel: 10,
        purchasePrice: 145.0,
        sellingPrice: 229.0,
        location: 'Aisle A - Bin 09',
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
      {
        name: 'Pallet Stretch Wrap Film (18 in)',
        sku: 'PKG-WRP-180',
        description: '80-gauge clear cast stretch film, 1500 ft per roll.',
        categoryId: categories[1]._id,
        supplierId: suppliers[2]._id,
        unit: 'roll',
        quantity: 58,
        minStockLevel: 25,
        purchasePrice: 16.25,
        sellingPrice: 29.0,
        location: 'Zone B - Bay 07',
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
        name: 'Industrial Safety Helmet (White)',
        sku: 'PPE-HLM-301',
        description: 'ANSI Z89.1 Type I Class E ratchet suspension hard hat.',
        categoryId: categories[2]._id,
        supplierId: suppliers[0]._id,
        unit: 'pcs',
        quantity: 34,
        minStockLevel: 12,
        purchasePrice: 18.0,
        sellingPrice: 32.0,
        location: 'Aisle C - Shelf 06',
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
        name: 'Heavy-Duty Ratchet Tie-Down Straps',
        sku: 'MHE-STR-044',
        description: '2-inch x 27-ft polyester cargo strap with J-hooks.',
        categoryId: categories[3]._id,
        supplierId: suppliers[0]._id,
        unit: 'pcs',
        quantity: 0,
        minStockLevel: 15,
        purchasePrice: 14.5,
        sellingPrice: 28.0,
        location: 'Dock 2 - Rack 01',
      },
      {
        name: 'Insulated Thermal Box Liners (24x18)',
        sku: 'CLD-LNR-024',
        description: 'Reflective foil insulated liners for cold chain parcels.',
        categoryId: categories[4]._id,
        supplierId: suppliers[3]._id,
        unit: 'pack',
        quantity: 48,
        minStockLevel: 15,
        purchasePrice: 21.0,
        sellingPrice: 36.0,
        location: 'Zone D - Bay 02',
      },
      {
        name: 'Single-Use USB Temperature Logger',
        sku: 'CLD-TMP-009',
        description: 'PDF temperature data logger for pharma & food shipments.',
        categoryId: categories[4]._id,
        supplierId: suppliers[3]._id,
        unit: 'pcs',
        quantity: 7,
        minStockLevel: 15,
        purchasePrice: 11.5,
        sellingPrice: 22.0,
        location: 'Zone D - Bin 05',
      },
    ]);

    const now = Date.now();
    const daysAgo = (d, hours = 10) => {
      const dt = new Date(now - d * 24 * 60 * 60 * 1000);
      dt.setHours(hours, 15, 0, 0);
      return dt;
    };

    // 5. Warehouse Storage Locations (mapped to live product inventory)
    const locations = await Location.insertMany([
      {
        code: 'A-01-R1-B1',
        name: 'Electronics Fast-Pick',
        zone: 'A',
        aisle: '01',
        rack: 'R1',
        bin: 'B1',
        capacity: 150,
        notes: 'High-value scanners and printers',
        inventory: [
          { productId: products[0]._id, quantity: 42 },
          { productId: products[1]._id, quantity: 9 },
        ],
      },
      {
        code: 'B-02-R1-B1',
        name: 'Packaging Bulk Bay',
        zone: 'B',
        aisle: '02',
        rack: 'R1',
        bin: 'B1',
        capacity: 300,
        notes: 'Labels, cartons, and wrap film',
        inventory: [
          { productId: products[2]._id, quantity: 12 },
          { productId: products[3]._id, quantity: 140 },
          { productId: products[4]._id, quantity: 58 },
        ],
      },
      {
        code: 'C-01-R1-B1',
        name: 'Safety & PPE Rack',
        zone: 'C',
        aisle: '01',
        rack: 'R1',
        bin: 'B1',
        capacity: 250,
        notes: 'Vests, gloves, and helmets',
        inventory: [
          { productId: products[5]._id, quantity: 85 },
          { productId: products[7]._id, quantity: 34 },
        ],
      },
      {
        code: 'D-01-R1-B1',
        name: 'Cold Chain & Staging',
        zone: 'D',
        aisle: '01',
        rack: 'R1',
        bin: 'B1',
        capacity: 120,
        notes: 'Insulated liners and data loggers',
        inventory: [
          { productId: products[10]._id, quantity: 48 },
          { productId: products[11]._id, quantity: 7 },
        ],
      },
      {
        code: 'E-01-R2-B1',
        name: 'Heavy Equipment Floor',
        zone: 'E',
        aisle: '01',
        rack: 'R2',
        bin: 'B1',
        capacity: 50,
        notes: 'Pallet jacks and straps',
        inventory: [
          { productId: products[8]._id, quantity: 6 },
        ],
      },
    ]);

    // 6. Stock Transactions (spread across last 14 days for live BarChart data)
    const transactions = await StockTransaction.insertMany([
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
        performedBy: manager._id,
        createdAt: daysAgo(12),
      },
      {
        productId: products[5]._id,
        productName: products[5].name,
        productSku: products[5].sku,
        transactionType: 'stock_in',
        quantity: 100,
        previousQuantity: 0,
        updatedQuantity: 100,
        unitPrice: 9.25,
        supplierId: suppliers[0]._id,
        supplierName: suppliers[0].companyName,
        reason: 'Safety Stock Replenishment',
        referenceNumber: 'PO-2026-103',
        performedBy: manager._id,
        createdAt: daysAgo(10),
      },
      {
        productId: products[5]._id,
        productName: products[5].name,
        productSku: products[5].sku,
        transactionType: 'stock_out',
        quantity: 15,
        previousQuantity: 100,
        updatedQuantity: 85,
        unitPrice: 18.0,
        reason: 'Branch Safety Issue',
        referenceNumber: 'REQ-8812',
        performedBy: manager._id,
        createdAt: daysAgo(9),
      },
      {
        productId: products[4]._id,
        productName: products[4].name,
        productSku: products[4].sku,
        transactionType: 'stock_in',
        quantity: 80,
        previousQuantity: 0,
        updatedQuantity: 80,
        unitPrice: 16.25,
        supplierId: suppliers[2]._id,
        supplierName: suppliers[2].companyName,
        reason: 'Quarterly Bulk Order',
        referenceNumber: 'PO-2026-105',
        performedBy: manager._id,
        createdAt: daysAgo(8),
      },
      {
        productId: products[4]._id,
        productName: products[4].name,
        productSku: products[4].sku,
        transactionType: 'stock_out',
        quantity: 22,
        previousQuantity: 80,
        updatedQuantity: 58,
        unitPrice: 29.0,
        reason: 'Warehouse Packing Ops',
        referenceNumber: 'ORD-5401',
        performedBy: manager._id,
        createdAt: daysAgo(6),
      },
      {
        productId: products[10]._id,
        productName: products[10].name,
        productSku: products[10].sku,
        transactionType: 'stock_in',
        quantity: 60,
        previousQuantity: 0,
        updatedQuantity: 60,
        unitPrice: 21.0,
        supplierId: suppliers[3]._id,
        supplierName: suppliers[3].companyName,
        reason: 'Cold Chain Restock',
        referenceNumber: 'PO-2026-106',
        performedBy: manager._id,
        createdAt: daysAgo(5),
      },
      {
        productId: products[2]._id,
        productName: products[2].name,
        productSku: products[2].sku,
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
        productId: products[10]._id,
        productName: products[10].name,
        productSku: products[10].sku,
        transactionType: 'stock_out',
        quantity: 12,
        previousQuantity: 60,
        updatedQuantity: 48,
        unitPrice: 36.0,
        reason: 'Customer Cold Dispatch',
        referenceNumber: 'ORD-5499',
        performedBy: manager._id,
        createdAt: daysAgo(3),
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
        productId: products[2]._id,
        productName: products[2].name,
        productSku: products[2].sku,
        transactionType: 'stock_out',
        quantity: 18,
        previousQuantity: 30,
        updatedQuantity: 12,
        unitPrice: 39.5,
        reason: 'Order Fulfillment',
        referenceNumber: 'ORD-5512',
        performedBy: manager._id,
        createdAt: daysAgo(1),
      },
      {
        productId: products[3]._id,
        productName: products[3].name,
        productSku: products[3].sku,
        transactionType: 'stock_in',
        quantity: 140,
        previousQuantity: 0,
        updatedQuantity: 140,
        unitPrice: 7.8,
        supplierId: suppliers[2]._id,
        supplierName: suppliers[2].companyName,
        reason: 'Monthly Replenishment',
        referenceNumber: 'PO-2026-114',
        performedBy: manager._id,
        createdAt: daysAgo(0, 9),
      },
    ]);

    // 7. Shipments (Inbound: at_gate, at_dock, completed | Outbound: pick_pending, awaiting_security_check, completed)
    await Shipment.insertMany([
      // Inbound at gate (Security can click Enter Dock)
      {
        direction: 'inbound',
        status: 'at_gate',
        vehicleNumber: 'KA-01-MH-4821',
        driverName: 'Ramesh Gowda',
        driverPhone: '+91 98450 11223',
        gateNumber: 'Gate 1',
        referenceNumber: 'PO-2026-119',
        securityNotes: 'Seal intact. Ready to enter dock.',
        securityUser: security._id,
        securityVerifiedAt: daysAgo(0, 11),
        createdAt: daysAgo(0, 11),
      },
      // Inbound at dock (Manager can verify vs invoice & allocate location)
      {
        direction: 'inbound',
        status: 'at_dock',
        vehicleNumber: 'TN-09-CB-7734',
        driverName: 'Karthik Subramanian',
        driverPhone: '+91 98401 55678',
        gateNumber: 'Gate 2',
        dockNumber: 'Dock B',
        dockEnteredAt: daysAgo(0, 12),
        referenceNumber: 'PO-2026-120',
        securityNotes: 'Parked at Dock B. Temperature OK.',
        securityUser: security._id,
        securityVerifiedAt: daysAgo(0, 11),
        createdAt: daysAgo(0, 11),
      },
      // Inbound completed
      {
        direction: 'inbound',
        status: 'completed',
        vehicleNumber: 'MH-12-PQ-3099',
        driverName: 'Vikram Deshmukh',
        driverPhone: '+91 98220 44110',
        gateNumber: 'Gate 1',
        dockNumber: 'Dock A',
        dockEnteredAt: daysAgo(0, 8),
        referenceNumber: 'PO-2026-114',
        securityNotes: 'Arrived on time, seal verified.',
        securityUser: security._id,
        securityVerifiedAt: daysAgo(0, 8),
        productId: products[3]._id,
        productName: products[3].name,
        productSku: products[3].sku,
        quantity: 140,
        unitPrice: 7.8,
        supplierId: suppliers[2]._id,
        supplierName: suppliers[2].companyName,
        locationId: locations[1]._id,
        locationCode: locations[1].code,
        invoiceValidated: true,
        managerNotes: 'Verified against invoice & stored in B-02-R1-B1.',
        managerUser: manager._id,
        managerProcessedAt: daysAgo(0, 9),
        transactionId: transactions[10]._id,
        completedAt: daysAgo(0, 9),
        createdAt: daysAgo(0, 8),
      },
      // Outbound pick pending (Manager can pick from location)
      {
        direction: 'outbound',
        status: 'pick_pending',
        productId: products[0]._id,
        productName: products[0].name,
        productSku: products[0].sku,
        quantity: 5,
        reason: 'Customer Order Dispatch',
        referenceNumber: 'ORD-9910',
        locationCode: locations[0].code,
        managerNotes: 'Queued for picking from A-01-R1-B1.',
        managerUser: manager._id,
        createdAt: daysAgo(0, 13),
      },
      // Outbound awaiting security check
      {
        direction: 'outbound',
        status: 'awaiting_security_check',
        productId: products[10]._id,
        productName: products[10].name,
        productSku: products[10].sku,
        quantity: 12,
        unitPrice: 36.0,
        reason: 'Customer Cold Dispatch',
        referenceNumber: 'ORD-5499',
        locationId: locations[3]._id,
        locationCode: locations[3].code,
        managerNotes: 'Picked from D-01-R1-B1. Ready for security check.',
        managerUser: manager._id,
        managerProcessedAt: daysAgo(1, 15),
        transactionId: transactions[7]._id,
        createdAt: daysAgo(1, 15),
      },
      // Outbound completed
      {
        direction: 'outbound',
        status: 'completed',
        productId: products[2]._id,
        productName: products[2].name,
        productSku: products[2].sku,
        quantity: 18,
        unitPrice: 39.5,
        reason: 'Order Fulfillment',
        referenceNumber: 'ORD-5512',
        locationId: locations[1]._id,
        locationCode: locations[1].code,
        managerNotes: 'Picked from B-02-R1-B1.',
        managerUser: manager._id,
        managerProcessedAt: daysAgo(1, 10),
        vehicleNumber: 'KA-05-TR-6612',
        driverName: 'Suresh Nair',
        driverPhone: '+91 99001 77889',
        gateNumber: 'Gate 2 - Exit',
        securityNotes: 'Vehicle inspected, seal #SL-9821 applied.',
        securityUser: security._id,
        securityVerifiedAt: daysAgo(1, 12),
        transactionId: transactions[9]._id,
        completedAt: daysAgo(1, 12),
        createdAt: daysAgo(1, 10),
      },
    ]);

    console.log('Logistra MongoDB seeded successfully across ALL 7 collections:');
    console.log('  - Users:             3 (admin, manager, security)');
    console.log(`  - Categories:        ${categories.length}`);
    console.log(`  - Suppliers:         ${suppliers.length}`);
    console.log(`  - Products:          ${products.length}`);
    console.log(`  - Locations:         ${locations.length}`);
    console.log(`  - StockTransactions: ${transactions.length}`);
    console.log('  - Shipments:         6 (3 inbound, 3 outbound)');
    console.log('Demo accounts:');
    console.log('  Admin:    admin@logistra.io / Password123!');
    console.log('  Manager:  manager@logistra.io / Password123!');
    console.log('  Security: security@logistra.io / Password123!');
    await mongoose.connection.close();
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
};

seedDatabase();
