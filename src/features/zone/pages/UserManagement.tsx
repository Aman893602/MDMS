import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ZoneModal from "../components/ZoneModal";
import { getMetersByZone } from "../services/meterService";
import { getCustomersByZone } from "../services/userService";
import type { Meter } from "../types/meter";
import type { User } from "../types/user";
import { useZoneAdmin } from "../ZoneAdminContext";

function UserManagement() {
  const { zoneId } = useZoneAdmin();
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>([]);
  const [meters, setMeters] = useState<Meter[]>([]);
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([getCustomersByZone(zoneId), getMetersByZone(zoneId)])
      .then(([userResult, meterResult]) => { setUsers(userResult.data); setMeters(meterResult.data); })
      .catch(() => setError("Could not load customer records. Check that JSON Server is running."))
      .finally(() => setLoading(false));
  }, [zoneId]);

  const filteredUsers = useMemo(() => users.filter((user) => [user.name, user.email, user.id, user.phone].some((value) => value.toLowerCase().includes(search.toLowerCase()))), [users, search]);
  const ownedMeters = selectedUser ? meters.filter((meter) => meter.customerId === selectedUser.id) : [];

  return <div className="zone-page">
    <div className="page-heading-row"><div><span className="eyebrow">CUSTOMER DIRECTORY</span><h1>User management</h1><p>Customers and their connected meters in the Mangalore zone.</p></div><div className="customer-total"><strong>{users.length}</strong><span>customers</span></div></div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {loading ? <div className="loading-card">Loading customers…</div> : <section className="panel data-panel">
      <div className="table-toolbar"><label className="search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search name, email, phone or ID…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><span className="table-result-count">{filteredUsers.length} customers</span></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Customer</th><th>Contact</th><th>Connected meters</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
        {filteredUsers.length ? filteredUsers.map((user) => { const count = meters.filter((meter) => meter.customerId === user.id).length; return <tr key={user.id}>
          <td><div className="customer-cell"><span className="customer-avatar">{user.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><div className="primary-cell">{user.name}<small>{user.id}</small></div></div></td>
          <td><div className="primary-cell">{user.email}<small>{user.phone}</small></div></td>
          <td><span className="meter-count-pill">▤ {count} {count === 1 ? "meter" : "meters"}</span></td>
          <td><span className={`status-badge ${user.status.toLowerCase()}`}><i />{user.status}</span></td>
          <td><button className="button-quiet" onClick={() => setSelectedUser(user)}>View customer <span>→</span></button></td>
        </tr>; }) : <tr><td colSpan={5}><div className="table-empty"><span>⌕</span><strong>No customers found</strong><small>Try a different search.</small></div></td></tr>}
      </tbody></table></div>
      <div className="table-pagination"><span>Showing {filteredUsers.length} of {users.length} customers</span></div>
    </section>}
    <p className="phase-note">Customer records are scoped to this zone. Open a customer to see the devices assigned to them.</p>

    {selectedUser && <ZoneModal title={selectedUser.name} subtitle="Customer profile and assigned devices" onClose={() => setSelectedUser(null)}>
      <div className="customer-detail-contact"><span className="customer-avatar large-avatar">{selectedUser.name.split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><div><strong>{selectedUser.email}</strong><small>{selectedUser.phone}</small><span className={`status-badge ${selectedUser.status.toLowerCase()}`}><i />{selectedUser.status}</span></div></div>
      <div className="customer-address"><small>SERVICE ADDRESS</small><strong>{selectedUser.address ?? "No address on file"}</strong><small>Customer ID · {selectedUser.id}</small></div>
      <div className="modal-section-heading"><strong>Assigned meters</strong><span>{ownedMeters.length}</span></div>
      <div className="owned-meter-list">{ownedMeters.length ? ownedMeters.map((meter) => <button key={meter.id} onClick={() => navigate(`/zone/meters/${meter.id}`)}><span className="owned-meter-icon">▤</span><span><strong>{meter.id}</strong><small>{meter.meterNumber} · {meter.tariffCategory}</small></span><span className={`status-badge ${meter.status.toLowerCase()}`}><i />{meter.status}</span><b>→</b></button>) : <p>This customer has no meters assigned.</p>}</div>
    </ZoneModal>}
  </div>;
}

export default UserManagement;
