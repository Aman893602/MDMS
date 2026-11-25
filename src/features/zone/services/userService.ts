import API from "../../../services/http";
import type { User } from "../types/user";

export const getUsers = () => API.get<User[]>("/users");

export const getUserById = (id: string) =>
  API.get<User>(`/users/${id}`);

export const getUsersByZone = (zoneId: string) =>
  API.get<User[]>(`/users?zoneId=${zoneId}`);

export const getCustomersByZone = (zoneId: string) =>
  API.get<User[]>(`/users?zoneId=${zoneId}&role=Customer`);