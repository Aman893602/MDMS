import { useFormatting } from '../../../shared/policies/EnterprisePolicy';
import { useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import { getAuditPage } from '../services/enterpriseService';
import { useState } from 'react';
import { auditQuery, exportAudit } from '../services/auditExport';
import Feedback from '../../../shared/components/Feedback';
import PageHeader from '../../../shared/components/PageHeader';
import DataTable from '../../../shared/components/DataTable';
import TableFilters from '../../../shared/components/TableFilters';
import StatusBadge from '../../../shared/components/StatusBadge';
import { useAuth } from '../../auth/context/AuthContext';
import { recordActivity } from '../../../shared/services/activityService';

export async function loader({ request }: LoaderFunctionArgs) {
  return getAuditPage(auditQuery(new URL(request.url)), request.signal);
}

export default function AuditLogs() {
  const { formatDate } = useFormatting();
  const { user } = useAuth();
  const logs = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  async function download(format: 'csv' | 'pdf') {
    setBusy(true); setMessage(null);
    try {
      const count = await exportAudit(new URL(window.location.href), format);
      let auditSaved = true;
      if (user) await recordActivity(user, 'Export', 'AuditLog', format, `${count} entries exported as ${format.toUpperCase()}.`).catch(() => { auditSaved = false; });
      setMessage({ text: `${count} matching entries exported.${auditSaved ? '' : ' The export audit entry could not be saved.'}`, error: !auditSaved });
    }
    catch (error) {
      if (user) await recordActivity(user, 'Export', 'AuditLog', format, 'Export failed.', 'Failed').catch(() => {});
      setMessage({ text: error instanceof Error ? error.message : 'Export failed.', error: true });
    }
    finally { setBusy(false); }
  }
  return (
    <div className="mdms-page">
      <PageHeader
        title="Audit Logs"
        action={<div className="mdms-form-actions"><button className="mdms-button" disabled={busy} onClick={() => void download('csv')}>Export CSV</button><button className="mdms-primary" disabled={busy} onClick={() => void download('pdf')}>{busy ? 'Exporting...' : 'Export PDF'}</button></div>}
        subtitle="A record of who performed an action, when it happened, and its result."
      />
      <Feedback message={message} onClose={() => setMessage(null)} />
      <TableFilters placeholder="Filter by user name">
        <label>
          Status
          <select name="result" defaultValue={search.get('result') ?? ''}>
            <option value="">All statuses</option>
            <option>Success</option>
            <option>Failed</option>
          </select>
        </label>
        <label>
          From
          <input name="from" type="date" defaultValue={search.get('from') ?? ''} />
        </label>
        <label>
          To
          <input name="to" type="date" defaultValue={search.get('to') ?? ''} />
        </label>
      </TableFilters>
      <DataTable
        rows={logs.data}
        total={logs.items}
        pages={logs.pages}
        columns={[
          { key: 'id', label: 'Log ID', sort: 'id', render: (log) => log.id },
          {
            key: 'timestamp',
            label: 'Timestamp',
            sort: 'timestamp',
            render: (log) => formatDate(log.timestamp, true),
          },
          {
            key: 'user',
            label: 'User',
            sort: 'actorName',
            render: (log) => (
              <>
                {log.actorName}
                <small>{log.actorId}</small>
              </>
            ),
          },
          { key: 'action', label: 'Action', sort: 'action', render: (log) => log.action },
          {
            key: 'resource',
            label: 'Resource',
            render: (log) => (
              <>
                {log.resourceType}
                <small>{log.resourceId}</small>
              </>
            ),
          },
          {
            key: 'status',
            label: 'Status',
            sort: 'result',
            render: (log) => <StatusBadge value={log.result} />,
          },
        ]}
      />
    </div>
  );
}
