
import type { ComponentType } from 'react';
import { createBrowserRouter, Navigate, redirect, type LoaderFunction } from 'react-router-dom';

import AppLayout from '../shared/layout/AppLayout';
import EnterpriseLayout from '../features/enterprise/components/EnterpriseLayout';
import ZoneAdminLayout from '../features/zone/components/ZoneAdminLayout';
import ProtectedRoute from '../features/auth/components/ProtectedRoute';

import { ErrorPage, Loader, UtilityPage } from '../shared/pages/UtilityPages';

// Pages are downloaded only when their route is opened.
function page(load: () => Promise<{ default: ComponentType; loader?: LoaderFunction }>) {
  return async () => {
    const { default: Component, loader } = await load();
    const guardedLoader: LoaderFunction = async args => {
      const url = new URL(args.request.url);
      let session;
      try { session = JSON.parse(localStorage.getItem('mdms.session') || 'null'); } catch { session = null; }
      // Loaders run before route elements, so guard API requests as well as the UI.
      if (!session?.id || !session?.role) throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
      const requiredRole = url.pathname.split('/')[1];
      if (['enterprise', 'zone', 'user'].includes(requiredRole) && session.role !== requiredRole) throw redirect('/access-denied');
      return loader ? loader(args) : null;
    };
    return { Component, loader: guardedLoader };
  };
}

const router = createBrowserRouter([
  {
    errorElement: <ErrorPage />,
    HydrateFallback: Loader,

    children: [
      // =====================================
      // PUBLIC ROUTES
      // =====================================

      {
        path: '/',
        element: <Navigate to="/login" replace />,
      },
      {
        path: '/login',
        lazy: async () => ({
          Component: (await import('../features/auth/pages/AuthPages')).Login,
        }),
      },
      {
        path: '/session-expired',
        element: <UtilityPage title="Session expired" message="You were signed out after inactivity. Please sign in again." />,
      },
      {
        path: '/forgot-password',
        lazy: async () => ({
          Component: (await import('../features/auth/pages/AuthPages')).ForgotPassword,
        }),
      },
      {
        path: '/reset-password/:token',
        lazy: async () => ({
          Component: (await import('../features/auth/pages/AuthPages')).ResetPassword,
        }),
      },

      // =====================================
      // ENTERPRISE ADMIN ROUTES
      // =====================================

      {
        element: <ProtectedRoute allowedRoles={['enterprise']} />,
        children: [
          {
            path: '/enterprise',
            element: <EnterpriseLayout />,
            children: [
              { index: true, element: <Navigate to="dashboard" replace /> },

              {
                path: 'dashboard',
                lazy: page(() => import('../features/enterprise/pages/Dashboard')),
              },
              {
                path: 'zones',
                lazy: page(() => import('../features/enterprise/pages/Zones')),
              },
              {
                path: 'zones/:zoneId',
                lazy: page(() => import('../features/enterprise/pages/ZoneDetails')),
              },
              {
                path: 'meters',
                lazy: page(() => import('../features/enterprise/pages/Meters')),
              },
              {
                path: 'users',
                lazy: page(() => import('../features/enterprise/pages/Users')),
              },
              {
                path: 'reports',
                lazy: page(() => import('../features/enterprise/pages/Reports')),
              },
              {
                path: 'alerts',
                lazy: page(() => import('../features/enterprise/pages/Alerts')),
              },
              {
                path: 'audit-logs',
                lazy: page(() => import('../features/enterprise/pages/AuditLogs')),
              },
              {
                path: 'settings',
                lazy: page(() => import('../features/enterprise/pages/Settings')),
              },
            ],
          },
        ],
      },

      // =====================================
      // END USER ROUTES
      // =====================================

      {
        element: <ProtectedRoute allowedRoles={['user']} />,
        children: [
          {
            path: '/user',
            element: <AppLayout role="user" />,
            children: [
              { index: true, element: <Navigate to="dashboard" replace /> },

              {
                path: 'dashboard',
                lazy: page(() => import('../features/end-user/pages/Dashboard')),
              },
              {
                path: 'bills',
                lazy: page(() => import('../features/end-user/pages/Bills')),
              },
              {
                path: 'bills/:billId',
                lazy: page(() => import('../features/end-user/pages/BillDetails')),
              },
              {
                path: 'bills/:billId/pay',
                lazy: page(() => import('../features/end-user/pages/PayBill')),
              },
              {
                path: 'payments',
                lazy: page(() => import('../features/end-user/pages/PaymentHistory')),
              },
              {
                path: 'meter-data',
                lazy: page(() => import('../features/end-user/pages/MeterData')),
              },
              {
                path: 'alerts',
                lazy: page(() => import('../features/end-user/pages/Alerts')),
              },
            ],
          },
        ],
      },

      // =====================================
      // ZONE ADMIN ROUTES
      // =====================================

      {
        element: <ProtectedRoute allowedRoles={['zone']} />,
        children: [
          {
            path: '/zone',
            element: <ZoneAdminLayout />,
            children: [
              { index: true, element: <Navigate to="dashboard" replace /> },

              {
                path: 'dashboard',
                lazy: page(() => import('../features/zone/pages/Dashboard')),
              },
              {
                path: 'meters',
                lazy: page(() => import('../features/zone/pages/MeterManagement')),
              },
              {
                path: 'meters/:meterId',
                lazy: page(() => import('../features/zone/pages/MeterDetails')),
              },
              {
                path: 'users',
                lazy: page(() => import('../features/zone/pages/UserManagement')),
              },
              {
                path: 'reports',
                lazy: page(() => import('../features/zone/pages/Reports')),
              },
              {
                path: 'alerts',
                lazy: page(() => import('../features/zone/pages/Alerts')),
              },
              {
                path: 'settings',
                lazy: page(() => import('../features/zone/pages/Settings')),
              },
            ],
          },
        ],
      },

      // =====================================
      // SHARED PROFILE ROUTE
      // All authenticated roles can access.
      // =====================================

      {
        element: <ProtectedRoute />,
        children: [
          {
            path: '/profile',
            element: <AppLayout />,
            children: [
              {
                index: true,
                lazy: page(() => import('../shared/pages/ProfileSettings')),
              },
            ],
          },
        ],
      },

      // =====================================
      // UTILITY ROUTES
      // =====================================

      {
        path: '/maintenance',
        element: (
          <UtilityPage
            title="Scheduled maintenance"
            message="MDMS is temporarily unavailable. Please try again later."
          />
        ),
      },

      {
        path: '/access-denied',
        element: (
          <UtilityPage
            title="Access denied"
            message="You do not have permission to access this workspace."
          />
        ),
      },

      {
        path: '*',
        element: <UtilityPage />,
      },
    ],
  },
]);

export default router;
