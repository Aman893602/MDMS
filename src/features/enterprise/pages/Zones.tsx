import { useState, type FormEvent } from 'react';
import { Link, useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { getAdmins, getZonePage, tableQuery } from '../services/enterpriseService';
import type { Zone } from '../types/enterprise';
import PageHeader from '../../../shared/components/PageHeader';
import DataTable from '../../../shared/components/DataTable';
import StatusBadge from '../../../shared/components/StatusBadge';
import TableFilters from '../../../shared/components/TableFilters';
import Modal from '../../../shared/components/Modal';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const query = tableQuery(url, 'name', ['name', 'id', 'meterCount', 'status']);
  if (url.searchParams.get('status')) query.status = url.searchParams.get('status')!;
  const [zones, admins] = await Promise.all([
    getZonePage(query, request.signal),
    getAdmins(request.signal),
  ]);
  return { zones, admins };
}

export default function Zones() {
  const { zones, admins } = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  const [formZone, setFormZone] = useState<Zone | 'new' | null>(null);
  const [statusZone, setStatusZone] = useState<Zone | null>(null);
  const [notice, setNotice] = useState('');
  const selected = formZone && formZone !== 'new' ? formZone : undefined;

  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (!String(values.get('name')).trim() || !String(values.get('location')).trim()) return;
    setFormZone(null);
    setNotice('Zone details are valid. Phase 1 is read-only, so no changes were saved.');
  }

  return (
    <div className="mdms-page">
      <PageHeader
        title="Zone Management"
        subtitle="View service areas, assigned administrators, and meter coverage."
        action={
          <button className="mdms-primary" onClick={() => setFormZone('new')}>
            <Plus size={17} />
            Add zone
          </button>
        }
      />
      {notice && (
        <p className="mdms-notice" role="status">
          {notice}
        </p>
      )}
      <TableFilters placeholder="Search zone name">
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
        rows={zones.data}
        total={zones.items}
        pages={zones.pages}
        columns={[
          { key: 'id', label: 'Zone ID', sort: 'id', render: (zone) => zone.id },
          {
            key: 'name',
            label: 'Zone name',
            sort: 'name',
            render: (zone) => (
              <Link className="mdms-text-link" to={`/enterprise/zones/${zone.id}`}>
                {zone.name}
              </Link>
            ),
          },
          { key: 'admin', label: 'Assigned admin', render: (zone) => zone.adminName },
          {
            key: 'meters',
            label: 'Total meters',
            sort: 'meterCount',
            render: (zone) => zone.meterCount,
          },
          {
            key: 'status',
            label: 'Status',
            sort: 'status',
            render: (zone) => <StatusBadge value={zone.status} />,
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (zone) => (
              <details className="mdms-row-menu">
                <summary aria-label={`Actions for ${zone.name}`}>Actions</summary>
                <div>
                  <Link className="mdms-menu-link" to={`/enterprise/zones/${zone.id}`}>
                    View details
                  </Link>
                  <button onClick={() => setFormZone(zone)}>Edit</button>
                  <button onClick={() => setStatusZone(zone)}>
                    {zone.status === 'Active' ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </details>
            ),
          },
        ]}
      />
      {formZone && (
        <Modal
          title={selected ? `Edit ${selected.name}` : 'Add zone'}
          onClose={() => setFormZone(null)}
        >
          <form className="mdms-form" onSubmit={validate}>
            <label>
              Zone name
              <input
                name="name"
                required
                minLength={2}
                pattern=".*\S.*"
                defaultValue={selected?.name}
              />
            </label>
            <label>
              Assigned administrator
              <select name="adminId" required defaultValue={selected?.adminId ?? ''}>
                <option value="" disabled>
                  Select administrator
                </option>
                {admins
                  .filter((user) => user.role === 'ZoneAdmin')
                  .map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="mdms-form-grid">
              <label>
                Location
                <input
                  name="location"
                  required
                  pattern=".*\S.*"
                  defaultValue={selected?.location}
                />
              </label>
              <label>
                Pincode
                <input
                  name="pincode"
                  required
                  pattern="[1-9][0-9]{5}"
                  title="Enter a valid six-digit Indian pincode"
                  inputMode="numeric"
                  defaultValue={selected?.pincode}
                />
              </label>
            </div>
            <label>
              Description
              <textarea
                name="description"
                required
                minLength={5}
                defaultValue={selected?.description}
              />
            </label>
            <p className="mdms-note">
              Validate the form to preview this action. Data is not saved in Phase 1.
            </p>
            <div className="mdms-form-actions">
              <button type="button" className="mdms-button" onClick={() => setFormZone(null)}>
                Cancel
              </button>
              <button className="mdms-primary" type="submit">
                Validate details
              </button>
            </div>
          </form>
        </Modal>
      )}
      {statusZone && (
        <Modal
          title={`${statusZone.status === 'Active' ? 'Deactivate' : 'Activate'} zone`}
          onClose={() => setStatusZone(null)}
        >
          <p>
            Review the status change for <strong>{statusZone.name}</strong>.
          </p>
          <p className="mdms-note">This preview will not change the database.</p>
          <div className="mdms-form-actions">
            <button className="mdms-button" onClick={() => setStatusZone(null)}>
              Cancel
            </button>
            <button
              className="mdms-primary"
              onClick={() => {
                setNotice(`Status change for ${statusZone.name} validated. No changes were saved.`);
                setStatusZone(null);
              }}
            >
              Confirm preview
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
