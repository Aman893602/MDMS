
import { createBrowserRouter, Navigate } from "react-router-dom";

import AppLayout from "../features/end-user/components/AppLayout";

import Dashboard from "../features/end-user/pages/Dashboard";
import Bills from "../features/end-user/pages/Bills";
import BillDetails from "../features/end-user/pages/BillDetails";
import MeterData from "../features/end-user/pages/MeterData";
import Alerts from "../features/end-user/pages/Alerts";

import ProfileSettings from "../shared/pages/ProfileSettings";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Navigate to="/user/dashboard" replace />,
  },

  // End User Routes
  {
    path: "/user",
    element: <AppLayout />,
    children: [
      {
        path: "dashboard",
        element: <Dashboard />,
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
        element: <Alerts />,
      },
    ],
  },

  // Shared Profile & Settings Route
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
