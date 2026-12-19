import { useCallback, useEffect, useState } from 'react';
import {
  Truck,
  ArrowDownToLine,
  CheckCircle2,
  Clock,
  RefreshCw,
  Upload,
  FileText,
  MapPin,
  Warehouse,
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
  at_gate: {
    label: 'Arrived at Gate',
    step: 1,
    badge: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20',
  },
  awaiting_stock_in: {
    label: 'At Dock',
    step: 2,
    badge: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
  at_dock: {
    label: 'At Dock',
    step: 2,
    badge: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
  },
  completed: {
    label: 'Completed',
    step: 3,
    badge: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  },
};

const InboundStepper = ({ status }) => {
  const currentStep = STATUS_META[status]?.step || 1;
  const steps = ['1. Gate Entry', '2. At Dock', '3. Verified & Putaway'];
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

const Inbound = () => {
  const { isAdmin, isManager, isSecurity } = useAuth();
  const toast = useToast();

  const canGateActions = isSecurity || isAdmin;
  const canPerformStockIn = isManager || isAdmin;

  const [shipments, setShipments] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Security Step 1 form: Vehicle details + optional Supplier Invoice upload
  const [vehicleForm, setVehicleForm] = useState({
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    gateNumber: '',
    referenceNumber: '',
    securityNotes: '',
  });
  const [invoiceFile, setInvoiceFile] = useState(null);
  const [submittingVehicle, setSubmittingVehicle] = useState(false);

  // Security Step 2 modal: Enter Dock
  const [dockShipment, setDockShipment] = useState(null);
  const [dockNumber, setDockNumber] = useState('Dock 1');
  const [movingToDock, setMovingToDock] = useState(false);

  // Upload invoice on existing shipment
  const [uploadingForId, setUploadingForId] = useState(null);

  // Manager Step 3 modal: Verify vs Invoice & Allocate Location
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [stockInForm, setStockInForm] = useState({
    productId: '',
    quantity: '',
    supplierId: '',
    purchasePrice: '',
    locationId: '',
    referenceNumber: '',
    invoiceValidated: true,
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
      const [prodRes, supRes, locRes] = await Promise.all([
        api.get('/products?all=true&sortBy=name&sortOrder=asc'),
        api.get('/suppliers?all=true'),
        api.get('/locations?activeOnly=true'),
      ]);
      setProducts(prodRes.data.data || []);
      setSuppliers(supRes.data.data || []);
      setLocations(locRes.data.data || []);
    } catch {
      // Handled when modal opens
    }
  }, [canPerformStockIn]);

  useEffect(() => {
    fetchShipments();
    fetchCatalog();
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
      const formData = new FormData();
      Object.entries(vehicleForm).forEach(([k, v]) => formData.append(k, v));
      if (invoiceFile) formData.append('invoice', invoiceFile);

      const { data } = await api.post('/shipments/inbound/vehicle', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(data.message);
      setVehicleForm({
        vehicleNumber: '',
        driverName: '',
        driverPhone: '',
        gateNumber: '',
        referenceNumber: '',
        securityNotes: '',
      });
      setInvoiceFile(null);
      fetchShipments(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to log inbound vehicle.'));
    } finally {
      setSubmittingVehicle(false);
    }
  };

  const handleReplaceInvoice = async (shipmentId, file) => {
    if (!file) return;
    setUploadingForId(shipmentId);
    try {
      const formData = new FormData();
      formData.append('invoice', file);
      const { data } = await api.post(`/shipments/inbound/${shipmentId}/invoice`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(data.message);
      fetchShipments(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to upload supplier invoice.'));
    } finally {
      setUploadingForId(null);
    }
  };

  const handleEnterDock = async (e) => {
    e.preventDefault();
    if (!dockShipment) return;
    setMovingToDock(true);
    try {
      const { data } = await api.post(`/shipments/inbound/${dockShipment._id}/dock`, {
        dockNumber: dockNumber.trim() || 'Dock 1',
      });
      toast.success(data.message);
      setDockShipment(null);
      fetchShipments(true);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to move vehicle to dock.'));
    } finally {
      setMovingToDock(false);
    }
  };

  const openStockInModal = (shipment) => {
    const firstInvoiceItem = shipment.invoiceItems?.[0];
    let matchedProduct = null;
    if (firstInvoiceItem) {
      matchedProduct = products.find(
        (p) =>
          (firstInvoiceItem.sku && p.sku.toUpperCase() === firstInvoiceItem.sku.toUpperCase()) ||
          (firstInvoiceItem.productName &&
            p.name.toLowerCase() === firstInvoiceItem.productName.toLowerCase())
      );
    }

    setSelectedShipment(shipment);
    setStockInForm({
      productId: matchedProduct?._id || '',
      quantity: firstInvoiceItem?.quantity ? String(firstInvoiceItem.quantity) : '',
      supplierId: matchedProduct?.supplierId?._id || '',
      purchasePrice:
        firstInvoiceItem?.unitPrice !== null && firstInvoiceItem?.unitPrice !== undefined
          ? String(firstInvoiceItem.unitPrice)
          : matchedProduct
            ? String(matchedProduct.purchasePrice ?? '')
            : '',
      locationId: '',
      referenceNumber: shipment.referenceNumber || firstInvoiceItem?.referenceNumber || '',
      invoiceValidated: true,
      notes: '',
    });
  };

  const handleApplyInvoiceLine = (line) => {
    const matched = products.find(
      (p) =>
        (line.sku && p.sku.toUpperCase() === line.sku.toUpperCase()) ||
        (line.productName && p.name.toLowerCase() === line.productName.toLowerCase())
    );
    setStockInForm((prev) => ({
      ...prev,
      productId: matched?._id || prev.productId,
      supplierId: matched?.supplierId?._id || prev.supplierId,
      quantity: line.quantity ? String(line.quantity) : prev.quantity,
      purchasePrice:
        line.unitPrice !== null && line.unitPrice !== undefined
          ? String(line.unitPrice)
          : matched
            ? String(matched.purchasePrice ?? '')
            : prev.purchasePrice,
      referenceNumber: line.referenceNumber || prev.referenceNumber,
    }));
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
    if (!stockInForm.locationId) {
      toast.error('Please allocate a warehouse storage location for putaway.');
      return;
    }

    setSubmittingStockIn(true);
    try {
      const { data } = await api.post(`/shipments/inbound/${selectedShipment._id}/stock-in`, {
        productId: stockInForm.productId,
        quantity: Number(stockInForm.quantity),
        supplierId: stockInForm.supplierId || undefined,
        purchasePrice:
          stockInForm.purchasePrice !== '' ? Number(stockInForm.purchasePrice) : undefined,
        locationId: stockInForm.locationId,
        referenceNumber: stockInForm.referenceNumber.trim(),
        invoiceValidated: stockInForm.invoiceValidated,
        notes: stockInForm.notes.trim(),
      });
      toast.success(data.message);
      setSelectedShipment(null);
      fetchShipments(true);
      fetchCatalog();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to complete verification & Stock In.'));
    } finally {
      setSubmittingStockIn(false);
    }
  };

  const atGateCount = shipments.filter((s) => s.status === 'at_gate').length;
  const atDockCount = shipments.filter((s) =>
    ['at_dock', 'awaiting_stock_in'].includes(s.status)
  ).length;
  const completedCount = shipments.filter((s) => s.status === 'completed').length;

  const visibleShipments = shipments.filter((s) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'at_dock') return ['at_dock', 'awaiting_stock_in'].includes(s.status);
    return s.status === statusFilter;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inbound (Stock In)"
        titleClassName="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
        subtitle={
          isSecurity
            ? 'Gate Entry + Upload Supplier Invoice → Move Vehicle to Dock'
            : isManager
              ? 'Verify Docked Inventory vs. Invoice → Allocate Location → Complete Stock In'
              : 'Full Inbound flow: Gate → Dock → Verify vs. Invoice → Allocate Location'
        }
        actions={
          <button type="button" onClick={() => fetchShipments(false)} className="btn-secondary">
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      <ErrorBanner message={error} onRetry={() => fetchShipments(false)} />

      {/* Live Status Counters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Arrived at Gate
            </p>
            <p className="mt-1 text-2xl font-bold text-sky-600">{atGateCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <Truck className="h-5 w-5" />
          </div>
        </div>
        <div className="card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              At Dock (Verify & Putaway)
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{atDockCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Warehouse className="h-5 w-5" />
          </div>
        </div>
        <div className="card flex items-center justify-between p-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Completed
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{completedCount}</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Stage 1: Security Vehicle Arrival Form + Supplier Invoice Upload */}
      {canGateActions && (
        <form onSubmit={handleLogVehicle} className="card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Truck className="h-5 w-5 text-blue-600" />
              <h2 className="text-base font-bold text-slate-900">
                Gate Entry — Log Arriving Vehicle & Upload Supplier Invoice
              </h2>
            </div>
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
                Gate Number
              </label>
              <input
                id="inGateNumber"
                type="text"
                value={vehicleForm.gateNumber}
                onChange={(e) =>
                  setVehicleForm((prev) => ({ ...prev, gateNumber: e.target.value }))
                }
                placeholder="e.g., Gate 1"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="inReference" className="label-text">
                PO / Invoice Reference #
              </label>
              <input
                id="inReference"
                type="text"
                value={vehicleForm.referenceNumber}
                onChange={(e) =>
                  setVehicleForm((prev) => ({ ...prev, referenceNumber: e.target.value }))
                }
                placeholder="Auto-filled if in invoice Excel/CSV"
                className="input-field"
              />
            </div>

            <div>
              <label htmlFor="inInvoiceFile" className="label-text">
                Upload Supplier Invoice (.xlsx / .csv / .pdf / image)
              </label>
              <label
                htmlFor="inInvoiceFile"
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-blue-300 bg-blue-50/50 px-3 py-2 text-sm text-blue-700 hover:bg-blue-50"
              >
                <Upload className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {invoiceFile ? invoiceFile.name : 'Choose supplier invoice...'}
                </span>
                <input
                  id="inInvoiceFile"
                  type="file"
                  accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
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
                placeholder="Seal status / arrival remarks"
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submittingVehicle}
              className="btn-primary w-full sm:w-auto"
            >
              <Truck className="h-4 w-4" />
              {submittingVehicle ? 'Logging Vehicle...' : 'Log Vehicle at Gate'}
            </button>
          </div>
        </form>
      )}

      {/* Inbound Queue */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Inbound Vehicles Queue</h2>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'all', label: 'All' },
              { key: 'at_gate', label: 'At Gate' },
              { key: 'at_dock', label: 'At Dock' },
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
          <LoadingSpinner label="Loading inbound queue..." />
        ) : visibleShipments.length === 0 ? (
          <EmptyState
            icon={Truck}
            title="No inbound vehicles found"
            description="Vehicles logged at the gate will progress through Gate → Dock → Verified & Putaway."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {visibleShipments.map((s) => {
              const meta = STATUS_META[s.status] || STATUS_META.at_gate;
              const isAtGate = s.status === 'at_gate';
              const isAtDock = s.status === 'at_dock' || s.status === 'awaiting_stock_in';
              const isCompleted = s.status === 'completed';

              return (
                <div
                  key={s._id}
                  className="flex flex-col justify-between gap-4 p-5 hover:bg-slate-50/70 lg:flex-row lg:items-center"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {s.vehicleNumber || '—'}
                      </span>
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badge}`}>
                        {meta.label}
                      </span>
                      {s.dockNumber && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          {s.dockNumber}
                        </span>
                      )}
                      {s.invoiceFile?.originalName && (
                        <a
                          href={s.invoiceFile.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                        >
                          <FileText className="h-3 w-3" />
                          Invoice: {s.invoiceFile.originalName}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <InboundStepper status={s.status} />

                    <p className="text-sm text-slate-600">
                      Driver: <span className="font-medium text-slate-800">{s.driverName}</span>
                      {s.driverPhone ? ` (${s.driverPhone})` : ''}
                      {s.gateNumber ? ` · ${s.gateNumber}` : ''}
                      {s.referenceNumber ? ` · Ref: ${s.referenceNumber}` : ''}
                    </p>

                    <p className="text-xs text-slate-500">
                      Gate entry by {s.securityUser?.name || 'Security'} ·{' '}
                      {formatDateTime(s.securityVerifiedAt || s.createdAt)}
                      {s.dockEnteredAt ? ` · Entered Dock: ${formatDateTime(s.dockEnteredAt)}` : ''}
                    </p>

                    {s.invoiceItems?.length > 0 && !isCompleted && (
                      <div className="rounded-lg border border-blue-100 bg-blue-50/40 px-3 py-2 text-xs text-slate-700">
                        <span className="font-semibold text-blue-800">
                          Invoice Items ({s.invoiceItems.length}):{' '}
                        </span>
                        {s.invoiceItems
                          .slice(0, 3)
                          .map((i) => `${i.sku || i.productName} × ${i.quantity}`)
                          .join(', ')}
                        {s.invoiceItems.length > 3 ? ` +${s.invoiceItems.length - 3} more` : ''}
                      </div>
                    )}

                    {isCompleted && s.productName && (
                      <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Verified & Stored: +{formatNumber(s.quantity)} of {s.productName} ({s.productSku})
                        {s.locationCode && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                            <MapPin className="h-3 w-3" /> {s.locationCode}
                          </span>
                        )}
                        · by {s.managerUser?.name || 'Manager'} · {formatDateTime(s.completedAt)}
                      </p>
                    )}
                  </div>

                  {/* Role-specific action buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isCompleted && (
                      <label className="btn-secondary cursor-pointer px-3 py-1.5 text-xs">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingForId === s._id
                          ? 'Uploading...'
                          : s.invoiceFile?.originalName
                            ? 'Replace Invoice'
                            : 'Upload Invoice'}
                        <input
                          type="file"
                          accept=".xlsx,.xls,.csv,.pdf,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={(e) =>
                            handleReplaceInvoice(s._id, e.target.files?.[0] || null)
                          }
                        />
                      </label>
                    )}

                    {isAtGate && canGateActions && (
                      <button
                        type="button"
                        onClick={() => {
                          setDockShipment(s);
                          setDockNumber('Dock 1');
                        }}
                        className="btn-primary px-3 py-1.5 text-xs"
                      >
                        <Warehouse className="h-3.5 w-3.5" />
                        Enter Dock
                      </button>
                    )}

                    {isAtDock && canPerformStockIn && (
                      <button
                        type="button"
                        onClick={() => openStockInModal(s)}
                        className="btn-primary px-3 py-1.5 text-xs"
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" />
                        Verify & Allocate Location
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2 Modal: Enter Dock */}
      {dockShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Move Vehicle to Dock — {dockShipment.vehicleNumber}
              </h2>
              <button
                type="button"
                onClick={() => setDockShipment(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleEnterDock} className="space-y-4">
              <div>
                <label htmlFor="dockBay" className="label-text">
                  Dock Bay Number *
                </label>
                <input
                  id="dockBay"
                  type="text"
                  required
                  value={dockNumber}
                  onChange={(e) => setDockNumber(e.target.value)}
                  placeholder="e.g., Dock 1 - Bay A"
                  className="input-field"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button type="button" onClick={() => setDockShipment(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={movingToDock} className="btn-primary">
                  {movingToDock ? 'Updating...' : 'Confirm Dock Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Step 3 Modal: Manager Verify vs. Invoice & Allocate Location */}
      {selectedShipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl my-8">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Verify Inventory & Allocate Location — {selectedShipment.vehicleNumber}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedShipment.dockNumber || 'Dock'} · Driver: {selectedShipment.driverName}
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

            {/* Uploaded Supplier Invoice Validation Box */}
            {selectedShipment.invoiceItems?.length > 0 && (
              <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                <p className="mb-2 text-xs font-bold text-blue-900">
                  Supplier Invoice Line Items (Click to autofill for verification):
                </p>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {selectedShipment.invoiceItems.map((line, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleApplyInvoiceLine(line)}
                      className="flex w-full items-center justify-between rounded-md bg-white px-2.5 py-1.5 text-left text-xs shadow-xs hover:bg-blue-50"
                    >
                      <span className="font-medium text-slate-800">
                        {line.sku ? `${line.sku} — ` : ''}
                        {line.productName}
                      </span>
                      <span className="font-semibold text-blue-700">
                        Qty: {line.quantity}
                        {line.unitPrice !== null ? ` · $${line.unitPrice}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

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
                    Verified Quantity *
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
                  <label htmlFor="siLocation" className="label-text">
                    Allocate Warehouse Location *
                  </label>
                  <select
                    id="siLocation"
                    required
                    value={stockInForm.locationId}
                    onChange={(e) =>
                      setStockInForm((prev) => ({ ...prev, locationId: e.target.value }))
                    }
                    className="input-field"
                  >
                    <option value="">Select storage bin/rack...</option>
                    {locations.map((loc) => (
                      <option key={loc._id} value={loc._id}>
                        {loc.code} — Zone {loc.zone}
                        {loc.name ? ` (${loc.name})` : ''}
                      </option>
                    ))}
                  </select>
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

              <div>
                <label htmlFor="siNotes" className="label-text">
                  Manager Verification Notes
                </label>
                <textarea
                  id="siNotes"
                  rows={2}
                  value={stockInForm.notes}
                  onChange={(e) =>
                    setStockInForm((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Matches supplier invoice / putaway confirmed"
                  className="input-field"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={stockInForm.invoiceValidated}
                  onChange={(e) =>
                    setStockInForm((prev) => ({ ...prev, invoiceValidated: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Inventory verified against uploaded supplier invoice</span>
              </label>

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
                  {submittingStockIn ? 'Processing...' : 'Confirm Verification & Stock In'}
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
