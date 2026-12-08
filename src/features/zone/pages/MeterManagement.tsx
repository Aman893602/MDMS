import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  useLoaderData,
  useLocation,
  useNavigate,
  useRevalidator,
  useSearchParams,
  redirect,
  type LoaderFunctionArgs,
} from 'react-router-dom';
import MeterTable from '../components/MeterTable';
import ZoneModal from '../components/ZoneModal';
import TableFilters from '../../../shared/components/TableFilters';
import { getMeterPageByZone, getMetersByZone, getMetersForZoneExport, saveZoneMeter, updateMeterStatus } from '../services/meterService';
import { getCustomersByZone } from '../services/userService';
import { getZoneForAdmin } from '../services/zoneService';
import type { Meter } from '../types/meter';
import { useZoneAdmin } from '../useZoneAdmin';
import { downloadCsv, parseCsv, type CsvRow } from '../utils/csv';
import { useAuth } from '../../auth/context/AuthContext';
import { createZoneAuditLog } from '../services/auditService';

export async function loader({ request }: LoaderFunctionArgs) {
  const search = new URL(request.url).searchParams;
  const storedSession = localStorage.getItem('mdms.session');
  if (!storedSession) throw redirect('/login');
  let session: unknown;
  try {
    session = JSON.parse(storedSession);
  } catch {
    throw redirect('/login');
  }
  if (typeof session !== 'object' || session === null || !('role' in session) || session.role !== 'zone') {
    throw redirect('/access-denied');
  }
  if (!('id' in session) || typeof session.id !== 'string' || !session.id) {
    throw new Error('Your session is invalid. Please sign in again.');
  }
  if (!('zoneId' in session) || typeof session.zoneId !== 'string' || !session.zoneId) {
    throw new Error('Your account is not assigned to a zone.');
  }
  const zoneId = session.zoneId;
  await getZoneForAdmin(session.id, zoneId);
  const params: Record<string, string | number> = {
    _page: Math.max(1, Number(search.get('page')) || 1),
    _per_page: 8,
    _sort: search.get('sort') || 'id',
  };
  const where: Record<string, unknown> = { zoneId: { eq: zoneId } };
  if (search.get('search')?.trim()) {
    const term = search.get('search')!.trim();
    where.or = ['id', 'meterNumber', 'ownerName'].map((field) => ({ [field]: { contains: term } }));
  }
  if (search.get('status')) where.status = { eq: search.get('status') };
  params._where = JSON.stringify(where);
  const [meters, userResult] = await Promise.all([
    getMeterPageByZone(zoneId, params),
    getCustomersByZone(zoneId),
  ]);
  return { meters, users: userResult.data };
}

