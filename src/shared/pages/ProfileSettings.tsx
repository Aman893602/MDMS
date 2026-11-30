import { useState, type FormEvent } from 'react';
import { useLoaderData, type LoaderFunctionArgs } from 'react-router-dom';
import { getProfile } from '../../features/auth/services/profileService';
import PasswordField from '../components/PasswordField';

export const loader = ({ request }: LoaderFunctionArgs) => getProfile(request.signal);

export default function ProfileSettings() {
  const profile = useLoaderData<typeof loader>();
  const [tab, setTab] = useState('Profile');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (tab === 'Security' && values.get('password') !== values.get('confirm')) {
      setError('The new password and confirmation must match.');
      return;
    }
    setError('');
    setNotice('Details are valid. No changes were saved in this Phase 1 demo.');
  }
  return (
    <div className="mdms-page">
      <header className="mdms-page-header">
        <div>
          <h1>Profile & Settings</h1>
          <p>
            {profile.name} | {profile.zoneName}
          </p>
        </div>
      </header>
      <nav className="mdms-tabs" aria-label="Profile sections">
        {['Profile', 'Security', 'Notifications'].map((name) => (
          <button
            key={name}
            className={tab === name ? 'active' : ''}
            onClick={() => {
              setTab(name);
              setNotice('');
              setError('');
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      {notice && (
        <p role="status" className="mdms-notice">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mdms-notice mdms-notice-error">
          {error}
        </p>
      )}
      <form className="mdms-card mdms-form" key={tab} onSubmit={validate}>
        {tab === 'Profile' && (
          <>
            <label>
              Name
              <input name="name" required minLength={2} defaultValue={profile.name} />
            </label>
            <label>
              Email
              <input name="email" type="email" required defaultValue={profile.email} />
            </label>
            <label>
              Phone
              <input
                name="phone"
                type="tel"
                required
                pattern="\+?[0-9\-\s]{10,18}"
                defaultValue={profile.phone}
              />
            </label>
          </>
        )}
        {tab === 'Security' && (
          <>
            <PasswordField label="Current password" name="current" />
            <PasswordField label="New password" name="password" rules />
            <PasswordField label="Confirm password" name="confirm" />
          </>
        )}
        {tab === 'Notifications' && (
          <>
            <label className="mdms-check">
              <input type="checkbox" defaultChecked />
              Email notifications
            </label>
            <label className="mdms-check">
              <input type="checkbox" />
              SMS notifications
            </label>
          </>
        )}
        <div className="mdms-form-actions">
          <button className="mdms-primary" type="submit">
            Validate details
          </button>
        </div>
      </form>
    </div>
  );
}
