import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import API from '../../services/http';
import type { PageResult } from '../../features/enterprise/types/enterprise';
import type { Notification } from '../../features/end-user/types/notifications';
import { markNotificationAsRead, markAllNotificationsAsRead } from '../../features/end-user/services/notificationService';

export default function NotificationBell({ userId, role }: { userId: string; role: string }) {
  const [state, setState] = useState<{ items: Notification[]; unread: number }>({ items: [], unread: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const [recent, unread] = await Promise.all([
        API.get<PageResult<Notification>>('/notifications', { params: { userId, _page: 1, _per_page: 5, _sort: '-createdAt' }, signal }),
        API.get<PageResult<Notification>>('/notifications', { params: { userId, isRead: false, _page: 1, _per_page: 1 }, signal }),
      ]);
      if (!signal?.aborted) { setState({ items: recent.data.data, unread: unread.data.items }); setError(''); }
    } catch { if (!signal?.aborted) setError('Could not load notifications.'); }
  }, [userId]);
  useEffect(() => {
    const controller = new AbortController();
    const update = () => void refresh(controller.signal);
    update();
    window.addEventListener('focus', update);
    window.addEventListener('mdms:notifications-updated', update);
    return () => { controller.abort(); window.removeEventListener('focus', update); window.removeEventListener('mdms:notifications-updated', update); };
  }, [refresh]);
  async function mark(id?: string) {
    setBusy(true); setError('');
    try {
      if (id) await markNotificationAsRead(id, userId);
      else {
        const { data } = await API.get<Notification[]>('/notifications', { params: { userId, isRead: false } });
        await markAllNotificationsAsRead(data, userId);
      }
      window.dispatchEvent(new Event('mdms:notifications-updated'));
    } catch { setError('Could not update notifications. Please retry.'); }
    finally { setBusy(false); }
  }
  return <details className="mdms-notifications-menu" onToggle={event => { if (event.currentTarget.open) void refresh(); }}>
    <summary className="mdms-icon-button mdms-notification" aria-label={`Notifications, ${state.unread} unread`}>
      <Bell size={19} />{state.unread > 0 && <span>{state.unread > 99 ? '99+' : state.unread}</span>}
    </summary>
    <section aria-label="Recent notifications" className="mdms-notification-panel">
      <h2>Notifications ({state.unread} unread)</h2>
      {error && <p role="alert">{error} <button onClick={() => void refresh()}>Retry</button></p>}
      <button className="mdms-button" disabled={busy || !state.unread} onClick={() => void mark()}>Mark all as read</button>
      {!state.items.length && !error && <p>No notifications yet.</p>}
      <ul>{state.items.map(item => <li key={item.id}>
        <strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.createdAt).toLocaleString('en-IN')}</small>
        {!item.isRead && <button className="mdms-button" disabled={busy} onClick={() => void mark(item.id)}>Mark as read</button>}
      </li>)}</ul>
      <Link className="mdms-text-link" to={`/${role}/alerts`}>View alerts</Link>
    </section>
  </details>;
}
