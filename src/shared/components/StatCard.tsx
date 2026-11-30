import type { ReactNode } from 'react';
export default function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <article className="mdms-stat">
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        {hint && <small>{hint}</small>}
      </div>
      {icon && <span className="mdms-stat-icon">{icon}</span>}
    </article>
  );
}
