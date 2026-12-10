import { useEffect, useMemo, useState } from "react";
import {
  Archive, CheckCircle2, History as HistoryIcon, Package, Pencil, Plus, RotateCcw, Search, Trash2, Users, Wrench,
} from "lucide-react";
import api, { fetchAllEmployees } from "../lib/api.js";
import { toastError } from "../lib/helpers.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useData } from "../context/DataContext.jsx";
import { EmptyState, Modal, Spinner, StatCard } from "../components/ui.jsx";

const CATEGORIES = ["Laptop", "Desktop", "Monitor", "Phone", "Tablet", "Furniture", "Vehicle", "Accessory", "Other"];

const STATUS_META = {
  available: { label: "Available", cls: "badge-success" },
  assigned: { label: "Assigned", cls: "badge-primary" },
  maintenance: { label: "Maintenance", cls: "badge-warning" },
  retired: { label: "Retired", cls: "badge-muted" },
};

const EMPTY_ASSET = {
  name: "",
  category: "Laptop",
  serial: "",
  purchaseDate: "",
  value: "",
  notes: "",
  status: "available",
};

const fmtDate = (value) =>
  value ? new Date(value).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "—";

const money = (value) => Number(value || 0).toLocaleString("en-US");

export default function Assets() {
  const { user } = useAuth();
  const { toast, employeeRevision } = useData();
  // The proposal gives HR the inventory; admin keeps full access too.
  const canManage = user?.role === "admin" || user?.role === "hr";

  const [assets, setAssets] = useState([]);
  const [summary, setSummary] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [assetModal, setAssetModal] = useState(null);
  const [assetForm, setAssetForm] = useState(EMPTY_ASSET);
  const [assigning, setAssigning] = useState(null);
  const [assignEmployeeId, setAssignEmployeeId] = useState("");
  const [historyAsset, setHistoryAsset] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async (silent = false, isAlive) => {
    if (!silent) setLoading(true);
    try {
      const [a, s, e] = await Promise.all([
        api.get("/api/assets"),
        api.get("/api/assets/summary"),
        fetchAllEmployees(isAlive),
      ]);
      if (isAlive && !isAlive()) return;
      setAssets(a.assets || []);
      setSummary(s.summary || null);
      setEmployees(e || []);
    } catch (err) {
      if (!isAlive || isAlive()) toastError(toast, err);
    } finally {
      if (!isAlive || isAlive()) setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;
    load(false, () => alive);
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (employeeRevision === 0) return undefined;
    let alive = true;
    load(true, () => alive);
    return () => { alive = false; };
  }, [employeeRevision]);

  const categories = useMemo(() => {
    const names = new Set([...CATEGORIES, ...assets.map((asset) => asset.category).filter(Boolean)]);
    return [...names].sort();
  }, [assets]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return assets.filter((asset) => {
      if (statusFilter && asset.status !== statusFilter) return false;
      if (categoryFilter && asset.category !== categoryFilter) return false;
      if (!term) return true;
      return [asset.name, asset.assetTag, asset.serial, asset.category, asset.currentAssignment?.employee?.fullName, asset.currentAssignment?.employee?.employeeCode]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [assets, search, statusFilter, categoryFilter]);

  const assignableEmployees = useMemo(() => {
    const myEmployeeId = user?.employee?._id || user?.employee;
    return employees.filter(
      (employee) =>
        employee.status !== "resigned" &&
        !(myEmployeeId && String(employee._id) === String(myEmployeeId))
    );
  }, [employees, user?.employee]);

  const openAdd = () => {
    setAssetModal({ mode: "add" });
    setAssetForm(EMPTY_ASSET);
  };

  const openEdit = (asset) => {
    setAssetModal({ mode: "edit", _id: asset._id });
    setAssetForm({
      name: asset.name || "",
      category: asset.category || "Other",
      serial: asset.serial || "",
      purchaseDate: asset.purchaseDate ? new Date(asset.purchaseDate).toISOString().slice(0, 10) : "",
      value: asset.value ?? "",
      notes: asset.notes || "",
      status: asset.status || "available",
    });
  };

  const saveAsset = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const payload = {
        ...assetForm,
        // A cleared value field means "keep the old value" on edit, not zero.
        value: assetForm.value === "" || assetForm.value == null ? undefined : Number(assetForm.value),
        purchaseDate: assetForm.purchaseDate || undefined,
      };
      const d = assetModal?._id
        ? await api.put(`/api/assets/${assetModal._id}`, payload)
        : await api.post("/api/assets", payload);
      toast(d.message);
      setAssetModal(null);
      await load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const removeAsset = async (asset) => {
    if (!window.confirm(`Remove ${asset.name} (${asset.assetTag}) from the inventory?`)) return;
    try {
      const d = await api.del(`/api/assets/${asset._id}`);
      toast(d.message);
      await load();
    } catch (err) {
      toastError(toast, err);
    }
  };

  const openAssign = (asset) => {
    setAssigning(asset);
    setAssignEmployeeId("");
  };

  const assign = async (e) => {
    e.preventDefault();
    if (!assigning || !assignEmployeeId || busy) return;
    setBusy(true);
    try {
      const d = await api.post(`/api/assets/${assigning._id}/assign`, { employeeId: assignEmployeeId });
      toast(d.message);
      setAssigning(null);
      setAssignEmployeeId("");
      await load();
    } catch (err) {
      toastError(toast, err);
    } finally {
      setBusy(false);
    }
  };

  const returnAsset = async (asset) => {
    if (!window.confirm(`Return ${asset.name} to the available inventory?`)) return;
    try {
      const d = await api.post(`/api/assets/${asset._id}/return`);
      toast(d.message);
      await load();
    } catch (err) {
      toastError(toast, err);
    }
  };

  const statusBadge = (status) => {
    const meta = STATUS_META[status] || STATUS_META.available;
    return <span className={`badge ${meta.cls}`}>{meta.label}</span>;
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">Asset Management</div>
          <div className="page-desc">Company inventory, assignments and return status in one place</div>
        </div>
        {canManage && (
          <button className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add asset
          </button>
        )}
      </div>

      {!canManage && (
        <div className="small muted mb-2">
          You can assign and return assets. Only HR or an admin can add, edit or remove inventory.
        </div>
      )}

      <div className="stat-grid" style={{ marginBottom: 16 }}>
        <StatCard icon={Package} color="#2f6bff" value={summary?.total ?? 0} label="Total assets" />
        <StatCard icon={CheckCircle2} color="#12b76a" value={summary?.assigned ?? 0} label="Assigned" />
        <StatCard icon={Archive} color="#f79009" value={summary?.available ?? 0} label="Available" />
        <StatCard icon={Wrench} color="#98a2b3" value={(summary?.maintenance || 0) + (summary?.retired || 0)} label="Maintenance / retired" />
      </div>

      <div className="toolbar">
        <div className="input flex employee-search">
          <Search size={15} style={{ marginLeft: 12, color: "var(--muted)" }} />
          <input
            style={{ border: "none", outline: "none", padding: "10px 0", flex: 1, background: "transparent", fontSize: 13.5 }}
            placeholder="Search asset, tag, serial or employee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {Object.entries(STATUS_META).map(([value, meta]) => (
            <option key={value} value={value}>{meta.label}</option>
          ))}
        </select>
        <select className="select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </select>
      </div>

      {loading ? <Spinner /> : visible.length === 0 ? (
        <EmptyState
          icon={Package}
          title={assets.length ? "No assets match these filters" : "No assets in the inventory"}
          hint={assets.length ? "Try clearing the search or filters" : canManage ? "Use Add asset to create the first inventory item" : "Ask HR or an admin to add the first inventory item"}
        />
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap" style={{ border: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Category</th>
                  <th>Assigned to</th>
                  <th>Assigned</th>
                  <th>Status</th>
                  <th>Value</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((asset) => {
                  const current = asset.currentAssignment;
                  const holder = current?.employee;
                  return (
                    <tr key={asset._id}>
                      <td>
                        <div className="flex" style={{ gap: 10, alignItems: "center" }}>
                          <span className="avatar avatar-sm" style={{ background: "var(--primary-soft)", color: "var(--primary)" }}>
                            <Package size={16} />
                          </span>
                          <div>
                            <b>{asset.name}</b>
                            <div className="small muted">
                              {asset.assetTag}{asset.serial ? ` · ${asset.serial}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{asset.category || "Other"}</td>
                      <td>
                        {current ? (
                          <>
                            <b>{holder?.fullName || "Unknown employee"}</b>
                            <div className="small muted">
                              {holder?.employeeCode || "—"} · {holder?.department || "—"}
                            </div>
                          </>
                        ) : (
                          <span className="small muted">Unassigned</span>
                        )}
                      </td>
                      <td className="small muted">{current?.assignedAt ? fmtDate(current.assignedAt) : "—"}</td>
                      <td>{statusBadge(asset.status)}</td>
                      <td>{asset.value ? `${money(asset.value)} PKR` : "—"}</td>
                      <td style={{ textAlign: "right" }}>
                        <div className="flex" style={{ gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
                          <button
                            className="btn btn-outline btn-sm"
                            onClick={() => setHistoryAsset(asset)}
                            title="Assignment history"
                          >
                            <HistoryIcon size={13} />
                          </button>
                          {asset.status === "available" && !current && (
                            <button className="btn btn-primary btn-sm" onClick={() => openAssign(asset)}>
                              <Users size={13} /> Assign
                            </button>
                          )}
                          {current && (
                            <button className="btn btn-outline btn-sm" onClick={() => returnAsset(asset)}>
                              <RotateCcw size={13} /> Return
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button className="btn btn-outline btn-sm" onClick={() => openEdit(asset)} title="Edit asset">
                                <Pencil size={13} />
                              </button>
                              <button
                                className="btn btn-danger btn-sm"
                                onClick={() => removeAsset(asset)}
                                disabled={!!current}
                                title={current ? "Return this asset before deleting it" : "Delete asset"}
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {assetModal && (
        <Modal
          title={assetModal.mode === "edit" ? "Edit asset" : "Add asset to inventory"}
          onClose={() => setAssetModal(null)}
        >
          <form onSubmit={saveAsset}>
            <div className="form-row">
              <div className="field">
                <label className="label">Asset name *</label>
                <input
                  className="input"
                  required
                  maxLength={100}
                  autoFocus
                  value={assetForm.name}
                  onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                  placeholder="e.g. Dell Latitude 5540"
                />
              </div>
              <div className="field">
                <label className="label">Category</label>
                <select className="select" value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })}>
                  {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label className="label">Serial number</label>
                <input
                  className="input"
                  value={assetForm.serial}
                  onChange={(e) => setAssetForm({ ...assetForm, serial: e.target.value })}
                  placeholder="Manufacturer serial"
                />
              </div>
              <div className="field">
                <label className="label">Purchase date</label>
                <input
                  className="input"
                  type="date"
                  value={assetForm.purchaseDate}
                  onChange={(e) => setAssetForm({ ...assetForm, purchaseDate: e.target.value })}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label className="label">Purchase value (PKR)</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  value={assetForm.value}
                  onChange={(e) => setAssetForm({ ...assetForm, value: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="label">Inventory status</label>
                <select
                  className="select"
                  value={assetForm.status}
                  disabled={assetModal.mode === "edit" && assetForm.status === "assigned"}
                  onChange={(e) => setAssetForm({ ...assetForm, status: e.target.value })}
                >
                  <option value="available">Available</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="retired">Retired</option>
                  {assetForm.status === "assigned" && <option value="assigned">Assigned — return first</option>}
                </select>
              </div>
            </div>
            <div className="field">
              <label className="label">Notes</label>
              <textarea
                className="textarea"
                rows={2}
                maxLength={500}
                value={assetForm.notes}
                onChange={(e) => setAssetForm({ ...assetForm, notes: e.target.value })}
                placeholder="Optional purchase or condition notes"
              />
            </div>
            <div className="flex" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setAssetModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy || !assetForm.name.trim()}>
                {busy ? "Saving..." : assetModal.mode === "edit" ? "Save changes" : "Add asset"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {historyAsset && (
        <Modal title="Assignment history" onClose={() => setHistoryAsset(null)}>
          <div className="small muted" style={{ marginBottom: 14 }}>
            <b>{historyAsset.name}</b> ({historyAsset.assetTag}) — every holder and return date recorded for this asset.
          </div>
          {historyAsset.assignments?.length ? (
            <div className="table-wrap" style={{ border: "none" }}>
              <table>
                <thead>
                  <tr>
                    <th>Holder</th>
                    <th>Assigned</th>
                    <th>Returned</th>
                  </tr>
                </thead>
                <tbody>
                  {[...historyAsset.assignments].reverse().map((entry, index) => (
                    <tr key={entry._id || index}>
                      <td>
                        <b>{entry.employee?.fullName || "Unknown employee"}</b>
                        <div className="small muted">
                          {entry.employee?.employeeCode || "—"} · {entry.employee?.department || "—"}
                        </div>
                      </td>
                      <td className="small muted">{fmtDate(entry.assignedAt)}</td>
                      <td>
                        {entry.returnedAt ? (
                          <span className="small muted">{fmtDate(entry.returnedAt)}</span>
                        ) : (
                          <span className="badge badge-primary">Current</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={HistoryIcon} title="No assignment history" hint="This asset has not been assigned yet" />
          )}
        </Modal>
      )}

      {assigning && (
        <Modal title="Assign asset" onClose={() => setAssigning(null)}>
          <div className="small muted" style={{ marginBottom: 14 }}>
            <b>{assigning.name}</b> ({assigning.assetTag}) will be assigned to the selected employee.
          </div>
          <form onSubmit={assign}>
            <div className="field">
              <label className="label">Employee *</label>
              <select
                className="select"
                required
                autoFocus
                value={assignEmployeeId}
                onChange={(e) => setAssignEmployeeId(e.target.value)}
              >
                <option value="">Select an employee</option>
                {assignableEmployees.map((employee) => (
                  <option key={employee._id} value={employee._id}>
                    {employee.fullName} — {employee.employeeCode} · {employee.department}
                  </option>
                ))}
              </select>
              <span className="small muted">Employees who have not resigned are available.</span>
            </div>
            <div className="flex" style={{ justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => setAssigning(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy || !assignEmployeeId}>
                {busy ? "Assigning..." : "Assign asset"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
