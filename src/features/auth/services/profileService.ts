
import API from "../../../services/http";
import { saveEnterprise } from '../../enterprise/services/enterpriseService';
import { recordEndUserAudit } from '../../end-user/services/auditService';

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  zoneId?: string;
  zoneName?: string;
  status?: string;
  password?: string;
}

export interface UpdateProfileData {
  name: string;
  phone: string;
}

// Fetch customer profile
export async function getProfile(
  userId: string,
  signal?: AbortSignal
): Promise<Profile> {
  const response = await API.get<Profile>(
    `/users/${userId}`,
    { signal }
  );

  return response.data;
}

/**
 * Validates and keeps only the editable profile fields (name and phone).
 * Protected fields such as id, email, role, zoneId, status and password are
 * never sent, even if a caller passes them.
 */
export function sanitizeProfileUpdate(profileData: UpdateProfileData): UpdateProfileData {
  const name = String(profileData?.name ?? '').trim();
  const phone = String(profileData?.phone ?? '').trim();
  if (name.length < 2 || name.length > 100) throw new Error('Please enter a valid name.');
  if (!/^\+?[0-9\-\s]{10,18}$/.test(phone)) throw new Error('Please enter a valid phone number.');
  return { name, phone };
}

// Update customer profile
export async function updateProfile(
  userId: string,
  profileData: UpdateProfileData
): Promise<Profile> {
  const changes = sanitizeProfileUpdate(profileData);
  const session = JSON.parse(localStorage.getItem('mdms.session') || '{}');
  if (session.role === 'enterprise') {
    const current = await getProfile(userId);
    return saveEnterprise(`/users/${userId}`, { ...changes, email: current.email });
  }
  const response = await API.patch<Profile>(
    `/users/${userId}`,
    changes
  );

  if (session.role === 'user') {
    await recordEndUserAudit({
      actorId: userId,
      actorName: changes.name,
      action: 'Profile updated',
      resourceType: 'User',
      resourceId: userId,
      result: 'Success',
      details: 'Name and phone number saved from Profile & Settings.',
    });
  }

  return response.data;
}

// Change customer password
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const session = JSON.parse(localStorage.getItem('mdms.session') || '{}');
  if (session.role === 'enterprise') {
    await saveEnterprise('/password', { currentPassword, newPassword });
    return;
  }
  // Fetch existing customer record
  const response = await API.get<{ password: string }>(
    `/users/${userId}`
  );

  // Verify current password
  if (response.data.password !== currentPassword) {
    if (session.role === 'user') {
      await recordEndUserAudit({
        actorId: userId,
        action: 'Password change',
        resourceType: 'User',
        resourceId: userId,
        result: 'Failed',
        details: 'Current password was incorrect.',
      });
    }
    throw new Error("Current password is incorrect.");
  }

  // Prevent reusing the same password
  if (currentPassword === newPassword) {
    throw new Error(
      "New password must be different from the current password."
    );
  }

  // Update password
  await API.patch(`/users/${userId}`, {
    password: newPassword,
  });

  if (session.role === 'user') {
    await recordEndUserAudit({
      actorId: userId,
      action: 'Password change',
      resourceType: 'User',
      resourceId: userId,
      result: 'Success',
      details: 'Password changed from Profile & Settings.',
    });
  }
}
