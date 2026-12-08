
import API from "../../../services/http";

import type {
  Notification,
  NotificationPreferences,
} from "../types/notifications";

export const getUserNotifications = async (
  userId: string
): Promise<Notification[]> => {
  const response = await API.get<Notification[]>("/notifications", {
    params: { userId },
  });

  return response.data.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() -
      new Date(a.createdAt).getTime()
  );
};

export const markNotificationAsRead = async (
  notificationId: string
): Promise<Notification> => {
  const response = await API.patch<Notification>(
    `/notifications/${notificationId}`,
    {
      isRead: true,
      status: "Read",
    }
  );

  return response.data;
};

export const markAllNotificationsAsRead = async (
  notifications: Notification[]
): Promise<void> => {
  const unreadNotifications = notifications.filter(
    (notification) => !notification.isRead
  );

  await Promise.all(
    unreadNotifications.map((notification) =>
      markNotificationAsRead(notification.id)
    )
  );
};

// Load saved preferences for a customer
export const getNotificationPreferences = async (
  userId: string
): Promise<NotificationPreferences> => {
  const response = await API.get<NotificationPreferences[]>(
    "/notificationPreferences",
    {
      params: { userId },
    }
  );

  if (response.data.length > 0) {
    return response.data[0];
  }

  // Reading must not create a row: React can load the same screen twice.
  const defaultPreferences = {
    id: '',
    userId,
    emailEnabled: true,
    smsEnabled: false,
    updatedAt: new Date().toISOString(),
  };

  return defaultPreferences;
};

// Save updated preferences
export const updateNotificationPreferences = async (
  preference: NotificationPreferences,
  updates: Pick<
    NotificationPreferences,
    "emailEnabled" | "smsEnabled"
  >
): Promise<NotificationPreferences> => {
  if (!preference.id) {
    // Recheck before creating so an intervening save is reused.
    const current = await API.get<NotificationPreferences[]>('/notificationPreferences', { params: { userId: preference.userId } });
    if (current.data[0]) return updateNotificationPreferences(current.data[0], updates);
    return (await API.post<NotificationPreferences>('/notificationPreferences', { userId: preference.userId, ...updates, updatedAt: new Date().toISOString() })).data;
  }
  const response = await API.patch<NotificationPreferences>(
    `/notificationPreferences/${preference.id}`,
    {
      ...updates,
      updatedAt: new Date().toISOString(),
    }
  );

  return response.data;
};
