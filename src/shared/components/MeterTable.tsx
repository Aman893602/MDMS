import type { Meter } from '../types/meter';
import DataTable, { type Column } from './DataTable';
import StatusBadge from './StatusBadge';
interface Props {
  meters: Meter[];
  total?: number;
  pages?: number;
  showZone?: boolean;
  onView: (id: string) => void;
  onEdit: (meter: Meter) => void;
  onToggleStatus: (meter: Meter) => void;
}
export default function MeterTable({
  meters,
  total,
  pages,
  showZone = false,
  onView,
  onEdit,
  onToggleStatus,
}: Props) {
  const columns: Column<Meter>[] = [
    {
      key: 'id',
      label: 'Meter',
      sort: 'id',
      render: (meter) => (
        <>
          <strong>{meter.id}</strong>
          <small>{meter.meterNumber}</small>
        </>
      ),
    },
    {
      key: 'owner',
      label: 'Owner',
      sort: 'ownerName',
      render: (meter) => meter.ownerName ?? meter.customerId,
    },
    ...(showZone
      ? [
          {
            key: 'zone',
            label: 'Zone',
            sort: 'zoneName',
            render: (meter: Meter) => meter.zoneName ?? meter.zoneId,
          },
        ]
      : []),
    {
      key: 'status',
      label: 'Status',
      sort: 'status',
      render: (meter) => <StatusBadge value={meter.status} />,
    },
    {
      key: 'reading',
      label: 'Last reading',
      sort: 'lastReading',
      render: (meter) => `${meter.lastReading.toLocaleString('en-IN')} kWh`,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (meter) => (
        <details className="mdms-row-menu">
          <summary aria-label={`Actions for ${meter.id}`}>Actions</summary>
          <div>
            <button onClick={() => onView(meter.id)}>View details</button>
            <button onClick={() => onEdit(meter)}>Edit</button>
            <button onClick={() => onToggleStatus(meter)}>
              {meter.status === 'Active' ? 'Deactivate' : 'Activate'}
            </button>
          </div>
        </details>
      ),
    },
  ];
  return <DataTable rows={meters} columns={columns} total={total} pages={pages} />;
}
