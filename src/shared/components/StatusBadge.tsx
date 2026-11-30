export default function StatusBadge({ value }: { value: string }) {
  const tone = ['Active', 'Success', 'Resolved', 'Paid'].includes(value)
    ? 'green'
    : ['Critical', 'High', 'Failed', 'Failure', 'Overdue'].includes(value)
    ? 'red'
    : ['Warning', 'Medium', 'Open', 'Pending', 'Maintenance'].includes(value)
    ? 'amber'
    : 'neutral';
  return (
    <span className={`mdms-badge mdms-badge-${tone}`}>
      {value === 'Inactive' ? 'Deactivated' : value}
    </span>
  );
}
