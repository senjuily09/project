const path = require('path');
const XLSX = require('xlsx');

const SPREADSHEET_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv']);

const getField = (row, aliases) => {
  const keys = Object.keys(row || {});
  for (const alias of aliases) {
    const matched = keys.find(
      (k) => k.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === alias
    );
    if (matched !== undefined && row[matched] !== undefined && row[matched] !== null) {
      return row[matched];
    }
  }
  return '';
};

/**
 * Parse an uploaded Excel/CSV file into normalized shipment line items.
 * Returns [] for non-spreadsheet files (e.g., PDF or image invoices).
 */
const parseLineItemsFile = (filePath) => {
  if (!filePath) return [];
  const ext = path.extname(filePath).toLowerCase();
  if (!SPREADSHEET_EXTENSIONS.has(ext)) {
    return [];
  }

  const workbook = XLSX.readFile(filePath);
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];

  const worksheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

  return rawRows
    .map((row) => {
      const sku = String(getField(row, ['sku', 'productsku', 'itemcode', 'code'])).trim().toUpperCase();
      const productName = String(
        getField(row, ['productname', 'product', 'itemname', 'item', 'name', 'description'])
      ).trim();
      const qtyRaw = getField(row, ['quantity', 'qty', 'count', 'units', 'orderqty', 'pickqty']);
      const priceRaw = getField(row, ['unitprice', 'price', 'purchaseprice', 'cost', 'rate']);
      const reason = String(getField(row, ['reason', 'purpose', 'notes'])).trim();
      const referenceNumber = String(
        getField(row, ['referencenumber', 'reference', 'ref', 'po', 'ponumber', 'orderno', 'ordernumber', 'invoice'])
      ).trim();
      const locationCode = String(
        getField(row, ['location', 'locationcode', 'bin', 'suggestedlocation'])
      ).trim().toUpperCase();

      const quantity = Number(qtyRaw);
      const unitPrice = priceRaw !== '' ? Number(priceRaw) : null;

      if (!sku && !productName) return null;

      return {
        sku,
        productName,
        quantity: Number.isFinite(quantity) && quantity > 0 ? Math.round(quantity) : 0,
        unitPrice: Number.isFinite(unitPrice) && unitPrice >= 0 ? unitPrice : null,
        reason,
        referenceNumber,
        locationCode,
      };
    })
    .filter(Boolean);
};

module.exports = { parseLineItemsFile, SPREADSHEET_EXTENSIONS };
