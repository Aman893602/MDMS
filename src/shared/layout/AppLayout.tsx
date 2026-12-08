
import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useNavigation,
} from "react-router-dom";
import {
  ChevronDown,
  Menu,
  Moon,
  Sun,
  UserRound,
  X,
  Zap,
} from "lucide-react";

import {
  menus,
  roleLabels,
  selectedRole,
  type Role,
} from "./navigation";

import { useAuth } from "../../features/auth/context/AuthContext";
import NotificationBell from "../components/NotificationBell";

import "../styles/workspace.css";

export default function AppLayout({
  role: suppliedRole,
  scopeLabel,
}: {
  role?: Role;
  scopeLabel?: string;
}) {
  const role = suppliedRole ?? selectedRole();

  const location = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigation();

  const { user, logout } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);

  const [theme, setTheme] = useState(
    () => localStorage.getItem("mdms.theme") ?? "light"
  );



  const activeItem = menus[role].find((item) =>
    location.pathname.startsWith(`/${role}/${item.path}`)
  );

  // Save selected role
  useEffect(() => {
    localStorage.setItem("mdms.role", role);
  }, [role]);

  // Save theme
  useEffect(() => {
    localStorage.setItem("mdms.theme", theme);
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function handleLogout() {
    logout();
    setMobileOpen(false);
    navigate("/login", { replace: true });
  }

  return (
    <div className="mdms-shell">
      {mobileOpen && (
        <button
          className="mdms-sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`mdms-sidebar ${mobileOpen ? "is-open" : ""}`}>
        <Link to={`/${role}/dashboard`} className="mdms-brand">
          <span>
            <Zap size={25} />
          </span>

          <div>
            MDMS
            <small>METER DATA MANAGEMENT</small>
          </div>
        </Link>

        <button
          className="mdms-mobile-close mdms-icon-button"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        >
          <X size={20} />
        </button>

        <div className="mdms-role-picker"><span>SIGNED IN AS</span><strong>{roleLabels[role]}</strong></div>

        <p className="mdms-nav-label">WORKSPACE</p>

        <nav aria-label="Main navigation">
          {menus[role].map(({ path, label, icon: Icon }) => (
            <NavLink
              key={path}
              to={`/${role}/${path}`}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `mdms-nav-link ${isActive ? "active" : ""}`
              }
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mdms-sidebar-bottom">
          <span className="mdms-avatar">
            {role === "enterprise"
              ? "EA"
              : role === "zone"
                ? "ZA"
                : "EU"}
          </span>

          <div>
            <strong>{roleLabels[role]}</strong>

            <small>
              {scopeLabel ??
                (role === "enterprise"
                  ? "All zones"
                  : "Customer workspace")}
            </small>
          </div>
        </div>
      </aside>

      <div className="mdms-main">
        <header className="mdms-topbar">
          <div className="mdms-breadcrumb">
            <button
              className="mdms-mobile-toggle mdms-icon-button"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={22} />
            </button>

            <span>{roleLabels[role]}</span>

            <span className="mdms-divider">/</span>

            <strong>
              {activeItem?.label ?? "Profile & Settings"}
            </strong>
          </div>

          <div className="mdms-header-actions">
            <button
              className="mdms-icon-button"
              aria-label={
                theme === "light"
                  ? "Switch to dark theme"
                  : "Switch to light theme"
              }
              onClick={() =>
                setTheme(theme === "light" ? "dark" : "light")
              }
            >
              {theme === "light" ? (
                <Moon size={19} />
              ) : (
                <Sun size={19} />
              )}
            </button>

            {user && role !== 'zone' && <NotificationBell key={user.id} userId={user.id} role={role} />}

            <details className="mdms-profile-menu">
              <summary aria-label="Profile menu">
                <UserRound size={19} />
                <ChevronDown size={14} />
              </summary>

              <div>
                <Link to="/profile">Profile & Settings</Link>

                <button
                  type="button"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </div>
            </details>
          </div>
        </header>

        {navigation.state !== "idle" && (
          <div className="mdms-loading-bar" role="status">
            Loading data…
          </div>
        )}

        <main
          className={`mdms-content mdms-role-${role}`}
          aria-busy={navigation.state !== "idle"}
        >
          <Outlet />
        </main>

        <footer className="mdms-footer">
          <span>MDMS · Meter Data Management System</span>
          <span>Phase 2 · Enterprise management</span>
        </footer>
      </div>
    </div>
  );
}
