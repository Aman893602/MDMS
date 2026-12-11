import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router-dom';
import { getMeterPage, getUserPage, getZone, tableQuery } from '../services/enterpriseService';
import PageHeader from '../../../shared/components/PageHeader';
import StatCard from '../../../shared/components/StatCard';
import DataTable from '../../../shared/components/DataTable';
import TableFilters from '../../../shared/components/TableFilters';
import StatusBadge from '../../../shared/components/StatusBadge';

export async function loader({ request, params }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const tab = url.searchParams.get('tab') === 'users' ? 'users' : 'meters';
  const zone = await getZone(params.zoneId!, request.signal);
  const query = {
    ...tableQuery(url, tab === 'users' ? 'name' : 'ownerName', [
      'id',
      'name',
      'ownerName',
      'status',
      'lastReading',
    ]),
    zoneId: zone.id,
  };
  const meters = tab === 'meters' ? await getMeterPage(query, request.signal) : null;
  const users = tab === 'users' ? await getUserPage(query, request.signal) : null;
  return { zone, meters, users, tab };
}

export default function ZoneDetails() {
  const { formatNumber } = useFormatting();
  const { zone, meters, users, tab } = useLoaderData<typeof loader>();
  return (
    <div className="mdms-page">
      <Link className="mdms-text-link" to="/enterprise/zones">
        Back to Zone Management
      </Link>
      <PageHeader
        title={zone.name}
        subtitle={`${zone.id} · ${zone.location}, ${zone.pincode} · Admin: ${zone.adminName}`}
        action={<StatusBadge value={zone.status} />}
      />
      <div className="mdms-stats">
        <StatCard label="Total meters" value={zone.meterCount} />
        <StatCard label="Active meters" value={zone.activeMeterCount} />
        <StatCard label="Customers" value={zone.customerCount} />
      </div>
      <p className="mdms-note">{zone.description}</p>
      <nav className="mdms-tabs" aria-label="Zone details tabs">
        <Link className={tab === 'meters' ? 'active' : ''} to="?tab=meters">
          Meters
        </Link>
        <Link className={tab === 'users' ? 'active' : ''} to="?tab=users">
          Users
        </Link>
      </nav>
      <TableFilters placeholder={tab === 'users' ? 'Search user name' : 'Search owner name'} />
      {meters && (
        <DataTable
          rows={meters.data}
          total={meters.items}
          pages={meters.pages}
          columns={[
            { key: 'id', label: 'Meter ID', sort: 'id', render: (meter) => meter.id },
            { key: 'owner', label: 'Owner', sort: 'ownerName', render: (meter) => meter.ownerName },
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
              render: (meter) => `${formatNumber(meter.lastReading)} kWh`,
            },
          ]}
        />
      )}
      {users && (
        <DataTable
          rows={users.data}
          total={users.items}
          pages={users.pages}
          columns={[
            { key: 'id', label: 'User ID', sort: 'id', render: (user) => user.id },
            { key: 'name', label: 'Name', sort: 'name', render: (user) => user.name },
            { key: 'email', label: 'Email', render: (user) => user.email },
            {
              key: 'role',
              label: 'Role',
              render: (user) => (user.role === 'ZoneAdmin' ? 'Zone admin' : 'Consumer'),
            },
            {
              key: 'status',
              label: 'Status',
              sort: 'status',
              render: (user) => <StatusBadge value={user.status} />,
            },
          ]}
        />
      )}
    </div>
  );
}
