import { useState, type FormEvent } from 'react';
import { Link, useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { getZonePage, tableQuery, saveEnterprise } from '../services/enterpriseService';
import type { Zone } from '../types/enterprise';
import PageHeader from '../../../shared/components/PageHeader';
import DataTable from '../../../shared/components/DataTable';
import StatusBadge from '../../../shared/components/StatusBadge';
import TableFilters from '../../../shared/components/TableFilters';
import Modal from '../../../shared/components/Modal';
import Feedback from '../../../shared/components/Feedback';
import useSave from '../hooks/useSave';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const query = tableQuery(url, 'name', ['name', 'id', 'meterCount', 'status']);
  if (url.searchParams.get('status')) query.status = url.searchParams.get('status')!;
  return { zones: await getZonePage(query, request.signal) };
}

export default function Zones() {
  const { zones } = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  const [formZone, setFormZone] = useState<Zone | 'new' | null>(null);
  const [statusZone, setStatusZone] = useState<Zone | null>(null);
  const save = useSave();
  const selected = formZone && formZone !== 'new' ? formZone : undefined;

  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (!String(values.get('name')).trim() || !String(values.get('location')).trim()) return;
    void save.run(() => saveEnterprise(selected ? `/zones/${selected.id}` : '/zones', Object.fromEntries(values), !selected), selected ? 'Zone saved.' : 'Zone and administrator created. Credentials email sent.', () => setFormZone(null));
  }

  return (
    <div className="mdms-page">
      <PageHeader
        title="Zone Management"
        subtitle="View service areas, assigned administrators, and meter coverage."
        action={
          <button className="mdms-primary" onClick={() => { save.clear(); setFormZone('new'); }}>
            <Plus size={17} />
            Add zone
          </button>
        }
      />
      {!formZone && !statusZone && <Feedback message={save.message} onClose={save.clear} />}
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
                  <button onClick={() => { save.clear(); setFormZone(zone); }}>Edit</button>
                  <button onClick={() => { save.clear(); setStatusZone(zone); }}>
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
          onClose={() => { if (!save.busy) setFormZone(null); }}
        >
          <Feedback message={save.message} /><form className="mdms-form" onSubmit={validate}><fieldset className="mdms-form" disabled={save.busy}>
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
            {selected ? <p className="mdms-note">Administrator: {selected.adminName}. Edit this account in User & Role Management.</p> : <>
              <label>Administrator name<input name="adminName" required minLength={2} /></label>
              <label>Administrator email<input name="adminEmail" type="email" required /></label>
              <label>Administrator phone<input name="adminPhone" type="tel" required pattern="\+?[0-9\-\s]{10,18}" /></label>
              <p className="mdms-note">A new administrator account will be created. Login credentials will be sent by email.</p>
            </>}
            <div className="mdms-form-grid">
              <label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" required defaultValue={selected?.latitude} /></label>
              <label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" required defaultValue={selected?.longitude} /></label>
            </div>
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
              Coordinates place this service area on the enterprise map.
            </p>
            <div className="mdms-form-actions">
              <button type="button" className="mdms-button" onClick={() => setFormZone(null)}>
                Cancel
              </button>
              <button className="mdms-primary" type="submit">
                {save.busy ? 'Saving...' : 'Save zone'}
              </button>
            </div>
          </fieldset></form>
        </Modal>
      )}
      {statusZone && (
        <Modal
          title={`${statusZone.status === 'Active' ? 'Deactivate' : 'Activate'} zone`}
          onClose={() => { if (!save.busy) setStatusZone(null); }}
        >
          <p>
            Review the status change for <strong>{statusZone.name}</strong>.
          </p>
          <p className="mdms-note">{statusZone.status === 'Active' ? `This zone has ${statusZone.meterCount} meters. Its ${statusZone.activeMeterCount} active meters will be deactivated. Reactivate meters individually after reactivating the zone.` : 'Meters remain inactive until you activate them individually.'}</p>
          <Feedback message={save.message} />
          <div className="mdms-form-actions">
            <button className="mdms-button" disabled={save.busy} onClick={() => setStatusZone(null)}>
              Cancel
            </button>
            <button
              className="mdms-primary"
              disabled={save.busy}
              onClick={() => void save.run(() => saveEnterprise(`/zones/${statusZone.id}`, { status: statusZone.status === 'Active' ? 'Inactive' : 'Active' }), 'Zone status saved.', () => setStatusZone(null))}
            >
              {save.busy ? 'Saving...' : 'Confirm status change'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
