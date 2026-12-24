import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Mail,
  Paperclip,
  RotateCcw,
  Search,
  SkipForward,
} from 'lucide-react';
import { getEmailHistory } from '../api/emailApi.js';
import { downloadCsv } from '../utils/csvExport.js';

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function History() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 15,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [summary, setSummary] = useState({ total: 0, sent: 0, skipped: 0, failed: 0 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(15);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const buildParams = useCallback(
    (overridePage, overrideLimit) => ({
      search: search || undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
      page: overridePage,
      limit: overrideLimit,
    }),
    [search, statusFilter, fromDate, toDate]
  );

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getEmailHistory(buildParams(page, limit));
      setLogs(result.logs);
      setPagination(result.pagination);
      setSummary(result.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [buildParams, page, limit]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    statusFilter !== 'all' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  function resetFilters() {
    setSearchInput('');
    setSearch('');
    setStatusFilter('all');
    setFromDate('');
    setToDate('');
    setPage(1);
  }

  async function handleExportCsv() {
    setExporting(true);
    setError(null);
    try {
      const allRows = [];
      let currentPage = 1;
      let totalPages = 1;

      while (currentPage <= totalPages && currentPage <= 10) {
        const res = await getEmailHistory(buildParams(currentPage, 100));
        allRows.push(...res.logs);
        totalPages = res.pagination.totalPages;
        currentPage += 1;
      }

      const headers = [
        'Date',
        'Recipient Name',
        'Company',
        'To Email',
        'Subject',
        'Attachment',
        'Status',
        'Details',
      ];
      const rows = allRows.map((entry) => [
        entry.sentAt ? new Date(entry.sentAt).toISOString() : '',
        entry.lead?.name || '',
        entry.lead?.company || '',
        entry.to || '',
        entry.subject || '',
        entry.attachmentName || '',
        entry.status || '',
        entry.error || entry.reason || entry.messageId || '',
      ]);

      downloadCsv(`email-history-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="stack-lg">
      <section className="stats-grid" aria-label="Email history summary">
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Total Logged</span>
            <Mail size={16} className="stat-icon" />
          </div>
          <div className="stat-value">{summary.total}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Sent</span>
            <CheckCircle2 size={16} className="text-success" />
          </div>
          <div className="stat-value text-success">{summary.sent}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Skipped</span>
            <SkipForward size={16} className="text-warning" />
          </div>
          <div className="stat-value text-warning">{summary.skipped}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-header">
            <span className="stat-label">Failed</span>
            <AlertCircle size={16} className="text-danger" />
          </div>
          <div className="stat-value text-danger">{summary.failed}</div>
        </div>
      </section>

      <div className="toolbar">
        <div className="search-field">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search recipient, company, email, or subject..."
          />
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleExportCsv}
          disabled={exporting || summary.total === 0}
        >
          <Download size={16} />
          <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
        </button>
      </div>

      <section className="panel filter-bar" aria-label="History filters">
        <div className="filter-group">
          <label htmlFor="history-status">Status</label>
          <select
            id="history-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            <option value="sent">Sent</option>
            <option value="skipped">Skipped</option>
            <option value="failed">Failed</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="history-from">From date</label>
          <input
            id="history-from"
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="filter-group">
          <label htmlFor="history-to">To date</label>
          <input
            id="history-to"
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
          />
        </div>

        {hasActiveFilters && (
          <button type="button" className="btn btn-secondary filter-reset" onClick={resetFilters}>
            <RotateCcw size={14} />
            <span>Reset</span>
          </button>
        )}
      </section>

      {error && (
        <div className="notice notice-danger notice-flush">
          <p>{error}</p>
        </div>
      )}

      <section className="panel table-panel">
        {loading ? (
          <p className="empty-state">Loading email history...</p>
        ) : logs.length === 0 ? (
          <p className="empty-state">No email history records match your current filters.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table lead-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Recipient</th>
                  <th>Email</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((entry) => (
                  <tr key={entry._id}>
                    <td className="cell-secondary-dark">{formatDateTime(entry.sentAt)}</td>
                    <td>
                      <div className="cell-primary">{entry.lead?.name || '—'}</div>
                      {entry.lead?.company && (
                        <div className="cell-secondary">{entry.lead.company}</div>
                      )}
                    </td>
                    <td className="cell-secondary-dark">{entry.to || '—'}</td>
                    <td>
                      <div className="cell-primary">{entry.subject || '—'}</div>
                      {entry.attachmentName && (
                        <div className="cell-link">
                          <Paperclip size={11} />
                          <span>{entry.attachmentName}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          entry.status === 'sent'
                            ? 'badge-success'
                            : entry.status === 'failed'
                              ? 'badge-danger'
                              : 'email-status-pending'
                        }`}
                      >
                        {entry.status.charAt(0).toUpperCase() + entry.status.slice(1)}
                      </span>
                    </td>
                    <td className="cell-secondary-dark">
                      {entry.error || entry.reason || (entry.messageId ? 'Delivered to SMTP' : '—')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="pagination-bar">
        <div className="pagination-info muted">
          {pagination.total === 0
            ? 'No results'
            : `Showing ${startItem}–${endItem} of ${pagination.total} records`}
        </div>

        <div className="pagination-controls">
          <label className="page-size-label muted">
            Rows
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Rows per page"
            >
              <option value={15}>15</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
            </select>
          </label>

          <div className="page-buttons">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!pagination.hasPrevPage || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} />
              <span>Prev</span>
            </button>
            <span className="page-indicator">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!pagination.hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              <span>Next</span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
