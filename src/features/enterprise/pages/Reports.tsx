import PageHeader from '../../../shared/components/PageHeader';
import ConsumptionPanel from '../components/ConsumptionPanel';

export default function Reports() {
  return <div className="mdms-page">
    <PageHeader title="Reports & Analytics" subtitle="Explore recorded energy consumption by hour, day, week and month." />
    <ConsumptionPanel />
  </div>;
}
