import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Boxes,
  Tags,
  Truck,
  AlertTriangle,
  XCircle,
  DollarSign,
  ArrowRight,
  RefreshCw,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatCurrency, formatNumber } from '../utils/formatters';
import { exportToCsv } from '../utils/csvExport';
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import { StockStatusBadge } from '../components/StatusBadge';

const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#6366f1', '#ec4899', '#14b8a6'];

const Dashboard = () => {
  const { canManage } = useAuth();
  const toast = useToast();
  const [stats, setStats] = useState(null);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, lowStockRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/low-stock?limit=8'),
      ]);
      setStats(statsRes.data.data);
      setLowStockItems(lowStockRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleExportInventoryCsv = async () => {
    setExporting(true);
    try {
      const { data } = await api.get('/products?all=true&sortBy=name&sortOrder=asc');
      const items = data.data || [];
      if (items.length === 0) {
        toast.warning('No inventory products to export.');
        return;
      }

      exportToCsv(
        `stockflow-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          { label: 'Product Name', key: 'name' },
          { label: 'SKU', key: 'sku' },
          { label: 'Category', value: (r) => r.categoryId?.name || '' },
          { label: 'Supplier', value: (r) => r.supplierId?.companyName || '' },
          { label: 'Quantity', key: 'quantity' },
          { label: 'Unit', key: 'unit' },
          { label: 'Min Stock Level', key: 'minStockLevel' },
          { label: 'Purchase Price', key: 'purchasePrice' },
          { label: 'Selling Price', key: 'sellingPrice' },
          { label: 'Purchase Value', value: (r) => (r.quantity * r.purchasePrice).toFixed(2) },
          { label: 'Location', key: 'location' },
        ],
        items
      );
      toast.success('Inventory CSV downloaded.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export inventory CSV.'));
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading warehouse dashboard..." />;
  }

  const kpis = stats?.kpis || {
    totalProducts: 0,
    totalStockUnits: 0,
    totalCategories: 0,
    totalSuppliers: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
    totalInventoryValue: 0,
  };

  const movementData = (stats?.stockMovementChart || []).map((d) => ({
    ...d,
    label: d.date.slice(5),
  }));

  const categoryData = stats?.categoryDistribution || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse Overview"
        titleClassName="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
        actions={
          <>
            <button type="button" onClick={fetchDashboard} className="btn-secondary">
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
            {canManage && (
              <button
                type="button"
                onClick={handleExportInventoryCsv}
                disabled={exporting}
                className="btn-primary"
              >
                <Download className="h-4 w-4" />
                {exporting ? 'Exporting...' : 'Export Inventory CSV'}
              </button>
            )}
          </>
        }
      />

      <ErrorBanner message={error} onRetry={fetchDashboard} />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Products"
          value={formatNumber(kpis.totalProducts)}
          icon={Package}
          color="blue"
        />
        <StatCard
          title="Total Stock Units"
          value={formatNumber(kpis.totalStockUnits)}
          icon={Boxes}
          color="indigo"
        />
        <StatCard
          title="Total Inventory Value"
          value={formatCurrency(kpis.totalInventoryValue)}
          icon={DollarSign}
          color="emerald"
        />
        <StatCard
          title="Low Stock Alerts"
          value={formatNumber(kpis.lowStockProducts)}
          icon={AlertTriangle}
          color="amber"
        />
      </div>

      {/* Secondary KPI Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Categories"
          value={formatNumber(kpis.totalCategories)}
          icon={Tags}
          color="slate"
        />
        <StatCard
          title="Suppliers"
          value={formatNumber(kpis.totalSuppliers)}
          icon={Truck}
          color="slate"
        />
        <StatCard
          title="Out of Stock Products"
          value={formatNumber(kpis.outOfStockProducts)}
          icon={XCircle}
          color="red"
        />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">
              Stock In vs Stock Out (Last 14 Days)
            </h2>
          </div>
          {movementData.every((d) => d.stockIn === 0 && d.stockOut === 0) ? (
            <EmptyState
              title="No stock movement in the last 14 days"
              description="Stock movement activity will appear here once recorded."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={movementData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="stockIn" name="Stock In" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="stockOut" name="Stock Out" fill="#f97316" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-900">Category Distribution</h2>
          </div>
          {categoryData.length === 0 ? (
            <EmptyState
              title="No category data yet"
              description="Add products assigned to categories to see inventory distribution."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="totalUnits"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell key={entry._id || idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [`${formatNumber(value)} units`, 'Stock']}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Low-Stock Alerts */}
      <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-bold text-slate-900">Low-Stock & Shortage Alerts</h2>
            <Link
              to="/inventory?stockStatus=low_stock"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View Inventory
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {lowStockItems.length === 0 ? (
            <EmptyState
              title="All stock levels healthy"
              description="No products are currently below their minimum stock threshold."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockItems.map((item) => (
                <div
                  key={item._id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      SKU: {item.sku} · Min: {item.minStockLevel} {item.unit}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-semibold text-slate-900">
                      {item.quantity} {item.unit}
                    </span>
                    <StockStatusBadge quantity={item.quantity} minStockLevel={item.minStockLevel} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
  );
};

export default Dashboard;
