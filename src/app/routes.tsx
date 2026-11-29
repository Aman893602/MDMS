
import { createBrowserRouter, Navigate } from "react-router-dom";

// =====================================
// END USER IMPORTS
// =====================================

import AppLayout from "../features/end-user/components/AppLayout";

import UserDashboard from "../features/end-user/pages/Dashboard";
import Bills from "../features/end-user/pages/Bills";
import BillDetails from "../features/end-user/pages/BillDetails";
import MeterData from "../features/end-user/pages/MeterData";
import UserAlerts from "../features/end-user/pages/Alerts";

// =====================================
// ZONE ADMIN IMPORTS
// =====================================

import ZoneAdminLayout from "../features/zone/components/ZoneAdminLayout";

import ZoneDashboard from "../features/zone/pages/Dashboard";
import MeterManagement from "../features/zone/pages/MeterManagement";
import MeterDetails from "../features/zone/pages/MeterDetails";
import UserManagement from "../features/zone/pages/UserManagement";
import Reports from "../features/zone/pages/Reports";
import ZoneAlerts from "../features/zone/pages/Alerts";
import Settings from "../features/zone/pages/Settings";

// =====================================
// SHARED IMPORTS
// =====================================

import ProfileSettings from "../shared/pages/ProfileSettings";

// =====================================
// ROUTER CONFIGURATION
// =====================================

const router = createBrowserRouter([
  // Default Route
  {
    path: "/",
    element: <Navigate to="/user/dashboard" replace />,
  },

  // =====================================
  // END USER ROUTES
  // =====================================

  {
    path: "/user",
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <Navigate to="dashboard" replace />,
      },
      {
        path: "dashboard",
        element: <UserDashboard />,
      },
      {
        path: "bills",
        element: <Bills />,
      },
      {
        path: "bills/:billId",
        element: <BillDetails />,
      },
      {
        path: "meter-data",
        element: <MeterData />,
      },
      {
        path: "alerts",
        element: <UserAlerts />,
      },
    ],
  },

  // =====================================
  // ZONE ADMIN ROUTES
  // =====================================

  {
    path: "/zone",
    element: <ZoneAdminLayout />,
    children: [
      {
        index: true,
        element: <Navigate to="dashboard" replace />,
      },
      {
        path: "dashboard",
        element: <ZoneDashboard />,
      },
      {
        path: "meters",
        element: <MeterManagement />,
      },
      {
        path: "meters/:meterId",
        element: <MeterDetails />,
      },
      {
        path: "users",
        element: <UserManagement />,
      },
      {
        path: "reports",
        element: <Reports />,
      },
      {
        path: "alerts",
        element: <ZoneAlerts />,
      },
      {
        path: "settings",
        element: <Settings />,
      },
      {
        path: "*",
        element: <Navigate to="/zone/dashboard" replace />,
      },
    ],
  },

  // =====================================
  // SHARED PROFILE & SETTINGS
  // =====================================

  {
    path: "/profile",
    element: <AppLayout />,
    children: [
      {
        index: true,
        element: <ProfileSettings />,
      },
    ],
  },
]);

export default router;
