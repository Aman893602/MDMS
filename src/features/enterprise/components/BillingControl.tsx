import { TARIFF } from '../../../../shared/billing.js';
import { useState, type FormEvent } from 'react';
import { useRevalidator } from 'react-router-dom';
import { saveEnterprise } from '../services/enterpriseService';
import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
export default function BillingControl() {
  const { today } = useFormatting();
  const previous = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); previous.setUTCMonth(previous.getUTCMonth() - 1);
  const maxMonth = previous.toISOString().slice(0, 7);
  const [month, setMonth] = useState(maxMonth);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const { revalidate } = useRevalidator();
  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > maxMonth || month < '2000-01') { setError(true); setMessage('Choose a completed month.'); return; }
    setBusy(true); setMessage('');
    try {
      const result = await saveEnterprise('/billing/generate', { month }, true) as { generated: number; skipped: number };
      setError(false); setMessage(`${result.generated} bills generated; ${result.skipped} existing bills skipped. Customer notifications were queued.`);
      await revalidate();
    } catch (failure) { setError(true); setMessage(failure instanceof Error ? failure.message : 'Could not generate bills.'); }
    finally { setBusy(false); }
  }
  return <section className="mdms-card"><div className="mdms-card-heading"><h2>Monthly bill generation</h2><p>Generate bills for active meters for a completed month. Existing bills are preserved; repeating a month does not create duplicates.</p></div>
    <form className="mdms-report-filters" aria-busy={busy} onSubmit={generate}>
      <label>Billing month<input name="month" type="month" required min="2000-01" max={maxMonth} value={month} disabled={busy} onChange={event => setMonth(event.target.value)} /></label>
      <button className="mdms-primary" type="submit" disabled={busy}>{busy ? 'Generating bills…' : 'Generate bills'}</button>
    </form>
    {message && <p role={error ? 'alert' : 'status'}>{message}</p>}
    <p className="mdms-note">Tariff: first {TARIFF.firstLimit} units at {TARIFF.firstRate}, next {TARIFF.secondLimit - TARIFF.firstLimit} at {TARIFF.secondRate}, remaining units at {TARIFF.thirdRate}; fixed charge {TARIFF.fixedCharge} plus {TARIFF.taxRate * 100}% tax. Due on the following month's {TARIFF.dueDay}th; late fee {TARIFF.lateFee}. No readings results in the fixed charge plus tax.</p>
  </section>;
}
