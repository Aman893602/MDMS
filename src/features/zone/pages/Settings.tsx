import { useEffect, useState, type FormEvent } from "react";
import { getZoneSettings, saveZoneSettings } from "../services/reportService";
import type { ZoneSettings } from "../types/settings";
import { useZoneAdmin } from "../useZoneAdmin";
import { useAuth } from "../../auth/context/AuthContext";
import { createZoneAuditLog } from "../services/auditService";

const defaults: ZoneSettings = { id: "", zoneId: "", highConsumption: 500, lowConsumption: 10, abnormalFrequency: 5, inactiveDuration: 30, emailNotifications: true, smsNotifications: false, dashboardNotifications: true };

function Settings() {
  const { zoneId } = useZoneAdmin();
  const { user } = useAuth();
  const [settings, setSettings] = useState<ZoneSettings>(defaults);
  const [loadedZoneId, setLoadedZoneId] = useState("");
  const loading = loadedZoneId !== zoneId;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getZoneSettings(zoneId).then(({ data }) => {
      setSettings(data[0] ?? { ...defaults, zoneId });
      setError("");
      setLoadedZoneId(zoneId);
    }).catch(() => {
      setError("Could not load zone settings. Start JSON Server with npm run server.");
      setLoadedZoneId(zoneId);
    });
  }, [zoneId]);

  const update = <K extends keyof ZoneSettings>(key: K, value: ZoneSettings[K]) => setSettings((current) => ({ ...current, [key]: value }));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (settings.lowConsumption >= settings.highConsumption) { setNotice("Low consumption must be less than the high consumption threshold."); return; }
    setSaving(true);
    setNotice("");
    try {
      await saveZoneSettings(settings);
      if (user) await createZoneAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: "ZoneAdmin",
        action: "UPDATE",
        resourceType: "ZoneSettings",
        resourceId: settings.id || `ZS-${zoneId}`,
        zoneId,
        details: "Zone alert thresholds and notification preferences updated.",
      });
      setNotice("Zone settings saved successfully.");
    } catch {
      setNotice("Could not save zone settings. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return <div className="zone-page">
    <div className="page-heading-row"><div><span className="eyebrow">PREFERENCES & RULES</span><h1>Zone settings</h1><p>Set the thresholds and notification channels used by your team.</p></div></div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {notice && <div className={notice.includes("successfully") ? "notice notice-success" : "notice notice-error"} role="status">{notice}<button aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
    {loading ? <div className="loading-card">Loading zone settings…</div> : <form className="settings-layout" onSubmit={submit}>
      <section className="panel settings-panel"><div className="settings-section-heading"><span className="settings-section-icon blue">⌁</span><div><h2>Alert thresholds</h2><p>Define when a meter should be flagged for review.</p></div></div><div className="settings-fields">
        <label>High consumption threshold <span className="field-unit">kWh</span><input type="number" min="1" value={settings.highConsumption} onChange={(event) => update("highConsumption", Number(event.target.value))} required /></label>
        <label>Low consumption threshold <span className="field-unit">kWh</span><input type="number" min="0" value={settings.lowConsumption} onChange={(event) => update("lowConsumption", Number(event.target.value))} required /></label>
        <label>Abnormal reading frequency <span className="field-unit">readings</span><input type="number" min="1" value={settings.abnormalFrequency} onChange={(event) => update("abnormalFrequency", Number(event.target.value))} required /></label>
        <label>Inactive meter duration <span className="field-unit">days</span><input type="number" min="1" value={settings.inactiveDuration} onChange={(event) => update("inactiveDuration", Number(event.target.value))} required /></label>
      </div></section>
      <section className="panel settings-panel"><div className="settings-section-heading"><span className="settings-section-icon violet">♧</span><div><h2>Notification channels</h2><p>Choose where zone alerts should be delivered.</p></div></div><div className="notification-options">
        <label className="toggle-row"><span><strong>Email notifications</strong><small>Send important updates to your inbox.</small></span><input type="checkbox" checked={settings.emailNotifications} onChange={(event) => update("emailNotifications", event.target.checked)} /><i /></label>
        <label className="toggle-row"><span><strong>SMS notifications</strong><small>Receive urgent alerts by text message.</small></span><input type="checkbox" checked={settings.smsNotifications} onChange={(event) => update("smsNotifications", event.target.checked)} /><i /></label>
        <label className="toggle-row"><span><strong>Dashboard notifications</strong><small>Show alerts in the zone workspace.</small></span><input type="checkbox" checked={settings.dashboardNotifications} onChange={(event) => update("dashboardNotifications", event.target.checked)} /><i /></label>
      </div></section>
      <div className="settings-save-row"><span>Changes are saved for this zone.</span><button className="button-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save settings"}</button></div>
    </form>}
    <p className="phase-note">Settings are saved to the selected zone's configuration.</p>
  </div>;
}

export default Settings;
