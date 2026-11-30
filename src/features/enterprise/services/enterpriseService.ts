import axios from 'axios';
import API from '../../../services/http';
import type { Meter } from '../../../shared/types/meter';
import type {
  Alert,
  AuditLog,
  EnterpriseSettings,
  PageResult,
  User,
  UserStatistics,
  Zone,
  ZoneConsumption,
} from '../types/enterprise';

type Query = Record<string, string | number>;

// All enterprise requests are GET requests. Forms never change db.json in Phase 1.
async function read<T>(path: string, params: Query = {}, signal?: AbortSignal): Promise<T> {
  try {
    const response = await API.get<T>(path, { params, signal });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      throw new Response('This record was not found.', { status: 404 });
    }
    throw error;
  }
}
export const getZones = (signal?: AbortSignal) => read<Zone[]>('/zones', {}, signal);
export const getZone = (id: string, signal?: AbortSignal) =>
  read<Zone>(`/zones/${encodeURIComponent(id)}`, {}, signal);
export const getZonePage = (params: Query, signal?: AbortSignal) =>
  read<PageResult<Zone>>('/zones', params, signal);
export const getUserPage = (params: Query, signal?: AbortSignal) =>
  read<PageResult<User>>('/users', params, signal);
export const getMeterPage = (params: Query, signal?: AbortSignal) =>
  read<PageResult<Meter>>('/meters', params, signal);
export const getAlertPage = (params: Query, signal?: AbortSignal) =>
  read<PageResult<Alert>>('/alerts', params, signal);
export const getAuditPage = (params: Query, signal?: AbortSignal) =>
  read<PageResult<AuditLog>>('/auditLogs', params, signal);
export const getAdmins = (signal?: AbortSignal) =>
  read<User[]>('/users', { 'role:in': 'ZoneAdmin,EnterpriseAdmin' }, signal);
export const getZoneConsumption = (signal?: AbortSignal) =>
  read<ZoneConsumption[]>('/enterpriseZoneConsumption', {}, signal);
export const getUserStatistics = (signal?: AbortSignal) =>
  read<UserStatistics[]>('/enterpriseUserStatistics', {}, signal);
export const getSettings = (signal?: AbortSignal) =>
  read<EnterpriseSettings>('/settings/ES-001', {}, signal);
export async function getDashboard(signal?: AbortSignal) {
  const [zones, meters, criticalAlerts, consumption] = await Promise.all([
    getZones(signal),
    getMeterPage({ _page: 1, _per_page: 1 }, signal),
    getAlertPage(
      { severity: 'Critical', status: 'Open', _sort: '-createdAt', _page: 1, _per_page: 4 },
      signal,
    ),
    getZoneConsumption(signal),
  ]);
  return { zones, totalMeters: meters.items, criticalAlerts, consumption };
}
// Browser filters become JSON Server queries; only one table page is fetched.
export function tableQuery(url: URL, searchField: string, sortFields: string[]): Query {
  const search = url.searchParams;
  const sort = search.get('sort') || sortFields[0];
  return {
    _page: Math.max(1, Number(search.get('page')) || 1),
    _per_page: 8,
    _sort: sortFields.includes(sort.replace(/^-/, '')) ? sort : sortFields[0],
    ...(search.get('search') ? { [`${searchField}:contains`]: search.get('search')!.trim() } : {}),
  };
}
