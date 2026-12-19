const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');

const samplesDir = path.resolve(__dirname, '..', '..', 'samples');
if (!fs.existsSync(samplesDir)) {
  fs.mkdirSync(samplesDir, { recursive: true });
}

// 1. Sample Supplier Invoice (Inbound — Stock In validation)
const invoiceRows = [
  {
    SKU: 'ELEC-SCN-001',
    'Product Name': 'Wireless 2D Barcode Scanner',
    Quantity: 20,
    'Unit Price': 68.5,
    'Reference Number': 'INV-SUP-2026-401',
  },
  {
    SKU: 'PKG-BOX-018',
    'Product Name': 'Heavy-Duty Corrugated Box (18x14x12)',
    Quantity: 35,
    'Unit Price': 24.0,
    'Reference Number': 'INV-SUP-2026-401',
  },
  {
    SKU: 'PPE-GLV-204',
    'Product Name': 'Cut-Resistant Nitrile Work Gloves',
    Quantity: 50,
    'Unit Price': 6.5,
    'Reference Number': 'INV-SUP-2026-401',
  },
];

const invoiceWb = XLSX.utils.book_new();
const invoiceWs = XLSX.utils.json_to_sheet(invoiceRows);
XLSX.utils.book_append_sheet(invoiceWb, invoiceWs, 'SupplierInvoice');
const invoicePath = path.join(samplesDir, 'sample_supplier_invoice.xlsx');
XLSX.writeFile(invoiceWb, invoicePath);

// 2. Sample Outbound Pick-List Excel (Outbound — Picking)
const pickListRows = [
  {
    SKU: 'ELEC-SCN-001',
    'Product Name': 'Wireless 2D Barcode Scanner',
    Quantity: 5,
    Location: 'A-01-R1-B1',
    Reason: 'Customer Order Dispatch',
    'Reference Number': 'ORD-2026-901',
  },
  {
    SKU: 'PKG-LBL-406',
    'Product Name': 'Thermal Shipping Label Rolls (4x6)',
    Quantity: 15,
    Location: 'B-02-R1-B1',
    Reason: 'Branch Replenishment',
    'Reference Number': 'ORD-2026-902',
  },
  {
    SKU: 'PPE-VST-102',
    'Product Name': 'ANSI Class 2 High-Vis Safety Vest',
    Quantity: 10,
    Location: 'C-01-R1-B1',
    Reason: 'Site Safety Dispatch',
    'Reference Number': 'ORD-2026-903',
  },
];

const pickWb = XLSX.utils.book_new();
const pickWs = XLSX.utils.json_to_sheet(pickListRows);
XLSX.utils.book_append_sheet(pickWb, pickWs, 'PickList');
const pickPath = path.join(samplesDir, 'sample_outbound_picklist.xlsx');
XLSX.writeFile(pickWb, pickPath);

console.log('Generated sample upload files:');
console.log('  1.', invoicePath);
console.log('  2.', pickPath);
