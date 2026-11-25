import API from "../../../services/http";
import type { Zone } from "../types/zone";

export const getZones = () => API.get<Zone[]>("/zones");

export const getZoneById = (id: string) =>
  API.get<Zone>(`/zones/${id}`);

export const getZoneByAdminId = (adminId: string) =>
  API.get<Zone[]>(`/zones?adminId=${adminId}`);