import { NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import { getOpenAlertsByZone } from "../services/alertService";
import { ZoneAdminProvider, useZoneAdmin } from "../ZoneAdminContext";
import "../zone-admin.css";

const navigation = [
  { to: "/zone/dashboard", label: "Overview", icon: "⌂" },
  { to: "/zone/meters", label: "Meter management", icon: "▤" },
  { to: "/zone/users", label: "Customers", icon: "♙" },
  { to: "/zone/reports", label: "Reports & analytics", icon: "▥" },
  { to: "/zone/alerts", label: "Alerts", icon: "♧", alerts: true },
  { to: "/zone/settings", label: "Zone settings", icon: "⚙" },
];

function ZoneAdminLayout() {
  return <ZoneAdminProvider><ZoneAdminContent /></ZoneAdminProvider>;
}

function ZoneAdminContent() {
  const { zoneId, zoneName, zones, setZoneId } = useZoneAdmin();
  const [openAlerts, setOpenAlerts] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    getOpenAlertsByZone(zoneId).then(({ data }) => setOpenAlerts(data.length)).catch(() => undefined);
  }, [zoneId]);

  return (
    <div className="zone-app-shell">
      <aside className={`zone-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <a className="brand" href="/zone/dashboard" aria-label="Gridline zone dashboard"><span className="brand-mark">ϟ</span><span>gridline<small>ENERGY OPERATIONS</small></span></a>
        <label className="zone-switcher"><span className="zone-switcher-icon">{zoneName.slice(0, 1)}</span><span><small>MANAGING ZONE</small><select aria-label="Select zone" value={zoneId} onChange={(event) => setZoneId(event.target.value)}>{zones.map((zone) => <option value={zone.id} key={zone.id}>{zone.name}</option>)}</select></span><span className="chevron">⌄</span></label>
        <p className="nav-label">WORKSPACE</p>
        <nav className="zone-nav" aria-label="Zone administration">
          {navigation.map((item) => <NavLink key={item.to} to={item.to} onClick={() => setMobileMenuOpen(false)} className={({ isActive }) => `zone-nav-link ${isActive ? "active" : ""}`}>
            <span className="nav-icon">{item.icon}</span><span>{item.label}</span>{item.alerts && openAlerts > 0 && <span className="nav-count">{openAlerts}</span>}
          </NavLink>)}
        </nav>
        <div className="sidebar-help"><span className="help-icon">?</span><strong>Need a hand?</strong><small>Visit the operations help center.</small><a href="mailto:support@example.com">Get support <span>↗</span></a></div>
        <div className="sidebar-profile"><span className="avatar">AM</span><span><strong>Alex Morgan</strong><small>Zone Administrator</small></span><button type="button" aria-label="Profile options">···</button></div>
      </aside>
      {mobileMenuOpen && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setMobileMenuOpen(false)} />}
      <div className="zone-main-column">
        <header className="zone-topbar">
          <button className="mobile-menu-button" onClick={() => setMobileMenuOpen((open) => !open)} aria-label="Toggle navigation">☰</button>
          <div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>Zone administration</strong></div>
          <div className="topbar-tools"><span className="zone-status"><i /> All systems operational</span><button className="topbar-icon" aria-label={`${openAlerts} open alerts`} title={`${openAlerts} open alerts`}>♧{openAlerts > 0 && <i />}</button><span className="topbar-divider" /><span className="topbar-date">{new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span></div>
        </header>
        <main className="zone-main"><Outlet /></main>
        <footer className="zone-footer"><span>Gridline <b>·</b> Zone operations</span><span>Phase 1 · Read-only workspace</span></footer>
      </div>
    </div>
  );
}

export default ZoneAdminLayout;
