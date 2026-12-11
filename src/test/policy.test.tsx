import { render, screen, waitFor } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { EnterprisePolicyProvider, useFormatting, useEnterprisePolicy } from '../shared/policies/EnterprisePolicy';
const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../services/http', () => ({ default: { get } }));
function Probe() {
  const { formatMoney, formatDate } = useFormatting();
  const { policy, error } = useEnterprisePolicy();
  return <><output data-testid="money">{formatMoney(1234.56)}</output><output data-testid="date">{formatDate('2026-12-01T23:30:00Z', true)}</output><output data-testid="timeout">{policy.autoLogoutMinutes}</output><p>{error}</p></>;
}
it('formats money and timestamps using saved locale, currency and timezone', async () => {
  get.mockResolvedValue({ data: { timezone: 'UTC', language: 'hi-IN', currency: 'USD', autoLogoutMinutes: 5 } });
  render(<EnterprisePolicyProvider><Probe /></EnterprisePolicyProvider>);
  await waitFor(() => expect(screen.getByTestId('timeout')).toHaveTextContent('5'));
  expect(screen.getByTestId('money').textContent).toBe(new Intl.NumberFormat('hi-IN', { style: 'currency', currency: 'USD' }).format(1234.56));
  expect(screen.getByTestId('date').textContent).toBe(new Intl.DateTimeFormat('hi-IN', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' }).format(new Date('2026-12-01T23:30:00Z')));
});
it('uses safe defaults for invalid policies and exposes refresh failure', async () => {
  get.mockResolvedValueOnce({ data: { timezone: 'invalid', language: '?', currency: '?', autoLogoutMinutes: Infinity } });
  render(<EnterprisePolicyProvider><Probe /></EnterprisePolicyProvider>);
  await waitFor(() => expect(screen.getByTestId('timeout')).toHaveTextContent('30'));
  get.mockRejectedValueOnce(new Error('Offline'));
  window.dispatchEvent(new Event('mdms:policies-updated'));
  expect(await screen.findByText(/Enterprise policies could not refresh/)).toBeInTheDocument();
});
