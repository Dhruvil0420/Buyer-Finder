import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, MailCheck, MessageSquare, CheckCircle2, ArrowRight } from 'lucide-react';
import StatCard from '../components/StatCard.jsx';
import { checkHealth, getBuyerStats } from '../api/buyerApi.js';

export default function DashboardPage() {
  const [health, setHealth] = useState({ state: 'loading', data: null, error: null });
  const [stats, setStats] = useState({
    total: 0,
    new: 0,
    contacted: 0,
    replied: 0,
    qualified: 0,
  });
  const [statsError, setStatsError] = useState(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const healthData = await checkHealth();
        if (active) setHealth({ state: 'ok', data: healthData, error: null });
      } catch (err) {
        if (active) setHealth({ state: 'error', data: null, error: err.message });
      }

      try {
        const statsData = await getBuyerStats();
        if (active && statsData) {
          setStats(statsData);
          setStatsError(null);
        }
      } catch (err) {
        if (active) setStatsError(err.message);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="stack-lg">
      <section className="welcome-card">
        <div>
          <h2>Buyer Outreach Overview</h2>
          <p className="muted">
            Track prospects, outreach progress, and qualified buyers from one workspace.
          </p>
        </div>
        <Link to="/buyers" className="btn btn-primary">
          <span>Manage Buyers</span>
          <ArrowRight size={16} />
        </Link>
      </section>

      <section className="stats-grid" aria-label="Outreach metrics">
        <StatCard label="Total Buyers" value={stats.total} hint="Records in MongoDB" icon={Users} />
        <StatCard label="Contacted" value={stats.contacted} hint="Awaiting response" icon={MailCheck} />
        <StatCard label="Replied" value={stats.replied} hint="Active conversations" icon={MessageSquare} />
        <StatCard label="Qualified" value={stats.qualified} hint="Ready for follow-up" icon={CheckCircle2} />
      </section>

      <section className="panel">
        <div className="panel-header">
          <h3>System Status</h3>
          <span
            className={`badge ${
              health.state === 'ok'
                ? 'badge-success'
                : health.state === 'error'
                  ? 'badge-danger'
                  : 'badge-neutral'
            }`}
          >
            {health.state === 'ok'
              ? 'API Connected'
              : health.state === 'error'
                ? 'API Offline'
                : 'Checking...'}
          </span>
        </div>

        {health.state === 'ok' && (
          <p className="muted">
            Backend reachable. Database state: <strong>{health.data?.database}</strong>.
          </p>
        )}
        {(health.state === 'error' || statsError) && (
          <div className="notice notice-warning">
            <p>
              Could not reach the backend API ({health.error || statsError}). Start the server
              and ensure MongoDB is running via <code>server/.env</code>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
