import AppLayout from '../../../shared/layout/AppLayout';
import { ZoneAdminProvider, useZoneAdmin } from '../ZoneAdminContext';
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
  return <AppLayout role="zone" scopeLabel={zoneName} />;
}
