import { useState, type FormEvent } from 'react';
import type { Meter } from '../../../shared/types/meter';
import Modal from '../../../shared/components/Modal';
import StatusBadge from '../../../shared/components/StatusBadge';

export default function MeterDialog({
  meter,
  mode,
  onClose,
}: {
  meter: Meter;
  mode: 'view' | 'edit' | 'status';
  onClose: () => void;
}) {
  const [notice, setNotice] = useState('');
  function validate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice('Meter details are valid. No changes were saved in this read-only demo.');
  }
  return (
    <Modal
      title={`${mode === 'edit' ? 'Edit' : mode === 'status' ? 'Change status of' : 'Meter'} ${
        meter.id
      }`}
      onClose={onClose}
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
              'Last reading': `${meter.lastReading.toLocaleString('en-IN')} kWh`,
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
        <form className="mdms-form" onSubmit={validate}>
          <label>
            Meter number
            <input required defaultValue={meter.meterNumber} />
          </label>
          <label>
            Installation address
            <input required pattern=".*\S.*" defaultValue={meter.address} />
          </label>
          <div className="mdms-form-grid">
            <label>
              Tariff category
              <select defaultValue={meter.tariffCategory}>
                {Array.from(
                  new Set([meter.tariffCategory, 'Residential', 'Commercial', 'Industrial']),
                ).map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Installed date
              <input type="date" required defaultValue={meter.installedDate} />
            </label>
          </div>
          <p className="mdms-note">
            The meter remains assigned to {meter.ownerName} in {meter.zoneName}.
          </p>
          <button className="mdms-primary" type="submit">
            Validate details
          </button>
        </form>
      )}
      {mode === 'status' && (
        <>
          <p>
            Preview changing this meter from {meter.status} to{' '}
            {meter.status === 'Active' ? 'Inactive' : 'Active'}.
          </p>
          <p className="mdms-note">Phase 1 does not save status changes.</p>
          <div className="mdms-form-actions">
            <button
              className="mdms-primary"
              onClick={() => setNotice('Status change validated. No changes were saved.')}
            >
              Confirm preview
            </button>
          </div>
        </>
      )}
      {notice && (
        <p className="mdms-notice" role="status">
          {notice}
        </p>
      )}
    </Modal>
  );
}
