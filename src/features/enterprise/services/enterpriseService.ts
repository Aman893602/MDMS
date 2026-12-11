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
  ConsumptionReport,
  Period,
} from '../types/enterprise';

type Query = Record<string, string | number>;

export const enterpriseAPI = axios.create({ baseURL: `${import.meta.env.VITE_AUTH_API_URL || 'http://localhost:4000'}/api/enterprise` });
enterpriseAPI.interceptors.request.use(config => {
  try { config.headers['X-User-Id'] = JSON.parse(localStorage.getItem('mdms.session') || '{}').id || ''; } catch { /* Sign-in is required by the server. */ }
  return config;
});
async function enterpriseRead<T>(path: string, params: Query = {}, signal?: AbortSignal): Promise<T> {
  return (await enterpriseAPI.get<T>(path, { params, signal })).data;
}
export async function saveEnterprise(path: string, data: unknown, create = false) {
  try { return (await enterpriseAPI.request({ url: path, method: create ? 'POST' : 'PATCH', data })).data; }
  catch (error) {
    throw new Error(axios.isAxiosError(error) ? error.response?.data?.message || 'Cannot reach the enterprise server. Start npm run auth-server.' : 'Unable to save changes.', { cause: error });
  }
}
export const getAnalytics = (period: Period, date: string, signal?: AbortSignal) => enterpriseRead<ConsumptionReport>('/analytics', { period, date }, signal);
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
export const getZones = (signal?: AbortSignal) => enterpriseRead<Zone[]>('/zones', {}, signal);
export const getZone = async (id: string, signal?: AbortSignal) => {
  const zone = (await getZones(signal)).find(item => item.id === id);
  if (!zone) throw new Response('Zone not found.', { status: 404 });
  return zone;
};
export const getZonePage = (params: Query, signal?: AbortSignal) =>
  enterpriseRead<PageResult<Zone>>('/zone-page', params, signal);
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
export const getZoneConsumption = async (signal?: AbortSignal): Promise<ZoneConsumption[]> => {
  const policy = await getSettings(signal);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: policy.timezone || 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const report = await getAnalytics('month', today, signal);
  return report.totals.map(zone => ({ id: zone.id, zoneId: zone.id, name: zone.name, averageMonthlyConsumption: zone.units, monthly: [] }));
};
export const getUserStatistics = (signal?: AbortSignal) =>
  enterpriseRead<UserStatistics[]>('/user-statistics', {}, signal);
export const getSettings = (signal?: AbortSignal) =>
  read<EnterpriseSettings>('/settings/ES-001', {}, signal);
export async function getDashboard(signal?: AbortSignal) {
  const [zones, meters, criticalAlerts, consumption, financial] = await Promise.all([
    getZones(signal),
    getMeterPage({ _page: 1, _per_page: 1 }, signal),
    getAlertPage(
      { severity: 'Critical', 'status:ne': 'Resolved', _sort: '-createdAt', _page: 1, _per_page: 4 },
      signal,
    ),
    getZoneConsumption(signal),
    enterpriseRead<FinancialSummary>('/financial-summary', {}, signal),
  ]);
  return { zones, totalMeters: meters.items, criticalAlerts, consumption, financial };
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

export interface FinancialSummary { currencies: string[]; totals: { currency: string; billed: number; outstanding: number; collected: number; overdue: number }[] }
