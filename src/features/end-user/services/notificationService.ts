
import API from "../../../services/http";

import type {
  Notification,
  NotificationPreferences,
} from "../types/notifications";

import { assertOwnedBy, onlyOwnedBy, RecordNotFoundError } from "./ownership";
import { recordEndUserAudit } from "./auditService";

const isNotFound = (error: unknown) =>
  (error as { response?: { status?: number } })?.response?.status === 404;

export const getUserNotifications = async (
  userId: string
): Promise<Notification[]> => {
  const response = await API.get<Notification[]>("/notifications", {
    params: { userId },
  });

  return onlyOwnedBy(response.data, userId).sort(
    (a, b) =>
      new Date(b.createdAt).getTime() -
      new Date(a.createdAt).getTime()
  );
};

// Marks one notification as read, only if it belongs to the signed-in user.
// The current record is read first; a notification owned by someone else (or
// one that does not exist) is reported as "not found" and never modified.
// Browser-side check only: JSON Server itself does not enforce ownership.
export const markNotificationAsRead = async (
  notificationId: string,
  userId: string
): Promise<Notification> => {
  if (!notificationId || !userId) {
    throw new RecordNotFoundError("Notification");
  }

  let current: Notification;

  try {
    const response = await API.get<Notification>(
      `/notifications/${encodeURIComponent(notificationId)}`
    );
    current = response.data;
  } catch (error) {
    if (isNotFound(error)) throw new RecordNotFoundError("Notification");
    throw error;
  }

  const owned = assertOwnedBy(current, userId, "Notification");

  if (owned.isRead) {
    return owned;
  }

  const response = await API.patch<Notification>(
    `/notifications/${encodeURIComponent(owned.id)}`,
    {
      isRead: true,
      status: "Read",
    }
  );

  return response.data;
};

// Marks the user's unread notifications as read. Notifications owned by
// anyone else are ignored.
export const markAllNotificationsAsRead = async (
  notifications: Notification[],
  userId: string
): Promise<void> => {
  const unreadNotifications = onlyOwnedBy(notifications, userId).filter(
    (notification) => !notification.isRead
  );

  await Promise.all(
    unreadNotifications.map((notification) =>
      markNotificationAsRead(notification.id, userId)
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

  const saved = onlyOwnedBy(response.data, userId);

  if (saved.length > 0) {
    return saved[0];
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

type PreferenceFlags = Pick<NotificationPreferences, "emailEnabled" | "smsEnabled">;

// Save updated preferences. Only the two flags can change, never id or userId.
export const updateNotificationPreferences = async (
  preference: NotificationPreferences,
  updates: PreferenceFlags
): Promise<NotificationPreferences> => {
  const changes: PreferenceFlags = {
    emailEnabled: Boolean(updates.emailEnabled),
    smsEnabled: Boolean(updates.smsEnabled),
  };

  const saved = await savePreferences(preference, changes);

  await recordEndUserAudit({
    actorId: preference.userId,
    action: "Notification preferences updated",
    resourceType: "NotificationPreferences",
    resourceId: saved.id || preference.userId,
    result: "Success",
    details: `Email ${changes.emailEnabled ? "on" : "off"}, SMS ${changes.smsEnabled ? "on" : "off"}.`,
  });

  return saved;
};

const savePreferences = async (
  preference: NotificationPreferences,
  updates: PreferenceFlags
): Promise<NotificationPreferences> => {
  if (!preference.id) {
    // Recheck before creating so an intervening save is reused.
    const current = await API.get<NotificationPreferences[]>('/notificationPreferences', { params: { userId: preference.userId } });
    const existing = onlyOwnedBy(current.data, preference.userId)[0];
    if (existing) return savePreferences(existing, updates);
    return (await API.post<NotificationPreferences>('/notificationPreferences', { userId: preference.userId, ...updates, updatedAt: new Date().toISOString() })).data;
  }
  const response = await API.patch<NotificationPreferences>(
    `/notificationPreferences/${encodeURIComponent(preference.id)}`,
    {
      ...updates,
      updatedAt: new Date().toISOString(),
    }
  );

  return response.data;
};
