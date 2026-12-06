import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MapPin } from "lucide-react";
import { useZoneAdmin } from "../useZoneAdmin";

export default function ZonePicker() {
  const { zones, zoneId, setZoneId } = useZoneAdmin();
  const [sidebar, setSidebar] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSidebar(document.querySelector<HTMLElement>(".mdms-shell .mdms-sidebar"));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (!sidebar) return null;

  return createPortal(
    <div className="zone-admin-zone-picker">
      <span className="zone-admin-zone-icon" aria-hidden="true"><MapPin size={17} /></span>
      <label htmlFor="zone-admin-zone-select">
        <span>MANAGED ZONE</span>
        <select
          id="zone-admin-zone-select"
          aria-label="Select managed zone"
          value={zoneId}
          onChange={(event) => setZoneId(event.target.value)}
          disabled={!zones.length}
        >
          {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}
        </select>
      </label>
    </div>,
    sidebar,
  );
}
