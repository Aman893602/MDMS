import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MapPin } from "lucide-react";
import { useZoneAdmin } from "../useZoneAdmin";

export default function ZonePicker() {
  const { zoneName } = useZoneAdmin();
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
      <div>
        <span>YOUR ZONE</span>
        <strong>{zoneName}</strong>
      </div>
    </div>,
    sidebar,
  );
}
