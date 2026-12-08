import type { AuditLog } from '../types/enterprise';
import { getAuditPage, tableQuery } from './enterpriseService';

export function auditQuery(url: URL) {
  const query = tableQuery(url, 'actorName', ['timestamp', 'id', 'actorName', 'action', 'result']);
  if (!url.searchParams.has('sort')) query._sort = '-timestamp';
  if (url.searchParams.get('result')) query.result = url.searchParams.get('result')!;
  if (url.searchParams.get('from')) query['timestamp:gte'] = `${url.searchParams.get('from')}T00:00:00.000Z`;
  if (url.searchParams.get('to')) query['timestamp:lte'] = `${url.searchParams.get('to')}T23:59:59.999Z`;
  return query;
}
const headings = ['Timestamp (UTC)', 'User', 'Action', 'Resource', 'Result', 'Details'];
const row = (log: AuditLog) => [log.timestamp, `${log.actorName} (${log.actorId})`, log.action, `${log.resourceType}: ${log.resourceId}`, log.result, log.details];
function csvCell(value: string) {
  // Prevent a name/details value from being interpreted as a spreadsheet formula.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
export async function exportAudit(url: URL, format: 'csv' | 'pdf') {
  const query = { ...auditQuery(url), _page: 1, _per_page: 100 };
  const logs: AuditLog[] = [];
  let page;
  do {
    page = await getAuditPage(query);
    logs.push(...page.data);
    query._page++;
  } while (page.next);
  if (!logs.length) throw new Error('No matching audit entries to export.');
  const filename = `mdms-audit-${new Date().toISOString().slice(0, 10)}`;
  if (format === 'csv') {
    const csv = '\uFEFF' + [headings, ...logs.map(row)].map(values => values.map(csvCell).join(',')).join('\r\n');
    const objectUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = objectUrl; link.download = `${filename}.csv`; link.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } else {
    const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const document = new jsPDF({ orientation: 'landscape' });
    document.setFontSize(16); document.text('MDMS - Audit Logs', 14, 16);
    document.setFontSize(9); document.text(`Exported ${new Date().toISOString()} | ${logs.length} matching entries`, 14, 23);
    document.text(document.splitTextToSize(`Filters: ${url.searchParams.toString() || 'All entries'}`, 265), 14, 29);
    autoTable(document, { head: [headings], body: logs.map(row), startY: 42, styles: { fontSize: 8, overflow: 'linebreak' }, headStyles: { fillColor: [7, 127, 114] } });
    document.save(`${filename}.pdf`);
  }
  return logs.length;
}
