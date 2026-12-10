
export type NotificationStatus = "Read" | "Unread";

export type NotificationType =
  | "PaymentReceived"
  | "PaymentFailed"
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
  // Optional references (Phase 3). Older notifications do not have them.
  billId?: string;
  meterId?: string;
  alertId?: string;
  paymentId?: string;
  transactionId?: string;
}

export interface NotificationPreferences {
  id: string;
  userId: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
  updatedAt: string;
}
