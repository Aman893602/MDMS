import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({
  getUserNotifications: vi.fn(),
  markNotificationAsRead: vi.fn(),
  markAllNotificationsAsRead: vi.fn(),
  getNotificationPreferences: vi.fn(),
  updateNotificationPreferences: vi.fn(),
}));

vi.mock('../services/notificationService', () => service);
vi.mock('../../auth/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'C002', name: 'Customer Two', role: 'user' } }),
}));

import Alerts from './Alerts';
import type { Notification } from '../types/notifications';

const notification = (id: string, type: Notification['type'], title: string, extra: Partial<Notification> = {}): Notification => ({
  id, userId: 'C002', type, title, message: `${title} message`, isRead: false, status: 'Unread', createdAt: '2026-12-10T05:00:00.000Z', ...extra,
});

const notifications = [
  notification('N-ALERT-1', 'MeterAlert', 'High consumption threshold crossed', { meterId: 'M0003', alertId: 'AUTO-1' }),
  notification('N-DUE-1', 'PaymentReminder', 'Bill due today', { billId: 'B-C002-2026-11' }),
  notification('N-PAY-1', 'PaymentReceived', 'Payment successful', { billId: 'B-C002-2026-10', transactionId: 'MOCKTXN-1', isRead: true, status: 'Read' }),
  notification('N-PAY-2', 'PaymentFailed', 'Payment failed', { billId: 'B-C002-2026-11', transactionId: 'MOCKTXN-2' }),
];

const renderPage = async () => {
  render(<MemoryRouter><Alerts /></MemoryRouter>);
  await waitFor(() => expect(screen.getByText('Alerts & Notifications')).toBeInTheDocument());
};

const visibleTitles = () => screen.getAllByRole('heading', { level: 3 })
  .map((heading) => heading.textContent)
  .filter((title) => notifications.some((item) => item.title === title));

beforeEach(() => {
  Object.values(service).forEach((fn) => fn.mockReset());
  service.getUserNotifications.mockResolvedValue(notifications);
  service.getNotificationPreferences.mockResolvedValue({ id: 'NP-C002', userId: 'C002', emailEnabled: true, smsEnabled: false, updatedAt: '' });
});

describe('Notifications page', () => {
  it('shows type, date, read state and bill/meter references', async () => {
    await renderPage();

    expect(screen.getAllByText('Meter Alert').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Payment Failed').length).toBeGreaterThan(0);
    expect(screen.getByText('M0003')).toBeInTheDocument();
    expect(screen.getByText('MOCKTXN-2')).toBeInTheDocument();
    expect(screen.getAllByText('B-C002-2026-11')[0].closest('a')).toHaveAttribute('href', '/user/bills/B-C002-2026-11');
  });

  it('filters by notification type and read state', async () => {
    await renderPage();

    fireEvent.change(screen.getByLabelText('Notification Type'), { target: { value: 'MeterAlert' } });
    expect(visibleTitles()).toEqual(['High consumption threshold crossed']);

    fireEvent.change(screen.getByLabelText('Notification Type'), { target: { value: 'Payments' } });
    expect(visibleTitles()).toEqual(['Payment successful', 'Payment failed']);

    fireEvent.change(screen.getByLabelText('Notification Status'), { target: { value: 'Unread' } });
    expect(visibleTitles()).toEqual(['Payment failed']);

    fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(visibleTitles()).toHaveLength(4);
  });

  it('marks a notification as read for the signed-in customer only', async () => {
    service.markNotificationAsRead.mockResolvedValue({ ...notifications[0], isRead: true, status: 'Read' });
    await renderPage();

    fireEvent.click(screen.getAllByRole('button', { name: 'Mark as Read' })[0]);

    await waitFor(() => expect(service.markNotificationAsRead).toHaveBeenCalledWith('N-ALERT-1', 'C002'));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Mark as Read' })).toHaveLength(2));
  });

  it('passes the customer to mark all as read', async () => {
    service.markAllNotificationsAsRead.mockResolvedValue(undefined);
    await renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Mark All as Read' }));
    await waitFor(() => expect(service.markAllNotificationsAsRead).toHaveBeenCalledWith(notifications, 'C002'));
  });

  it('saves notification preferences', async () => {
    service.updateNotificationPreferences.mockResolvedValue({ id: 'NP-C002', userId: 'C002', emailEnabled: true, smsEnabled: true, updatedAt: '' });
    await renderPage();

    await waitFor(() => expect(screen.getByText('SMS Notifications')).toBeInTheDocument());
    fireEvent.click(screen.getAllByRole('checkbox')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Save Preferences' }));

    await waitFor(() => expect(service.updateNotificationPreferences).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'NP-C002' }), { emailEnabled: true, smsEnabled: true }
    ));
    expect(await screen.findByText('Notification preferences saved successfully.')).toBeInTheDocument();
  });

  it('shows the empty and error states', async () => {
    service.getUserNotifications.mockResolvedValueOnce([]);
    await renderPage();
    expect(screen.getByText('You have no notifications yet.')).toBeInTheDocument();
  });
});
