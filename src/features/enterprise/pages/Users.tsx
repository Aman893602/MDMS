import { useState } from 'react';
import { Link, useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  getUserPage,
  getUserStatistics,
  getZones,
  tableQuery,
  saveEnterprise,
} from '../services/enterpriseService';
import type { User } from '../types/enterprise';
import PageHeader from '../../../shared/components/PageHeader';
import DataTable from '../../../shared/components/DataTable';
import TableFilters from '../../../shared/components/TableFilters';
import StatusBadge from '../../../shared/components/StatusBadge';
import Modal from '../../../shared/components/Modal';
import Feedback from '../../../shared/components/Feedback';
import useSave from '../hooks/useSave';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const tab = url.searchParams.get('tab') === 'consumers' ? 'consumers' : 'admins';
  const query = tableQuery(url, 'name', ['name', 'id', 'role', 'zoneName', 'status']);
  query['role:in'] = tab === 'admins' ? 'ZoneAdmin,EnterpriseAdmin' : 'Customer';
  for (const field of ['status', 'zoneId'])
    if (url.searchParams.get(field)) query[field] = url.searchParams.get(field)!;
  const [users, statistics, zones] = await Promise.all([
    getUserPage(query, request.signal),
    getUserStatistics(request.signal),
    getZones(request.signal),
  ]);
  return { users, statistics, zones, tab };
}

export default function Users() {
  const { users, statistics, zones, tab } = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  const save = useSave();
  const [editUser, setEditUser] = useState<User | null>(null);
  const [statusUser, setStatusUser] = useState<User | null>(null);
  const [selected, setSelected] = useState<User | null>(null);
  const [year, setYear] = useState(statistics.at(-1)?.year ?? '2026');
  const snapshot = statistics.find((item) => item.year === year);
  const chart = [
    { name: 'Active', value: snapshot?.active ?? 0 },
    { name: 'Deactivated', value: snapshot?.inactive ?? 0 },
  ];
  return (
    <div className="mdms-page">
      <PageHeader
        title="User & Role Management"
        subtitle="View administrators and consumers across your organisation."
      />
      {!editUser && !statusUser && <Feedback message={save.message} onClose={save.clear} />}
      <nav className="mdms-tabs" aria-label="User types">
        <Link className={tab === 'admins' ? 'active' : ''} to="?tab=admins">
          Admins
        </Link>
        <Link className={tab === 'consumers' ? 'active' : ''} to="?tab=consumers">
          Consumers
        </Link>
      </nav>
      <TableFilters placeholder="Search user name">
        {!search.has('tab') && <input type="hidden" name="tab" value={tab} />}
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
          </select>
        </label>
      </TableFilters>
      <DataTable
        rows={users.data}
        total={users.items}
        pages={users.pages}
        columns={[
          { key: 'id', label: 'User ID', sort: 'id', render: (user) => user.id },
          {
            key: 'name',
            label: 'Name',
            sort: 'name',
            render: (user) => (
              <>
                <strong>{user.name}</strong>
                <small>{user.email}</small>
              </>
            ),
          },
          {
            key: 'role',
            label: 'Role',
            sort: 'role',
            render: (user) =>
              user.role === 'EnterpriseAdmin'
                ? 'Enterprise admin'
                : user.role === 'ZoneAdmin'
                ? 'Zone admin'
                : 'Consumer',
          },
          { key: 'zone', label: 'Zone', sort: 'zoneName', render: (user) => user.zoneName },
          {
            key: 'status',
            label: 'Status',
            sort: 'status',
            render: (user) => <StatusBadge value={user.status} />,
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (user) => (
              <details className="mdms-row-menu"><summary>Actions</summary><div>
                <button onClick={() => setSelected(user)}>View</button>
                <button onClick={() => { save.clear(); setEditUser(user); }}>Edit</button>
                <button onClick={() => { save.clear(); setStatusUser(user); }}>{user.status === 'Active' ? 'Deactivate' : 'Activate'}</button>
              </div></details>
            ),
          },
        ]}
      />
      <section className="mdms-card">
        <div className="mdms-card-heading">
          <h2>User status overview</h2>
          <p>Calculated from account creation and status dates · All administrators and consumers</p>
        </div>
        <label className="mdms-inline-filter">
          Year
          <select
            aria-label="User statistics year"
            value={year}
            onChange={(event) => setYear(event.target.value)}
          >
            {statistics.map((item) => (
              <option key={item.year}>{item.year}</option>
            ))}
          </select>
        </label>
        <div
          className="mdms-chart"
          role="img"
          aria-label={`${year}: ${snapshot?.active ?? 0} active and ${
            snapshot?.inactive ?? 0
          } deactivated users`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chart}
                dataKey="value"
                nameKey="name"
                innerRadius={75}
                outerRadius={108}
                paddingAngle={2}
              >
                {chart.map((item, index) => (
                  <Cell key={item.name} fill={index === 0 ? '#119c89' : '#a7b7c7'} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <p className="mdms-note">
          Edit existing accounts here. New customer accounts are created by the zone administrator.
        </p>
      </section>
      {editUser && <Modal title={`Edit ${editUser.name}`} onClose={() => { if (!save.busy) setEditUser(null); }}>
        <Feedback message={save.message} />
        <form className="mdms-form" onSubmit={event => { event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget)); void save.run(() => saveEnterprise(`/users/${editUser.id}`, values), 'User updated and audit entry recorded.', () => setEditUser(null)); }}>
          <fieldset className="mdms-form" disabled={save.busy}>
            <label>Name<input name="name" required minLength={2} defaultValue={editUser.name} /></label>
            <label>Email<input name="email" type="email" required defaultValue={editUser.email} /></label>
            <label>Phone<input name="phone" type="tel" required pattern="\+?[0-9\-\s]{10,18}" defaultValue={editUser.phone} /></label>
            <p className="mdms-note">Role: {editUser.role}. Zone: {editUser.zoneName}. Account assignments are preserved.</p>
            <button className="mdms-primary" type="submit">{save.busy ? 'Saving...' : 'Save user'}</button>
          </fieldset>
        </form>
      </Modal>}
      {statusUser && <Modal title="Change user status" onClose={() => { if (!save.busy) setStatusUser(null); }}>
        <p>{statusUser.status === 'Active' ? 'Deactivate' : 'Activate'} {statusUser.name}? Deactivated accounts cannot log in.</p>
        <Feedback message={save.message} />
        <button className="mdms-primary" disabled={save.busy} onClick={() => void save.run(() => saveEnterprise(`/users/${statusUser.id}`, { status: statusUser.status === 'Active' ? 'Inactive' : 'Active' }), 'User status saved and audit entry recorded.', () => setStatusUser(null))}>{save.busy ? 'Saving...' : 'Confirm status change'}</button>
      </Modal>}
      {selected && (
        <Modal title={selected.name} onClose={() => setSelected(null)}>
          <StatusBadge value={selected.status} />
          <dl className="mdms-facts">
            {Object.entries({
              'User ID': selected.id,
              Email: selected.email,
              Phone: selected.phone,
              Role: selected.role,
              Zone: selected.zoneName,
            }).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </div>
  );
}
