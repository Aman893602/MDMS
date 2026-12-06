import { useSearchParams } from "react-router-dom";
import type { Meter } from "../types/meter";

interface Props {
  meters: Meter[];
  total?: number;
  pages?: number;
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  onView: (id: string) => void;
  onEdit: (meter: Meter) => void;
  onToggleStatus: (meter: Meter) => void;
}

export default function MeterTable({ meters, total = meters.length, pages = 1, selectedIds, onSelectionChange, onView, onEdit, onToggleStatus }: Props) {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const sort = params.get("sort") ?? "id";
  function changeParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    if (key === "sort") next.delete("page");
    setParams(next);
  }
  const pageIds = meters.map((meter) => meter.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
  function toggleAll() {
    onSelectionChange(allSelected ? selectedIds.filter((id) => !pageIds.includes(id)) : [...new Set([...selectedIds, ...pageIds])]);
  }
  function toggleOne(id: string) {
    onSelectionChange(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]);
  }
  const sortButton = (label: string, field: string) => <button className="table-sort-button" onClick={() => changeParam("sort", sort === field ? `-${field}` : field)}>{label} {sort === field ? "↑" : sort === `-${field}` ? "↓" : "↕"}</button>;

  return <section className="panel data-panel">
    <div className="table-scroll"><table className="data-table meter-management-table"><thead><tr>
      <th><input type="checkbox" aria-label="Select all meters on this page" checked={allSelected} onChange={toggleAll} /></th>
      <th>{sortButton("Meter", "id")}</th><th>{sortButton("Owner", "ownerName")}</th><th>{sortButton("Status", "status")}</th><th>{sortButton("Last reading", "lastReading")}</th><th>Actions</th>
    </tr></thead><tbody>
      {meters.length ? meters.map((meter) => <tr key={meter.id}>
        <td><input type="checkbox" aria-label={`Select meter ${meter.id}`} checked={selectedIds.includes(meter.id)} onChange={() => toggleOne(meter.id)} /></td>
        <td><div className="primary-cell">{meter.id}<small>{meter.meterNumber}</small></div></td>
        <td>{meter.ownerName ?? meter.customerId}</td>
        <td><span className={`status-badge ${meter.status.toLowerCase()}`}><i />{meter.status}</span></td>
        <td>{meter.lastReading.toLocaleString("en-IN")} kWh</td>
        <td><div className="customer-actions"><button className="button-quiet" onClick={() => onView(meter.id)}>View</button><button className="button-quiet" onClick={() => onEdit(meter)}>Edit</button><button className="button-quiet" onClick={() => onToggleStatus(meter)}>{meter.status === "Active" ? "Deactivate" : "Activate"}</button></div></td>
      </tr>) : <tr><td colSpan={6}><div className="table-empty"><strong>No meters found</strong><small>Try changing your search or filters.</small></div></td></tr>}
    </tbody></table></div>
    <div className="table-pagination"><span>{total === 0 ? 0 : (page - 1) * 8 + 1}–{Math.min(page * 8, total)} of {total} meters</span><div><button disabled={page <= 1} onClick={() => changeParam("page", String(page - 1))}>Previous</button><span className="page-indicator">Page {page} of {Math.max(1, pages)}</span><button disabled={page >= pages} onClick={() => changeParam("page", String(page + 1))}>Next</button></div></div>
  </section>;
}
