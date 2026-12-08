import { useEffect, useState, type FormEvent } from 'react';
import { getNotificationPreferences, updateNotificationPreferences } from '../../features/end-user/services/notificationService';
import type { NotificationPreferences } from '../../features/end-user/types/notifications';
import Feedback from './Feedback';

export default function NotificationPreferencesForm({ userId }: { userId: string }) {
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    getNotificationPreferences(userId).then(value => { if (!cancelled) setPreferences(value); }).catch(() => { if (!cancelled) setMessage({ text: 'Unable to load notification preferences.', error: true }); });
    return () => { cancelled = true; };
  }, [userId]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!preferences || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true); setMessage(null);
    try {
      const saved = await updateNotificationPreferences(preferences, { emailEnabled: form.has('email'), smsEnabled: form.has('sms') });
      setPreferences(saved); setMessage({ text: 'Notification preferences saved.', error: false });
    } catch { setMessage({ text: 'Unable to save preferences. Please retry.', error: true }); }
    finally { setBusy(false); }
  }
  return <section className="mdms-card"><h2>Notification preferences</h2><Feedback message={message} />
    {preferences ? <form className="mdms-form" onSubmit={submit}><fieldset className="mdms-form" disabled={busy}>
      <label className="mdms-check"><input name="email" type="checkbox" defaultChecked={preferences.emailEnabled} />Email notifications</label>
      <label className="mdms-check"><input name="sms" type="checkbox" defaultChecked={preferences.smsEnabled} />SMS notifications</label>
      <p className="mdms-note">Your preferences are saved. SMS delivery is not connected in this phase. Account credentials and password-reset emails are sent when requested.</p>
      <button className="mdms-primary" type="submit">{busy ? 'Saving...' : 'Save preferences'}</button>
    </fieldset></form> : !message && <p role="status">Loading preferences...</p>}
  </section>;
}
