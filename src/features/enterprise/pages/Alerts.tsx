import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
import { useState } from 'react';
import { useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import { getAlertPage, getZones, tableQuery } from '../services/enterpriseService';
import type { Alert } from '../types/enterprise';
import PageHeader from '../../../shared/components/PageHeader';
import DataTable from '../../../shared/components/DataTable';
import TableFilters from '../../../shared/components/TableFilters';
import StatusBadge from '../../../shared/components/StatusBadge';
import Modal from '../../../shared/components/Modal';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const query = tableQuery(url, 'title', ['createdAt', 'zoneName', 'severity', 'status']);
  if (!url.searchParams.has('sort')) query._sort = '-createdAt';
  for (const field of ['zoneId', 'severity', 'status'])
    if (url.searchParams.get(field)) query[field] = url.searchParams.get(field)!;
  const [alerts, zones] = await Promise.all([
    getAlertPage(query, request.signal),
    getZones(request.signal),
  ]);
  return { alerts, zones };
}

export default function Alerts() {
  const { formatDate } = useFormatting();
  const { alerts, zones } = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  const [selected, setSelected] = useState<Alert | null>(null);
  return (
    <div className="mdms-page">
      <PageHeader
        title="Alerts"
        subtitle="Monitor issues across all zones and identify what needs attention."
      />
      <TableFilters placeholder="Search alert title">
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
          Severity
          <select name="severity" defaultValue={search.get('severity') ?? ''}>
            <option value="">All severities</option>
            <option>Critical</option>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={search.get('status') ?? ''}>
            <option value="">All statuses</option>
            <option>Open</option>
            <option>Acknowledged</option>
            <option>Resolved</option>
          </select>
        </label>
      </TableFilters>
      <DataTable
        rows={alerts.data}
        total={alerts.items}
        pages={alerts.pages}
        columns={[
          {
            key: 'title',
            label: 'Alert',
            render: (alert) => (
              <>
                <strong>{alert.title}</strong>
                <small>{alert.id}</small>
              </>
            ),
          },
          { key: 'zone', label: 'Zone', sort: 'zoneName', render: (alert) => alert.zoneName },
          {
            key: 'severity',
            label: 'Severity',
            sort: 'severity',
            render: (alert) => <StatusBadge value={alert.severity} />,
          },
          {
            key: 'status',
            label: 'Status',
            sort: 'status',
            render: (alert) => <StatusBadge value={alert.status} />,
          },
          {
            key: 'date',
            label: 'Created',
            sort: 'createdAt',
            render: (alert) => formatDate(alert.createdAt, true),
          },
          {
            key: 'view',
            label: 'Details',
            render: (alert) => (
              <button className="mdms-button" onClick={() => setSelected(alert)}>
                View
              </button>
            ),
          },
        ]}
      />
      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(null)}>
          <StatusBadge value={selected.severity} />
          <p className="mdms-note">
            {selected.zoneName} · {formatDate(selected.createdAt, true)}
          </p>
          <p>{selected.message}</p>
        </Modal>
      )}
    </div>
  );
}
