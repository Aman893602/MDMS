import { useMemo, useState } from "react";
import type { Meter } from "../types/meter";

interface MeterTableProps {
  meters: Meter[];
  onView: (meterId: string) => void;
  onEdit: (meter: Meter) => void;
  onToggleStatus: (meter: Meter) => void;
}

const PAGE_SIZE = 5;

function MeterTable({ meters, onView, onEdit, onToggleStatus }: MeterTableProps) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);
  const filtered = useMemo(() => meters.filter((meter) => {
    const query = search.toLowerCase();
    const matchesSearch = [meter.id, meter.meterNumber, meter.customerId, meter.ownerName ?? "", meter.address].some((value) => value.toLowerCase().includes(query));
    return matchesSearch && (status === "All" || meter.status === status);
  }), [meters, search, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return <section className="panel data-panel">
    <div className="table-toolbar">
      <label className="search-field"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search meter, owner or ID…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
      <label className="select-field"><span className="sr-only">Filter by meter status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option>All</option><option>Active</option><option>Inactive</option><option>Maintenance</option></select></label>
      <span className="table-result-count">{filtered.length} meters</span>
    </div>
    <div className="table-scroll"><table className="data-table"><thead><tr><th>Meter / owner</th><th>Status</th><th>Last reading</th><th>Installed</th><th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{visible.length ? visible.map((meter) => <tr key={meter.id}>
        <td><div className="primary-cell">{meter.id}<small>{meter.ownerName ?? meter.customerId} · {meter.meterNumber}</small></div></td>
        <td><span className={`status-badge ${meter.status.toLowerCase()}`}><i />{meter.status}</span></td>
        <td><strong className="reading-value">{meter.lastReading.toLocaleString("en-IN", { maximumFractionDigits: 1 })} <small>kWh</small></strong></td>
        <td>{new Date(`${meter.installedDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
        <td><details className="row-actions"><summary aria-label={`Actions for ${meter.id}`}>···</summary><div className="row-action-menu"><button onClick={() => onView(meter.id)}>View details</button><button onClick={() => onEdit(meter)}>Edit details</button><button onClick={() => onToggleStatus(meter)}>{meter.status === "Active" ? "Deactivate" : "Activate"} (preview)</button></div></details></td>
      </tr>) : <tr><td colSpan={5}><div className="table-empty"><span>⌕</span><strong>No meters match these filters</strong><small>Try another search or status.</small></div></td></tr>}</tbody>
    </table></div>
    <div className="table-pagination"><span>Showing {filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}</span><div><button disabled={page === 1} onClick={() => setPage((current) => current - 1)}>← <span>Previous</span></button><span className="page-indicator">{page} / {pageCount}</span><button disabled={page === pageCount} onClick={() => setPage((current) => current + 1)}><span>Next</span> →</button></div></div>
  </section>;
}

export default MeterTable;
