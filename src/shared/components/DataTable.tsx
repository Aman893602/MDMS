import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
export interface Column<T> {
  label: string;
  key: string;
  render: (row: T) => ReactNode;
  sort?: string;
}
interface Props<T> {
  rows: T[];
  columns: Column<T>[];
  total?: number;
  pages?: number;
  empty?: string;
}
export default function DataTable<T extends { id: string }>({
  rows,
  columns,
  total = rows.length,
  pages = 1,
  empty = 'No records match these filters.',
}: Props<T>) {
  const [search, setSearch] = useSearchParams();
  const page = Math.max(1, Number(search.get('page')) || 1);
  const sort = search.get('sort') ?? '';
  function update(key: string, value: string) {
    const next = new URLSearchParams(search);
    next.set(key, value);
    if (key === 'sort') next.delete('page');
    setSearch(next);
  }
  return (
    <div className="mdms-table-card">
      <div className="mdms-table-scroll">
        <table className="mdms-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    column.sort && sort.replace(/^-/, '') === column.sort
                      ? sort.startsWith('-')
                        ? 'descending'
                        : 'ascending'
                      : undefined
                  }
                >
                  {column.sort ? (
                    <button
                      onClick={() =>
                        update('sort', sort === column.sort ? `-${column.sort}` : column.sort!)
                      }
                    >
                      {column.label}
                      <span aria-hidden="true">
                        {sort === column.sort ? ' ↑' : sort === `-${column.sort}` ? ' ↓' : ' ↕'}
                      </span>
                    </button>
                  ) : (
                    column.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((column) => (
                  <td key={column.key}>{column.render(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <div className="mdms-empty">{empty}</div>}
      </div>
      <footer className="mdms-pagination">
        <span>{total.toLocaleString()} records</span>
        <div>
          <button
            className="mdms-button"
            disabled={page <= 1}
            onClick={() => update('page', String(page - 1))}
          >
            Previous
          </button>
          <span>
            Page {page} of {Math.max(1, pages)}
          </span>
          <button
            className="mdms-button"
            disabled={page >= pages}
            onClick={() => update('page', String(page + 1))}
          >
            Next
          </button>
        </div>
      </footer>
    </div>
  );
}
