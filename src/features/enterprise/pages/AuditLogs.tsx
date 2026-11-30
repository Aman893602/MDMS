import { useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router-dom';
import { getAuditPage, tableQuery } from '../services/enterpriseService';
import PageHeader from '../../../shared/components/PageHeader';
import DataTable from '../../../shared/components/DataTable';
import TableFilters from '../../../shared/components/TableFilters';
import StatusBadge from '../../../shared/components/StatusBadge';

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const query = tableQuery(url, 'actorName', ['timestamp', 'id', 'actorName', 'action', 'result']);
  if (!url.searchParams.has('sort')) query._sort = '-timestamp';
  if (url.searchParams.get('result')) query.result = url.searchParams.get('result')!;
  if (url.searchParams.get('from'))
    query['timestamp:gte'] = `${url.searchParams.get('from')}T00:00:00`;
  if (url.searchParams.get('to')) query['timestamp:lte'] = `${url.searchParams.get('to')}T23:59:59`;
  return getAuditPage(query, request.signal);
}

export default function AuditLogs() {
  const logs = useLoaderData<typeof loader>();
  const [search] = useSearchParams();
  return (
    <div className="mdms-page">
      <PageHeader
        title="Audit Logs"
        subtitle="A record of who performed an action, when it happened, and its result."
      />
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
            render: (log) => new Date(log.timestamp).toLocaleString('en-IN'),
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
