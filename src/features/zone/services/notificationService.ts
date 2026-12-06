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

export const setNotificationRead = (notificationId: string, isRead: boolean) =>
  API.patch<ZoneNotification>(`/notifications/${encodeURIComponent(notificationId)}`, {
    isRead,
    status: isRead ? "Read" : "Unread",
  });
