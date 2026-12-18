import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpFromLine,
  ShieldCheck,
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

const Outbound = () => {
  const { isAdmin, isManager, isSecurity } = useAuth();
  const toast = useToast();

  const canCreateStockOut = isManager || isAdmin;
  const canVerifyVehicle = isSecurity || isAdmin;

  const [shipments, setShipments] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Manager Step 1 form: Review & create Stock Out
  const [stockOutForm, setStockOutForm] = useState({
    productId: '',
    quantity: '',
    reason: 'Customer Order Dispatch',
    referenceNumber: '',
    notes: '',
  });
  const [submittingStockOut, setSubmittingStockOut] = useState(false);

  // Security Step 2 modal: Vehicle check & complete outbound
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [vehicleForm, setVehicleForm] = useState({
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    gateNumber: '',
    securityNotes: '',
  });
  const [submittingCheck, setSubmittingCheck] = useState(false);

  const fetchShipments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/shipments?direction=outbound');
      setShipments(data.data || []);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, 'Failed to load outbound shipments.'));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    if (!canCreateStockOut) return;
    try {
      const { data } = await api.get('/products?all=true&sortBy=name&sortOrder=asc');
      setProducts(data.data || []);
    } catch {
      // Non-blocking
    }
  }, [canCreateStockOut]);

  useEffect(() => {
    fetchShipments();
    fetchProducts();
    // Auto-sync every 8s so PWA/mobile actions reflect automatically on web
    const interval = setInterval(() => fetchShipments(true), 8000);
    return () => clearInterval(interval);
  }, [fetchShipments, fetchProducts]);

  const selectedProduct = useMemo(
    () => products.find((p) => p._id === stockOutForm.productId) || null,
    [products, stockOutForm.productId]
  );

  const outgoingQty = Number(stockOutForm.quantity) || 0;
  const exceedsStock = Boolean(selectedProduct && outgoingQty > selectedProduct.quantity);

  const handleCreateStockOut = async (e) => {
    e.preventDefault();
    if (!stockOutForm.productId) {
      toast.error('Please select a product.');
      return;
    }
    if (!Number.isInteger(outgoingQty) || outgoingQty <= 0) {
      toast.error('Outgoing quantity must be a positive whole number.');
      return;
    }
    if (exceedsStock) {
      toast.error(
        `Insufficient stock. Available: ${selectedProduct.quantity}, Requested: ${outgoingQty}`
      );
      return;
    }

    setSubmittingStockOut(true);
    try {
      const { data } = await api.post('/shipments/outbound/stock-out', {
        productId: stockOutForm.productId,
        quantity: outgoingQty,
        reason: stockOutForm.reason.trim(),
        referenceNumber: stockOutForm.referenceNumber.trim(),
        notes: stockOutForm.notes.trim(),
      });
      toast.success(data.message);
      setStockOutForm({
        productId: '',
        quantity: '',
        reason: 'Customer Order Dispatch',
        referenceNumber: '',
        notes: '',
      });
      fetchShipments(true);
      fetchProducts();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to process Stock Out.'));
    } finally {
      setSubmittingStockOut(false);
    }
  };

  const openSecurityModal = (shipment) => {
    setSelectedShipment(shipment);
    setVehicleForm({
      vehicleNumber: '',
      driverName: '',
      driverPhone: '',
      gateNumber: '',
      securityNotes: '',
    });
  };

  const handleCompleteOutbound = async (e) => {
    e.preventDefault();
    if (!selectedShipment) return;
    if (!vehicleForm.vehicleNumber.trim() || !vehicleForm.driverName.trim()) {
      toast.error('Vehicle number and driver name are required.');
      return;
    }

    setSubmittingCheck(true);
    try {
      const { data } = await api.post(
        `/shipments/outbound/${selectedShipment._id}/complete`,
        vehicleForm
      );
      toast.success(data.message);
      setSelectedShipment(null);
      fetchShipments(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to complete outbound verification.'));
    } finally {
      setSubmittingCheck(false);
    }
  };

  const pendingCount = shipments.filter((s) => s.status === 'awaiting_security_check').length;
  const completedCount = shipments.filter((s) => s.status === 'completed').length;
  const visibleShipments = shipments.filter((s) =>
    statusFilter === 'all' ? true : s.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outbound (Stock Out)"
        titleClassName="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
        subtitle={
          isManager
            ? 'Step 1: Review and approve Stock Out for Security vehicle check'
            : isSecurity
              ? 'Step 2: Inspect departing vehicle details and complete Outbound'
              : 'Review Stock Out (Manager) and verify outbound vehicles (Security)'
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
              Awaiting Security Check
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
              Completed Outbound
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{completedCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Step 1: Manager Stock Out Review Form (Shown ONLY to Manager & Admin) */}
      {canCreateStockOut && (
        <form onSubmit={handleCreateStockOut} className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ArrowUpFromLine className="h-5 w-5 text-orange-600" />
            <h2 className="text-base font-bold text-slate-900">
              Review & Create Stock Out
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2 lg:col-span-1">
              <label htmlFor="soProduct" className="label-text">
                Product *
              </label>
              <select
                id="soProduct"
                required
                value={stockOutForm.productId}
                onChange={(e) =>
                  setStockOutForm((prev) => ({ ...prev, productId: e.target.value }))
                }
                className="input-field"
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} ({p.sku}) — Avail: {p.quantity} {p.unit}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="soQty" className="label-text">
                Outgoing Quantity *
              </label>
              <input
                id="soQty"
                type="number"
                min="1"
                step="1"
                required
                value={stockOutForm.quantity}
                onChange={(e) =>
                  setStockOutForm((prev) => ({ ...prev, quantity: e.target.value }))
                }
                placeholder="e.g., 10"
                className={`input-field ${exceedsStock ? 'border-red-500 focus:border-red-500' : ''}`}
              />
              {exceedsStock && (
                <p className="mt-1 text-xs font-medium text-red-600">
                  Exceeds available stock ({selectedProduct.quantity}).
                </p>
              )}
            </div>

            <div>
              <label htmlFor="soReason" className="label-text">
                Reason *
              </label>
              <input
                id="soReason"
                type="text"
                required
                value={stockOutForm.reason}
                onChange={(e) =>
                  setStockOutForm((prev) => ({ ...prev, reason: e.target.value }))
                }
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="soRef" className="label-text">
                Order / Dispatch Ref #
              </label>
              <input
                id="soRef"
                type="text"
                value={stockOutForm.referenceNumber}
                onChange={(e) =>
                  setStockOutForm((prev) => ({ ...prev, referenceNumber: e.target.value }))
                }
                placeholder="e.g., ORD-5012"
                className="input-field"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="soNotes" className="label-text">
                Manager Notes
              </label>
              <input
                id="soNotes"
                type="text"
                value={stockOutForm.notes}
                onChange={(e) =>
                  setStockOutForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Dispatch instructions for security"
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submittingStockOut || exceedsStock}
              className="btn-primary w-full sm:w-auto"
            >
              <ArrowUpFromLine className="h-4 w-4" />
              {submittingStockOut ? 'Submitting...' : 'Approve Stock Out & Send to Security'}
            </button>
          </div>
        </form>
      )}

      {/* Outbound Queue */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Outbound Dispatch Queue</h2>
          <div className="flex items-center gap-2">
            {['all', 'awaiting_security_check', 'completed'].map((key) => (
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
                  : key === 'awaiting_security_check'
                    ? 'Pending Security Check'
                    : 'Completed'}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading outbound queue..." />
        ) : visibleShipments.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No outbound dispatches found"
            description={
              isSecurity
                ? 'Manager-reviewed Stock Out dispatches awaiting gate verification will appear here.'
                : 'Use the form above to review Stock Out and route it to Security.'
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleShipments.map((s) => {
              const isPending = s.status === 'awaiting_security_check';
              return (
                <div
                  key={s._id}
                  className="flex flex-col justify-between gap-4 p-5 hover:bg-slate-50/70 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {s.productName} ({s.productSku})
                      </span>
                      <span className="text-sm font-semibold text-orange-600">
                        -{formatNumber(s.quantity)} units
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          isPending
                            ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20'
                            : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
                        }`}
                      >
                        {isPending ? 'Awaiting Security Check' : 'Completed'}
                      </span>
                    </div>

                    <p className="text-sm text-slate-600">
                      Reason: <span className="font-medium text-slate-800">{s.reason || '—'}</span>
                      {s.referenceNumber ? ` · Ref: ${s.referenceNumber}` : ''}
                    </p>

                    <p className="text-xs text-slate-500">
                      Reviewed by {s.managerUser?.name || 'Manager'} ·{' '}
                      {formatDateTime(s.managerProcessedAt || s.createdAt)}
                    </p>

                    {!isPending && s.vehicleNumber && (
                      <p className="text-xs font-medium text-emerald-700">
                        Cleared Vehicle: {s.vehicleNumber} (Driver: {s.driverName}
                        {s.gateNumber ? ` · ${s.gateNumber}` : ''}) by{' '}
                        {s.securityUser?.name || 'Security'} · {formatDateTime(s.completedAt)}
                      </p>
                    )}

                    {s.managerNotes && (
                      <p className="text-xs text-slate-500">Manager Notes: {s.managerNotes}</p>
                    )}
                  </div>

                  {isPending && canVerifyVehicle && (
                    <button
                      type="button"
                      onClick={() => openSecurityModal(s)}
                      className="btn-primary shrink-0"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Check Vehicle & Complete
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2 Modal: Security Vehicle Check */}
      {selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Security Vehicle Check — Outbound
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedShipment.productName} · -{formatNumber(selectedShipment.quantity)} units
                  {selectedShipment.referenceNumber
                    ? ` · Ref: ${selectedShipment.referenceNumber}`
                    : ''}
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

            <form onSubmit={handleCompleteOutbound} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="outVehicle" className="label-text">
                    Vehicle Number *
                  </label>
                  <input
                    id="outVehicle"
                    type="text"
                    required
                    value={vehicleForm.vehicleNumber}
                    onChange={(e) =>
                      setVehicleForm((prev) => ({
                        ...prev,
                        vehicleNumber: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="e.g., KA-01-XY-9988"
                    className="input-field uppercase"
                  />
                </div>

                <div>
                  <label htmlFor="outDriver" className="label-text">
                    Driver Name *
                  </label>
                  <input
                    id="outDriver"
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
                  <label htmlFor="outPhone" className="label-text">
                    Driver Phone
                  </label>
                  <input
                    id="outPhone"
                    type="text"
                    value={vehicleForm.driverPhone}
                    onChange={(e) =>
                      setVehicleForm((prev) => ({ ...prev, driverPhone: e.target.value }))
                    }
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="outGate" className="label-text">
                    Exit Gate / Dock
                  </label>
                  <input
                    id="outGate"
                    type="text"
                    value={vehicleForm.gateNumber}
                    onChange={(e) =>
                      setVehicleForm((prev) => ({ ...prev, gateNumber: e.target.value }))
                    }
                    placeholder="e.g., Gate 2"
                    className="input-field"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="outNotes" className="label-text">
                  Verification / Seal Notes
                </label>
                <textarea
                  id="outNotes"
                  rows={2}
                  value={vehicleForm.securityNotes}
                  onChange={(e) =>
                    setVehicleForm((prev) => ({ ...prev, securityNotes: e.target.value }))
                  }
                  placeholder="Vehicle inspected, seal verified, load matches dispatch"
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
                <button type="submit" disabled={submittingCheck} className="btn-primary">
                  <ShieldCheck className="h-4 w-4" />
                  {submittingCheck ? 'Completing...' : 'Complete Outbound'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Outbound;
