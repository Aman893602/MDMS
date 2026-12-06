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
  const { zoneName } = useZoneAdmin();
  return <>
    <AppLayout role="zone" scopeLabel={zoneName} />
    <ZonePicker />
    <ZoneNotificationBell />
  </>;
}
