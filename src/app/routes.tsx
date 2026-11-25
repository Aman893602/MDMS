import { createBrowserRouter, Navigate } from "react-router-dom";
import ZoneAdminLayout from "../features/zone/components/ZoneAdminLayout";
import Dashboard from "../features/zone/pages/Dashboard";
import MeterManagement from "../features/zone/pages/MeterManagement";
import MeterDetails from "../features/zone/pages/MeterDetails";
import UserManagement from "../features/zone/pages/UserManagement";
import Reports from "../features/zone/pages/Reports";
import Alerts from "../features/zone/pages/Alerts";
import Settings from "../features/zone/pages/Settings";

export const router = createBrowserRouter([
  { path: "/", element: <Navigate to="/zone/dashboard" replace /> },
  {
    path: "/zone",
    element: <ZoneAdminLayout />,
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: "dashboard", element: <Dashboard /> },
      { path: "meters", element: <MeterManagement /> },
      { path: "meters/:meterId", element: <MeterDetails /> },
      { path: "users", element: <UserManagement /> },
      { path: "reports", element: <Reports /> },
      { path: "alerts", element: <Alerts /> },
      { path: "settings", element: <Settings /> },
      { path: "*", element: <Navigate to="/zone/dashboard" replace /> },
    ],
  },
]);
