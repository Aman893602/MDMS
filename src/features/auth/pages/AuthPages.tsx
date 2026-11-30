import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';
import PasswordField from '../../../shared/components/PasswordField';
import { roleLabels, type Role } from '../../../shared/layout/navigation';
import '../../../shared/styles/workspace.css';

function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <main className="mdms-auth">
      <section className="mdms-auth-card">
        <div className="mdms-brand">
          <span>
            <Zap />
          </span>
          <div>
            MDMS<small>METER DATA MANAGEMENT</small>
          </div>
        </div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
        {children}
      </section>
    </main>
  );
}

export function Login() {
  const [notice, setNotice] = useState('');
  return (
    <AuthCard title="Welcome back" subtitle="Sign in to your meter management workspace.">
      <form
        className="mdms-form"
        onSubmit={(event) => {
          event.preventDefault();
          setNotice('Form validated. Choose a demo workspace below to continue.');
        }}
      >
        <label>
          Email address
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
          />
        </label>
        <PasswordField label="Password" name="password" />
        <label className="mdms-check">
          <input type="checkbox" />
          Remember me
        </label>
        <button className="mdms-primary" type="submit">
          Continue
        </button>
        <Link className="mdms-text-link" to="/forgot-password">
          Forgot password?
        </Link>
      </form>
      {notice && (
        <p className="mdms-notice" role="status">
          {notice}
        </p>
      )}
      <div className="mdms-demo-links">
        <p>Phase 1 demo · Choose a role without signing in</p>
        {(['enterprise', 'zone', 'user'] as Role[]).map((role) => (
          <Link
            className="mdms-button"
            key={role}
            to={`/${role}/dashboard`}
            onClick={() => {
              localStorage.setItem('mdms.role', role);
              if (role === 'zone') localStorage.setItem('mdms.zoneId', 'Z001');
            }}
          >
            {roleLabels[role]}
          </Link>
        ))}
      </div>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [notice, setNotice] = useState('');
  return (
    <AuthCard
      title={sent ? 'Check your email' : 'Forgot password?'}
      subtitle={
        sent
          ? 'This is a preview of the password reset flow. No email has been sent.'
          : 'Enter your email address to preview a reset request.'
      }
    >
      {sent ? (
        <div className="mdms-form">
          <button
            className="mdms-button"
            onClick={() => setNotice('Reset request previewed again. No email was sent.')}
          >
            Resend
          </button>
          <Link className="mdms-primary" to="/reset-password/demo-token">
            Preview reset password
          </Link>
        </div>
      ) : (
        <form
          className="mdms-form"
          onSubmit={(event) => {
            event.preventDefault();
            setSent(true);
          }}
        >
          <label>
            Email address
            <input type="email" required autoComplete="email" />
          </label>
          <button className="mdms-primary" type="submit">
            Send reset link
          </button>
        </form>
      )}
      {notice && (
        <p className="mdms-notice" role="status">
          {notice}
        </p>
      )}
      <div className="mdms-demo-links">
        <Link className="mdms-text-link" to="/login">
          Back to Login
        </Link>
      </div>
    </AuthCard>
  );
}

export function ResetPassword() {
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (values.get('password') !== values.get('confirm')) {
      setError('The two passwords must match.');
      return;
    }
    setError('');
    setDone(true);
  }
  return (
    <AuthCard
      title={done ? 'Password updated' : 'Reset password'}
      subtitle={
        done
          ? 'Preview complete. No password was changed in this Phase 1 demo.'
          : 'Use at least 8 characters with uppercase, lowercase and a number.'
      }
    >
      {done ? (
        <Link className="mdms-primary" to="/login">
          Back to Login
        </Link>
      ) : (
        <form className="mdms-form" onSubmit={validate}>
          <PasswordField label="New password" name="password" rules />
          <PasswordField label="Confirm password" name="confirm" />
          {error && (
            <p className="mdms-notice mdms-notice-error" role="alert">
              {error}
            </p>
          )}
          <button className="mdms-primary" type="submit">
            Validate password
          </button>
        </form>
      )}
    </AuthCard>
  );
}
