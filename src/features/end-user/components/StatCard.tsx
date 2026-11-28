
import "./StatCard.css";

interface StatCardProps {
  title: string;
  value: string | number;
  unit?: string;
  hint?: string;
  icon?: string;
  accent?: "green" | "blue" | "orange" | "teal";
}

function StatCard({
  title,
  value,
  unit,
  hint,
  icon,
  accent = "green",
}: StatCardProps) {
  return (
    <article className={`stat-card stat-card--${accent}`}>
      <div className="stat-card__top">
        <h3 className="stat-card__title">{title}</h3>
        {icon && <span className="stat-card__icon">{icon}</span>}
      </div>

      <div className="stat-card__value">
        <span>{value}</span>
        {unit && <span className="stat-card__unit">{unit}</span>}
      </div>

      {hint && <p className="stat-card__hint">{hint}</p>}
    </article>
  );
}

export default StatCard;
