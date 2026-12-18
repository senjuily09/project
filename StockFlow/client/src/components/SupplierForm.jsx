import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Save } from 'lucide-react';
import { getErrorMessage } from '../services/api';

const SupplierForm = ({ initialData = null, onSubmit, submitting = false, submitLabel = 'Save Supplier' }) => {
  const [form, setForm] = useState({
    supplierName: initialData?.supplierName || '',
    companyName: initialData?.companyName || '',
    email: initialData?.email || '',
    phone: initialData?.phone || '',
    address: initialData?.address || '',
    contactPerson: initialData?.contactPerson || '',
    notes: initialData?.notes || '',
  });
  const [formError, setFormError] = useState('');

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!form.supplierName.trim()) return setFormError('Supplier name is required.');
    if (!form.companyName.trim()) return setFormError('Company name is required.');
    if (!form.email.trim()) return setFormError('Email is required.');
    if (!form.phone.trim()) return setFormError('Phone number is required.');

    try {
      await onSubmit({
        supplierName: form.supplierName.trim(),
        companyName: form.companyName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        contactPerson: form.contactPerson.trim(),
        notes: form.notes.trim(),
      });
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save supplier.'));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="card p-6 space-y-6">
      {formError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="companyName" className="label-text">
            Company Name *
          </label>
          <input
            id="companyName"
            type="text"
            required
            value={form.companyName}
            onChange={(e) => handleChange('companyName', e.target.value)}
            placeholder="e.g., Apex Industrial Supply Co."
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="supplierName" className="label-text">
            Supplier Name *
          </label>
          <input
            id="supplierName"
            type="text"
            required
            value={form.supplierName}
            onChange={(e) => handleChange('supplierName', e.target.value)}
            placeholder="e.g., Marcus Vance"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="email" className="label-text">
            Email Address *
          </label>
          <input
            id="email"
            type="email"
            required
            value={form.email}
            onChange={(e) => handleChange('email', e.target.value)}
            placeholder="orders@supplier.com"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="phone" className="label-text">
            Phone Number *
          </label>
          <input
            id="phone"
            type="text"
            required
            value={form.phone}
            onChange={(e) => handleChange('phone', e.target.value)}
            placeholder="+1 (555) 234-8910"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="contactPerson" className="label-text">
            Primary Contact Person
          </label>
          <input
            id="contactPerson"
            type="text"
            value={form.contactPerson}
            onChange={(e) => handleChange('contactPerson', e.target.value)}
            placeholder="Account representative name"
            className="input-field"
          />
        </div>

        <div>
          <label htmlFor="address" className="label-text">
            Warehouse / Office Address
          </label>
          <input
            id="address"
            type="text"
            value={form.address}
            onChange={(e) => handleChange('address', e.target.value)}
            placeholder="Street, City, State, ZIP"
            className="input-field"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="notes" className="label-text">
            Notes
          </label>
          <textarea
            id="notes"
            rows={3}
            value={form.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            placeholder="Payment terms, SLA, delivery schedule, or special instructions..."
            className="input-field"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
        <Link to="/suppliers" className="btn-secondary">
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

export default SupplierForm;
