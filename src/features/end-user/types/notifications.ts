
export type NotificationStatus = "Read" | "Unread";

export type NotificationType =
  | "PaymentReceived"
  | "PaymentReminder"
  | "MeterAlert"
  | "BillGenerated";

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  status: NotificationStatus;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPreferences {
  id: string;
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  updatedAt: string;
}
