import { useState } from 'react';
import { useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import {
  getMeterPage,
  getZoneConsumption,
  getZones,
  tableQuery,
} from '../services/enterpriseService';
import PageHeader from '../../../shared/components/PageHeader';
import MeterTable from '../../../shared/components/MeterTable';
import TableFilters from '../../../shared/components/TableFilters';
import type { Meter } from '../../../shared/types/meter';
import MeterDialog from '../components/MeterDialog';
import ZoneChart from '../components/ZoneChart';
import Feedback from '../../../shared/components/Feedback';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const query = tableQuery(url, 'ownerName', [
    'id',
    'ownerName',
    'zoneName',
    'status',
    'lastReading',
  ]);
  for (const field of ['zoneId', 'status'])
    if (url.searchParams.get(field)) query[field] = url.searchParams.get(field)!;
  const [meters, zones, consumption] = await Promise.all([
    getMeterPage(query, request.signal),
    getZones(request.signal),
    getZoneConsumption(request.signal),
  ]);
  return { meters, zones, consumption };
}

export default function Meters() {
  const { meters, zones, consumption } = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  const [saved, setSaved] = useState(false);
  const [dialog, setDialog] = useState<{ meter: Meter; mode: 'view' | 'edit' | 'status' } | null>(
    null,
  );
  const chart = consumption.filter(
    (zone) => !search.get('zoneId') || zone.zoneId === search.get('zoneId'),
  );
  return (
    <div className="mdms-page">
      <PageHeader
        title="Meter Management"
        subtitle="Inspect meters and their owners across every service zone."
      />
      {saved && <Feedback message={{ text: 'Meter changes saved.', error: false }} onClose={() => setSaved(false)} />}
      <TableFilters placeholder="Search owner name">
        <label>
          Zone
          <select name="zoneId" defaultValue={search.get('zoneId') ?? ''}>
            <option value="">All zones</option>
            {zones.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={search.get('status') ?? ''}>
            <option value="">All statuses</option>
            <option>Active</option>
            <option value="Inactive">Deactivated</option>
            <option>Maintenance</option>
          </select>
        </label>
      </TableFilters>
      <MeterTable
        meters={meters.data}
        total={meters.items}
        pages={meters.pages}
        showZone
        onView={(id) =>
          setDialog({ meter: meters.data.find((meter) => meter.id === id)!, mode: 'view' })
        }
        onEdit={(meter) => setDialog({ meter, mode: 'edit' })}
        onToggleStatus={(meter) => setDialog({ meter, mode: 'status' })}
      />
      <ZoneChart
        title="Consumption by zone"
        subtitle="Current month consumption · All meters in the selected zone · kWh"
        data={chart.map((zone) => ({ name: zone.name, units: zone.averageMonthlyConsumption }))}
      />
      {dialog && <MeterDialog {...dialog} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); setSaved(true); }} />}
    </div>
  );
}
