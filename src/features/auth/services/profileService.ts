
import API from "../../../services/http";
import { saveEnterprise } from '../../enterprise/services/enterpriseService';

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

// Update customer profile
export async function updateProfile(
  userId: string,
  profileData: UpdateProfileData
): Promise<Profile> {
  const session = JSON.parse(localStorage.getItem('mdms.session') || '{}');
  if (session.role === 'enterprise') {
    const current = await getProfile(userId);
    return saveEnterprise(`/users/${userId}`, { ...profileData, email: current.email });
  }
  const response = await API.patch<Profile>(
    `/users/${userId}`,
    profileData
  );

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
}
