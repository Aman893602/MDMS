import API from "../../../services/http";

export interface ZoneNotification {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  status: "Read" | "Unread";
  isRead: boolean;
  createdAt: string;
}

export const getNotificationsForAdmin = (adminId: string) =>
  API.get<ZoneNotification[]>(`/notifications?userId=${encodeURIComponent(adminId)}`).then((response) => ({
    ...response,
    data: [...response.data].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }));

export async function getNotificationsForZoneAdmin(adminId: string, zoneId: string) {
  const [owned, meters] = await Promise.all([
    API.get<ZoneNotification[]>("/notifications", { params: { userId: adminId } }),
    API.get<Array<{ customerId?: string; ownerId?: string; userId?: string; zoneId: string }>>("/meters", { params: { zoneId } }),
  ]);
  const customerIds = new Set(meters.data.map((meter) => meter.customerId ?? meter.ownerId ?? meter.userId).filter(Boolean));
  const notifications = await API.get<ZoneNotification[]>("/notifications");
  const scoped = notifications.data.filter((notification) =>
    notification.userId === adminId || customerIds.has(notification.userId),
  );
  return {
    data: [...owned.data, ...scoped].filter((item, index, list) => list.findIndex((candidate) => candidate.id === item.id) === index)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export async function createZoneNotification(
  actorId: string,
  input: { type: string; title: string; message: string },
) {
  const notification: ZoneNotification = {
    id: `ZN-${Date.now()}-${actorId}`,
    userId: actorId,
    type: input.type,
    title: input.title,
    message: input.message,
    status: "Unread",
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  return API.post<ZoneNotification>("/notifications", notification);
}

export async function setNotificationRead(adminId: string, notificationId: string, isRead: boolean) {
  const notification = await API.get<ZoneNotification[]>("/notifications", {
    params: { id: notificationId, userId: adminId },
  });
  if (!notification.data.length) throw new Error("This notification does not belong to your account.");
  return API.patch<ZoneNotification>(`/notifications/${encodeURIComponent(notificationId)}`, {
    isRead,
    status: isRead ? "Read" : "Unread",
  });
}
