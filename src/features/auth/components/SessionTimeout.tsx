import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useEnterprisePolicy } from '../../../shared/policies/EnterprisePolicy';
export default function SessionTimeout() {
  const { user, logout } = useAuth();
  const { policy } = useEnterprisePolicy();
  useEffect(() => {
    if (!user) return;
    const key = `mdms.activity.${user.id}`;
    if (!localStorage.getItem(key)) localStorage.setItem(key, String(Date.now()));
    let expired = false;
    const expire = () => { if (expired) return; expired = true; logout('Session expired'); window.location.replace('/session-expired'); };
    const check = () => { if (Date.now() - Number(localStorage.getItem(key) || 0) >= policy.autoLogoutMinutes * 60000) { expire(); return true; } return false; };
    let lastWrite = 0;
    const active = () => { if (check()) return; const now = Date.now(); if (now - lastWrite > 1000) { localStorage.setItem(key, String(now)); lastWrite = now; } };
    const crossTab = (event: StorageEvent) => { if (event.key === 'mdms.session' && !event.newValue) { logout(); window.location.replace('/login'); } };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    for (const event of events) window.addEventListener(event, active, { passive: true });
    window.addEventListener('storage', crossTab); window.addEventListener('focus', check);
    const timer = window.setInterval(check, 1000); check();
    return () => { clearInterval(timer); for (const event of events) window.removeEventListener(event, active); window.removeEventListener('storage', crossTab); window.removeEventListener('focus', check); };
  }, [user, logout, policy.autoLogoutMinutes]);
  return null;
}
