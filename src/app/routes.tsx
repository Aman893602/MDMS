import type { ComponentType } from 'react';
import { createBrowserRouter, Navigate, type LoaderFunction } from 'react-router-dom';
import AppLayout from '../shared/layout/AppLayout';
import ZoneAdminLayout from '../features/zone/components/ZoneAdminLayout';
import { ErrorPage, Loader, UtilityPage } from '../shared/pages/UtilityPages';

// Pages are downloaded only when their route is opened.
function page(load: () => Promise<{ default: ComponentType; loader?: LoaderFunction }>) {
  return async () => {
    const { default: Component, loader } = await load();
    return { Component, loader };
  };
}

const router = createBrowserRouter([
  {
    errorElement: <ErrorPage />,
    HydrateFallback: Loader,
    children: [
      { path: '/', element: <Navigate to="/login" replace /> },
      {
        path: '/login',
        lazy: async () => ({ Component: (await import('../features/auth/pages/AuthPages')).Login }),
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
      {
        path: '/enterprise',
        element: <AppLayout role="enterprise" />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: 'dashboard', lazy: page(() => import('../features/enterprise/pages/Dashboard')) },
          { path: 'zones', lazy: page(() => import('../features/enterprise/pages/Zones')) },
          {
            path: 'zones/:zoneId',
            lazy: page(() => import('../features/enterprise/pages/ZoneDetails')),
          },
          { path: 'meters', lazy: page(() => import('../features/enterprise/pages/Meters')) },
          { path: 'users', lazy: page(() => import('../features/enterprise/pages/Users')) },
          { path: 'reports', lazy: page(() => import('../features/enterprise/pages/Reports')) },
          { path: 'alerts', lazy: page(() => import('../features/enterprise/pages/Alerts')) },
          {
            path: 'audit-logs',
            lazy: page(() => import('../features/enterprise/pages/AuditLogs')),
          },
          { path: 'settings', lazy: page(() => import('../features/enterprise/pages/Settings')) },
        ],
      },
      {
        path: '/user',
        element: <AppLayout role="user" />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: 'dashboard', lazy: page(() => import('../features/end-user/pages/Dashboard')) },
          { path: 'bills', lazy: page(() => import('../features/end-user/pages/Bills')) },
          {
            path: 'bills/:billId',
            lazy: page(() => import('../features/end-user/pages/BillDetails')),
          },
          { path: 'meter-data', lazy: page(() => import('../features/end-user/pages/MeterData')) },
          { path: 'alerts', lazy: page(() => import('../features/end-user/pages/Alerts')) },
        ],
      },
      {
        path: '/zone',
        element: <ZoneAdminLayout />,
        children: [
          { index: true, element: <Navigate to="dashboard" replace /> },
          { path: 'dashboard', lazy: page(() => import('../features/zone/pages/Dashboard')) },
          { path: 'meters', lazy: page(() => import('../features/zone/pages/MeterManagement')) },
          {
            path: 'meters/:meterId',
            lazy: page(() => import('../features/zone/pages/MeterDetails')),
          },
          { path: 'users', lazy: page(() => import('../features/zone/pages/UserManagement')) },
          { path: 'reports', lazy: page(() => import('../features/zone/pages/Reports')) },
          { path: 'alerts', lazy: page(() => import('../features/zone/pages/Alerts')) },
          { path: 'settings', lazy: page(() => import('../features/zone/pages/Settings')) },
        ],
      },
      {
        path: '/profile',
        element: <AppLayout />,
        children: [{ index: true, lazy: page(() => import('../shared/pages/ProfileSettings')) }],
      },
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
            message="This screen previews a restricted page. Role enforcement comes in a later phase."
          />
        ),
      },
      { path: '*', element: <UtilityPage /> },
    ],
  },
]);
export default router;
