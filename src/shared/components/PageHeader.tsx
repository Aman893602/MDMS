import type { ReactNode } from 'react';
export default function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mdms-page-header">
      <div>
        <p className="mdms-eyebrow">ENTERPRISE WORKSPACE</p>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
