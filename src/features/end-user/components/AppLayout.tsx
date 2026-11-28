
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  Bell,
  Gauge,
  LayoutDashboard,
  Receipt,
  UserRound,
  Zap,
} from "lucide-react";

import { getUserById } from "../services/userService";
import type { User } from "../services/userService";
import "./AppLayout.css";

function AppLayout() {
  const [user, setUser] = useState<User | null>(null);
  const userId = "C001";

  const location = useLocation();

  useEffect(() => {
    getUserById(userId)
      .then((response) => setUser(response.data))
      .catch((error) => console.error("Unable to load user:", error));
  }, []);

  const menuItems = [
    {
      label: "Dashboard",
      path: "/user/dashboard",
      icon: LayoutDashboard,
    },
    {
      label: "Bills & Payments",
      path: "/user/bills",
      icon: Receipt,
    },
    {
      label: "Meter Data",
      path: "/user/meter-data",
      icon: Gauge,
    },
    {
      label: "Alerts",
      path: "/user/alerts",
      icon: Bell,
    },
    {
      label: "Profile & Settings",
      path: "/profile",
      icon: UserRound,
    },
  ];

  const currentPage =
    menuItems.find((item) =>
      item.path === "/user/bills"
        ? location.pathname === item.path ||
          location.pathname.startsWith("/user/bills/")
        : location.pathname === item.path
    )?.label ?? "MDMS";

  return (
    <div className="app-layout">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-icon">
            <Zap size={25} strokeWidth={2} />
          </div>

          <div>
            <h1>MDMS</h1>
            <p>Meter Data Management System</p>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="sidebar-navigation">
          {menuItems.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end
                className={({ isActive }) =>
                  `sidebar-link ${isActive ? "active" : ""}`
                }
              >
                <span className="sidebar-link-icon">
                  <Icon size={19} strokeWidth={1.8} />
                </span>

                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* SIDEBAR FOOTER */}
        <div className="sidebar-footer">
          <div className="footer-energy-icon">
            <Activity size={21} strokeWidth={1.8} />
          </div>

          <p>
            Smart energy management for a better tomorrow.
          </p>
        </div>
      </aside>

      {/* MAIN SECTION */}
      <div className="main-section">
        {/* HEADER */}
        <header className="top-header">
          <h2>{currentPage}</h2>

          <div className="header-profile">
            {/* NOTIFICATIONS */}
            <button
              type="button"
              className="notification-button"
              aria-label="Notifications"
              onClick={() => {
                window.location.assign("/user/alerts");
              }}
            >
              <Bell size={20} strokeWidth={1.8} />
              <span className="notification-dot" />
            </button>

            <div className="profile-divider" />

            {/* USER PROFILE */}
            <NavLink
              to="/profile"
              className="header-profile-link"
              aria-label="Open Profile Settings"
            >
              <div className="profile-avatar">
                {user?.name?.charAt(0).toUpperCase() ?? "U"}
              </div>

              <div className="profile-details">
                <strong>{user?.name ?? "Loading..."}</strong>
                <span>End User</span>
              </div>
            </NavLink>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AppLayout;
