
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/context/AuthContext";
import { RecordNotFoundError } from "../services/ownership";

import {
  getUserNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  getNotificationPreferences,
  updateNotificationPreferences,
} from "../services/notificationService";

import type {
  Notification,
  NotificationPreferences,
} from "../types/notifications";

import "./Alerts.css";

type ReadFilter = "All" | "Read" | "Unread";
type TypeFilter = "All" | "MeterAlert" | "BillGenerated" | "PaymentReminder" | "Payments";

const TYPE_FILTERS: Array<{ value: TypeFilter; label: string }> = [
  { value: "All", label: "All Types" },
  { value: "MeterAlert", label: "Meter Alerts" },
  { value: "BillGenerated", label: "New Bills" },
  { value: "PaymentReminder", label: "Payment Reminders" },
  { value: "Payments", label: "Payments" },
];

const matchesType = (type: string, filter: TypeFilter) =>
  filter === "All" ||
  (filter === "Payments"
    ? type === "PaymentReceived" || type === "PaymentFailed"
    : type === filter);

const formatDate = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const getNotificationLabel = (type: string) => {
  const labels: Record<string, string> = {
    PaymentReceived: "Payment Received",
    PaymentFailed: "Payment Failed",
    PaymentReminder: "Payment Reminder",
    MeterAlert: "Meter Alert",
    BillGenerated: "Bill Generated",
  };

  return labels[type] || type;
};

