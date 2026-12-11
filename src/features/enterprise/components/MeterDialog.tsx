import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
import { type FormEvent } from 'react';
import type { Meter } from '../../../shared/types/meter';
import Modal from '../../../shared/components/Modal';
import StatusBadge from '../../../shared/components/StatusBadge';
import Feedback from '../../../shared/components/Feedback';
import useSave from '../hooks/useSave';
import { saveEnterprise } from '../services/enterpriseService';

export default function MeterDialog({
  meter,
  mode,
  onClose,
  onSaved,
}: {
  meter: Meter;
  mode: 'view' | 'edit' | 'status';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { formatNumber } = useFormatting();
  const save = useSave();
  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    void save.run(() => saveEnterprise(`/meters/${meter.id}`, values), 'Meter saved.', onSaved);
  }
  return (
    <Modal
      title={`${mode === 'edit' ? 'Edit' : mode === 'status' ? 'Change status of' : 'Meter'} ${
        meter.id
      }`}
      onClose={() => { if (!save.busy) onClose(); }}
    >
      {mode === 'view' && (
        <>
          <StatusBadge value={meter.status} />
          <dl className="mdms-facts">
            {Object.entries({
              'Meter number': meter.meterNumber,
              Owner: meter.ownerName,
              Zone: meter.zoneName,
              Address: meter.address,
              'Installed date': meter.installedDate,
              'Tariff category': meter.tariffCategory,
              'Last reading': `${formatNumber(meter.lastReading)} kWh`,
            }).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value || 'Not provided'}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {mode === 'edit' && (
        <form className="mdms-form" onSubmit={validate}><fieldset className="mdms-form" disabled={save.busy}>
          <label>
            Meter number
            <input name="meterNumber" required defaultValue={meter.meterNumber} />
          </label>
          <label>
            Installation address
            <input name="address" required pattern=".*\S.*" defaultValue={meter.address} />
          </label>
          <div className="mdms-form-grid">
            <label>
              Tariff category
              <select name="tariffCategory" defaultValue={meter.tariffCategory}>
                {Array.from(
                  new Set([meter.tariffCategory, 'Residential', 'Commercial', 'Industrial']),
                ).map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Installed date
              <input name="installedDate" type="date" required defaultValue={meter.installedDate} />
            </label>
          </div>
          <p className="mdms-note">
            The meter remains assigned to {meter.ownerName} in {meter.zoneName}.
          </p>
          <button className="mdms-primary" type="submit">
            {save.busy ? 'Saving...' : 'Save meter'}
          </button>
        </fieldset></form>
      )}
      {mode === 'status' && (
        <>
          <p>
            Change this meter from {meter.status} to{' '}
            {meter.status === 'Active' ? 'Inactive' : 'Active'}.
          </p>
          <p className="mdms-note">The status change will be saved and recorded in the audit log.</p>
          <div className="mdms-form-actions">
            <button
              className="mdms-primary"
              disabled={save.busy} onClick={() => void save.run(() => saveEnterprise(`/meters/${meter.id}`, { status: meter.status === 'Active' ? 'Inactive' : 'Active' }), 'Meter status saved.', onSaved)}
            >
              {save.busy ? 'Saving...' : 'Confirm status change'}
            </button>
          </div>
        </>
      )}
      <Feedback message={save.message} />
    </Modal>
  );
}
