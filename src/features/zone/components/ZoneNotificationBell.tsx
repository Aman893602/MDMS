import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Bell } from "lucide-react";
import { getNotificationsForAdmin, setNotificationRead, type ZoneNotification } from "../services/notificationService";
import { useAuth } from "../../auth/context/AuthContext";

export default function ZoneNotificationBell() {
  const { user } = useAuth();
  const adminId = user?.role === "zone" ? user.id : "";
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [items, setItems] = useState<ZoneNotification[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const unread = useMemo(() => items.filter((item) => !item.isRead && item.status !== "Read").length, [items]);

  useEffect(() => {
    const timer = window.setTimeout(() => setHost(document.querySelector<HTMLElement>(".mdms-shell .mdms-header-actions")), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!adminId) return;
    getNotificationsForAdmin(adminId).then(({ data }) => { setItems(data); setError(""); })
      .catch(() => setError("Notifications could not be loaded."));
  }, [adminId]);

  async function markRead(notification: ZoneNotification, isRead = true) {
    if (!adminId) return;
    setBusy(true);
    try {
      await setNotificationRead(adminId, notification.id, isRead);
      setItems((current) => current.map((item) => item.id === notification.id ? { ...item, isRead, status: isRead ? "Read" : "Unread" } : item));
    } catch { setError("Could not update this notification."); }
    finally { setBusy(false); }
  }

  async function markAllRead() {
    if (!adminId) return;
    setBusy(true);
    try {
      await Promise.all(items.filter((item) => !item.isRead && item.status !== "Read").map((item) => setNotificationRead(adminId, item.id, true)));
      setItems((current) => current.map((item) => ({ ...item, isRead: true, status: "Read" })));
    } catch { setError("Some notifications could not be marked read."); }
    finally { setBusy(false); }
  }

  if (!host) return null;
  return createPortal(<details className="zone-notification-menu">
    <summary aria-label={`Notifications, ${unread} unread`}><Bell size={19} />{unread > 0 && <span>{unread > 99 ? "99+" : unread}</span>}</summary>
    <section className="zone-notification-popover" aria-label="Recent notifications">
      <header><div><strong>Notifications</strong><small>{unread} unread</small></div><button type="button" onClick={() => void markAllRead()} disabled={busy || unread === 0}>Mark all read</button></header>
      {error && <p className="zone-notification-error" role="alert">{error}</p>}
      <div className="zone-notification-list">{items.length ? items.slice(0, 8).map((item) => <button type="button" key={item.id} className={`zone-notification-item ${item.isRead || item.status === "Read" ? "read" : "unread"}`} onClick={() => void markRead(item)} disabled={busy}>
        <span><strong>{item.title}</strong><small>{item.message}</small><time>{new Date(item.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time></span>
      </button>) : <p className="zone-notification-empty">No notifications for this zone admin.</p>}</div>
    </section>
  </details>, host);
}
