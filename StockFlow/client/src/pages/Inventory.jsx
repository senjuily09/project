import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ArrowUpDown,
  Package,
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useDebounce } from '../hooks/useDebounce';
import { formatCurrency, formatNumber } from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import Pagination from '../components/Pagination';
import ConfirmModal from '../components/ConfirmModal';
import { StockStatusBadge } from '../components/StatusBadge';

const Inventory = () => {
  const { isAdmin, canManage } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [supplierId, setSupplierId] = useState(searchParams.get('supplierId') || '');
  const [stockStatus, setStockStatus] = useState(searchParams.get('stockStatus') || '');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const debouncedSearch = useDebounce(search, 300);

  useEffect(() => {
    const loadFilters = async () => {
      try {
        const [catRes, supRes] = await Promise.all([
          api.get('/categories'),
          api.get('/suppliers?all=true'),
        ]);
        setCategories(catRes.data.data || []);
        setSuppliers(supRes.data.data || []);
      } catch {
        // Non-blocking filter metadata failure
      }
    };
    loadFilters();
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit: 10,
        sortBy,
        sortOrder,
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (categoryId) params.categoryId = categoryId;
      if (supplierId) params.supplierId = supplierId;
      if (stockStatus) params.stockStatus = stockStatus;

      const { data } = await api.get('/products', { params });
      setProducts(data.data || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 10, pages: 1 });
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to fetch inventory products.'));
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortOrder, debouncedSearch, categoryId, supplierId, stockStatus]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleFilterChange = (setter, value) => {
    setter(value);
    setPage(1);
    if (searchParams.toString()) {
      setSearchParams({});
    }
  };

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/products/${deleteTarget._id}`);
      toast.success(`Deleted "${deleteTarget.name}"`);
      setDeleteTarget(null);
      fetchProducts();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete product.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-6rem)] flex-col gap-4 overflow-hidden sm:h-[calc(100vh-7rem)] lg:h-[calc(100vh-8rem)]">
      <div className="shrink-0">
        <PageHeader
          title="Inventory Management"
          subtitle="Browse, filter, and manage warehouse stock items and pricing"
          actions={
            canManage && (
              <Link to="/inventory/add" className="btn-primary">
                <Plus className="h-4 w-4" />
                Add Product
              </Link>
            )
          }
        />

        {/* Static Search and Filter Bar */}
        <div className="card p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleFilterChange(setSearch, e.target.value)}
                placeholder="Search by name, SKU, or location..."
                className="input-field pl-9"
              />
            </div>

            <select
              value={categoryId}
              onChange={(e) => handleFilterChange(setCategoryId, e.target.value)}
              className="input-field"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat._id} value={cat._id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={supplierId}
              onChange={(e) => handleFilterChange(setSupplierId, e.target.value)}
              className="input-field"
            >
              <option value="">All Suppliers</option>
              {suppliers.map((sup) => (
                <option key={sup._id} value={sup._id}>
                  {sup.companyName}
                </option>
              ))}
            </select>

            <select
              value={stockStatus}
              onChange={(e) => handleFilterChange(setStockStatus, e.target.value)}
              className="input-field"
            >
              <option value="">All Stock Status</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="shrink-0">
          <ErrorBanner message={error} onRetry={fetchProducts} />
        </div>
      )}

      {/* Scrollable Items Table inside Static Page */}
      <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <LoadingSpinner label="Loading inventory..." />
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              icon={Package}
              title="No products found"
              description="No inventory items match your current filters."
              action={
                canManage && (
                  <Link to="/inventory/add" className="btn-primary">
                    <Plus className="h-4 w-4" />
                    Add First Product
                  </Link>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 shadow-[0_1px_0_0_#e2e8f0]">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('name')}
                        className="inline-flex items-center gap-1 hover:text-slate-800"
                      >
                        Product <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('quantity')}
                        className="inline-flex items-center gap-1 hover:text-slate-800"
                      >
                        Quantity <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('purchasePrice')}
                        className="inline-flex items-center gap-1 hover:text-slate-800"
                      >
                        Purchase / Sell <ArrowUpDown className="h-3.5 w-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Status</th>
                    {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {products.map((product) => (
                    <tr key={product._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900">{product.name}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          SKU: {product.sku}
                          {product.location ? ` · ${product.location}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {product.categoryId?.name || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">
                        {product.supplierId?.companyName || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-slate-900">
                          {formatNumber(product.quantity)}
                        </span>{' '}
                        <span className="text-xs text-slate-500">{product.unit}</span>
                        <div className="text-xs text-slate-400">Min: {product.minStockLevel}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900">
                          {formatCurrency(product.purchasePrice)}
                        </div>
                        <div className="text-xs text-slate-500">
                          Sell: {formatCurrency(product.sellingPrice)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <StockStatusBadge
                          quantity={product.quantity}
                          minStockLevel={product.minStockLevel}
                        />
                      </td>
                      {canManage && (
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              to={`/inventory/edit/${product._id}`}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600"
                              title="Edit Product"
                            >
                              <Pencil className="h-4 w-4" />
                            </Link>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(product)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                                title="Delete Product"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="shrink-0">
              <Pagination
                page={pagination.page}
                pages={pagination.pages}
                total={pagination.total}
                limit={pagination.limit}
                onPageChange={setPage}
              />
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name}" (${deleteTarget?.sku})?`}
        confirmLabel="Delete Product"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default Inventory;
