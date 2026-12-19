import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpFromLine,
  ShieldCheck,
  CheckCircle2,
  Clock,
  RefreshCw,
  Upload,
  FileSpreadsheet,
  MapPin,
  X,
  ExternalLink,
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { formatDateTime, formatNumber } from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';

const STATUS_META = {
  pick_pending: {
    label: 'Pending Pick',
    step: 1,
    badge: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  },
  awaiting_security_check: {
    label: 'Picked — Awaiting Security',
    step: 2,
    badge: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
  completed: {
    label: 'Completed',
    step: 3,
    badge: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  },
};

const OutboundStepper = ({ status }) => {
  const currentStep = STATUS_META[status]?.step || 1;
  const steps = ['1. Pick List', '2. Picked / Security Check', '3. Dispatched'];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
      {steps.map((label, idx) => {
        const stepNum = idx + 1;
        const active = stepNum === currentStep;
        const done = stepNum < currentStep || status === 'completed';
        return (
          <span
            key={label}
            className={`rounded-full px-2 py-0.5 ${
              done
                ? 'bg-emerald-100 text-emerald-700'
                : active
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-400'
            }`}
          >
            {label}
          </span>
        );
      })}
    </div>
  );
};

const Outbound = () => {
  const { isAdmin, isManager, isSecurity } = useAuth();
  const toast = useToast();

  const canCreateStockOut = isManager || isAdmin;
  const canVerifyVehicle = isSecurity || isAdmin;

  const [shipments, setShipments] = useState([]);
  const [products, setProducts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Manager Excel pick-list upload
  const [uploadingPickList, setUploadingPickList] = useState(false);

  // Manager Manual Pick / Stock Out form
  const [pickTaskId, setPickTaskId] = useState(null);
  const [stockOutForm, setStockOutForm] = useState({
    productId: '',
    locationId: '',
    quantity: '',
    reason: 'Customer Order Dispatch',
    referenceNumber: '',
    notes: '',
  });
  const [submittingStockOut, setSubmittingStockOut] = useState(false);

  // Security Step 2 modal: Vehicle recheck & complete outbound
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

  const fetchCatalog = useCallback(async () => {
    if (!canCreateStockOut) return;
    try {
      const [prodRes, locRes] = await Promise.all([
        api.get('/products?all=true&sortBy=name&sortOrder=asc'),
        api.get('/locations?activeOnly=true'),
      ]);
      setProducts(prodRes.data.data || []);
      setLocations(locRes.data.data || []);
    } catch {
      // Non-blocking
    }
  }, [canCreateStockOut]);

  useEffect(() => {
    fetchShipments();
    fetchCatalog();
    const interval = setInterval(() => fetchShipments(true), 8000);
    return () => clearInterval(interval);
  }, [fetchShipments, fetchCatalog]);

  const selectedProduct = useMemo(
    () => products.find((p) => p._id === stockOutForm.productId) || null,
    [products, stockOutForm.productId]
  );

  // Filter warehouse locations holding the currently selected product
  const locationsForProduct = useMemo(() => {
    if (!stockOutForm.productId) return [];
    return locations
      .map((loc) => {
        const entry = (loc.inventory || []).find(
          (i) => String(i.productId?._id || i.productId) === String(stockOutForm.productId)
        );
        return entry && entry.quantity > 0 ? { ...loc, productQty: entry.quantity } : null;
      })
      .filter(Boolean);
  }, [locations, stockOutForm.productId]);

  const selectedLocationObj = useMemo(
    () => locationsForProduct.find((l) => l._id === stockOutForm.locationId) || null,
    [locationsForProduct, stockOutForm.locationId]
  );

  const outgoingQty = Number(stockOutForm.quantity) || 0;
  const maxAllowed = selectedLocationObj
    ? selectedLocationObj.productQty
    : selectedProduct?.quantity ?? 0;
  const exceedsStock = Boolean(selectedProduct && outgoingQty > maxAllowed);

  const handleUploadPickList = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPickList(true);
    try {
      const formData = new FormData();
      formData.append('picklist', file);
      const { data } = await api.post('/shipments/outbound/upload-picklist', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(data.message);
      fetchShipments(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to upload outbound pick-list Excel.'));
    } finally {
      setUploadingPickList(false);
    }
  };

  const handleStartPickTask = (shipment) => {
    const prodId = shipment.productId?._id || '';
    const matchingLoc = locations.find(
      (l) =>
        (shipment.locationCode && l.code === shipment.locationCode) ||
        (prodId &&
          (l.inventory || []).some(
            (i) => String(i.productId?._id || i.productId) === String(prodId) && i.quantity > 0
          ))
    );

    setPickTaskId(shipment._id);
    setStockOutForm({
      productId: prodId,
      locationId: matchingLoc?._id || '',
      quantity: String(shipment.quantity || ''),
      reason: shipment.reason || 'Customer Order Dispatch',
      referenceNumber: shipment.referenceNumber || '',
      notes: shipment.managerNotes || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateStockOut = async (e) => {
    e.preventDefault();
    if (!stockOutForm.productId) return toast.error('Please select a product.');
    if (!Number.isInteger(outgoingQty) || outgoingQty <= 0) {
      return toast.error('Outgoing quantity must be a positive whole number.');
    }
    if (locationsForProduct.length > 0 && !stockOutForm.locationId) {
      return toast.error('Please select the warehouse location to pick from.');
    }
    if (exceedsStock) {
      return toast.error(`Insufficient stock. Available: ${maxAllowed}, Requested: ${outgoingQty}`);
    }

    setSubmittingStockOut(true);
    try {
      const { data } = await api.post('/shipments/outbound/stock-out', {
        shipmentId: pickTaskId || undefined,
        productId: stockOutForm.productId,
        locationId: stockOutForm.locationId || undefined,
        quantity: outgoingQty,
        reason: stockOutForm.reason.trim(),
        referenceNumber: stockOutForm.referenceNumber.trim(),
        notes: stockOutForm.notes.trim(),
      });
      toast.success(data.message);
      setPickTaskId(null);
      setStockOutForm({
        productId: '',
        locationId: '',
        quantity: '',
        reason: 'Customer Order Dispatch',
        referenceNumber: '',
        notes: '',
      });
      fetchShipments(true);
      fetchCatalog();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to pick inventory for Stock Out.'));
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

  const pickPendingCount = shipments.filter((s) => s.status === 'pick_pending').length;
  const awaitingSecCount = shipments.filter((s) => s.status === 'awaiting_security_check').length;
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
            ? 'Upload Pick-List Excel → Pick from Warehouse Locations → Send to Security'
            : isSecurity
              ? 'Recheck Departing Vehicle Details & Complete Outbound'
              : 'Upload Pick-List Excel → Pick from Locations → Security Vehicle Recheck'
        }
        actions={
          <>
            {canCreateStockOut && (
              <label className="btn-primary cursor-pointer">
                <Upload className="h-4 w-4" />
                {uploadingPickList ? 'Uploading...' : 'Upload Pick-List Excel'}
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleUploadPickList}
                />
              </label>
            )}
            <button type="button" onClick={() => fetchShipments(false)} className="btn-secondary">
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </>
        }
      />

      <ErrorBanner message={error} onRetry={() => fetchShipments(false)} />

      {/* Live Status Counters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Pending Location Pick
            </p>
            <p className="mt-1 text-2xl font-bold text-sky-600">{pickPendingCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
        </div>
        <div className="card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Awaiting Security Check
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{awaitingSecCount}</p>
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

      {/* Step 1: Manager Pick from Location Form */}
      {canCreateStockOut && (
        <form onSubmit={handleCreateStockOut} className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ArrowUpFromLine className="h-5 w-5 text-orange-600" />
              <h2 className="text-base font-bold text-slate-900">
                {pickTaskId
                  ? 'Fulfill Pick-List Item from Warehouse Location'
                  : 'Pick Inventory from Warehouse Location (Stock Out)'}
              </h2>
            </div>
            {pickTaskId && (
              <button
                type="button"
                onClick={() => {
                  setPickTaskId(null);
                  setStockOutForm({
                    productId: '',
                    locationId: '',
                    quantity: '',
                    reason: 'Customer Order Dispatch',
                    referenceNumber: '',
                    notes: '',
                  });
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Cancel task
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="soProduct" className="label-text">
                Product *
              </label>
              <select
                id="soProduct"
                required
                value={stockOutForm.productId}
                onChange={(e) =>
                  setStockOutForm((prev) => ({
                    ...prev,
                    productId: e.target.value,
                    locationId: '',
                  }))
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
              <label htmlFor="soLocation" className="label-text">
                Pick from Location {locationsForProduct.length > 0 ? '*' : '(Optional)'}
              </label>
              <select
                id="soLocation"
                value={stockOutForm.locationId}
                onChange={(e) =>
                  setStockOutForm((prev) => ({ ...prev, locationId: e.target.value }))
                }
                className="input-field"
                required={locationsForProduct.length > 0}
              >
                <option value="">
                  {stockOutForm.productId
                    ? locationsForProduct.length > 0
                      ? 'Select storage location...'
                      : 'No bin stock mapped (deduct total)'
                    : 'Select a product first...'}
                </option>
                {locationsForProduct.map((loc) => (
                  <option key={loc._id} value={loc._id}>
                    {loc.code} (Zone {loc.zone}) — {loc.productQty} available
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="soQty" className="label-text">
                Pick Quantity *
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
                  Exceeds available stock ({maxAllowed}).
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

            <div>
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
              {submittingStockOut ? 'Picking...' : 'Confirm Pick & Send to Security'}
            </button>
          </div>
        </form>
      )}

      {/* Outbound Queue */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Outbound Dispatch Queue</h2>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'all', label: 'All' },
              { key: 'pick_pending', label: 'Pending Pick' },
              { key: 'awaiting_security_check', label: 'Awaiting Security' },
              { key: 'completed', label: 'Completed' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  statusFilter === tab.key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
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
            description="Upload a Pick-List Excel or pick inventory from a warehouse location to start Outbound."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleShipments.map((s) => {
              const meta = STATUS_META[s.status] || STATUS_META.pick_pending;
              const isPickPending = s.status === 'pick_pending';
              const isAwaitingSecurity = s.status === 'awaiting_security_check';
              const isCompleted = s.status === 'completed';

              return (
                <div
                  key={s._id}
                  className="flex flex-col justify-between gap-4 p-5 hover:bg-slate-50/70 lg:flex-row lg:items-center"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {s.productName} ({s.productSku})
                      </span>
                      <span className="text-sm font-semibold text-orange-600">
                        -{formatNumber(s.quantity)} units
                      </span>
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badge}`}>
                        {meta.label}
                      </span>
                      {s.locationCode && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          <MapPin className="h-3 w-3" /> {s.locationCode}
                        </span>
                      )}
                      {s.pickListFile?.originalName && (
                        <a
                          href={s.pickListFile.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                        >
                          <FileSpreadsheet className="h-3 w-3" />
                          {s.pickListFile.originalName}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <OutboundStepper status={s.status} />

                    <p className="text-sm text-slate-600">
                      Reason: <span className="font-medium text-slate-800">{s.reason || '—'}</span>
                      {s.referenceNumber ? ` · Ref: ${s.referenceNumber}` : ''}
                    </p>

                    <p className="text-xs text-slate-500">
                      Managed by {s.managerUser?.name || 'Manager'} ·{' '}
                      {formatDateTime(s.managerProcessedAt || s.createdAt)}
                    </p>

                    {isCompleted && s.vehicleNumber && (
                      <p className="text-xs font-medium text-emerald-700">
                        Dispatched Vehicle: {s.vehicleNumber} (Driver: {s.driverName}
                        {s.gateNumber ? ` · ${s.gateNumber}` : ''}) verified by{' '}
                        {s.securityUser?.name || 'Security'} · {formatDateTime(s.completedAt)}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isPickPending && canCreateStockOut && (
                      <button
                        type="button"
                        onClick={() => handleStartPickTask(s)}
                        className="btn-primary px-3 py-1.5 text-xs"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Pick from Location
                      </button>
                    )}

                    {isAwaitingSecurity && canVerifyVehicle && (
                      <button
                        type="button"
                        onClick={() => openSecurityModal(s)}
                        className="btn-primary px-3 py-1.5 text-xs"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Recheck Vehicle & Complete
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2 Modal: Security Vehicle Recheck */}
      {selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Security Vehicle Recheck — Outbound
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedShipment.productName} · -{formatNumber(selectedShipment.quantity)} units
                  {selectedShipment.locationCode ? ` · Picked from ${selectedShipment.locationCode}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShipment(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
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
                  Security Recheck / Seal Notes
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
