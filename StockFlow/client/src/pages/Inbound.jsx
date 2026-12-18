import { useCallback, useEffect, useState } from 'react';
import {
  Truck,
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  RefreshCw,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDateTime, formatNumber } from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';

const Inbound = () => {
  const { isAdmin, isManager, isSecurity } = useAuth();
  const toast = useToast();

  const canLogVehicle = isSecurity || isAdmin;
  const canPerformStockIn = isManager || isAdmin;

  const [shipments, setShipments] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Security Step 1 form: Vehicle arrival details
  const [vehicleForm, setVehicleForm] = useState({
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    gateNumber: '',
    referenceNumber: '',
    securityNotes: '',
  });
  const [submittingVehicle, setSubmittingVehicle] = useState(false);

  // Manager Step 2 modal: Stock In
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [stockInForm, setStockInForm] = useState({
    productId: '',
    quantity: '',
    supplierId: '',
    purchasePrice: '',
    referenceNumber: '',
    notes: '',
  });
  const [submittingStockIn, setSubmittingStockIn] = useState(false);

  const fetchShipments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/shipments?direction=inbound');
      setShipments(data.data || []);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, 'Failed to load inbound shipments.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const fetchCatalog = useCallback(async () => {
    if (!canPerformStockIn) return;
    try {
      const [prodRes, supRes] = await Promise.all([
        api.get('/products?all=true&sortBy=name&sortOrder=asc'),
        api.get('/suppliers?all=true'),
      ]);
      setProducts(prodRes.data.data || []);
      setSuppliers(supRes.data.data || []);
    } catch {
      // Handled when modal opens
    }
  }, [canPerformStockIn]);

  useEffect(() => {
    fetchShipments();
    fetchCatalog();
    // Auto-sync every 8s so PWA/mobile actions reflect automatically on web
    const interval = setInterval(() => fetchShipments(true), 8000);
    return () => clearInterval(interval);
  }, [fetchShipments, fetchCatalog]);

  const handleLogVehicle = async (e) => {
    e.preventDefault();
    if (!vehicleForm.vehicleNumber.trim() || !vehicleForm.driverName.trim()) {
      toast.error('Vehicle number and driver name are required.');
      return;
    }

    setSubmittingVehicle(true);
    try {
      const { data } = await api.post('/shipments/inbound/vehicle', vehicleForm);
      toast.success(data.message);
      setVehicleForm({
        vehicleNumber: '',
        driverName: '',
        driverPhone: '',
        gateNumber: '',
        referenceNumber: '',
        securityNotes: '',
      });
      fetchShipments(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to log inbound vehicle.'));
    } finally {
      setSubmittingVehicle(false);
    }
  };

  const openStockInModal = (shipment) => {
    setSelectedShipment(shipment);
    setStockInForm({
      productId: '',
      quantity: '',
      supplierId: '',
      purchasePrice: '',
      referenceNumber: shipment.referenceNumber || '',
      notes: '',
    });
  };

  const handleProductSelect = (productId) => {
    const prod = products.find((p) => p._id === productId);
    setStockInForm((prev) => ({
      ...prev,
      productId,
      supplierId: prod?.supplierId?._id || prev.supplierId || '',
      purchasePrice: prod ? String(prod.purchasePrice ?? '') : '',
    }));
  };

  const handleCompleteStockIn = async (e) => {
    e.preventDefault();
    if (!selectedShipment) return;
    if (!stockInForm.productId) {
      toast.error('Please select a product.');
      return;
    }
    if (!Number.isInteger(Number(stockInForm.quantity)) || Number(stockInForm.quantity) <= 0) {
      toast.error('Incoming quantity must be a positive whole number.');
      return;
    }

    setSubmittingStockIn(true);
    try {
      const { data } = await api.post(
        `/shipments/inbound/${selectedShipment._id}/stock-in`,
        {
          productId: stockInForm.productId,
          quantity: Number(stockInForm.quantity),
          supplierId: stockInForm.supplierId || undefined,
          purchasePrice: stockInForm.purchasePrice !== '' ? Number(stockInForm.purchasePrice) : undefined,
          referenceNumber: stockInForm.referenceNumber.trim(),
          notes: stockInForm.notes.trim(),
        }
      );
      toast.success(data.message);
      setSelectedShipment(null);
      fetchShipments(true);
      fetchCatalog();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to complete Stock In.'));
    } finally {
      setSubmittingStockIn(false);
    }
  };

  const pendingCount = shipments.filter((s) => s.status === 'awaiting_stock_in').length;
  const completedCount = shipments.filter((s) => s.status === 'completed').length;
  const visibleShipments = shipments.filter((s) =>
    statusFilter === 'all' ? true : s.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inbound (Stock In)"
        titleClassName="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
        subtitle={
          isSecurity
            ? 'Step 1: Enter arriving vehicle details at the gate'
            : isManager
              ? 'Step 2: Complete Stock In for arriving vehicles logged by Security'
              : 'Manage arriving vehicles (Security) and Stock In (Manager)'
        }
        actions={
          <button type="button" onClick={() => fetchShipments(false)} className="btn-secondary">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => fetchShipments(false)} />

      {/* Status Summary Pills */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Awaiting Manager Stock In
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{pendingCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Clock className="h-5 w-5" />
          </div>
        </div>
        <div className="card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Completed Inbound
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{completedCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Step 1: Security Vehicle Arrival Form (Shown ONLY to Security & Admin) */}
      {canLogVehicle && (
        <form onSubmit={handleLogVehicle} className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Truck className="h-5 w-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              Log Arriving Vehicle (Gate Entry)
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="inVehicleNumber" className="label-text">
                Vehicle Number *
              </label>
              <input
                id="inVehicleNumber"
                type="text"
                required
                value={vehicleForm.vehicleNumber}
                onChange={(e) =>
                  setVehicleForm((prev) => ({
                    ...prev,
                    vehicleNumber: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="e.g., KA-01-AB-1234"
                className="input-field uppercase"
              />
            </div>

            <div>
              <label htmlFor="inDriverName" className="label-text">
                Driver Name *
              </label>
              <input
                id="inDriverName"
                type="text"
                required
                value={vehicleForm.driverName}
                onChange={(e) =>
                  setVehicleForm((prev) => ({ ...prev, driverName: e.target.value }))
                }
                placeholder="Driver full name"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="inDriverPhone" className="label-text">
                Driver Phone
              </label>
              <input
                id="inDriverPhone"
                type="text"
                value={vehicleForm.driverPhone}
                onChange={(e) =>
                  setVehicleForm((prev) => ({ ...prev, driverPhone: e.target.value }))
                }
                placeholder="Contact number"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="inGateNumber" className="label-text">
                Gate / Dock Number
              </label>
              <input
                id="inGateNumber"
                type="text"
                value={vehicleForm.gateNumber}
                onChange={(e) =>
                  setVehicleForm((prev) => ({ ...prev, gateNumber: e.target.value }))
                }
                placeholder="e.g., Gate 1 / Dock A"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="inReference" className="label-text">
                PO / Delivery Challan #
              </label>
              <input
                id="inReference"
                type="text"
                value={vehicleForm.referenceNumber}
                onChange={(e) =>
                  setVehicleForm((prev) => ({ ...prev, referenceNumber: e.target.value }))
                }
                placeholder="Optional reference"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="inNotes" className="label-text">
                Security Notes
              </label>
              <input
                id="inNotes"
                type="text"
                value={vehicleForm.securityNotes}
                onChange={(e) =>
                  setVehicleForm((prev) => ({ ...prev, securityNotes: e.target.value }))
                }
                placeholder="Seal status / remarks"
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={submittingVehicle} className="btn-primary w-full sm:w-auto">
              <Truck className="h-4 w-4" />
              {submittingVehicle ? 'Logging Vehicle...' : 'Submit Arriving Vehicle'}
            </button>
          </div>
        </form>
      )}

      {/* Inbound Queue */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Inbound Vehicles Queue</h2>
          <div className="flex items-center gap-2">
            {['all', 'awaiting_stock_in', 'completed'].map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {key === 'all'
                  ? 'All'
                  : key === 'awaiting_stock_in'
                    ? 'Pending Stock In'
                    : 'Completed'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading inbound queue..." />
        ) : visibleShipments.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No inbound vehicles found"
            description={
              isManager
                ? 'Vehicles entered by Security at the gate will appear here automatically.'
                : 'Use the form above when an inbound vehicle reaches the warehouse.'
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleShipments.map((s) => {
              const isPending = s.status === 'awaiting_stock_in';
              return (
                <div
                  key={s._id}
                  className="flex flex-col justify-between gap-4 p-5 hover:bg-slate-50/70 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {s.vehicleNumber || '—'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isPending
                            ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20'
                            : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                        }`}
                      >
                        {isPending ? 'Awaiting Stock In' : 'Completed'}
                      </span>
                    </div>

                    <p className="text-sm text-slate-600">
                      Driver: <span className="font-medium text-slate-800">{s.driverName}</span>
                      {s.driverPhone ? ` (${s.driverPhone})` : ''}
                      {s.gateNumber ? ` · ${s.gateNumber}` : ''}
                    </p>

                    <p className="text-xs text-slate-500">
                      Logged by {s.securityUser?.name || 'Security'} ·{' '}
                      {formatDateTime(s.securityVerifiedAt || s.createdAt)}
                      {s.referenceNumber ? ` · Ref: ${s.referenceNumber}` : ''}
                    </p>

                    {!isPending && s.productName && (
                      <p className="text-xs font-medium text-emerald-700">
                        Stock In: +{formatNumber(s.quantity)} of {s.productName} ({s.productSku}) by{' '}
                        {s.managerUser?.name || 'Manager'} · {formatDateTime(s.completedAt)}
                      </p>
                    )}

                    {s.securityNotes && (
                      <p className="text-xs text-slate-500">Notes: {s.securityNotes}</p>
                    )}
                  </div>

                  {isPending && canPerformStockIn && (
                    <button
                      type="button"
                      onClick={() => openStockInModal(s)}
                      className="btn-primary shrink-0"
                    >
                      <ArrowDownToLine className="h-4 w-4" />
                      Perform Stock In
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2 Modal: Manager Stock In */}
      {selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Complete Stock In — {selectedShipment.vehicleNumber}
                </h2>
                <p className="text-xs text-slate-500">
                  Driver: {selectedShipment.driverName}
                  {selectedShipment.gateNumber ? ` · ${selectedShipment.gateNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShipment(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCompleteStockIn} className="space-y-4">
              <div>
                <label htmlFor="siProduct" className="label-text">
                  Product *
                </label>
                <select
                  id="siProduct"
                  required
                  value={stockInForm.productId}
                  onChange={(e) => handleProductSelect(e.target.value)}
                  className="input-field"
                >
                  <option value="">Select product...</option>
                  {products.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.sku}) — Current: {p.quantity} {p.unit}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="siQty" className="label-text">
                    Incoming Quantity *
                  </label>
                  <input
                    id="siQty"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={stockInForm.quantity}
                    onChange={(e) =>
                      setStockInForm((prev) => ({ ...prev, quantity: e.target.value }))
                    }
                    placeholder="e.g., 50"
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="siPrice" className="label-text">
                    Purchase Unit Price ($)
                  </label>
                  <input
                    id="siPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={stockInForm.purchasePrice}
                    onChange={(e) =>
                      setStockInForm((prev) => ({ ...prev, purchasePrice: e.target.value }))
                    }
                    className="input-field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="siSupplier" className="label-text">
                    Supplier
                  </label>
                  <select
                    id="siSupplier"
                    value={stockInForm.supplierId}
                    onChange={(e) =>
                      setStockInForm((prev) => ({ ...prev, supplierId: e.target.value }))
                    }
                    className="input-field"
                  >
                    <option value="">Default supplier</option>
                    {suppliers.map((sup) => (
                      <option key={sup._id} value={sup._id}>
                        {sup.companyName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="siRef" className="label-text">
                    Reference / PO #
                  </label>
                  <input
                    id="siRef"
                    type="text"
                    value={stockInForm.referenceNumber}
                    onChange={(e) =>
                      setStockInForm((prev) => ({ ...prev, referenceNumber: e.target.value }))
                    }
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="siNotes" className="label-text">
                  Manager Notes
                </label>
                <textarea
                  id="siNotes"
                  rows={2}
                  value={stockInForm.notes}
                  onChange={(e) =>
                    setStockInForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Inspection / unloading remarks"
                  className="input-field"
                />
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedShipment(null)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submittingStockIn} className="btn-primary">
                  <ArrowDownToLine className="h-4 w-4" />
                  {submittingStockIn ? 'Processing...' : 'Confirm Stock In'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inbound;
