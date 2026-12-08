import { type FormEvent } from 'react';
import { useLoaderData, type LoaderFunctionArgs } from 'react-router-dom';
import { getSettings, saveEnterprise } from '../services/enterpriseService';
import PageHeader from '../../../shared/components/PageHeader';
import Feedback from '../../../shared/components/Feedback';
import useSave from '../hooks/useSave';

export const loader = ({ request }: LoaderFunctionArgs) => getSettings(request.signal);

export default function Settings() {
  const settings = useLoaderData<typeof loader>();
  const save = useSave();
  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = { ...Object.fromEntries(form), emailNotifications: form.has('emailNotifications'), smsNotifications: form.has('smsNotifications') };
    void save.run(() => saveEnterprise('/settings', values), 'Enterprise settings saved.');
  }
  return (
    <div className="mdms-page">
      <PageHeader
        title="Enterprise Settings"
        subtitle="Review organisation-wide policies, localisation, and notification defaults."
      />
      <Feedback message={save.message} onClose={save.clear} />
      <form key={JSON.stringify(settings)} className="mdms-form" onSubmit={validate} onReset={save.clear}><fieldset className="mdms-form" disabled={save.busy}>
        <section className="mdms-card">
          <div className="mdms-card-heading">
            <h2>Data retention & policies</h2>
            <p>Save your organisation’s policy values. Automatic data deletion and session timeout enforcement are not enabled.</p>
          </div>
          <div className="mdms-form-grid">
            <label>
              Data retention (months)
              <input
                type="number"
                name="dataRetentionMonths"
                required
                min="1"
                max="120"
                defaultValue={settings.dataRetentionMonths}
              />
            </label>
            <label>
              Auto-logout timer (minutes)
              <input
                type="number"
                name="autoLogoutMinutes"
                required
                min="5"
                max="240"
                defaultValue={settings.autoLogoutMinutes}
              />
            </label>
            <label>
              Audit-log retention (months)
              <input
                type="number"
                name="auditRetentionMonths"
                required
                min="1"
                max="120"
                defaultValue={settings.auditRetentionMonths}
              />
            </label>
          </div>
        </section>
        <section className="mdms-card">
          <div className="mdms-card-heading">
            <h2>Localisation</h2>
            <p>Default display preferences for the enterprise.</p>
          </div>
          <div className="mdms-form-grid">
            <label>
              Time zone
              <select name="timezone" defaultValue={settings.timezone}>
                <option value="Asia/Kolkata">India · Asia/Kolkata</option>
                <option value="UTC">UTC</option>
              </select>
            </label>
            <label>
              Default language
              <select name="language" defaultValue={settings.language}>
                <option value="en-IN">English (India)</option>
                <option value="hi-IN">Hindi</option>
                <option value="kn-IN">Kannada</option>
              </select>
            </label>
            <label>
              Currency
              <select name="currency" defaultValue={settings.currency}>
                <option value="INR">INR · Indian rupee</option>
                <option value="USD">USD · US dollar</option>
              </select>
            </label>
          </div>
        </section>
        <section className="mdms-card">
          <div className="mdms-card-heading">
            <h2>Notification defaults</h2>
            <p>Preferred channels for future notifications.</p>
          </div>
          <div className="mdms-form">
            <label className="mdms-check">
              <input
                type="checkbox"
                name="emailNotifications"
                defaultChecked={settings.emailNotifications}
              />
              Email notifications
            </label>
            <label className="mdms-check">
              <input
                type="checkbox"
                name="smsNotifications"
                defaultChecked={settings.smsNotifications}
              />
              SMS notifications
            </label>
          </div>
        </section>
        <div className="mdms-form-actions">
          <button className="mdms-button" type="reset">
            Reset form
          </button>
          <button className="mdms-primary" type="submit">
            {save.busy ? 'Saving...' : 'Save settings'}
          </button>
        </div>
      </fieldset></form>
    </div>
  );
}
