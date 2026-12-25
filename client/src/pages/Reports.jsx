import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MailCheck,
  RefreshCw,
  Send,
  TrendingUp,
  UserX,
  Users,
} from 'lucide-react';
import StatCard from '../components/StatCard.jsx';
import { getReportSummary } from '../api/reportApi.js';
import { downloadCsv } from '../utils/csvExport.js';

function BreakdownList({ title, items, emptyText = 'No data yet.' }) {
  const maxCount = Math.max(1, ...items.map((i) => i.count));

  return (
    <section className="panel stack-md">
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="muted">{emptyText}</p>
      ) : (
        <div className="bar-list">
          {items.map((item) => {
            const pct = Math.round((item.count / maxCount) * 100);
            return (
              <div key={item.label} className="bar-row">
                <div className="bar-row-head">
                  <span className="bar-label">
                    {item.label.charAt(0).toUpperCase() + item.label.slice(1)}
                  </span>
                  <strong>{item.count}</strong>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function Reports() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getReportSummary();
      setReport(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  function handleExportCsv() {
    if (!report) return;

    const rows = [
      ['Leads', 'Total', report.leads.total],
      ['Leads', 'With Email', report.leads.withEmail],
      ['Leads', 'Eligible to Email', report.leads.eligible],
      ['Leads', 'Contacted', report.leads.contacted],
      ['Leads', 'Unsubscribed', report.leads.unsubscribed],
      ['Emails', 'Total Logged', report.emails.total],
      ['Emails', 'Sent', report.emails.sent],
      ['Emails', 'Skipped', report.emails.skipped],
      ['Emails', 'Failed', report.emails.failed],
      ['Emails', 'Delivery Rate (%)', report.emails.deliveryRate],
      ['Emails', 'Sent Today', report.emails.sentToday],
      ['Emails', 'Daily Limit', report.emails.dailyLimit],
    ];

    Object.entries(report.leads.byEmailStatus || {}).forEach(([status, count]) => {
      rows.push(['Email Status', status, count]);
    });
    (report.leads.byType || []).forEach((item) => {
      rows.push(['Lead Type', item.label, item.count]);
    });
    (report.leads.bySource || []).forEach((item) => {
      rows.push(['Lead Source', item.label, item.count]);
    });
    (report.leads.topCountries || []).forEach((item) => {
      rows.push(['Country', item.label, item.count]);
    });
    (report.emails.dailySends || []).forEach((day) => {
      rows.push([
        'Daily Outreach',
        day.date,
        `sent=${day.sent}; skipped=${day.skipped}; failed=${day.failed}`,
      ]);
    });

    downloadCsv(
      `outreach-report-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Section', 'Metric', 'Value'],
      rows
    );
  }

  const emailStatusItems = report
    ? Object.entries(report.leads.byEmailStatus || {}).map(([label, count]) => ({
        label,
        count,
      }))
    : [];

  return (
    <div className="stack-lg">
      <div className="toolbar">
        <div>
          <h2>Outreach Reports</h2>
          <p className="muted">
            Overview of lead quality, sources, classifications, and email performance.
          </p>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={fetchReport}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleExportCsv}
            disabled={!report}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-danger notice-flush">
          <p>{error}</p>
        </div>
      )}

      {loading && !report ? (
        <section className="panel">
          <p className="empty-state">Loading report summary...</p>
        </section>
      ) : (
        report && (
          <>
            <section className="stats-grid" aria-label="Report summary KPIs">
              <StatCard
                label="Total Leads"
                value={report.leads.total}
                hint={`${report.leads.withEmail} with email`}
                icon={Users}
              />
              <StatCard
                label="Eligible to Email"
                value={report.leads.eligible}
                hint="Valid, uncontacted, subscribed"
                icon={CheckCircle2}
              />
              <StatCard
                label="Emails Sent"
                value={report.emails.sent}
                hint={`${report.emails.sentToday}/${report.emails.dailyLimit} today`}
                icon={Send}
              />
              <StatCard
                label="Delivery Rate"
                value={`${report.emails.deliveryRate}%`}
                hint={`${report.emails.failed} failed`}
                icon={TrendingUp}
              />
              <StatCard
                label="Contacted"
                value={report.leads.contacted}
                hint="Reached at least once"
                icon={MailCheck}
              />
              <StatCard
                label="Unsubscribed"
                value={report.leads.unsubscribed}
                hint="Suppressed from sends"
                icon={UserX}
              />
            </section>

            <div className="report-grid">
              <BreakdownList title="Email Status Breakdown" items={emailStatusItems} />
              <BreakdownList title="Leads by Type" items={report.leads.byType} />
              <BreakdownList title="Leads by AI Classification" items={report.leads.byClassification || []} />
              <BreakdownList title="Leads by Source" items={report.leads.bySource} />
              <BreakdownList title="Top Countries" items={report.leads.topCountries} />
            </div>

            <section className="panel table-panel">
              <div className="panel-inner-header">
                <h3>Last 7 Days Outreach (UTC)</h3>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Sent</th>
                      <th>Skipped</th>
                      <th>Failed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.emails.dailySends.map((day) => (
                      <tr key={day.date}>
                        <td className="cell-primary">{day.date}</td>
                        <td className="text-success">{day.sent}</td>
                        <td className="text-warning">{day.skipped}</td>
                        <td className="text-danger">{day.failed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}
