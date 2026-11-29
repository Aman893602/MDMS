interface ZoneStatCardProps {
  title: string;
  value: string | number;
  subtitle: string;
  icon: string;
  tone: "blue" | "violet" | "orange";
}

function ZoneStatCard({ title, value, subtitle, icon, tone }: ZoneStatCardProps) {
  return (
    <article className="zone-stat-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="stat-copy"><p>{title}</p><strong>{value}</strong><small>{subtitle}</small></div>
      <span className="stat-sparkline" aria-hidden="true">⌁</span>
    </article>
  );
}

export default ZoneStatCard;
