import { useEffect, useState } from 'react';
export default function AuditNotice() {
  const [message, setMessage] = useState(() => sessionStorage.getItem('mdms.auditWarning') || '');
  useEffect(() => {
    const update = () => setMessage(sessionStorage.getItem('mdms.auditWarning') || '');
    window.addEventListener('mdms:audit-warning', update);
    return () => window.removeEventListener('mdms:audit-warning', update);
  }, []);
  if (!message) return null;
  return <div className="mdms-notice" role="alert">{message} <button type="button" onClick={() => { sessionStorage.removeItem('mdms.auditWarning'); setMessage(''); }}>Dismiss</button></div>;
}
