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
