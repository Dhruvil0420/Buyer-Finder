import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ExternalLink, Pencil, Trash2 } from 'lucide-react';

const EMAIL_STATUS_LABELS = {
  valid: 'Valid',
  pending: 'Pending',
  unknown: 'Unknown',
  'catch-all': 'Catch-all',
  invalid: 'Invalid',
  missing: 'Missing',
};

function formatLocation(lead) {
  return [lead.city, lead.state, lead.country].filter(Boolean).join(', ') || '—';
}

function formatLabel(value) {
  if (!value) return '—';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function normalizeWebsiteUrl(rawUrl) {
  if (!rawUrl || !rawUrl.trim()) return null;
  const trimmed = rawUrl.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return { href: parsed.href, label: parsed.hostname.replace(/^www\./i, '') };
    }
    return null;
  } catch {
    return null;
  }
}

function SortIcon({ field, sortBy, sortOrder }) {
  if (sortBy !== field) return <ArrowUpDown size={13} className="sort-icon sort-icon-muted" />;
  return sortOrder === 'asc' ? (
    <ArrowUp size={13} className="sort-icon" />
  ) : (
    <ArrowDown size={13} className="sort-icon" />
  );
}

export default function LeadTable({
  leads,
  loading,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onEdit,
  onDelete,
  sortBy,
  sortOrder,
  onSort,
}) {
  const selectAllRef = useRef(null);

  const visibleIds = leads.map((lead) => lead._id);
  const selectedOnPage = visibleIds.filter((id) => selectedIds.has(id)).length;
  const allSelected = visibleIds.length > 0 && selectedOnPage === visibleIds.length;
  const someSelected = selectedOnPage > 0 && selectedOnPage < visibleIds.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  if (loading) {
    return (
      <section className="panel table-panel">
        <p className="empty-state">Loading leads...</p>
      </section>
    );
  }

  if (leads.length === 0) {
    return (
      <section className="panel table-panel">
        <p className="empty-state">
          No leads match your current search or filters.
        </p>
      </section>
    );
  }

  const renderSortHeader = (field, label) => (
    <button type="button" className="sort-btn" onClick={() => onSort(field)}>
      <span>{label}</span>
      <SortIcon field={field} sortBy={sortBy} sortOrder={sortOrder} />
    </button>
  );

  return (
    <section className="panel table-panel">
      <div className="table-wrap">
        <table className="data-table lead-table">
          <thead>
            <tr>
              <th className="col-check">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  className="checkbox"
                  checked={allSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all leads on this page"
                />
              </th>
              <th>{renderSortHeader('name', 'Name')}</th>
              <th>{renderSortHeader('company', 'Company')}</th>
              <th>Contact</th>
              <th>Location</th>
              <th>{renderSortHeader('source', 'Source')}</th>
              <th>{renderSortHeader('type', 'Type')}</th>
              <th>{renderSortHeader('classification', 'Classification')}</th>
              <th>{renderSortHeader('emailStatus', 'Email Status')}</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => {
              const isSelected = selectedIds.has(lead._id);
              const website = normalizeWebsiteUrl(lead.website);
              const statusKey = lead.emailStatus || 'unknown';

              return (
                <tr key={lead._id} className={isSelected ? 'row-selected' : ''}>
                  <td className="col-check">
                    <input
                      type="checkbox"
                      className="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(lead._id)}
                      aria-label={`Select ${lead.name}`}
                    />
                  </td>
                  <td>
                    <div className="cell-primary">{lead.name}</div>
                  </td>
                  <td>
                    <div className="cell-primary">{lead.company}</div>
                    {website && (
                      <a
                        href={website.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="cell-link"
                      >
                        <span>{website.label}</span>
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </td>
                  <td>
                    <div className="cell-primary">{lead.email || '—'}</div>
                    {lead.phone && <div className="cell-secondary">{lead.phone}</div>}
                  </td>
                  <td className="cell-secondary-dark">{formatLocation(lead)}</td>
                  <td>
                    <span className="chip">{formatLabel(lead.source)}</span>
                  </td>
                  <td>
                    <span className="chip chip-muted">
                      {formatLabel(lead.type)}
                    </span>
                  </td>
                  <td>
                    {lead.classification ? (
                      <span className={`chip type-${lead.classification}`}>
                        {formatLabel(lead.classification)}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge email-status-${statusKey}`}>
                      {EMAIL_STATUS_LABELS[statusKey] || formatLabel(statusKey)}
                    </span>
                    {lead.unsubscribed && (
                      <div className="cell-secondary text-danger">Unsubscribed</div>
                    )}
                    {!lead.unsubscribed && lead.contacted && (
                      <div className="cell-secondary text-success">Contacted</div>
                    )}
                  </td>
                  <td className="text-right">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn-neutral"
                        onClick={() => onEdit(lead)}
                        aria-label={`Edit ${lead.name}`}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => onDelete(lead)}
                        aria-label={`Delete ${lead.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
