import { useEffect, useEffectEvent, useState } from 'react';
import { useNavigation, useRevalidator } from 'react-router-dom';
import AppLayout from '../../../shared/layout/AppLayout';
import { useEnterprisePolicy, useFormatting } from '../../../shared/policies/EnterprisePolicy';
import '../enterprise.css';

export default function EnterpriseLayout() {
  const { revalidate, state } = useRevalidator();
  const navigation = useNavigation();
  const { error } = useEnterprisePolicy();
  const { formatDate } = useFormatting();
  const [synced, setSynced] = useState<Date | null>(null);
  const [refreshError, setRefreshError] = useState('');
  const refresh = useEffectEvent(async () => {
    if (document.hidden || state !== 'idle' || navigation.state !== 'idle' || document.querySelector('[role="dialog"], dialog[open]') || document.querySelector('form[aria-busy="true"]')) return false;
    await revalidate(); return true;
  });
  useEffect(() => {
    let running = false, active = true;
    const timer = window.setInterval(async () => {
      if (running) return;
      running = true;
      try {
        if (await refresh() && active) {
          setSynced(new Date()); setRefreshError('');
          window.dispatchEvent(new Event('mdms:live-data'));
        }
      } catch { if (active) setRefreshError('Live refresh failed. Check both servers.'); }
      finally { running = false; }
    }, 10000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  return <div className="mdms-enterprise-live"><div className="mdms-sync-status" role="status">{error || refreshError || (synced ? `Live updates every 10 seconds | Last synced ${formatDate(synced, true)}` : 'Live updates every 10 seconds')}</div><AppLayout role="enterprise" /></div>;
}
