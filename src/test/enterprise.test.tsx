import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom';
import ProtectedRoute from '../features/auth/components/ProtectedRoute';
import DataTable from '../shared/components/DataTable';
import BillingControl from '../features/enterprise/components/BillingControl';
import RetentionControl from '../features/enterprise/components/RetentionControl';

const { auth, save } = vi.hoisted(() => ({ auth: { isAuthenticated: false, user: null as null | { id: string; role: string } }, save: vi.fn() }));
vi.mock('../features/auth/context/AuthContext', () => ({ useAuth: () => auth }));
vi.mock('../features/enterprise/services/enterpriseService', () => ({ saveEnterprise: save }));
vi.mock('../shared/policies/EnterprisePolicy', () => ({ useFormatting: () => ({ today: '2026-12-09', formatDate: (s: string) => s.slice(0, 10) }) }));
beforeEach(() => { auth.user = null; auth.isAuthenticated = false; save.mockReset(); });
function Location() { const location = useLocation(); return <output data-testid="location">{location.pathname}{location.search}</output>; }
function table(rows = [{ id: '1', name: 'North' }], url = '/?search=North&page=2') {
  const router = createMemoryRouter([{ path: '/', element: <><DataTable rows={rows} pages={3} total={20} columns={[{ key: 'name', label: 'Name', sort: 'name', render: r => r.name }]} /><Location /></> }], { initialEntries: [url] });
  return render(<RouterProvider router={router} />);
}
function billing() { return render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <BillingControl /> }])} />); }
describe('role guard', () => {
  function guarded() {
    return render(<RouterProvider router={createMemoryRouter([
      { element: <ProtectedRoute allowedRoles={['enterprise']} />, children: [{ path: '/enterprise', element: <h1>Enterprise content</h1> }] },
      { path: '/login', element: <h1>Login required</h1> }, { path: '/access-denied', element: <h1>Access denied</h1> },
    ], { initialEntries: ['/enterprise'] })} />);
  }
  it('redirects unsigned users', async () => { guarded(); expect(await screen.findByText('Login required')).toBeInTheDocument(); });
  it('rejects the wrong role', async () => { auth.isAuthenticated = true; auth.user = { id: 'C1', role: 'user' }; guarded(); expect(await screen.findByText('Access denied')).toBeInTheDocument(); });
  it('allows enterprise administrators', () => { auth.isAuthenticated = true; auth.user = { id: 'EA1', role: 'enterprise' }; guarded(); expect(screen.getByText('Enterprise content')).toBeInTheDocument(); });
});
describe('DataTable', () => {
  it('sort resets pagination while preserving search', async () => { table(); fireEvent.click(screen.getByRole('button', { name: /Name/ })); await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/?search=North&sort=name')); expect(screen.getByRole('columnheader')).toHaveAttribute('aria-sort', 'ascending'); });
  it('paginates while preserving filters', async () => { table(); fireEvent.click(screen.getByRole('button', { name: 'Next' })); await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('search=North&page=3')); expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled(); });
  it('shows empty feedback and disables previous on page one', () => { table([], '/'); expect(screen.getByText('No records match these filters.')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled(); });
});
describe('bill generation form', () => {
  it('rejects a current month without sending a request', () => { billing(); fireEvent.change(screen.getByLabelText('Billing month'), { target: { value: '2026-12' } }); fireEvent.submit(screen.getByRole('button', { name: 'Generate bills' }).closest('form')!); expect(screen.getByRole('alert')).toHaveTextContent('Choose a completed month'); expect(save).not.toHaveBeenCalled(); });
  it('disables submission while saving and reports generated/skipped counts', async () => { let finish!: (v: unknown) => void; save.mockReturnValue(new Promise(r => { finish = r; })); billing(); fireEvent.click(screen.getByRole('button', { name: 'Generate bills' })); expect(screen.getByRole('button', { name: /Generating bills/ })).toBeDisabled(); expect(save).toHaveBeenCalledWith('/billing/generate', { month: '2026-11' }, true); finish({ generated: 1, skipped: 2 }); expect(await screen.findByRole('status')).toHaveTextContent('1 bills generated; 2 existing bills skipped'); });
  it('shows API failure and allows retry', async () => { save.mockRejectedValue(new Error('Database unavailable')); billing(); fireEvent.click(screen.getByRole('button', { name: 'Generate bills' })); expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable'); expect(screen.getByRole('button', { name: 'Generate bills' })).toBeEnabled(); });
});
it('retention preview requires explicit confirmation before apply', async () => {
  save.mockResolvedValue({ counts: { hourlyReadings: 8 }, dataCutoff: '2024-12-09', auditCutoff: '2025-12-09' }); render(<RetentionControl />);
  fireEvent.click(screen.getByRole('button', { name: 'Preview cleanup' }));
  const apply = await screen.findByRole('button', { name: 'Apply retention cleanup' }); expect(apply).toBeDisabled(); expect(save).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(apply);
  await waitFor(() => expect(save).toHaveBeenLastCalledWith('/retention/apply', { confirm: 'DELETE_OLD_RECORDS' }, true));
});
