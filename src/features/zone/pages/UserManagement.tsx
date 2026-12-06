import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import ZoneModal from "../components/ZoneModal";
import { getMetersByZone } from "../services/meterService";
import { getCustomerPageByZone, saveZoneCustomer, updateCustomerStatus } from "../services/userService";
import type { Meter } from "../types/meter";
import type { User } from "../types/user";
import { useZoneAdmin } from "../useZoneAdmin";

type CustomerFormMode = "add" | "edit";

function UserManagement() {
  const { zoneId, zoneName } = useZoneAdmin();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryKey = searchParams.toString();
  const requestKey = `${zoneId}:${queryKey}`;
  const pageNumber = Math.max(1, Number(searchParams.get("page")) || 1);
  const querySearch = searchParams.get("search") ?? "";
  const queryStatus = searchParams.get("status") ?? "";
  const querySort = searchParams.get("sort") ?? "name";
  const [customerPage, setCustomerPage] = useState({ data: [] as User[], items: 0, pages: 1 });
  const [meters, setMeters] = useState<Meter[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [formMode, setFormMode] = useState<CustomerFormMode | null>(null);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [loadedRequestKey, setLoadedRequestKey] = useState<string | null>(null);
  const loading = loadedRequestKey !== requestKey;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [userResult, meterResult] = await Promise.all([
        getCustomerPageByZone(zoneId, { page: pageNumber, perPage: 8, search: querySearch, status: queryStatus, sort: querySort }),
        getMetersByZone(zoneId),
      ]);
      setCustomerPage(userResult.data);
      setMeters(meterResult.data);
      setError("");
    } catch {
      setError("Could not load customer records. Check that JSON Server is running.");
    }
    setLoadedRequestKey(requestKey);
  }, [zoneId, pageNumber, querySearch, queryStatus, querySort, requestKey]);

  useEffect(() => {
    let current = true;
    Promise.all([
      getCustomerPageByZone(zoneId, { page: pageNumber, perPage: 8, search: querySearch, status: queryStatus, sort: querySort }),
      getMetersByZone(zoneId),
    ]).then(([userResult, meterResult]) => {
      if (!current) return;
      setCustomerPage(userResult.data);
      setMeters(meterResult.data);
      setError("");
      setLoadedRequestKey(requestKey);
    }).catch(() => {
      if (!current) return;
      setError("Could not load customer records. Check that JSON Server is running.");
      setLoadedRequestKey(requestKey);
    });
    return () => { current = false; };
  }, [zoneId, pageNumber, querySearch, queryStatus, querySort, requestKey]);

  const visibleUsers = customerPage.data;
  const totalUsers = customerPage.items;
  const pages = Math.max(1, customerPage.pages);
  const ownedMeters = selectedUser ? meters.filter((meter) => meter.customerId === selectedUser.id) : [];

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const searchInput = String(form.get("search") ?? "").trim();
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) next.set("search", searchInput.trim()); else next.delete("search");
    next.set("page", "1");
    setSearchParams(next);
  }

  function sortBy(field: string) {
    const next = new URLSearchParams(searchParams);
    next.set("sort", querySort === field ? `-${field}` : field);
    next.delete("page");
    setSearchParams(next);
  }

  function openForm(mode: CustomerFormMode, user: User | null = null) {
    setEditingUser(user);
    setFormError("");
    setFormMode(mode);
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setFormError("");
    try {
      const response = await saveZoneCustomer(zoneId, {
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        phone: String(form.get("phone") ?? ""),
        address: String(form.get("address") ?? ""),
        status: editingUser?.status ?? "Active",
      }, editingUser?.id);
      setFormMode(null);
      setNotice(`Customer ${editingUser ? "updated" : "created"} successfully.`);
      await loadData();
      if (selectedUser?.id === response.data.id) setSelectedUser(response.data);
    } catch (saveError) {
      setFormError(saveError instanceof Error ? saveError.message : "Unable to save this customer.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCustomerStatus(user: User) {
    const nextStatus = user.status === "Active" ? "Inactive" : "Active";
    if (nextStatus === "Inactive" && !window.confirm(`Deactivate customer ${user.name}?`)) return;
    try {
      const response = await updateCustomerStatus(zoneId, user.id, nextStatus);
      setNotice(`Customer ${user.name} ${nextStatus === "Active" ? "activated" : "deactivated"}.`);
      await loadData();
      if (selectedUser?.id === user.id) setSelectedUser(response.data);
    } catch {
      setError(`Could not update ${user.name}. Please try again.`);
    }
  }

  return <div className="zone-page">
    <div className="page-heading-row">
      <div><span className="eyebrow">CUSTOMER DIRECTORY</span><h1>User management</h1><p>Customers and their connected meters in {zoneName}.</p></div>
      <div className="customer-heading-actions"><div className="customer-total"><strong>{totalUsers}</strong><span>customers</span></div><button className="button-primary" onClick={() => openForm("add")}>Add customer</button></div>
    </div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {notice && <div className="notice notice-success" role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
    {loading ? <div className="loading-card">Loading customers…</div> : <section className="panel data-panel">
      <form className="table-toolbar" onSubmit={applyFilters}><label className="search-field"><span aria-hidden="true">⌕</span><input key={queryKey} type="search" name="search" placeholder="Search name, email, phone or ID…" defaultValue={querySearch} /></label><label className="select-field"><span className="sr-only">Filter customers by status</span><select value={queryStatus} onChange={(event) => { const next = new URLSearchParams(searchParams); if (event.target.value) next.set("status", event.target.value); else next.delete("status"); next.delete("page"); setSearchParams(next); }}><option value="">All statuses</option><option>Active</option><option>Inactive</option></select></label><button className="button-secondary small-button" type="submit">Search</button><span className="table-result-count">{totalUsers} customers</span></form>
      <div className="table-scroll"><table className="data-table"><thead><tr><th><button className="table-sort-button" onClick={() => sortBy("name")}>Customer {querySort.replace(/^-/, "") === "name" ? querySort.startsWith("-") ? "↓" : "↑" : "↕"}</button></th><th><button className="table-sort-button" onClick={() => sortBy("email")}>Contact {querySort.replace(/^-/, "") === "email" ? querySort.startsWith("-") ? "↓" : "↑" : "↕"}</button></th><th>Connected meters</th><th><button className="table-sort-button" onClick={() => sortBy("status")}>Status {querySort.replace(/^-/, "") === "status" ? querySort.startsWith("-") ? "↓" : "↑" : "↕"}</button></th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
        {visibleUsers.length ? visibleUsers.map((user) => { const count = meters.filter((meter) => meter.customerId === user.id).length; return <tr key={user.id}>
          <td><div className="customer-cell"><span className="customer-avatar">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><div className="primary-cell">{user.name}<small>{user.id}</small></div></div></td>
          <td><div className="primary-cell">{user.email}<small>{user.phone}</small></div></td>
          <td><span className="meter-count-pill">▤ {count} {count === 1 ? "meter" : "meters"}</span></td>
          <td><span className={`status-badge ${user.status.toLowerCase()}`}><i />{user.status}</span></td>
          <td><div className="customer-actions"><button className="button-quiet" onClick={() => setSelectedUser(user)}>View</button><button className="button-quiet" onClick={() => openForm("edit", user)}>Edit</button><button className="button-quiet" onClick={() => void toggleCustomerStatus(user)}>{user.status === "Active" ? "Deactivate" : "Activate"}</button></div></td>
        </tr>; }) : <tr><td colSpan={5}><div className="table-empty"><span>⌕</span><strong>No customers found</strong><small>Try a different search.</small></div></td></tr>}
      </tbody></table></div>
      <div className="table-pagination"><span>Showing {totalUsers === 0 ? 0 : (pageNumber - 1) * 8 + 1}–{Math.min(pageNumber * 8, totalUsers)} of {totalUsers} customers</span><div><button disabled={pageNumber <= 1} onClick={() => { const next = new URLSearchParams(searchParams); next.set("page", String(pageNumber - 1)); setSearchParams(next); }}>Previous</button><span className="page-indicator">Page {pageNumber} of {pages}</span><button disabled={pageNumber >= pages} onClick={() => { const next = new URLSearchParams(searchParams); next.set("page", String(pageNumber + 1)); setSearchParams(next); }}>Next</button></div></div>
    </section>}

    <p className="phase-note">Customer records and meter ownership are scoped to the selected zone.</p>

    {selectedUser && <ZoneModal title={selectedUser.name} subtitle="Customer profile and assigned devices" onClose={() => setSelectedUser(null)}>
      <div className="customer-detail-contact"><span className="customer-avatar large-avatar">{selectedUser.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><div><strong>{selectedUser.email}</strong><small>{selectedUser.phone}</small><span className={`status-badge ${selectedUser.status.toLowerCase()}`}><i />{selectedUser.status}</span></div></div>
      <div className="customer-address"><small>SERVICE ADDRESS</small><strong>{selectedUser.address ?? "No address on file"}</strong><small>Customer ID · {selectedUser.id}</small></div>
      <div className="modal-section-heading"><strong>Assigned meters</strong><span>{ownedMeters.length}</span></div>
      <div className="owned-meter-list">{ownedMeters.length ? ownedMeters.map((meter) => <button key={meter.id} onClick={() => navigate(`/zone/meters/${meter.id}`)}><span className="owned-meter-icon">▤</span><span><strong>{meter.id}</strong><small>{meter.meterNumber} · {meter.tariffCategory}</small></span><span className={`status-badge ${meter.status.toLowerCase()}`}><i />{meter.status}</span><b>→</b></button>) : <p>This customer has no meters assigned.</p>}</div>
    </ZoneModal>}

    {formMode && <ZoneModal title={formMode === "add" ? "Add customer" : `Edit ${editingUser?.name ?? "customer"}`} subtitle={`Customer will belong to ${zoneName}.`} onClose={() => setFormMode(null)}>
      <form className="zone-form" onSubmit={saveCustomer}>
        <label>Full name<input name="name" required maxLength={100} defaultValue={editingUser?.name ?? ""} /></label>
        <label>Email address<input name="email" type="email" required defaultValue={editingUser?.email ?? ""} /></label>
        <label>Phone number<input name="phone" type="tel" required pattern="[+0-9() -]{7,20}" defaultValue={editingUser?.phone ?? ""} /></label>
        <label>Service address<input name="address" required maxLength={200} defaultValue={editingUser?.address ?? ""} /></label>
        <div className="modal-actions"><button type="button" className="button-secondary" onClick={() => setFormMode(null)}>Cancel</button><button className="button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : formMode === "add" ? "Add customer" : "Save changes"}</button></div>
        {formError && <p className="notice notice-error" role="alert">{formError}</p>}
      </form>
    </ZoneModal>}
  </div>;
}

export default UserManagement;
