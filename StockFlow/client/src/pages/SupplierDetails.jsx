import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Mail, Phone, MapPin, User } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { formatCurrency, formatDateTime, formatNumber } from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import { StockStatusBadge } from '../components/StatusBadge';

const SupplierDetails = () => {
  const { id } = useParams();
  const { canManage } = useAuth();

  const [supplier, setSupplier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchSupplier = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/suppliers/${id}`);
      setSupplier(data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load supplier details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchSupplier();
  }, [fetchSupplier]);

  if (loading) return <LoadingSpinner label="Loading supplier details..." />;
  if (error) return <ErrorBanner message={error} onRetry={fetchSupplier} />;
  if (!supplier) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={supplier.companyName}
        subtitle={`Supplier: ${supplier.supplierName}`}
        actions={
          <>
            <Link to="/suppliers" className="btn-secondary">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Link>
            {canManage && (
              <Link to={`/suppliers/edit/${supplier._id}`} className="btn-primary">
                <Pencil className="h-4 w-4" />
                Edit Supplier
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-6 space-y-4">
          <h2 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
            Contact Information
          </h2>
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500">Contact Person</p>
                <p className="font-medium text-slate-900">
                  {supplier.contactPerson || supplier.supplierName}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="font-medium text-slate-900">{supplier.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500">Phone</p>
                <p className="font-medium text-slate-900">{supplier.phone}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <p className="text-xs text-slate-500">Address</p>
                <p className="font-medium text-slate-900">{supplier.address || '—'}</p>
              </div>
            </div>
          </div>

          {supplier.notes && (
            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-medium text-slate-500">Notes</p>
              <p className="mt-1 text-sm text-slate-700">{supplier.notes}</p>
            </div>
          )}

          <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">
            Added {formatDateTime(supplier.createdAt)}
          </p>
        </div>

        <div className="card overflow-hidden lg:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Supplied Products ({supplier.products?.length || 0})
            </h2>
          </div>

          {!supplier.products || supplier.products.length === 0 ? (
            <EmptyState
              title="No products linked"
              description="No products are currently assigned to this supplier."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Purchase Price</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {supplier.products.map((prod) => (
                    <tr key={prod._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{prod.name}</div>
                        <div className="text-xs text-slate-500">SKU: {prod.sku}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{prod.categoryId?.name || '—'}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {formatNumber(prod.quantity)} {prod.unit}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {formatCurrency(prod.purchasePrice)}
                      </td>
                      <td className="px-4 py-3">
                        <StockStatusBadge
                          quantity={prod.quantity}
                          minStockLevel={prod.minStockLevel}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SupplierDetails;
