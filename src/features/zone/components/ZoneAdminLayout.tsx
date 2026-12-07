import AppLayout from '../../../shared/layout/AppLayout';
import { ZoneAdminProvider } from '../ZoneAdminContext';
import { useZoneAdmin } from '../useZoneAdmin';
import ZoneNotificationBell from './ZoneNotificationBell';
import ZonePicker from './ZonePicker';
import '../zone-admin.css';

export default function ZoneAdminLayout() {
  return (
    <ZoneAdminProvider>
      <ZoneLayoutContent />
    </ZoneAdminProvider>
  );
}

function ZoneLayoutContent() {
  const { zoneName, isLoading, error } = useZoneAdmin();
  if (isLoading) return <main className="zone-page"><div className="loading-card">Loading your assigned zone…</div></main>;
  if (error) return <main className="zone-page"><div className="notice notice-error" role="alert">{error}</div></main>;

  return <>
    <AppLayout role="zone" scopeLabel={zoneName} />
    <ZonePicker />
    <ZoneNotificationBell />
  </>;
}
