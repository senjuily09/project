import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Search, Pencil, Trash2, X, Package } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { useDebounce } from '../hooks/useDebounce';
import { formatNumber } from '../utils/formatters';
import PageHeader from '../components/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import ConfirmModal from '../components/ConfirmModal';

const emptyForm = {
  code: '',
  name: '',
  zone: '',
  aisle: '',
  rack: '',
  bin: '',
  capacity: 500,
  notes: '',
};

const Locations = () => {
  const { isAdmin, canManage } = useAuth();
  const toast = useToast();

  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchLocations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      const { data } = await api.get('/locations', { params });
      setLocations(data.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load warehouse locations.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (loc) => {
    setEditing(loc);
    setForm({
      code: loc.code,
      name: loc.name || '',
      zone: loc.zone,
      aisle: loc.aisle || '',
      rack: loc.rack || '',
      bin: loc.bin || '',
      capacity: loc.capacity ?? 500,
      notes: loc.notes || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.zone.trim()) {
      toast.error('Location code and zone are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        code: form.code.trim().toUpperCase(),
        capacity: Number(form.capacity) || 0,
      };
      if (editing) {
        const { data } = await api.put(`/locations/${editing._id}`, payload);
        toast.success(data.message);
      } else {
        const { data } = await api.post('/locations', payload);
        toast.success(data.message);
      }
      setModalOpen(false);
      fetchLocations();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save location.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data } = await api.delete(`/locations/${deleteTarget._id}`);
      toast.success(data.message);
      setDeleteTarget(null);
      fetchLocations();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete location.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouse Locations"
        titleClassName="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
        subtitle="Create zones, racks, and bins to store and pick inventory accurately"
        actions={
          canManage && (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Add Location
            </button>
          )
        }
      />

      <div className="card p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, zone, aisle, rack, or bin..."
            className="input-field pl-9"
          />
        </div>
      </div>

      <ErrorBanner message={error} onRetry={fetchLocations} />

      {loading ? (
        <LoadingSpinner label="Loading warehouse locations..." />
      ) : locations.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title="No locations found"
          description="Create warehouse zones and storage bins so managers can allocate and pick inventory."
          action={
            canManage && (
              <button type="button" onClick={openCreate} className="btn-primary">
                <Plus className="h-4 w-4" />
                Add First Location
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {locations.map((loc) => {
            const totalUnits =
              loc.totalUnits ??
              (loc.inventory || []).reduce((sum, i) => sum + (Number(i.quantity) || 0), 0);
            const pct = loc.capacity > 0 ? Math.min(100, Math.round((totalUnits / loc.capacity) * 100)) : 0;

            return (
              <div key={loc._id} className="card flex flex-col justify-between p-5 space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-blue-600" />
                        <span className="text-base font-bold text-slate-900">{loc.code}</span>
                      </div>
                      {loc.name && <p className="mt-0.5 text-sm text-slate-600">{loc.name}</p>}
                      <p className="mt-1 text-xs text-slate-500">
                        Zone {loc.zone}
                        {loc.aisle ? ` · Aisle ${loc.aisle}` : ''}
                        {loc.rack ? ` · Rack ${loc.rack}` : ''}
                        {loc.bin ? ` · Bin ${loc.bin}` : ''}
                      </p>
                    </div>

                    {canManage && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(loc)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600"
                          title="Edit Location"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(loc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            title="Delete Location"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Utilization bar */}
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-500">
                      <span>Occupancy</span>
                      <span className="font-semibold text-slate-700">
                        {formatNumber(totalUnits)} / {formatNumber(loc.capacity)} units ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Stored items list */}
                  <div className="border-t border-slate-100 pt-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Stored Inventory
                    </p>
                    {!loc.inventory || loc.inventory.length === 0 ? (
                      <p className="text-xs text-slate-400">Empty — ready for allocation</p>
                    ) : (
                      <div className="space-y-1.5">
                        {loc.inventory.map((entry, idx) => (
                          <div
                            key={entry.productId?._id || idx}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <Package className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="truncate font-medium text-slate-800">
                                {entry.productId?.name || 'Product'}
                              </span>
                            </div>
                            <span className="shrink-0 font-semibold text-slate-900">
                              {formatNumber(entry.quantity)} {entry.productId?.unit || ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Location Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                {editing ? `Edit Location — ${editing.code}` : 'Create Warehouse Location'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="locCode" className="label-text">
                    Location Code *
                  </label>
                  <input
                    id="locCode"
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                    placeholder="e.g., A-01-R1-B1"
                    className="input-field uppercase"
                  />
                </div>
                <div>
                  <label htmlFor="locZone" className="label-text">
                    Zone *
                  </label>
                  <input
                    id="locZone"
                    type="text"
                    required
                    value={form.zone}
                    onChange={(e) => setForm((p) => ({ ...p, zone: e.target.value }))}
                    placeholder="e.g., A"
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="locName" className="label-text">
                    Label / Name
                  </label>
                  <input
                    id="locName"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g., Electronics Fast-Pick"
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="locCap" className="label-text">
                    Capacity (Units)
                  </label>
                  <input
                    id="locCap"
                    type="number"
                    min="0"
                    value={form.capacity}
                    onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="locAisle" className="label-text">
                    Aisle
                  </label>
                  <input
                    id="locAisle"
                    type="text"
                    value={form.aisle}
                    onChange={(e) => setForm((p) => ({ ...p, aisle: e.target.value }))}
                    placeholder="e.g., 01"
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="locRack" className="label-text">
                    Rack / Bin
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      id="locRack"
                      type="text"
                      value={form.rack}
                      onChange={(e) => setForm((p) => ({ ...p, rack: e.target.value }))}
                      placeholder="Rack"
                      className="input-field"
                    />
                    <input
                      type="text"
                      value={form.bin}
                      onChange={(e) => setForm((p) => ({ ...p, bin: e.target.value }))}
                      placeholder="Bin"
                      className="input-field"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="locNotes" className="label-text">
                  Notes
                </label>
                <textarea
                  id="locNotes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="input-field"
                />
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Location'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Location"
        message={`Delete location "${deleteTarget?.code}"? Deletion is blocked if it still holds inventory.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default Locations;
