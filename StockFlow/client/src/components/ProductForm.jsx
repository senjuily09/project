import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Save } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import LoadingSpinner from './LoadingSpinner';

const UNITS = ['pcs', 'box', 'pack', 'kg', 'liter', 'unit', 'roll', 'pair', 'pallet'];

const ProductForm = ({ initialData = null, onSubmit, submitting = false, submitLabel = 'Save Product' }) => {
  const [form, setForm] = useState({
    name: initialData?.name || '',
    sku: initialData?.sku || '',
    description: initialData?.description || '',
    categoryId: initialData?.categoryId?._id || initialData?.categoryId || '',
    supplierId: initialData?.supplierId?._id || initialData?.supplierId || '',
    unit: initialData?.unit || 'pcs',
    quantity: initialData?.quantity ?? 0,
    minStockLevel: initialData?.minStockLevel ?? 10,
    purchasePrice: initialData?.purchasePrice ?? '',
    sellingPrice: initialData?.sellingPrice ?? '',
    location: initialData?.location || '',
  });

  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [metaError, setMetaError] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const loadMetadata = async () => {
      setLoadingMeta(true);
      try {
        const [catRes, supRes] = await Promise.all([
          api.get('/categories'),
          api.get('/suppliers?all=true'),
        ]);
        setCategories(catRes.data.data || []);
        setSuppliers(supRes.data.data || []);
      } catch (err) {
        setMetaError(getErrorMessage(err, 'Failed to load categories and suppliers.'));
      } finally {
        setLoadingMeta(false);
      }
    };
    loadMetadata();
  }, []);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.name.trim()) return setFormError('Product name is required.');
    if (!form.sku.trim()) return setFormError('SKU is required.');
    if (!form.categoryId) return setFormError('Please select a category.');
    if (!form.supplierId) return setFormError('Please select a supplier.');
    if (Number(form.quantity) < 0) return setFormError('Quantity cannot be negative.');
    if (Number(form.minStockLevel) < 0) return setFormError('Minimum stock level cannot be negative.');
    if (Number(form.purchasePrice) < 0 || form.purchasePrice === '') {
      return setFormError('Purchase price must be 0 or greater.');
    }
    if (Number(form.sellingPrice) < 0 || form.sellingPrice === '') {
      return setFormError('Selling price must be 0 or greater.');
    }

    try {
      await onSubmit({
        ...form,
        name: form.name.trim(),
        sku: form.sku.trim().toUpperCase(),
        quantity: Number(form.quantity),
        minStockLevel: Number(form.minStockLevel),
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
      });
    } catch (err) {
      setFormError(getErrorMessage(err, 'Unable to save product.'));
    }
  };

  if (loadingMeta) {
    return <LoadingSpinner label="Loading form options..." />;
  }

  return (
    <form onSubmit={handleSubmit} className="card p-6 space-y-6">
      {(metaError || formError) && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {formError || metaError}
        </div>
      )}

      {(categories.length === 0 || suppliers.length === 0) && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {categories.length === 0 && (
            <span>
              No categories exist yet.{' '}
              <Link to="/categories" className="font-semibold underline">
                Create a category
              </Link>{' '}
              first.{' '}
            </span>
          )}
          {suppliers.length === 0 && (
            <span>
              No suppliers exist yet.{' '}
              <Link to="/suppliers/add" className="font-semibold underline">
                Add a supplier
              </Link>{' '}
              first.
            </span>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="label-text">
            Product Name *
          </label>
          <input
            id="name"
            type="text"
            required
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
            placeholder="e.g., Wireless 2D Barcode Scanner"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="sku" className="label-text">
            SKU (Stock Keeping Unit) *
          </label>
          <input
            id="sku"
            type="text"
            required
            value={form.sku}
            onChange={(e) => handleChange('sku', e.target.value.toUpperCase())}
            placeholder="e.g., ELEC-SCN-001"
            className="input-field uppercase"
          />
        </div>

        <div>
          <label htmlFor="categoryId" className="label-text">
            Category *
          </label>
          <select
            id="categoryId"
            required
            value={form.categoryId}
            onChange={(e) => handleChange('categoryId', e.target.value)}
            className="input-field"
          >
            <option value="">Select category...</option>
            {categories.map((cat) => (
              <option key={cat._id} value={cat._id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="supplierId" className="label-text">
            Supplier *
          </label>
          <select
            id="supplierId"
            required
            value={form.supplierId}
            onChange={(e) => handleChange('supplierId', e.target.value)}
            className="input-field"
          >
            <option value="">Select supplier...</option>
            {suppliers.map((sup) => (
              <option key={sup._id} value={sup._id}>
                {sup.companyName} ({sup.supplierName})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="unit" className="label-text">
            Unit of Measurement *
          </label>
          <select
            id="unit"
            value={form.unit}
            onChange={(e) => handleChange('unit', e.target.value)}
            className="input-field"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="location" className="label-text">
            Warehouse Location
          </label>
          <input
            id="location"
            type="text"
            value={form.location}
            onChange={(e) => handleChange('location', e.target.value)}
            placeholder="e.g., Aisle A - Bin 04"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="quantity" className="label-text">
            Current Quantity *
          </label>
          <input
            id="quantity"
            type="number"
            min="0"
            step="1"
            required
            value={form.quantity}
            onChange={(e) => handleChange('quantity', e.target.value)}
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="minStockLevel" className="label-text">
            Minimum Stock Level (Reorder Threshold) *
          </label>
          <input
            id="minStockLevel"
            type="number"
            min="0"
            step="1"
            required
            value={form.minStockLevel}
            onChange={(e) => handleChange('minStockLevel', e.target.value)}
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="purchasePrice" className="label-text">
            Purchase Price (USD) *
          </label>
          <input
            id="purchasePrice"
            type="number"
            min="0"
            step="0.01"
            required
            value={form.purchasePrice}
            onChange={(e) => handleChange('purchasePrice', e.target.value)}
            placeholder="0.00"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="sellingPrice" className="label-text">
            Selling Price (USD) *
          </label>
          <input
            id="sellingPrice"
            type="number"
            min="0"
            step="0.01"
            required
            value={form.sellingPrice}
            onChange={(e) => handleChange('sellingPrice', e.target.value)}
            placeholder="0.00"
            className="input-field"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="description" className="label-text">
            Description
          </label>
          <textarea
            id="description"
            rows={3}
            value={form.description}
            onChange={(e) => handleChange('description', e.target.value)}
            placeholder="Technical specifications, packaging notes, or handling instructions..."
            className="input-field"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <Link to="/inventory" className="btn-secondary">
          Cancel
        </Link>
        <button type="submit" disabled={submitting} className="btn-primary">
          <Save className="h-4 w-4" />
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
};

export default ProductForm;
