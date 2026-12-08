import { Link, useLoaderData, type LoaderFunctionArgs } from 'react-router-dom';
import { BellRing, Building2, Gauge, Plus } from 'lucide-react';
import { getDashboard } from '../services/enterpriseService';
import PageHeader from '../../../shared/components/PageHeader';
import StatCard from '../../../shared/components/StatCard';
import StatusBadge from '../../../shared/components/StatusBadge';
import ConsumptionPanel from '../components/ConsumptionPanel';
import ZoneMap from '../components/ZoneMap';

export const loader = ({ request }: LoaderFunctionArgs) => getDashboard(request.signal);

export default function Dashboard() {
  const { zones, criticalAlerts, consumption } = useLoaderData<typeof loader>();
  return (
    <div className="mdms-page mdms-dashboard">
      <PageHeader
        title="Enterprise dashboard"
        subtitle="A clear overview of your zones, meters, and priority alerts."
        action={
          <Link className="mdms-primary" to="/enterprise/zones">
            <Plus size={17} />
            Manage zones
          </Link>
        }
      />
      <section className="mdms-stats" aria-label="Enterprise statistics">
        <StatCard
          label="Active zones"
          value={zones.filter(zone => zone.status === 'Active').length}
          hint="Across the service network"
          icon={<Building2 size={22} />}
        />
        <StatCard
          label="Active meters"
          value={zones.reduce((sum, zone) => sum + zone.activeMeterCount, 0)}
          hint="Connected to customers across all zones"
          icon={<Gauge size={22} />}
        />
        <StatCard
          label="Critical alerts"
          value={criticalAlerts.items}
          hint="Open alerts requiring attention"
          icon={<BellRing size={22} />}
        />
      </section>
      <div className="mdms-two-columns">
        <ConsumptionPanel />
        <section className="mdms-card">
          <div className="mdms-card-heading">
            <h2>Recent critical alerts</h2>
            <p>Open issues across your zones</p>
          </div>
          <ul className="mdms-alert-list">
            {criticalAlerts.data.map((alert) => (
              <li key={alert.id}>
                <StatusBadge value={alert.severity} />
                <strong>{alert.title}</strong>
                <small>
                  {alert.zoneName} · {new Date(alert.createdAt).toLocaleDateString('en-IN')}
                </small>
              </li>
            ))}
          </ul>
          {!criticalAlerts.items && <p className="mdms-empty">No open critical alerts.</p>}
          <Link to="/enterprise/alerts?severity=Critical&status=Open" className="mdms-text-link">
            View critical alerts
          </Link>
        </section>
      </div>
      <div className="mdms-dashboard-network">
        <ZoneMap zones={zones} consumption={consumption} />
        <section className="mdms-card">
          <div className="mdms-card-heading">
            <h2>Your service network</h2>
            <p>Select a zone to inspect its meters and customers.</p>
          </div>
          <div className="mdms-zone-grid">
            {zones.map((zone) => (
              <Link to={`/enterprise/zones/${zone.id}`} className="mdms-zone-tile" key={zone.id}>
                <Building2 size={19} />
                <strong>{zone.name}</strong>
                <span>
                  {zone.meterCount} meters · {zone.customerCount} customers
                </span>
                <StatusBadge value={zone.status} />
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
