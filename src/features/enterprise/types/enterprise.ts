export interface PageResult<T> {
  data: T[];
  items: number;
  pages: number;
  first: number;
  last: number;
  next: number | null;
  prev: number | null;
}
export interface Zone {
  id: string;
  name: string;
  location: string;
  pincode: string;
  description: string;
  adminId: string;
  adminName: string;
  status: string;
  meterCount: number;
  customerCount: number;
  activeMeterCount: number;
  latitude?: number;
  longitude?: number;
  activeUserCount?: number;
  criticalAlertCount?: number;
}
export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'EnterpriseAdmin' | 'ZoneAdmin' | 'Customer';
  zoneId: string | null;
  zoneName: string;
  status: string;
}
export interface Alert {
  id: string;
  zoneId: string;
  zoneName: string;
  title: string;
  message: string;
  severity: string;
  status: string;
  createdAt: string;
}
export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  resourceType: string;
  resourceId: string;
  timestamp: string;
  result: string;
  details: string;
}
export interface ZoneConsumption {
  id: string;
  zoneId: string;
  name: string;
  averageMonthlyConsumption: number;
  monthly: { label: string; units: number; amount: number }[];
}
export interface UserStatistics {
  id: string;
  year: string;
  active: number;
  inactive: number;
}
export type Period = 'day' | 'week' | 'month' | 'year';
export interface ConsumptionReport {
  period: Period;
  date: string;
  from: string;
  to: string;
  readingCount: number;
  rows: Array<{ name: string } & Record<string, string | number>>;
  totals: { id: string; name: string; units: number }[];
}
export interface EnterpriseSettings {
  id: string;
  scope: 'Enterprise';
  dataRetentionMonths: number;
  autoLogoutMinutes: number;
  auditRetentionMonths: number;
  timezone: string;
  language: string;
  currency: string;
  emailNotifications: boolean;
  smsNotifications: boolean;
}
