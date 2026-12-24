import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Mail,
  Search,
  Send,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import StatCard from '../components/StatCard.jsx';
import { checkHealth } from '../api/buyerApi.js';
import { getReportSummary } from '../api/reportApi.js';
import { getCampaigns } from '../api/campaignApi.js';

export default function DashboardPage() {
  const [health, setHealth] = useState({ state: 'loading', data: null, error: null });
  const [report, setReport] = useState(null);
  const [campCounts, setCampCounts] = useState({ total: 0, active: 0, scheduled: 0 });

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
        const [rep, camps] = await Promise.all([
          getReportSummary().catch(() => null),
          getCampaigns().catch(() => null),
        ]);
        if (active && rep) setReport(rep);
        if (active && camps?.counts) setCampCounts(camps.counts);
      } catch {
        // Handled by health badge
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
            Discover singing bowl buyers, validate leads, launch email sequences, and track results.
          </p>
        </div>
        <div className="toolbar-actions">
          <Link to="/search" className="btn btn-secondary">
            <Search size={15} />
            <span>Discover Buyers</span>
          </Link>
          <Link to="/compose" className="btn btn-primary">
            <Mail size={15} />
            <span>Compose Email</span>
          </Link>
        </div>
      </section>

      <section className="stats-grid" aria-label="Outreach metrics">
        <StatCard
          label="Total Leads"
          value={report?.leads?.total ?? 0}
          hint={`${report?.leads?.withEmail ?? 0} with email`}
          icon={Users}
        />
        <StatCard
          label="Eligible to Email"
          value={report?.leads?.eligible ?? 0}
          hint="Valid, uncontacted, subscribed"
          icon={CheckCircle2}
        />
        <StatCard
          label="Emails Sent"
          value={report?.emails?.sent ?? 0}
          hint={
            report
              ? `${report.emails.sentToday}/${report.emails.dailyLimit} today`
              : 'All-time outreach'
          }
          icon={Send}
        />
        <StatCard
          label="Delivery Rate"
          value={`${report?.emails?.deliveryRate ?? 0}%`}
          hint={`${campCounts.active} active · ${campCounts.scheduled} scheduled`}
          icon={TrendingUp}
        />
      </section>

      <section className="quick-actions-grid" aria-label="Quick actions">
        <Link to="/upload" className="panel quick-card">
          <Upload size={18} className="upload-accent-icon" />
          <div>
            <h3>Upload CSV Leads</h3>
            <p className="cell-secondary">Bulk import with MX checks & deduplication</p>
          </div>
          <ArrowRight size={15} className="muted" />
        </Link>
        <Link to="/campaigns" className="panel quick-card">
          <Send size={18} className="upload-accent-icon" />
          <div>
            <h3>Campaign Sequences</h3>
            <p className="cell-secondary">{campCounts.total} campaigns & templates</p>
          </div>
          <ArrowRight size={15} className="muted" />
        </Link>
        <Link to="/reports" className="panel quick-card">
          <BarChart3 size={18} className="upload-accent-icon" />
          <div>
            <h3>Reports & Export</h3>
            <p className="cell-secondary">7-day stats and CSV export</p>
          </div>
          <ArrowRight size={15} className="muted" />
        </Link>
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
        {health.state === 'error' && (
          <div className="notice notice-warning">
            <p>
              Could not reach the backend API ({health.error}). Start the server and ensure
              MongoDB is running via <code>server/.env</code>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
