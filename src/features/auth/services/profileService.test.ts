import { beforeEach, describe, expect, it, vi } from 'vitest';

const { apiGet, apiPatch, apiPost } = vi.hoisted(() => ({ apiGet: vi.fn(), apiPatch: vi.fn(), apiPost: vi.fn() }));
vi.mock('../../../services/http', () => ({ default: { get: apiGet, patch: apiPatch, post: apiPost } }));
vi.mock('../../enterprise/services/enterpriseService', () => ({ saveEnterprise: vi.fn() }));

import { changePassword, sanitizeProfileUpdate, updateProfile } from './profileService';

beforeEach(() => {
  apiGet.mockReset();
  apiPatch.mockReset();
  apiPost.mockReset();
  apiPatch.mockImplementation(async (url: string, body: object) => ({ data: { id: url.split('/').pop(), ...body } }));
  apiPost.mockResolvedValue({ data: {} });
  localStorage.setItem('mdms.session', JSON.stringify({ id: 'C002', name: 'Customer Two', role: 'user' }));
});

describe('profile validation', () => {
  it('accepts a valid name and phone, trimmed', () => {
    expect(sanitizeProfileUpdate({ name: '  Customer Two ', phone: ' +91-9100000001 ' }))
      .toEqual({ name: 'Customer Two', phone: '+91-9100000001' });
  });

  it.each([
    [{ name: 'A', phone: '+91-9100000001' }, 'Please enter a valid name.'],
    [{ name: 'Customer', phone: '12345' }, 'Please enter a valid phone number.'],
    [{ name: 'Customer', phone: 'call me maybe' }, 'Please enter a valid phone number.'],
  ])('rejects %j', (input, message) => {
    expect(() => sanitizeProfileUpdate(input)).toThrow(message);
  });
});

describe('protected profile fields', () => {
  it('sends only name and phone even if protected fields are passed', async () => {
    await updateProfile('C002', {
      name: 'Customer Two', phone: '+91-9100000001',
      id: 'C999', role: 'EnterpriseAdmin', email: 'x@y.z', zoneId: 'Z004', status: 'Active', password: 'p',
    } as never);

    expect(apiPatch).toHaveBeenCalledTimes(1);
    expect(apiPatch).toHaveBeenCalledWith('/users/C002', { name: 'Customer Two', phone: '+91-9100000001' });
  });

  it('does not save an invalid profile', async () => {
    await expect(updateProfile('C002', { name: 'Customer', phone: 'abc' })).rejects.toThrow('valid phone');
    expect(apiPatch).not.toHaveBeenCalled();
  });
});

describe('profile audit events', () => {
  it('records a customer profile update', async () => {
    await updateProfile('C002', { name: 'Customer Two', phone: '+91-9100000001' });
    expect(apiPost).toHaveBeenCalledWith('/auditLogs', expect.objectContaining({
      actorId: 'C002', actorRole: 'Customer', action: 'Profile updated', resourceType: 'User', resourceId: 'C002', result: 'Success',
    }));
  });

  it('records successful and failed password changes without storing passwords', async () => {
    apiGet.mockResolvedValue({ data: { password: 'Current1' } });

    await expect(changePassword('C002', 'Wrong1', 'NewPass1')).rejects.toThrow('incorrect');
    await changePassword('C002', 'Current1', 'NewPass1');

    const entries = apiPost.mock.calls.filter(([url]) => url === '/auditLogs').map(([, entry]) => entry);
    expect(entries.map((entry) => [entry.action, entry.result])).toEqual([
      ['Password change', 'Failed'],
      ['Password change', 'Success'],
    ]);
    expect(JSON.stringify(entries)).not.toMatch(/Current1|NewPass1|Wrong1/);
  });
});
