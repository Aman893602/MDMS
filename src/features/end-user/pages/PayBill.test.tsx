import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getBillDetails, downloadPaymentReceipt } = vi.hoisted(() => ({
  getBillDetails: vi.fn(),
  downloadPaymentReceipt: vi.fn(),
}));

vi.mock('../services/billDetailsService', () => ({ getBillDetails }));
vi.mock('../services/receiptService', () => ({
  downloadPaymentReceipt,
  ReceiptUnavailableError: class extends Error {},
}));
vi.mock('../../auth/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'C002', name: 'Customer Two', role: 'user' } }),
}));

import PayBill from './PayBill';
import type { Bill } from '../services/billService';
import type { PaymentResult, PaymentService } from '../services/paymentService';

const bill: Bill = {
  id: 'B-C002-2026-11', userId: 'C002', meterId: 'M0003', month: 'November 2026', monthKey: '2026-11',
  amount: 2629, units: 326.95, dueDate: '2026-12-10', status: 'Pending', tariffType: 'legacy',
  energyCharge: null, fixedCharge: null, tax: null, lateFee: null,
};
const meter = { id: 'M0003', meterNumber: 'ESY-MTR-10003', userId: 'C002', status: 'Active' };

const result = (outcome: 'success' | 'failure'): PaymentResult => ({
  outcome,
  transactionId: 'MOCKTXN-1',
  amount: 2629,
  method: 'UPI',
  message: outcome === 'success' ? 'Payment successful. Your bill has been marked as paid.' : 'The UPI request was declined. No money was deducted.',
  warnings: [],
  payment: {
    id: 'PAY-MOCKTXN-1', userId: 'C002', billId: bill.id, amount: 2629, method: 'UPI',
    status: outcome === 'success' ? 'Paid' : 'Failed',
    ...(outcome === 'success' ? { paidAt: '2026-12-10T05:00:00.000Z' } : { attemptedAt: '2026-12-10T05:00:00.000Z' }),
  },
});

const renderPage = async (service: PaymentService, current: Bill = bill) => {
  getBillDetails.mockResolvedValueOnce({ bill: current, meter, readings: [] });
  render(
    <MemoryRouter initialEntries={[`/user/bills/${current.id}/pay`]}>
      <Routes>
        <Route path="/user/bills/:billId/pay" element={<PayBill service={service} />} />
      </Routes>
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.getByText('Pay Bill')).toBeInTheDocument());
};

const fakeService = (payBill: PaymentService['payBill']): PaymentService => ({ payBill, isProcessing: () => false });

beforeEach(() => {
  getBillDetails.mockReset();
  downloadPaymentReceipt.mockReset();
});

describe('Pay Bill screen', () => {
  it('shows the bill summary and the payable amount from the shared billing logic', async () => {
    await renderPage(fakeService(vi.fn()));

    expect(screen.getByText('B-C002-2026-11')).toBeInTheDocument();
    expect(screen.getByText('ESY-MTR-10003')).toBeInTheDocument();
    expect(screen.getByText('326.95 kWh')).toBeInTheDocument();
    expect(screen.getByText('Not applicable')).toBeInTheDocument();
    expect(screen.getByTestId('total-payable')).toHaveTextContent('₹2,629.00');
    expect(screen.getByText(/no card, UPI or bank details are collected/)).toBeInTheDocument();
  });

  it('requires a payment method and sends the selected one', async () => {
    const payBill = vi.fn().mockResolvedValue(result('success'));
    await renderPage(fakeService(payBill));

    const payButton = screen.getByRole('button', { name: /Pay Now/ });
    expect(payButton).toBeDisabled();
    expect(screen.getAllByRole('radio').map((radio) => (radio as HTMLInputElement).value))
      .toEqual(['UPI', 'Debit Card', 'Credit Card', 'Net Banking']);

    fireEvent.click(screen.getByRole('radio', { name: /Net Banking/ }));
    expect(payButton).toBeEnabled();
    fireEvent.click(payButton);

    await waitFor(() => expect(payBill).toHaveBeenCalledWith(expect.objectContaining({ billId: 'B-C002-2026-11', userId: 'C002', method: 'Net Banking' })));
  });

  it('shows processing, disables Pay Now and ignores rapid repeated clicks', async () => {
    let finish!: (value: PaymentResult) => void;
    const payBill = vi.fn(() => new Promise<PaymentResult>((resolve) => { finish = resolve; }));
    await renderPage(fakeService(payBill));

    fireEvent.click(screen.getByRole('radio', { name: /UPI/ }));
    const payButton = screen.getByRole('button', { name: /Pay Now/ });
    fireEvent.click(payButton);
    fireEvent.click(payButton);
    fireEvent.click(payButton);

    expect(await screen.findByText(/Processing your payment/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Processing...' })).toBeDisabled();
    expect(payBill).toHaveBeenCalledTimes(1);

    await act(async () => finish(result('success')));
    expect(await screen.findByText('Payment Successful')).toBeInTheDocument();
  });

  it('enables the receipt download after a successful payment', async () => {
    downloadPaymentReceipt.mockResolvedValue({});
    await renderPage(fakeService(vi.fn().mockResolvedValue(result('success'))));

    fireEvent.click(screen.getByRole('radio', { name: /UPI/ }));
    fireEvent.click(screen.getByRole('button', { name: /Pay Now/ }));

    expect(await screen.findByText('Payment Successful')).toBeInTheDocument();
    expect(screen.getByText('MOCKTXN-1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Download Receipt/ }));
    await waitFor(() => expect(downloadPaymentReceipt).toHaveBeenCalledWith('PAY-MOCKTXN-1', 'C002'));
  });

  it('shows a failure without a receipt and lets the customer retry', async () => {
    const payBill = vi.fn().mockResolvedValueOnce(result('failure')).mockResolvedValueOnce(result('success'));
    await renderPage(fakeService(payBill));

    fireEvent.click(screen.getByRole('radio', { name: /UPI/ }));
    fireEvent.click(screen.getByRole('button', { name: /Pay Now/ }));

    expect(await screen.findByText('Payment Failed')).toBeInTheDocument();
    expect(screen.getByText(/declined/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Download Receipt/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry Payment' }));
    fireEvent.click(screen.getByRole('button', { name: /Pay Now/ }));
    expect(await screen.findByText('Payment Successful')).toBeInTheDocument();
    expect(payBill).toHaveBeenCalledTimes(2);
  });

  it('does not offer payment for a bill that is already paid', async () => {
    const payBill = vi.fn();
    await renderPage(fakeService(payBill), { ...bill, status: 'Paid' });

    expect(screen.getByText('This bill has already been paid')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Pay Now/ })).not.toBeInTheDocument();
    expect(payBill).not.toHaveBeenCalled();
  });
});