export default function MeterManagement() {
  const { meters, users } = useLoaderData<typeof loader>();
  const { zoneId, zoneName } = useZoneAdmin();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { revalidate } = useRevalidator();
  const location = useLocation();
  const [search] = useSearchParams();
  const [modal, setModal] = useState<'add' | 'edit' | null>(location.state?.openAdd ? 'add' : null);
  const [selected, setSelected] = useState<Meter | null>(null);
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selection, setSelection] = useState<{ zoneId: string; ids: string[] }>({ zoneId, ids: [] });
  const selectedIds = selection.zoneId === zoneId ? selection.ids : [];
  const [showImport, setShowImport] = useState(false);
  const [csvRows, setCsvRows] = useState<CsvRow[]>([]);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvError, setCsvError] = useState('');
  const [csvSummary, setCsvSummary] = useState('');
  const [importing, setImporting] = useState(false);
  const [existingMeters, setExistingMeters] = useState<Meter[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    revalidate();
  }, [revalidate, zoneId]);

  const checkedCsvRows = useMemo(() => {
    const seen = new Set<string>();
    return csvRows.map((row) => {
      const errors: string[] = [];
      const meterNumber = row.values.meternumber?.trim() ?? '';
      const customerId = row.values.customerid?.trim() ?? '';
      const installedDate = row.values.installeddate?.trim() ?? '';
      const tariffCategory = row.values.tariffcategory?.trim() ?? '';
      if (!meterNumber) errors.push('Meter number is required.');
      else {
        const key = meterNumber.toLowerCase();
        if (seen.has(key) || existingMeters.some((meter) => meter.meterNumber.toLowerCase() === key)) errors.push('Meter number is a duplicate.');
        seen.add(key);
      }
      if (!users.some((user) => user.id === customerId && user.role === 'Customer')) errors.push('Customer ID must belong to this zone.');
      if (!row.values.address?.trim()) errors.push('Address is required.');
      const parsedDate = new Date(`${installedDate}T00:00:00`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(installedDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== installedDate) errors.push('Installed date must be a valid YYYY-MM-DD date.');
      if (!['Residential', 'Commercial', 'Industrial'].includes(tariffCategory)) errors.push('Tariff must be Residential, Commercial, or Industrial.');
      return { ...row, errors };
    });
  }, [csvRows, existingMeters, users]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setFormError('');
    try {
      const saved = await saveZoneMeter(zoneId, {
        meterNumber: String(form.get('meterNumber') ?? ''),
        customerId: String(form.get('customerId') ?? ''),
        address: String(form.get('address') ?? ''),
        status: selected?.status ?? 'Active',
        installedDate: String(form.get('installedDate') ?? ''),
        tariffCategory: String(form.get('tariffCategory') ?? 'Residential'),
      }, selected?.id);
      if (user) await createZoneAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: "ZoneAdmin",
        action: selected ? "UPDATE" : "CREATE",
        resourceType: "Meter",
        resourceId: selected?.id ?? saved.data.id,
        zoneId,
        details: selected ? "Meter details updated." : "Meter created.",
      });
      setModal(null);
      setNotice(`Meter ${selected ? 'updated' : 'created'} successfully.`);
      revalidate();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to save the meter.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(meter: Meter) {
    const nextStatus = meter.status === 'Active' ? 'Inactive' : 'Active';
    if (nextStatus === 'Inactive' && !window.confirm(`Deactivate meter ${meter.id}?`)) return;
    try {
      await updateMeterStatus(zoneId, meter.id, nextStatus);
      if (user) await createZoneAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: "ZoneAdmin",
        action: nextStatus === "Active" ? "ACTIVATE" : "DEACTIVATE",
        resourceType: "Meter",
        resourceId: meter.id,
        zoneId,
        details: `Meter status changed to ${nextStatus}.`,
      });
      setNotice(`Meter ${meter.id} ${nextStatus === 'Active' ? 'activated' : 'deactivated'}.`);
      revalidate();
    } catch {
      setNotice(`Could not update the status for ${meter.id}.`);
    }
  }

  async function openImporter() {
    setShowImport(true);
    setCsvError('');
    setCsvSummary('');
    try {
      const result = await getMetersByZone(zoneId);
      setExistingMeters(result.data);
    } catch {
      setCsvError('Could not load existing meters for duplicate checks.');
    }
  }

  async function readCsv(file?: File) {
    setCsvError('');
    setCsvSummary('');
    setCsvRows([]);
    setCsvFileName(file?.name ?? '');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) { setCsvError('Choose a .csv file.'); return; }
    try {
      const parsed = parseCsv(await file.text());
      const required = ['meternumber', 'customerid', 'address', 'installeddate', 'tariffcategory'];
      const missing = required.filter((header) => !parsed.headers.some((item) => item.toLowerCase() === header));
      if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(', ')}.`);
      setCsvRows(parsed.rows);
      if (!parsed.rows.length) setCsvError('The CSV has no data rows.');
    } catch (error) {
      setCsvError(error instanceof Error ? error.message : 'Could not read the CSV file.');
    }
  }

  async function importCsv() {
    if (!window.confirm(`Import ${checkedCsvRows.filter((row) => !row.errors.length).length} valid meter rows? Invalid rows will be skipped.`)) return;
    setImporting(true);
    let imported = 0;
    let failed = 0;
    const rowFailures: string[] = [];
    for (const row of checkedCsvRows) {
      if (row.errors.length) { failed += 1; continue; }
      try {
        await saveZoneMeter(zoneId, {
          meterNumber: row.values.meternumber,
          customerId: row.values.customerid,
          address: row.values.address,
          installedDate: row.values.installeddate,
          tariffCategory: row.values.tariffcategory,
          status: 'Active',
        });
        imported += 1;
      } catch (error) {
        failed += 1;
        rowFailures.push(`Row ${row.rowNumber}: ${error instanceof Error ? error.message : 'Save failed.'}`);
      }
    }
    setImporting(false);
    setCsvSummary(`Imported ${imported}; skipped or failed ${failed}.${rowFailures.length ? ` ${rowFailures.join(' ')}` : ''}`);
    if (user) await createZoneAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: "ZoneAdmin",
      action: "IMPORT",
      resourceType: "Meter",
      resourceId: csvFileName || "CSV",
      zoneId,
      details: `CSV import completed: ${imported} imported, ${failed} skipped or failed.`,
    });
    setNotice(`CSV import finished: ${imported} imported, ${failed} skipped or failed.`);
    setExistingMeters((current) => [...current]);
    revalidate();
  }

  async function exportCsv() {
    try {
      const result = await getMetersForZoneExport(zoneId, search.get('search') ?? '', search.get('status') ?? '');
      downloadCsv('zone-meters.csv', ['Meter ID', 'Meter number', 'Customer ID', 'Owner name', 'Address', 'Zone ID', 'Status', 'Installed date', 'Tariff category', 'Last reading (kWh)'], result.data.map((meter) => [meter.id, meter.meterNumber, meter.customerId, meter.ownerName ?? '', meter.address, meter.zoneId, meter.status, meter.installedDate, meter.tariffCategory, meter.lastReading]));
      if (user) await createZoneAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: "ZoneAdmin",
        action: "EXPORT",
        resourceType: "Meter",
        resourceId: "zone-meters.csv",
        zoneId,
        details: `Exported ${result.data.length} filtered meters.`,
      });
      setNotice(`Exported ${result.data.length} filtered meters.`);
    } catch {
      setNotice('Could not export meter data. Please try again.');
    }
  }

  async function bulkDeactivate() {
    const zoneMeters = await getMetersForZoneExport(zoneId, '', '');
    const active = zoneMeters.data.filter((meter) => selectedIds.includes(meter.id) && meter.status === 'Active');
    if (!active.length) { setNotice('Select at least one active meter on the current result pages.'); return; }
    if (!window.confirm(`Deactivate ${selectedIds.length} selected meters? Only active meters will change.`)) return;
    setBulkSaving(true);
    const results = await Promise.allSettled(active.map((meter) => updateMeterStatus(zoneId, meter.id, 'Inactive')));
    const changed = results.filter((result) => result.status === 'fulfilled').length;
    if (user) await createZoneAuditLog({
      actorId: user.id,
      actorName: user.name,
      actorRole: "ZoneAdmin",
      action: "DEACTIVATE",
      resourceType: "Meter",
      resourceId: selectedIds.join(","),
      zoneId,
      details: `Bulk deactivation completed: ${changed} deactivated.`,
    });
    setSelection({ zoneId, ids: [] });
    setNotice(`Deactivated ${changed} meter${changed === 1 ? '' : 's'}${changed < active.length ? `; ${active.length - changed} failed` : ''}.`);
    setBulkSaving(false);
    revalidate();
  }
  return (
    <div className="zone-page">
      <div className="page-heading-row">
        <div>
          <h1>Meter management</h1>
          <p>Track devices and owners in {zoneName}.</p>
        </div>
        <div className="meter-heading-actions">
        <button className="button-secondary" onClick={() => { downloadCsv('meter-import-template.csv', ['MeterNumber', 'CustomerId', 'Address', 'InstalledDate', 'TariffCategory'], [['ESY-MTR-99999', users[0]?.id ?? '', '10 Main Road, Mangalore', '2026-01-15', 'Residential']]); }}>
          CSV template
        </button>
        <button className="button-secondary" onClick={() => void openImporter()}>
          Import CSV
        </button>
        <button className="button-secondary" onClick={() => void exportCsv()}>
          Export CSV
        </button>
        <button
          className="button-primary"
          onClick={() => {
            setSelected(null);
            setFormError('');
            setModal('add');
          }}
        >
          Add meter
        </button>
        </div>
      </div>
      {notice && (
        <p className="mdms-notice" role="status">
          {notice}
        </p>
      )}
      {selectedIds.length > 0 && <div className="bulk-action-bar"><span><strong>{selectedIds.length}</strong> meters selected</span><button className="button-secondary" onClick={() => setSelection({ zoneId, ids: [] })}>Clear selection</button><button className="button-primary" disabled={bulkSaving} onClick={() => void bulkDeactivate()}>{bulkSaving ? 'Deactivating…' : 'Deactivate selected'}</button></div>}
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
        selectedIds={selectedIds}
        onSelectionChange={(ids) => setSelection({ zoneId, ids })}
        onView={(id) => navigate(`/zone/meters/${id}`)}
        onEdit={(meter) => {
          setSelected(meter);
          setFormError('');
          setModal('edit');
        }}
        onToggleStatus={toggleStatus}
      />
      {showImport && <ZoneModal title="Import meters from CSV" subtitle="Required columns: MeterNumber, CustomerId, Address, InstalledDate, TariffCategory" onClose={() => { setShowImport(false); setCsvRows([]); }}>
        <div className="zone-form">
          <label>CSV file<input type="file" accept=".csv,text/csv" onChange={(event) => void readCsv(event.target.files?.[0])} /></label>
          {csvFileName && <p className="phase-note">Selected: {csvFileName}</p>}
          {csvError && <p className="notice notice-error" role="alert">{csvError}</p>}
          {csvRows.length > 0 && <>
            <p className="phase-note">{checkedCsvRows.filter((row) => !row.errors.length).length} valid · {checkedCsvRows.filter((row) => row.errors.length > 0).length} invalid. Invalid rows are skipped and shown below.</p>
            <div className="csv-preview-scroll"><table className="data-table"><thead><tr><th>Row</th><th>Meter number</th><th>Customer</th><th>Validation</th></tr></thead><tbody>{checkedCsvRows.map((row) => <tr key={row.rowNumber}><td>{row.rowNumber}</td><td>{row.values.meternumber}</td><td>{row.values.customerid}</td><td>{row.errors.length ? row.errors.join(' ') : 'Ready to import'}</td></tr>)}</tbody></table></div>
            <button className="button-primary" disabled={importing || checkedCsvRows.every((row) => row.errors.length > 0)} onClick={() => void importCsv()}>{importing ? 'Importing…' : 'Confirm import valid rows'}</button>
          </>}
          {csvSummary && <p className="notice notice-success" role="status">{csvSummary}</p>}
        </div>
      </ZoneModal>}
      {modal && (
        <ZoneModal
          title={modal === 'add' ? 'Add meter' : `Edit ${selected?.id}`}
          onClose={() => setModal(null)}
        >
          <form className="zone-form" onSubmit={save}>
            <label>
              Meter number
              <input name="meterNumber" required defaultValue={selected?.meterNumber} />
            </label>
            <label>
              Customer
              <select name="customerId" required defaultValue={selected?.customerId ?? ''}>
                <option value="" disabled>
                  Select a customer
                </option>
                {users.filter((user) => user.status === 'Active' || user.id === selected?.customerId).map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Installation address
              <input name="address" required defaultValue={selected?.address} />
            </label>
            <div className="form-two-col">
              <label>
                Tariff category
                <select name="tariffCategory" defaultValue={selected?.tariffCategory ?? 'Residential'}>
                  <option>Residential</option>
                  <option>Commercial</option>
                  <option>Industrial</option>
                </select>
              </label>
              <label>
                Installed date
                <input name="installedDate" type="date" required defaultValue={selected?.installedDate} />
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="button-secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button className="button-primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : selected ? 'Save changes' : 'Add meter'}
              </button>
            </div>
            {formError && <p className="notice notice-error" role="alert">{formError}</p>}
          </form>
        </ZoneModal>
      )}
    </div>
  );
}
