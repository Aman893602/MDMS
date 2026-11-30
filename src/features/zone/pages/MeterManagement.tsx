import { useState, type FormEvent } from 'react';
import {
  useLoaderData,
  useLocation,
  useNavigate,
  useSearchParams,
  type LoaderFunctionArgs,
} from 'react-router-dom';
import MeterTable from '../components/MeterTable';
import ZoneModal from '../components/ZoneModal';
import TableFilters from '../../../shared/components/TableFilters';
import { getMeterPageByZone } from '../services/meterService';
import { getCustomersByZone } from '../services/userService';
import type { Meter } from '../types/meter';
import { useZoneAdmin } from '../ZoneAdminContext';

export async function loader({ request }: LoaderFunctionArgs) {
  const search = new URL(request.url).searchParams;
  const zoneId = localStorage.getItem('mdms.zoneId') ?? 'Z001';
  const params: Record<string, string | number> = {
    _page: Math.max(1, Number(search.get('page')) || 1),
    _per_page: 8,
    _sort: search.get('sort') || 'id',
  };
  if (search.get('search')) params['ownerName:contains'] = search.get('search')!;
  if (search.get('status')) params.status = search.get('status')!;
  const [meters, userResult] = await Promise.all([
    getMeterPageByZone(zoneId, params),
    getCustomersByZone(zoneId),
  ]);
  return { meters, users: userResult.data };
}

export default function MeterManagement() {
  const { meters, users } = useLoaderData<typeof loader>();
  const { zoneName } = useZoneAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const [search] = useSearchParams();
  const [modal, setModal] = useState<'add' | 'edit' | null>(location.state?.openAdd ? 'add' : null);
  const [selected, setSelected] = useState<Meter | null>(null);
  const [notice, setNotice] = useState('');
  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setModal(null);
    setNotice('Meter details are valid. No changes were saved in Phase 1.');
  }
  return (
    <div className="zone-page">
      <div className="page-heading-row">
        <div>
          <h1>Meter management</h1>
          <p>Track devices and owners in {zoneName}.</p>
        </div>
        <button
          className="button-primary"
          onClick={() => {
            setSelected(null);
            setModal('add');
          }}
        >
          Add meter
        </button>
      </div>
      {notice && (
        <p className="mdms-notice" role="status">
          {notice}
        </p>
      )}
      <TableFilters placeholder="Search owner name">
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
        onView={(id) => navigate(`/zone/meters/${id}`)}
        onEdit={(meter) => {
          setSelected(meter);
          setModal('edit');
        }}
        onToggleStatus={(meter) =>
          setNotice(`Status change for ${meter.id} previewed. No changes were saved.`)
        }
      />
      {modal && (
        <ZoneModal
          title={modal === 'add' ? 'Add meter' : `Edit ${selected?.id}`}
          onClose={() => setModal(null)}
        >
          <form className="zone-form" onSubmit={validate}>
            <label>
              Meter ID
              <input
                required
                defaultValue={selected?.id}
                readOnly={modal === 'edit'}
                pattern="[A-Za-z0-9-]+"
              />
            </label>
            <label>
              Meter number
              <input required defaultValue={selected?.meterNumber} />
            </label>
            <label>
              Customer
              <select required defaultValue={selected?.customerId ?? ''}>
                <option value="" disabled>
                  Select a customer
                </option>
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Installation address
              <input required defaultValue={selected?.address} />
            </label>
            <div className="form-two-col">
              <label>
                Tariff category
                <select defaultValue={selected?.tariffCategory ?? 'Residential'}>
                  <option>Residential</option>
                  <option>Commercial</option>
                  <option>Industrial</option>
                </select>
              </label>
              <label>
                Installed date
                <input type="date" required defaultValue={selected?.installedDate} />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="button-secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="button-primary" type="submit">
                Validate details
              </button>
            </div>
          </form>
        </ZoneModal>
      )}
    </div>
  );
}
