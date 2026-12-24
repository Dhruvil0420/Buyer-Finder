import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Eye,
  FileText,
  Loader2,
  Paperclip,
  Search,
  Send,
  X,
} from 'lucide-react';
import { getLeads } from '../api/leadApi.js';
import { getEmailQuota, sendEmails } from '../api/emailApi.js';

function previewTemplate(text, lead) {
  const name = lead?.name?.trim() || 'there';
  const company = lead?.company?.trim() || 'your company';
  return String(text || '')
    .replace(/\{\{\s*name\s*\}\}/gi, name)
    .replace(/\{\{\s*company\s*\}\}/gi, company);
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Compose() {
  const location = useLocation();
  const pdfInputRef = useRef(null);
  const messageRef = useRef(null);

  const [leads, setLeads] = useState([]);
  const [excludedCount, setExcludedCount] = useState(0);
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  const [quota, setQuota] = useState(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState(
    'Hi {{name}},\n\nI wanted to reach out regarding handcrafted singing bowls for {{company}}. I have attached our latest catalog for reference.\n\nWould you be open to a quick chat this week?\n\nBest regards,'
  );
  const [attachment, setAttachment] = useState(null);
  const [showPreview, setShowPreview] = useState(false);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sendSummary, setSendSummary] = useState(null);

  const loadData = useCallback(async () => {
    setLoadingLeads(true);
    setError(null);
    try {
      const [leadRes, quotaRes] = await Promise.all([
        getLeads({ emailStatus: 'valid', limit: 100 }),
        getEmailQuota().catch(() => null),
      ]);

      const eligible = leadRes.leads.filter(
        (lead) => lead.email && lead.emailStatus === 'valid' && !lead.contacted && !lead.unsubscribed
      );
      setLeads(eligible);
      setExcludedCount(Math.max(0, leadRes.leads.length - eligible.length));
      if (quotaRes) setQuota(quotaRes);

      const preselected = location.state?.selectedIds;
      if (Array.isArray(preselected) && preselected.length > 0) {
        const eligibleSet = new Set(eligible.map((l) => l._id));
        setSelectedIds(new Set(preselected.filter((id) => eligibleSet.has(id))));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingLeads(false);
    }
  }, [location.state]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredLeads = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter((lead) =>
      [lead.name, lead.company, lead.email].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    );
  }, [leads, recipientSearch]);

  const sampleRecipient = useMemo(() => {
    return leads.find((l) => selectedIds.has(l._id)) || leads[0] || {
      name: 'Alex Rivera',
      company: 'Northwind Sound',
    };
  }, [leads, selectedIds]);

  function toggleRecipient(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllFiltered() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredLeads.forEach((lead) => next.add(lead._id));
      return next;
    });
  }

  function insertVariable(token) {
    const el = messageRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${token}`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const nextValue = message.slice(0, start) + token + message.slice(end);
    setMessage(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function handlePdfChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Only .pdf files can be attached.');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('PDF attachment must be 10 MB or smaller.');
      e.target.value = '';
      return;
    }
    setError(null);
    setAttachment(file);
  }

  function removePdf() {
    setAttachment(null);
    if (pdfInputRef.current) pdfInputRef.current.value = '';
  }

  async function handleSend(e) {
    e.preventDefault();
    if (selectedIds.size === 0) {
      setError('Please select at least one eligible recipient.');
      return;
    }

    setSending(true);
    setError(null);
    setSendSummary(null);

    try {
      const result = await sendEmails({
        subject: subject.trim(),
        message: message.trim(),
        recipientIds: Array.from(selectedIds),
        attachment,
      });

      setSendSummary(result);
      setQuota((prev) =>
        prev
          ? {
              ...prev,
              sentToday: result.sentTodayAfter,
              remainingToday: result.remainingToday,
            }
          : prev
      );
      setSelectedIds(new Set());
      // Refresh eligible leads so newly contacted leads leave the selectable list
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="stack-lg">
      {quota && (
        <div className="panel quota-bar">
          <div className="quota-info">
            <span className={`badge ${quota.configured ? 'badge-success' : 'email-status-pending'}`}>
              {quota.configured ? 'Gmail SMTP configured' : 'Gmail credentials missing'}
            </span>
            <span className="muted">
              Daily limit: <strong>{quota.sentToday}</strong> / {quota.dailyLimit} sent today (
              <strong>{quota.remainingToday}</strong> remaining) · Delay:{' '}
              {(quota.delayMs / 1000).toFixed(1)}s
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="notice notice-danger notice-flush">
          <p>{error}</p>
        </div>
      )}

      {sendSummary && (
        <section className="stack-md" aria-label="Email send summary">
          <div className="notice notice-success notice-flush">
            <p>{sendSummary.message}</p>
          </div>

          <div className="stats-grid upload-stats-grid">
            <div className="stat-card">
              <div className="stat-label">Sent</div>
              <div className="stat-value text-success">{sendSummary.sent}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Skipped</div>
              <div className="stat-value text-warning">{sendSummary.skipped}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Failed</div>
              <div className="stat-value text-danger">{sendSummary.failed}</div>
            </div>
          </div>

          {Array.isArray(sendSummary.results) && sendSummary.results.length > 0 && (
            <section className="panel table-panel">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Recipient</th>
                      <th>Email</th>
                      <th>Status</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sendSummary.results.map((item) => (
                      <tr key={item.leadId}>
                        <td className="cell-primary">{item.name}</td>
                        <td>{item.email || '—'}</td>
                        <td>
                          <span
                            className={`badge ${
                              item.status === 'sent'
                                ? 'badge-success'
                                : item.status === 'failed'
                                  ? 'badge-danger'
                                  : 'email-status-pending'
                            }`}
                          >
                            {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                          </span>
                        </td>
                        <td className="cell-secondary-dark">
                          {item.reason || (item.messageId ? 'Logged & marked contacted' : '—')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </section>
      )}

      <div className="compose-grid">
        <form className="panel stack-md" onSubmit={handleSend}>
          <div className="panel-header-wrap">
            <div>
              <h2>Compose Outreach Email</h2>
              <p className="muted">
                Use <code>{'{{name}}'}</code> and <code>{'{{company}}'}</code> to personalize each
                email. An unsubscribe line is appended automatically.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowPreview((v) => !v)}
            >
              <Eye size={14} />
              <span>{showPreview ? 'Hide preview' : 'Preview'}</span>
            </button>
          </div>

          <div className="field">
            <label htmlFor="compose-subject">Subject *</label>
            <input
              id="compose-subject"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Wholesale singing bowls for {{company}}"
            />
          </div>

          <div className="field">
            <div className="label-row">
              <label htmlFor="compose-message">Message *</label>
              <div className="var-pills">
                <button
                  type="button"
                  className="var-pill"
                  onClick={() => insertVariable('{{name}}')}
                >
                  + {'{{name}}'}
                </button>
                <button
                  type="button"
                  className="var-pill"
                  onClick={() => insertVariable('{{company}}')}
                >
                  + {'{{company}}'}
                </button>
              </div>
            </div>
            <textarea
              ref={messageRef}
              id="compose-message"
              required
              rows={9}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          {showPreview && (
            <div className="email-preview">
              <div className="cell-secondary">
                Preview for <strong>{sampleRecipient.name}</strong> ({sampleRecipient.company})
              </div>
              <div className="preview-subject">
                <strong>Subject:</strong> {previewTemplate(subject || '(no subject)', sampleRecipient)}
              </div>
              <pre className="preview-body">
                {previewTemplate(message, sampleRecipient)}
                {'\n\n---\n'}
                {quota?.unsubscribeText ||
                  'If you prefer not to receive future emails from us, reply with "unsubscribe" and we will remove you immediately.'}
              </pre>
            </div>
          )}

          <div className="field">
            <label htmlFor="compose-pdf">PDF Attachment (optional, max 10 MB)</label>
            <input
              ref={pdfInputRef}
              id="compose-pdf"
              type="file"
              accept=".pdf,application/pdf"
              className="sr-only"
              onChange={handlePdfChange}
            />
            {attachment ? (
              <div className="attachment-pill">
                <FileText size={16} className="upload-accent-icon" />
                <span className="cell-primary">{attachment.name}</span>
                <span className="cell-secondary">({formatFileSize(attachment.size)})</span>
                <button
                  type="button"
                  className="icon-btn icon-btn-neutral"
                  onClick={removePdf}
                  disabled={sending}
                  aria-label="Remove PDF attachment"
                >
                  <X size={15} />
                </button>
              </div>
            ) : (
              <div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => pdfInputRef.current?.click()}
                >
                  <Paperclip size={14} />
                  <span>Attach PDF</span>
                </button>
              </div>
            )}
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={sending || selectedIds.size === 0}
            >
              {sending ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
              <span>
                {sending
                  ? 'Sending emails...'
                  : `Send to ${selectedIds.size} recipient${selectedIds.size === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </form>

        <section className="panel stack-md recipient-panel" aria-label="Recipients">
          <div className="panel-header-wrap">
            <div>
              <h3>Eligible Recipients</h3>
              <p className="cell-secondary">
                Valid, not yet contacted, not unsubscribed only
                {excludedCount > 0 ? ` (${excludedCount} excluded)` : ''}.
              </p>
            </div>
            <span className="badge badge-neutral">{selectedIds.size} selected</span>
          </div>

          <div className="search-field recipient-search">
            <Search size={15} className="search-icon" />
            <input
              type="search"
              value={recipientSearch}
              onChange={(e) => setRecipientSearch(e.target.value)}
              placeholder="Filter recipients..."
            />
          </div>

          <div className="toolbar-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={selectAllFiltered}
              disabled={filteredLeads.length === 0}
            >
              Select all ({filteredLeads.length})
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedIds(new Set())}
              disabled={selectedIds.size === 0}
            >
              Clear
            </button>
          </div>

          {loadingLeads ? (
            <p className="empty-state">Loading eligible leads...</p>
          ) : filteredLeads.length === 0 ? (
            <p className="empty-state">
              No eligible leads available. Leads must have a valid email, not be contacted, and
              not be unsubscribed.
            </p>
          ) : (
            <div className="recipient-list">
              {filteredLeads.map((lead) => {
                const checked = selectedIds.has(lead._id);
                return (
                  <label
                    key={lead._id}
                    className={`recipient-item ${checked ? 'recipient-item-selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={checked}
                      onChange={() => toggleRecipient(lead._id)}
                    />
                    <div className="recipient-meta">
                      <div className="cell-primary">{lead.name}</div>
                      <div className="cell-secondary">
                        {lead.company} · {lead.email}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
