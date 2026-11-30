import { Form, Link, useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
export default function TableFilters({
  placeholder = 'Search by name',
  children,
  search = true,
}: {
  placeholder?: string;
  children?: ReactNode;
  search?: boolean;
}) {
  const location = useLocation();
  const query = new URLSearchParams(location.search);
  return (
    <Form method="get" className="mdms-filters" key={location.search} role="search">
      {query.get('tab') && <input type="hidden" name="tab" value={query.get('tab')!} />}
      {query.get('sort') && <input type="hidden" name="sort" value={query.get('sort')!} />}
      {search && (
        <label className="mdms-search">
          <span className="mdms-sr-only">{placeholder}</span>
          <Search size={18} />
          <input
            type="search"
            name="search"
            placeholder={placeholder}
            defaultValue={query.get('search') ?? ''}
          />
        </label>
      )}
      {children}
      <button className="mdms-button" type="submit">
        Apply filters
      </button>
      <Link
        className="mdms-text-link"
        to={location.pathname + (query.get('tab') ? `?tab=${query.get('tab')}` : '')}
      >
        Reset
      </Link>
    </Form>
  );
}
