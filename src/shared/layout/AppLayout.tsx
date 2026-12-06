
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
  Bell,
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
import { getUserNotifications } from "../../features/end-user/services/notificationService";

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

  const [language, setLanguage] = useState("en");

  const [unreadCount, setUnreadCount] = useState(0);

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

  // Fetch unread notifications for logged-in customer
  useEffect(() => {
    if (role !== "user" || !user?.id) {
      setUnreadCount(0);
      return;
    }

    let isMounted = true;

    const fetchUnreadCount = async () => {
      try {
        const notifications = await getUserNotifications(user.id);

        if (isMounted) {
          const count = notifications.filter(
            (notification) => !notification.isRead
          ).length;

          setUnreadCount(count);
        }
      } catch (error) {
        console.error(
          "Failed to fetch unread notification count:",
          error
        );
      }
    };

    fetchUnreadCount();

    const handleNotificationUpdate = () => {
      fetchUnreadCount();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchUnreadCount();
      }
    };

    window.addEventListener(
      "mdms:notifications-updated",
      handleNotificationUpdate
    );

    window.addEventListener("focus", fetchUnreadCount);

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      isMounted = false;

      window.removeEventListener(
        "mdms:notifications-updated",
        handleNotificationUpdate
      );

      window.removeEventListener("focus", fetchUnreadCount);

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [role, user?.id, location.pathname]);

  function switchRole(value: Role) {
    localStorage.setItem("mdms.role", value);

    if (value === "zone") {
      localStorage.setItem("mdms.zoneId", "Z001");
    }

    setMobileOpen(false);
    navigate(`/${value}/dashboard`);
  }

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

        <label className="mdms-role-picker">
          <span>DEMO WORKSPACE</span>

          <select
            aria-label="Switch demo role"
            value={role}
            onChange={(event) =>
              switchRole(event.target.value as Role)
            }
          >
            <option value="enterprise">Enterprise admin</option>
            <option value="zone">Zone admin</option>
            <option value="user">End user</option>
          </select>
        </label>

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
            <select
              aria-label="Language (preview only)"
              title="Language selection is a preview in Phase 1"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="kn">Kannada</option>
            </select>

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

            <Link
              className="mdms-icon-button mdms-notification"
              to={`/${role}/alerts`}
              aria-label={`Alerts, ${role === "user" ? unreadCount : 0} unread`}
            >
              <Bell size={19} />

              {role === "user" && unreadCount > 0 && (
                <span>
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </Link>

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
          <span>Phase 1 · Read-only demo</span>
        </footer>
      </div>
    </div>
  );
}
