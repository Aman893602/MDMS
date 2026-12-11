/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import API from '../../services/http';
import type { EnterpriseSettings } from '../../features/enterprise/types/enterprise';
const defaults = { timezone: 'Asia/Kolkata', language: 'en-IN', currency: 'INR', autoLogoutMinutes: 30 };
type Policy = Pick<EnterpriseSettings, 'timezone' | 'language' | 'currency' | 'autoLogoutMinutes'>;
const PolicyContext = createContext<{ policy: Policy; error: string }>({ policy: defaults, error: '' });
export function EnterprisePolicyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ policy: defaults as Policy, error: '' });
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function refresh() {
      try {
        const { data } = await API.get<EnterpriseSettings>('/settings/ES-001', { signal: controller.signal });
        if (!cancelled) setState({ policy: { timezone: ['Asia/Kolkata', 'UTC'].includes(data.timezone) ? data.timezone : defaults.timezone, language: ['en-IN', 'hi-IN', 'kn-IN'].includes(data.language) ? data.language : defaults.language, currency: ['INR', 'USD'].includes(data.currency) ? data.currency : defaults.currency, autoLogoutMinutes: Number.isInteger(data.autoLogoutMinutes) && data.autoLogoutMinutes >= 5 && data.autoLogoutMinutes <= 240 ? Number(data.autoLogoutMinutes) : 30 }, error: '' });
      } catch { if (!cancelled) setState(previous => ({ ...previous, error: 'Enterprise policies could not refresh; using the last loaded settings.' })); }
    }
    const update = () => { if (!document.hidden) void refresh(); };
    update(); const timer = window.setInterval(update, 30000);
    window.addEventListener('mdms:policies-updated', update); window.addEventListener('focus', update);
    return () => { cancelled = true; controller.abort(); clearInterval(timer); window.removeEventListener('mdms:policies-updated', update); window.removeEventListener('focus', update); };
  }, []);
  return <PolicyContext.Provider value={state}>{children}</PolicyContext.Provider>;
}
export const useEnterprisePolicy = () => useContext(PolicyContext);
export function useFormatting() {
  const { policy } = useEnterprisePolicy();
  const formatDate = useCallback((value: string | Date, withTime = false) => {
    const date = value instanceof Date ? value : new Date(value.length === 10 ? `${value}T12:00:00Z` : value);
    if (Number.isNaN(+date)) return '—';
    return new Intl.DateTimeFormat(policy.language, { timeZone: policy.timezone, dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' as const } : {}) }).format(date);
  }, [policy]);
  const formatMoney = useCallback((amount: number, currency = policy.currency) => new Intl.NumberFormat(policy.language, { style: 'currency', currency }).format(amount), [policy]);
  const formatNumber = useCallback((amount: number) => new Intl.NumberFormat(policy.language, { maximumFractionDigits: 3 }).format(amount), [policy]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: policy.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return useMemo(() => ({ formatDate, formatMoney, formatNumber, today }), [formatDate, formatMoney, formatNumber, today]);
}
