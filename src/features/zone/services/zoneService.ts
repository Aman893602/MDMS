import API from "../../../services/http";
import type { Zone } from "../types/zone";

export async function getZoneForAdmin(adminId: string, zoneId: string) {
  const response = await API.get<Zone[]>("/zones", {
    params: { adminId, id: zoneId },
  });
  const zone = response.data[0];
  if (response.data.length !== 1 || !zone || zone.adminId !== adminId || zone.id !== zoneId) {
    throw new Error("The session is not assigned to this zone.");
  }
  return { ...response, data: zone };
}