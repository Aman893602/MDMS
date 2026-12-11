import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
import { useState } from 'react';
import { saveEnterprise } from '../services/enterpriseService';
interface Preview { counts: Record<string, number>; dataCutoff: string; auditCutoff: string }
export default function RetentionControl() {
  const { formatDate } = useFormatting();
  const [error, setError] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function run(apply = false) {
    if (busy || (apply && !confirm)) return;
    setBusy(true); setMessage(''); setError(false);
    try {
      const result = await saveEnterprise(`/retention/${apply ? 'apply' : 'preview'}`, apply ? { confirm: 'DELETE_OLD_RECORDS' } : {}, true) as Preview;
      setPreview(apply ? null : result); setConfirm(false);
      if (apply) setMessage('Old records removed according to the saved policies. Financial records and accounts were preserved.');
    } catch (error) { setError(true); setPreview(null); setConfirm(false); setMessage(error instanceof Error ? error.message : 'Retention request failed.'); }
    finally { setBusy(false); }
  }
  return <section className="mdms-card"><div className="mdms-card-heading"><h2>Retention cleanup</h2><p>Preview records older than the saved retention periods. Cleanup removes old readings, notifications, delivery messages and audit logs. Bills, daily bill breakdowns, payments and accounts are preserved.</p></div>
    <button className="mdms-button" disabled={busy} onClick={() => void run()}>Preview cleanup</button>
    {preview && <><p className="mdms-note">Data before {formatDate(preview.dataCutoff)}; audit entries before {formatDate(preview.auditCutoff)}.</p><ul>{Object.entries(preview.counts).map(([key, count]) => <li key={key}>{key}: {count} records</li>)}</ul>
      <label className="mdms-check"><input type="checkbox" checked={confirm} onChange={event => setConfirm(event.target.checked)} />I understand these old records will be permanently removed.</label>
      <button className="mdms-primary" disabled={busy || !confirm} onClick={() => void run(true)}>Apply retention cleanup</button></>}
    {message && <p role={error ? 'alert' : 'status'}>{message}</p>}
  </section>;
}
