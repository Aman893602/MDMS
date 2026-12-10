import {
  Bell,
  Building2,
  ChartColumn,
  ClipboardList,
  Gauge,
  History,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
} from 'lucide-react';

export type Role = 'enterprise' | 'zone' | 'user';
export const roleLabels = { enterprise: 'Enterprise admin', zone: 'Zone admin', user: 'End user' };
export const demoUsers = { enterprise: 'U0001', zone: 'ZA001', user: 'C001' };
export const menus = {
  enterprise: [
    { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: 'zones', label: 'Zone Management', icon: Building2 },
    { path: 'meters', label: 'Meter Management', icon: Gauge },
    { path: 'users', label: 'User & Role Management', icon: Users },
    { path: 'reports', label: 'Reports & Analytics', icon: ChartColumn },
    { path: 'alerts', label: 'Alerts', icon: Bell },
    { path: 'audit-logs', label: 'Audit Logs', icon: ClipboardList },
    { path: 'settings', label: 'Settings', icon: Settings },
  ],
  zone: [
    { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: 'meters', label: 'Meter Management', icon: Gauge },
    { path: 'users', label: 'User Management', icon: Users },
    { path: 'reports', label: 'Reports & Analytics', icon: ChartColumn },
    { path: 'alerts', label: 'Alerts', icon: Bell },
    { path: 'settings', label: 'Settings', icon: Settings },
  ],
  user: [
    { path: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: 'bills', label: 'Bills & Payments', icon: Receipt },
    { path: 'payments', label: 'Payment History', icon: History },
    { path: 'meter-data', label: 'Meter Data', icon: Gauge },
    { path: 'alerts', label: 'Alerts', icon: Bell },
  ],
};

export function selectedRole(): Role {
  const role = localStorage.getItem('mdms.role');
  return role === 'user' || role === 'zone' ? role : 'enterprise';
}
