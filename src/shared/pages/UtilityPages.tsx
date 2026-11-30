import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import '../styles/workspace.css';

export function UtilityPage({
  title = 'Page not found',
  message = 'The address you opened does not match a page in MDMS.',
}: {
  title?: string;
  message?: string;
}) {
  return (
    <main className="mdms-auth">
      <section className="mdms-auth-card">
        <p className="mdms-eyebrow">MDMS</p>
        <h1>{title}</h1>
        <p>{message}</p>
        <Link className="mdms-primary" to="/login">
          Choose a workspace
        </Link>
      </section>
    </main>
  );
}
export function ErrorPage() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mdms-auth">
      <section className="mdms-auth-card">
        <h1>{missing ? '404 · Record not found' : '500 · Unable to load this page'}</h1>
        <p>
          {missing
            ? 'This record or page does not exist. Check the address and try again.'
            : 'Check that JSON Server is running on port 3000, then retry.'}
        </p>
        <div className="mdms-form">
          <button className="mdms-primary" onClick={() => window.location.reload()}>
            Retry
          </button>
          <Link className="mdms-button" to="/login">
            Choose a workspace
          </Link>
        </div>
      </section>
    </main>
  );
}
export function Loader() {
  return (
    <div className="mdms-auth" role="status">
      <p>Loading your workspace…</p>
    </div>
  );
}
