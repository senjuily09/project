import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Eye, Pencil, Trash2, Truck, Mail, Phone } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useDebounce } from '../hooks/useDebounce';
import PageHeader from '../components/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import Pagination from '../components/Pagination';
import ConfirmModal from '../components/ConfirmModal';

const Suppliers = () => {
  const { isAdmin, canManage } = useAuth();
  const toast = useToast();

  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const debouncedSearch = useDebounce(search, 300);

  const fetchSuppliers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      const { data } = await api.get('/suppliers', { params });
      setSuppliers(data.data || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 10, pages: 1 });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch suppliers.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/suppliers/${deleteTarget._id}`);
      toast.success(`Supplier "${deleteTarget.companyName}" deleted.`);
      setDeleteTarget(null);
      fetchSuppliers();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete supplier.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Management"
        subtitle="Maintain vendor contact records, company profiles, and product links"
        actions={
          canManage && (
            <Link to="/suppliers/add" className="btn-primary">
              <Plus className="h-4 w-4" />
              Add Supplier
            </Link>
          )
        }
      />

      <div className="card p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by company, supplier name, email, or phone..."
            className="input-field pl-9"
          />
        </div>
      </div>

      <ErrorBanner message={error} onRetry={fetchSuppliers} />

      <div className="card overflow-hidden">
        {loading ? (
          <LoadingSpinner label="Loading suppliers..." />
        ) : suppliers.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No suppliers found"
            description="Register your warehouse suppliers to track incoming inventory sources."
            action={
              canManage && (
                <Link to="/suppliers/add" className="btn-primary">
                  <Plus className="h-4 w-4" />
                  Add Supplier
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Company / Supplier</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3">Address</th>
                    <th className="px-4 py-3">Products</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {suppliers.map((sup) => (
                    <tr key={sup._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/suppliers/${sup._id}`}
                          className="font-medium text-slate-900 hover:text-blue-600"
                        >
                          {sup.companyName}
                        </Link>
                        <div className="text-xs text-slate-500">
                          {sup.supplierName}
                          {sup.contactPerson && sup.contactPerson !== sup.supplierName
                            ? ` · Contact: ${sup.contactPerson}`
                            : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 text-slate-700">
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          <span>{sup.email}</span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          <span>{sup.phone}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {sup.address || <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {sup.productCount || 0}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/suppliers/${sup._id}`}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                            title="View Supplier"
                          >
                            <Eye className="h-4 w-4" />
                          </Link>
                          {canManage && (
                            <>
                              <Link
                                to={`/suppliers/edit/${sup._id}`}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600"
                                title="Edit Supplier"
                              >
                                <Pencil className="h-4 w-4" />
                              </Link>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(sup)}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                  title="Delete Supplier"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={pagination.page}
              pages={pagination.pages}
              total={pagination.total}
              limit={pagination.limit}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Supplier"
        message={`Delete supplier "${deleteTarget?.companyName}"? Deletion is blocked if products are still linked to this supplier.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default Suppliers;
