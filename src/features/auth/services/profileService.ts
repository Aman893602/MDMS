import API from '../../../services/http';
import { demoUsers, selectedRole } from '../../../shared/layout/navigation';

interface Profile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  zoneName: string;
}
export async function getProfile(signal?: AbortSignal): Promise<Profile> {
  const response = await API.get<Profile>(`/users/${demoUsers[selectedRole()]}`, { signal });
  return response.data;
}
