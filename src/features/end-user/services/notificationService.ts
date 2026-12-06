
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

  // Create default preferences if no record exists
  const defaultPreferences = {
    id: `NP-${userId}`,
    userId,
    emailEnabled: true,
    smsEnabled: false,
    updatedAt: new Date().toISOString(),
  };

  const createResponse = await API.post<NotificationPreferences>(
    "/notificationPreferences",
    defaultPreferences
  );

  return createResponse.data;
};

// Save updated preferences
export const updateNotificationPreferences = async (
  preferenceId: string,
  updates: Pick<
    NotificationPreferences,
    "emailEnabled" | "smsEnabled"
  >
): Promise<NotificationPreferences> => {
  const response = await API.patch<NotificationPreferences>(
    `/notificationPreferences/${preferenceId}`,
    {
      ...updates,
      updatedAt: new Date().toISOString(),
    }
  );

  return response.data;
};
