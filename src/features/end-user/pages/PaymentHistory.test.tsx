import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getPaymentHistory, downloadPaymentReceipt } = vi.hoisted(() => ({
  getPaymentHistory: vi.fn(),
  downloadPaymentReceipt: vi.fn(),
}));

vi.mock('../services/paymentService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/paymentService')>()),
  getPaymentHistory,
}));
vi.mock('../services/receiptService', () => ({
  downloadPaymentReceipt,
  ReceiptUnavailableError: class extends Error {},
}));
vi.mock('../../auth/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'C002', name: 'Customer Two', role: 'user' } }),
}));

import PaymentHistory from './PaymentHistory';
import type { PaymentHistoryItem } from '../services/paymentService';

const items: PaymentHistoryItem[] = [
  {
    payment: { id: 'PAY-MOCKTXN-2', userId: 'C002', billId: 'B-C002-2026-11', amount: 2629, method: 'UPI', status: 'Failed', attemptedAt: '2026-12-10T05:00:00.000Z' },
    transactionId: 'MOCKTXN-2', billNumber: 'B-C002-2026-11', billingMonth: 'November 2026', timestamp: '2026-12-10T05:00:00.000Z', successful: false,
  },
  {
    payment: { id: 'P-C002-2026-10', userId: 'C002', billId: 'B-C002-2026-10', amount: 2580, method: 'Net Banking', status: 'Paid', paidOn: '2026-11-07', transactionRef: 'TXN20261002' },
    transactionId: 'TXN20261002', billNumber: 'B-C002-2026-10', billingMonth: 'October 2026', timestamp: '2026-11-07', successful: true,
  },
];

const renderPage = async () => {
  render(<MemoryRouter><PaymentHistory /></MemoryRouter>);
  await waitFor(() => expect(screen.queryByText(/Loading your payment history/)).not.toBeInTheDocument());
};

beforeEach(() => {
  getPaymentHistory.mockReset();
  downloadPaymentReceipt.mockReset();
});

describe('Payment History', () => {
  it('loads the signed-in customer\'s payments with all columns', async () => {
    getPaymentHistory.mockResolvedValue(items);
    await renderPage();

    expect(getPaymentHistory).toHaveBeenCalledWith('C002');
    for (const header of ['Transaction ID', 'Bill Number', 'Billing Month', 'Payment Date', 'Method', 'Amount', 'Status', 'Receipt']) {
      expect(screen.getByRole('columnheader', { name: header })).toBeInTheDocument();
    }
    const row = screen.getByText('TXN20261002').closest('tr') as HTMLElement;
    expect(within(row).getByText('October 2026')).toBeInTheDocument();
    expect(within(row).getByText('07 Nov 2026')).toBeInTheDocument();
    expect(within(row).getByText('Net Banking')).toBeInTheDocument();
    expect(within(row).getByText('₹2,580.00')).toBeInTheDocument();
    expect(within(row).getByText('Successful')).toBeInTheDocument();
  });

  it('offers a receipt only for successful payments', async () => {
    getPaymentHistory.mockResolvedValue(items);
    downloadPaymentReceipt.mockResolvedValue({});
    await renderPage();

    const failedRow = screen.getByText('MOCKTXN-2').closest('tr') as HTMLElement;
    expect(within(failedRow).queryByRole('button')).not.toBeInTheDocument();
    expect(within(failedRow).getByText('Not available')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Download receipt for TXN20261002' }));
    await waitFor(() => expect(downloadPaymentReceipt).toHaveBeenCalledWith('P-C002-2026-10', 'C002'));
  });

  it('filters by status, method and search text', async () => {
    getPaymentHistory.mockResolvedValue(items);
    await renderPage();

    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Failed' } });
    expect(screen.queryByText('TXN20261002')).not.toBeInTheDocument();
    expect(screen.getByText('MOCKTXN-2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
    fireEvent.change(screen.getByLabelText('Payment Method'), { target: { value: 'Net Banking' } });
    expect(screen.queryByText('MOCKTXN-2')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'october' } });
    expect(screen.getByText('Showing 1 of 2 transactions')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'nothing-matches' } });
    expect(screen.getByText('No payments match the selected filters.')).toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    getPaymentHistory.mockResolvedValue([]);
    await renderPage();
    expect(screen.getByText('You have not made any payments yet.')).toBeInTheDocument();
  });

  it('shows the error state with a retry', async () => {
    getPaymentHistory.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(items);
    await renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load your payment history');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('TXN20261002')).toBeInTheDocument();
  });
});
