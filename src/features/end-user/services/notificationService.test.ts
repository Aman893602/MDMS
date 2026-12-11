import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGet, apiPatch, apiPost } = vi.hoisted(() => ({ apiGet: vi.fn(), apiPatch: vi.fn(), apiPost: vi.fn() }));
vi.mock('../../../services/http', () => ({ default: { get: apiGet, patch: apiPatch, post: apiPost } }));

import { RecordNotFoundError } from './ownership';
import {
  getNotificationPreferences,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  updateNotificationPreferences,
} from './notificationService';
import type { Notification } from '../types/notifications';

const note = (id: string, userId: string, isRead = false): Notification => ({
  id, userId, type: 'MeterAlert', title: 't', message: 'm', isRead, status: isRead ? 'Read' : 'Unread', createdAt: '2026-12-10T00:00:00Z',
});

beforeEach(() => {
  apiGet.mockReset();
  apiPatch.mockReset();
  apiPost.mockReset();
  apiPatch.mockImplementation(async (url: string, body: object) => ({ data: { id: url.split('/').pop(), ...body } }));
  apiPost.mockResolvedValue({ data: {} });
  localStorage.setItem('mdms.session', JSON.stringify({ id: 'C002', name: 'Customer Two', role: 'user' }));
});

describe('mark notification as read - ownership', () => {
  it('marks the customer\'s own notification as read', async () => {
    apiGet.mockResolvedValueOnce({ data: note('N1', 'C002') });

    const updated = await markNotificationAsRead('N1', 'C002');

    expect(apiGet).toHaveBeenCalledWith('/notifications/N1');
    expect(apiPatch).toHaveBeenCalledWith('/notifications/N1', { isRead: true, status: 'Read' });
    expect(updated).toMatchObject({ isRead: true, status: 'Read' });
  });

  it('refuses another customer\'s notification and never modifies it', async () => {
    apiGet.mockResolvedValueOnce({ data: note('N9', 'C003') });

    await expect(markNotificationAsRead('N9', 'C002')).rejects.toBeInstanceOf(RecordNotFoundError);
    expect(apiPatch).not.toHaveBeenCalled();
  });

  it('reports a missing notification or user as not found', async () => {
    apiGet.mockRejectedValueOnce(Object.assign(new Error('404'), { response: { status: 404 } }));
    await expect(markNotificationAsRead('NX', 'C002')).rejects.toBeInstanceOf(RecordNotFoundError);
    await expect(markNotificationAsRead('N1', '')).rejects.toBeInstanceOf(RecordNotFoundError);
    expect(apiPatch).not.toHaveBeenCalled();
  });

  it('mark all only touches the customer\'s unread notifications', async () => {
    apiGet.mockImplementation(async (url: string) => ({ data: note(url.split('/').pop() as string, 'C002') }));

    await markAllNotificationsAsRead([note('N1', 'C002'), note('N2', 'C002', true), note('N3', 'C003')], 'C002');

    expect(apiPatch).toHaveBeenCalledTimes(1);
    expect(apiPatch).toHaveBeenCalledWith('/notifications/N1', { isRead: true, status: 'Read' });
  });
});

describe('notification preferences', () => {
  it('loads the customer\'s saved preferences only', async () => {
    apiGet.mockResolvedValueOnce({ data: [{ id: 'NP-C003', userId: 'C003', emailEnabled: false, smsEnabled: true, updatedAt: '' }] });
    const fallback = await getNotificationPreferences('C002');
    expect(fallback).toMatchObject({ id: '', userId: 'C002', emailEnabled: true, smsEnabled: false });

    apiGet.mockResolvedValueOnce({ data: [{ id: 'NP-C002', userId: 'C002', emailEnabled: false, smsEnabled: true, updatedAt: '' }] });
    expect(await getNotificationPreferences('C002')).toMatchObject({ id: 'NP-C002', emailEnabled: false, smsEnabled: true });
  });

  it('saves only the two flags and records an audit entry', async () => {
    const saved = await updateNotificationPreferences(
      { id: 'NP-C002', userId: 'C002', emailEnabled: true, smsEnabled: false, updatedAt: '' },
      { emailEnabled: false, smsEnabled: true, userId: 'C999', id: 'X' } as never
    );

    const [, body] = apiPatch.mock.calls[0];
    expect(apiPatch.mock.calls[0][0]).toBe('/notificationPreferences/NP-C002');
    expect(Object.keys(body).sort()).toEqual(['emailEnabled', 'smsEnabled', 'updatedAt']);
    expect(body).toMatchObject({ emailEnabled: false, smsEnabled: true });
    expect(saved).toMatchObject({ emailEnabled: false, smsEnabled: true });
    expect(apiPost).toHaveBeenCalledWith('/auditLogs', expect.objectContaining({
      actorId: 'C002', actorRole: 'Customer', action: 'Notification preferences updated', result: 'Success', details: 'Email off, SMS on.',
    }));
  });

  it('creates the preference row once when none exists yet', async () => {
    apiGet.mockResolvedValueOnce({ data: [] });
    apiPost.mockResolvedValueOnce({ data: { id: 'new', userId: 'C002', emailEnabled: true, smsEnabled: true } });

    await updateNotificationPreferences({ id: '', userId: 'C002', emailEnabled: true, smsEnabled: false, updatedAt: '' }, { emailEnabled: true, smsEnabled: true });

    expect(apiPost.mock.calls.filter(([url]) => url === '/notificationPreferences')).toHaveLength(1);
  });
});
