import API from "../../../services/http";

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  zoneId: string;
}

export interface Zone {
  id: string;
  name: string;
}

export const getUserById = (userId: string) => {
  return API.get<User>(`/users/${userId}`);
};

export const getZoneById = (zoneId: string) => {
  return API.get<Zone>(`/zones/${zoneId}`);
};