const Alerts = () => {
  const { user } = useAuth();
  const userId = user?.id;

  const [notifications, setNotifications] = useState<Notification[]>([]);

  const [preferences, setPreferences] =
    useState<NotificationPreferences | null>(null);

  const [readFilter, setReadFilter] = useState<ReadFilter>("All");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("All");

  const [loading, setLoading] = useState(true);
  const [preferencesLoading, setPreferencesLoading] = useState(true);

  const [savingPreferences, setSavingPreferences] = useState(false);
  const [preferencesDirty, setPreferencesDirty] = useState(false);

  const [error, setError] = useState("");
  const [preferencesError, setPreferencesError] = useState("");
  const [preferencesSuccess, setPreferencesSuccess] = useState("");

  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Fetch customer notifications
  const fetchNotifications = useCallback(async () => {
    if (!userId) {
      setNotifications([]);
      setError("Unable to identify the logged-in customer.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await getUserNotifications(userId);
      setNotifications(data);
    } catch (err) {
      console.error("Failed to fetch notifications:", err);
      setError("Unable to load notifications. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // Fetch customer notification preferences
  const fetchPreferences = useCallback(async () => {
    if (!userId) {
      setPreferences(null);
      setPreferencesError(
        "Unable to identify the logged-in customer."
      );
      setPreferencesLoading(false);
      return;
    }

    try {
      setPreferencesLoading(true);
      setPreferencesError("");

      const data = await getNotificationPreferences(userId);

      setPreferences(data);
      setPreferencesDirty(false);
    } catch (err) {
      console.error("Failed to load notification preferences:", err);

      setPreferencesError(
        "Unable to load notification preferences. Please try again."
      );
    } finally {
      setPreferencesLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    // Fetch functions start their state updates asynchronously after network requests.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchNotifications();
    fetchPreferences();
  }, [fetchNotifications, fetchPreferences]);

  // Notification summary
  const summary = useMemo(
    () => ({
      total: notifications.length,
      unread: notifications.filter((item) => !item.isRead).length,
      read: notifications.filter((item) => item.isRead).length,
      payment: notifications.filter(
        (item) => item.type === "PaymentReminder"
      ).length,
    }),
    [notifications]
  );

  // Apply read/unread and type filters
  const filteredNotifications = useMemo(
    () =>
      notifications.filter((item) => {
        if (!matchesType(item.type, typeFilter)) return false;
        if (readFilter === "Read") return item.isRead;
        if (readFilter === "Unread") return !item.isRead;
        return true;
      }),
    [notifications, readFilter, typeFilter]
  );

  // Mark one notification as read (ownership is checked by the service)
  const handleMarkAsRead = async (id: string) => {
    if (!userId) return;

    try {
      setActionLoading(id);
      setError("");

      const updated = await markNotificationAsRead(id, userId);

      setNotifications((previous) =>
        previous.map((item) =>
          item.id === id ? updated : item
        )
      );
      window.dispatchEvent(new Event("mdms:notifications-updated"));
    } catch (err) {
      console.error("Failed to mark notification as read:", err);
      setError(
        err instanceof RecordNotFoundError
          ? "This notification is no longer available."
          : "Unable to update notification. Please try again."
      );
    } finally {
      setActionLoading(null);
    }
  };

  // Mark all notifications as read
  const handleMarkAllAsRead = async () => {
    if (!userId) return;

    try {
      setActionLoading("all");
      setError("");

      await markAllNotificationsAsRead(notifications, userId);
      window.dispatchEvent(new Event("mdms:notifications-updated"));

      setNotifications((previous) =>
        previous.map((item) => ({
          ...item,
          isRead: true,
          status: "Read",
        }))
      );
    } catch (err) {
      console.error("Failed to mark all notifications as read:", err);

      setError(
        "Some notifications could not be updated. Please try again."
      );

      await fetchNotifications();
    } finally {
      setActionLoading(null);
    }
  };

  // Update Email preference locally
  const handleEmailToggle = (enabled: boolean) => {
    setPreferences((previous) =>
      previous
        ? { ...previous, emailEnabled: enabled }
        : previous
    );

    setPreferencesDirty(true);
    setPreferencesSuccess("");
    setPreferencesError("");
  };

  // Update SMS preference locally
  const handleSmsToggle = (enabled: boolean) => {
    setPreferences((previous) =>
      previous
        ? { ...previous, smsEnabled: enabled }
        : previous
    );

    setPreferencesDirty(true);
    setPreferencesSuccess("");
    setPreferencesError("");
  };

  // Save preferences to JSON Server
  const handleSavePreferences = async () => {
    if (!preferences || !preferencesDirty) return;

    try {
      setSavingPreferences(true);
      setPreferencesError("");
      setPreferencesSuccess("");

      const updated = await updateNotificationPreferences(
        preferences,
        {
          emailEnabled: preferences.emailEnabled,
          smsEnabled: preferences.smsEnabled,
        }
      );

      setPreferences(updated);
      setPreferencesDirty(false);

      setPreferencesSuccess(
        "Notification preferences saved successfully."
      );
    } catch (err) {
      console.error("Failed to save notification preferences:", err);

      setPreferencesError(
        "Unable to save preferences. Please try again."
      );
    } finally {
      setSavingPreferences(false);
    }
  };

  if (loading) {
    return (
      <div className="alerts-message">
        Loading notifications...
      </div>
    );
  }

  if (error && notifications.length === 0) {
    return (
      <div className="alerts-message alerts-error">
        {error}
        <button type="button" onClick={fetchNotifications}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="alerts-page">

      {/* Page Header */}
      <div className="alerts-header">
        <div>
          <h1>Alerts & Notifications</h1>
          <p>
            Stay updated about your electricity meter, bills and payments.
          </p>
        </div>

        <button
          type="button"
          className="mark-all-read-button"
          onClick={handleMarkAllAsRead}
          disabled={summary.unread === 0 || actionLoading !== null}
        >
          {actionLoading === "all"
            ? "Updating..."
            : "Mark All as Read"}
        </button>
      </div>

      {error && (
        <div className="alerts-inline-error">
          {error}
        </div>
      )}

      {/* Notification Summary */}
      <div className="alerts-summary-grid">

        <div className="alerts-summary-card">
          <div className="alerts-summary-icon total-icon">
            🔔
          </div>

          <div>
            <p>Total Notifications</p>
            <h2>{summary.total}</h2>
          </div>
        </div>

        <div className="alerts-summary-card">
          <div className="alerts-summary-icon open-icon">
            ●
          </div>

          <div>
            <p>Unread</p>
            <h2>{summary.unread}</h2>
          </div>
        </div>

        <div className="alerts-summary-card">
          <div className="alerts-summary-icon resolved-icon">
            ✓
          </div>

          <div>
            <p>Read</p>
            <h2>{summary.read}</h2>
          </div>
        </div>

        <div className="alerts-summary-card">
          <div className="alerts-summary-icon critical-icon">
            ₹
          </div>

          <div>
            <p>Payment Reminders</p>
            <h2>{summary.payment}</h2>
          </div>
        </div>

      </div>

      {/* Notification Filters */}
      <div className="alerts-filter-card">
        <div>
          <h3>All Notifications</h3>
          <p>Review your latest account and meter updates.</p>
        </div>

        <div className="alerts-filters">
          <label>
            Notification Status

            <select
              value={readFilter}
              onChange={(e) =>
                setReadFilter(e.target.value as ReadFilter)
              }
            >
              <option value="All">All Notifications</option>
              <option value="Unread">Unread</option>
              <option value="Read">Read</option>
            </select>
          </label>

          <label>
            Notification Type

            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as TypeFilter)
              }
            >
              {TYPE_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={() => {
              setReadFilter("All");
              setTypeFilter("All");
            }}
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Notifications List */}
      <div className="alerts-list">
        {filteredNotifications.length > 0 ? (
          filteredNotifications.map((notification) => (
            <article
              className={`alert-card notification-card ${
                !notification.isRead
                  ? "notification-unread"
                  : ""
              }`}
              key={notification.id}
            >
              <div
                className={`alert-severity-indicator ${
                  notification.isRead ? "low" : "high"
                }`}
              />

              <div className="alert-card-content">
                <div className="alert-card-top">
                  <div className="alert-title-group">
                    <h3>{notification.title}</h3>

                    <span className="alert-severity-badge notification-type">
                      {getNotificationLabel(notification.type)}
                    </span>

                    <span
                      className={`alert-status-badge ${
                        notification.isRead
                          ? "resolved"
                          : "open"
                      }`}
                    >
                      {notification.isRead ? "Read" : "Unread"}
                    </span>
                  </div>

                  <span className="alert-date">
                    {formatDate(notification.createdAt)}
                  </span>
                </div>

                <p className="alert-message">
                  {notification.message}
                </p>

                <div className="alert-details">
                  <span>
                    Notification ID:{" "}
                    <strong>{notification.id}</strong>
                  </span>

                  {notification.meterId && (
                    <span>
                      Meter: <strong>{notification.meterId}</strong>
                    </span>
                  )}

                  {notification.billId && (
                    <span>
                      Bill:{" "}
                      <Link to={`/user/bills/${encodeURIComponent(notification.billId)}`}>
                        <strong>{notification.billId}</strong>
                      </Link>
                    </span>
                  )}

                  {notification.transactionId && (
                    <span>
                      Transaction: <strong>{notification.transactionId}</strong>
                    </span>
                  )}

                  {!notification.isRead && (
                    <button
                      type="button"
                      className="mark-read-button"
                      onClick={() =>
                        handleMarkAsRead(notification.id)
                      }
                      disabled={actionLoading !== null}
                    >
                      {actionLoading === notification.id
                        ? "Updating..."
                        : "Mark as Read"}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="alerts-empty">
            <div className="alerts-empty-icon">🔔</div>

            <h3>No notifications found</h3>

            <p>
              {notifications.length === 0
                ? "You have no notifications yet."
                : readFilter === "Unread" && typeFilter === "All"
                  ? "You're all caught up! There are no unread notifications."
                  : "No notifications match the selected filters."}
            </p>
          </div>
        )}
      </div>

      {/* Notification Results Count */}
      <div className="alerts-results-count">
        Showing {filteredNotifications.length} of{" "}
        {notifications.length} notifications
      </div>

      {/* Notification Preferences - At the Bottom */}
      <section className="notification-preferences-card">

        <div className="preferences-heading">
          <div>
            <h2>Notification Preferences</h2>
            <p>
              Choose how you want to receive account and meter updates.
            </p>
          </div>

          <span className="preferences-icon">⚙</span>
        </div>

        {preferencesLoading ? (
          <div className="preferences-loading">
            Loading your preferences...
          </div>
        ) : preferences ? (
          <>
            <div className="preference-options">

              {/* Email Notifications */}
              <div className="preference-option">
                <div className="preference-option-icon email-preference-icon">
                  ✉
                </div>

                <div className="preference-option-details">
                  <h3>Email Notifications</h3>

                  <p>
                    Receive bill updates, payment confirmations and meter
                    alerts through email.
                  </p>

                  <p className="preference-status">
                    {preferences.emailEnabled
                      ? "Enabled"
                      : "Disabled"}
                  </p>
                </div>

                <label className="preference-toggle">
                  <input
                    type="checkbox"
                    checked={preferences.emailEnabled}
                    onChange={(e) =>
                      handleEmailToggle(e.target.checked)
                    }
                    disabled={savingPreferences}
                  />

                  <span className="preference-toggle-slider" />
                </label>
              </div>

              {/* SMS Notifications */}
              <div className="preference-option">
                <div className="preference-option-icon sms-preference-icon">
                  ☎
                </div>

                <div className="preference-option-details">
                  <h3>SMS Notifications</h3>

                  <p>
                    Receive important reminders and meter alerts through SMS.
                  </p>

                  <p className="preference-status">
                    {preferences.smsEnabled
                      ? "Enabled"
                      : "Disabled"}
                  </p>
                </div>

                <label className="preference-toggle">
                  <input
                    type="checkbox"
                    checked={preferences.smsEnabled}
                    onChange={(e) =>
                      handleSmsToggle(e.target.checked)
                    }
                    disabled={savingPreferences}
                  />

                  <span className="preference-toggle-slider" />
                </label>
              </div>

            </div>

            {/* Save Preferences */}
            <div className="preferences-footer">
              <div>
                {preferencesError && (
                  <p className="preferences-error">
                    {preferencesError}
                  </p>
                )}

                {preferencesSuccess && (
                  <p className="preferences-success">
                    {preferencesSuccess}
                  </p>
                )}
              </div>

              <button
                type="button"
                className="save-preferences-button"
                onClick={handleSavePreferences}
                disabled={savingPreferences || !preferencesDirty}
              >
                {savingPreferences
                  ? "Saving..."
                  : "Save Preferences"}
              </button>
            </div>
          </>
        ) : (
          <div className="preferences-error">
            {preferencesError}

            <button
              type="button"
              onClick={fetchPreferences}
            >
              Retry
            </button>
          </div>
        )}

      </section>

    </div>
  );
};

export default Alerts;
