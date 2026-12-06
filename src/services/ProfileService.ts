
import API from "./http";

export interface Profile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  zoneId?: string;
  zoneName?: string;
  status?: string;
}

export interface UpdateProfileData {
  name: string;
  phone: string;
}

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

export async function updateProfile(
  userId: string,
  profileData: UpdateProfileData
): Promise<Profile> {
  const response = await API.patch<Profile>(
    `/users/${userId}`,
    profileData
  );

  return response.data;
}
