import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import MeterTable from "../components/MeterTable";
import ZoneModal from "../components/ZoneModal";
import { getMetersByZone } from "../services/meterService";
import { getCustomersByZone } from "../services/userService";
import type { Meter } from "../types/meter";
import type { User } from "../types/user";
import { useZoneAdmin } from "../ZoneAdminContext";

function MeterManagement() {
  const { zoneId } = useZoneAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [meters, setMeters] = useState<Meter[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [selectedMeter, setSelectedMeter] = useState<Meter | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setLoading(true);
    Promise.all([getMetersByZone(zoneId), getCustomersByZone(zoneId)])
      .then(([meterResult, userResult]) => { setMeters(meterResult.data); setUsers(userResult.data); })
      .catch(() => setError("Could not load meter records. Check that JSON Server is running."))
      .finally(() => setLoading(false));
  }, [zoneId]);

  useEffect(() => {
    if (location.state?.openAdd) {
      setModal("add");
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const metersWithOwners = useMemo(() => meters.map((meter) => ({ ...meter, ownerName: users.find((user) => user.id === meter.customerId)?.name ?? meter.customerId })), [meters, users]);

  const toggleStatus = (meter: Meter) => {
    setMeters((current) => current.map((item) => item.id === meter.id ? { ...item, status: item.status === "Active" ? "Inactive" : "Active" } : item));
    setNotice(`${meter.id} status preview changed for this session. Phase 1 does not save edits.`);
  };

  const validateForm = (event: FormEvent<HTMLFormElement>, action: "add" | "edit") => {
    event.preventDefault();
    setModal(null);
    setNotice(action === "add" ? "Meter details are valid. Phase 1 is read-only, so this meter was not saved." : "Meter details are valid. Phase 1 is read-only, so changes were not saved.");
  };

  return <div className="zone-page">
    <div className="page-heading-row"><div><span className="eyebrow">ASSET OPERATIONS</span><h1>Meter management</h1><p>Track devices, owners and meter health across Mangalore.</p></div><button className="button-primary" onClick={() => { setSelectedMeter(null); setModal("add"); }}>＋ <span>Add meter</span></button></div>
    <div className="page-summary-line"><span className="summary-dot" /> {meters.length} meters assigned to this zone <span>·</span> {meters.filter((meter) => meter.status === "Active").length} currently active</div>
    {notice && <div className="notice notice-success" role="status"><span>✓</span>{notice}<button aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {loading ? <div className="loading-card">Loading meters…</div> : <MeterTable meters={metersWithOwners} onView={(meterId) => navigate(`/zone/meters/${meterId}`)} onEdit={(meter) => { setSelectedMeter(meter); setModal("edit"); }} onToggleStatus={toggleStatus} />}
    <p className="phase-note">Meter forms validate input. Saving and editing data are disabled in this read-only Phase 1 workspace.</p>

    {modal && <ZoneModal title={modal === "add" ? "Add a meter" : `Edit ${selectedMeter?.id ?? "meter"}`} subtitle={modal === "add" ? "Enter the device and customer details to validate the form." : "Review and validate the meter information."} onClose={() => setModal(null)}>
      <form className="zone-form" onSubmit={(event) => validateForm(event, modal)}>
        <label>Meter ID<input required defaultValue={selectedMeter?.id ?? ""} placeholder="e.g. meter-007" pattern="[A-Za-z0-9-]+" title="Use letters, numbers and hyphens." readOnly={modal === "edit"} /></label>
        <label>Meter number<input required defaultValue={selectedMeter?.meterNumber ?? ""} placeholder="e.g. MNG-240701" /></label>
        <label>Customer<select required defaultValue={selectedMeter?.customerId ?? ""}><option value="" disabled>Select a customer</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.id}</option>)}</select></label>
        <label>Installation address<input required defaultValue={selectedMeter?.address ?? ""} placeholder="Street, area, Mangalore" /></label>
        <div className="form-two-col"><label>Tariff category<select defaultValue={selectedMeter?.tariffCategory ?? "Residential"}><option>Residential</option><option>Commercial</option><option>Small business</option><option>Industrial</option></select></label><label>Installed date<input type="date" required defaultValue={selectedMeter?.installedDate ?? new Date().toISOString().slice(0, 10)} /></label></div>
        <div className="modal-actions"><button className="button-secondary" type="button" onClick={() => setModal(null)}>Cancel</button><button className="button-primary" type="submit">Validate details</button></div>
      </form>
    </ZoneModal>}
  </div>;
}

export default MeterManagement;
