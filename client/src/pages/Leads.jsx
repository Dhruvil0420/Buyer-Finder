import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import LeadTable from '../components/LeadTable.jsx';
import {
  bulkDeleteLeads,
  classifyLeads,
  createLead,
  deleteLead,
  getLeads,
  updateLead,
} from '../api/leadApi.js';

const DEFAULT_SOURCES = ['manual', 'openstreetmap', 'google_places', 'linkedin', 'apollo', 'website', 'referral', 'csv', 'other'];
const DEFAULT_TYPES = ['buyer', 'retailer', 'wholesaler', 'distributor', 'enterprise', 'partner', 'business', 'individual', 'other'];
const CLASSIFICATION_OPTIONS = ['business', 'individual', 'unknown', 'unclassified'];
const EMAIL_STATUSES = [
  { value: 'valid', label: 'Valid' },
  { value: 'pending', label: 'Pending' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'catch-all', label: 'Catch-all' },
  { value: 'invalid', label: 'Invalid' },
  { value: 'missing', label: 'Missing' },
];

const EMPTY_FORM = {
  name: '',
  company: '',
  email: '',
  phone: '',
  website: '',
  city: '',
  state: '',
  country: '',
  source: 'manual',
  type: 'buyer',
  emailStatus: 'unknown',
  contacted: false,
  unsubscribed: false,
};

function mergeOptions(defaults, extras = []) {
  return Array.from(new Set([...defaults, ...extras].filter(Boolean))).sort();
}

function formatOption(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function Leads() {
  const navigate = useNavigate();
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [facets, setFacets] = useState({ sources: [], types: [], countries: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & query state
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [classificationFilter, setClassificationFilter] = useState('all');
  const [emailStatusFilter, setEmailStatusFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');

  // Row selection
  const [selectedIds, setSelectedIds] = useState(() => new Set());

  // Create/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal ({ mode: 'single', lead } | { mode: 'bulk' } | null)
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Classification state
  const [classifying, setClassifying] = useState(false);
  const [classifyFeedback, setClassifyFeedback] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        if (deleteTarget && !deleting) setDeleteTarget(null);
        else if (modalOpen && !saving) setModalOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving, deleteTarget, deleting]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getLeads({
        search: search || undefined,
        source: sourceFilter !== 'all' ? sourceFilter : undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        classification: classificationFilter !== 'all' ? classificationFilter : undefined,
        emailStatus: emailStatusFilter !== 'all' ? emailStatusFilter : undefined,
        country: countryFilter !== 'all' ? countryFilter : undefined,
        page,
        limit,
        sortBy,
        sortOrder,
      });
      setLeads(result.leads);
      setPagination(result.pagination);
      setFacets(result.facets);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, sourceFilter, typeFilter, classificationFilter, emailStatusFilter, countryFilter, page, limit, sortBy, sortOrder]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const sourceOptions = useMemo(
    () => mergeOptions(DEFAULT_SOURCES, facets.sources),
    [facets.sources]
  );
  const typeOptions = useMemo(
    () => mergeOptions(DEFAULT_TYPES, facets.types),
    [facets.types]
  );

  const hasActiveFilters =
    Boolean(searchInput.trim()) ||
    sourceFilter !== 'all' ||
    typeFilter !== 'all' ||
    classificationFilter !== 'all' ||
    emailStatusFilter !== 'all' ||
    countryFilter !== 'all';

  function resetFilters() {
    setSearchInput('');
    setSearch('');
    setSourceFilter('all');
    setTypeFilter('all');
    setClassificationFilter('all');
    setEmailStatusFilter('all');
    setCountryFilter('all');
    setPage(1);
    setSelectedIds(new Set());
  }

  function handleSort(field) {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setPage(1);
  }

  function handleToggleSelect(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleToggleSelectAll() {
    const visibleIds = leads.map((lead) => lead._id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function openCreateModal() {
    setEditingLead(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(lead) {
    setEditingLead(lead);
    setForm({
      name: lead.name || '',
      company: lead.company || '',
      email: lead.email || '',
      phone: lead.phone || '',
      website: lead.website || '',
      city: lead.city || '',
      state: lead.state || '',
      country: lead.country || '',
      source: lead.source || 'manual',
      type: lead.type || 'buyer',
      emailStatus: lead.emailStatus || 'unknown',
      contacted: Boolean(lead.contacted),
      unsubscribed: Boolean(lead.unsubscribed),
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSaveLead(e) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editingLead) {
        await updateLead(editingLead._id, form);
      } else {
        await createLead(form);
      }
      setModalOpen(false);
      await fetchLeads();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      if (deleteTarget.mode === 'single') {
        await deleteLead(deleteTarget.lead._id);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(deleteTarget.lead._id);
          return next;
        });
        if (leads.length === 1 && page > 1) {
          setPage((p) => p - 1);
          setDeleteTarget(null);
          return;
        }
      } else {
        const ids = Array.from(selectedIds);
        await bulkDeleteLeads(ids);
        setSelectedIds(new Set());
        if (ids.length >= leads.length && page > 1) {
          setPage((p) => p - 1);
          setDeleteTarget(null);
          return;
        }
      }
      setDeleteTarget(null);
      await fetchLeads();
    } catch (err) {
      setError(err.message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  async function handleClassify(useSelectedOnly = false) {
    setClassifying(true);
    setError(null);
    setClassifyFeedback(null);

    try {
      const payload =
        useSelectedOnly || selectedIds.size > 0
          ? { ids: Array.from(selectedIds) }
          : { ids: leads.map((lead) => lead._id) };

      if (!payload.ids || payload.ids.length === 0) {
        setError('No leads available on this page to classify.');
        return;
      }

      const result = await classifyLeads(payload);
      setClassifyFeedback(result);
      await fetchLeads();
    } catch (err) {
      setError(err.message);
    } finally {
      setClassifying(false);
    }
  }

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="stack-lg">
      <div className="toolbar">
        <div className="search-field">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name, company, email, phone, or location..."
          />
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleClassify(selectedIds.size > 0)}
            disabled={classifying || loading || (selectedIds.size === 0 && leads.length === 0)}
          >
            {classifying ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
            <span>
              {classifying
                ? 'Classifying...'
                : selectedIds.size > 0
                  ? `Classify (${selectedIds.size})`
                  : 'Classify'}
            </span>
          </button>

          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      <section className="panel filter-bar" aria-label="Lead filters">
        <div className="filter-group">
          <label htmlFor="filter-source">Source</label>
          <select
            id="filter-source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All sources</option>
            {sourceOptions.map((src) => (
              <option key={src} value={src}>
                {formatOption(src)}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="filter-type">Type</label>
          <select
            id="filter-type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All types</option>
            {typeOptions.map((type) => (
              <option key={type} value={type}>
                {formatOption(type)}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="filter-classification">Classification</label>
          <select
            id="filter-classification"
            value={classificationFilter}
            onChange={(e) => {
              setClassificationFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All</option>
            {CLASSIFICATION_OPTIONS.map((cls) => (
              <option key={cls} value={cls}>
                {formatOption(cls)}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="filter-email-status">Email status</label>
          <select
            id="filter-email-status"
            value={emailStatusFilter}
            onChange={(e) => {
              setEmailStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All statuses</option>
            {EMAIL_STATUSES.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="filter-country">Country</label>
          <select
            id="filter-country"
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All countries</option>
            {facets.countries.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
        </div>

        {hasActiveFilters && (
          <button type="button" className="btn btn-secondary filter-reset" onClick={resetFilters}>
            <RotateCcw size={14} />
            <span>Reset</span>
          </button>
        )}
      </section>

      {selectedIds.size > 0 && (
        <div className="bulk-bar" role="region" aria-label="Selected lead actions">
          <span>
            <strong>{selectedIds.size}</strong> lead{selectedIds.size === 1 ? '' : 's'} selected
          </span>
          <div className="bulk-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                navigate('/compose', { state: { selectedIds: Array.from(selectedIds) } })
              }
              disabled={classifying}
            >
              <Mail size={14} />
              <span>Compose email</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleClassify(true)}
              disabled={classifying}
            >
              {classifying ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              <span>Classify selected</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedIds(new Set())}
              disabled={classifying}
            >
              Clear selection
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setDeleteTarget({ mode: 'bulk' })}
              disabled={classifying}
            >
              <Trash2 size={14} />
              <span>Delete selected</span>
            </button>
          </div>
        </div>
      )}

      {classifyFeedback && (
        <div className="notice notice-success notice-flush notice-with-action">
          <div>
            <p>{classifyFeedback.message}</p>
            {classifyFeedback.counts && (
              <div className="status-summary-row">
                <span className="chip type-business">
                  Business: {classifyFeedback.counts.business ?? 0}
                </span>
                <span className="chip type-individual">
                  Individual: {classifyFeedback.counts.individual ?? 0}
                </span>
                <span className="chip type-unknown">
                  Unknown: {classifyFeedback.counts.unknown ?? 0}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-neutral"
            onClick={() => setClassifyFeedback(null)}
            aria-label="Dismiss classification summary"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="notice notice-danger">
          <p>{error}</p>
        </div>
      )}

      <LeadTable
        leads={leads}
        loading={loading}
        selectedIds={selectedIds}
        onToggleSelect={handleToggleSelect}
        onToggleSelectAll={handleToggleSelectAll}
        onEdit={openEditModal}
        onDelete={(lead) => setDeleteTarget({ mode: 'single', lead })}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={handleSort}
      />

      <div className="pagination-bar">
        <div className="pagination-info muted">
          {pagination.total === 0
            ? 'No results'
            : `Showing ${startItem}–${endItem} of ${pagination.total} leads`}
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
              <option value={10}>10</option>
              <option value={25}>25</option>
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

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lead-modal-title"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="lead-modal-title">{editingLead ? 'Edit Lead' : 'Add Lead'}</h2>
              <button
                type="button"
                className="icon-btn icon-btn-neutral"
                onClick={() => !saving && setModalOpen(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className="notice notice-danger modal-notice">
                <p>{formError}</p>
              </div>
            )}

            <form className="modal-form" onSubmit={handleSaveLead}>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="lead-name">Name *</label>
                  <input
                    id="lead-name"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Alex Rivera"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-company">Company *</label>
                  <input
                    id="lead-company"
                    required
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    placeholder="Northwind Supply"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-email">Email</label>
                  <input
                    id="lead-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="alex@northwind.com"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-phone">Phone</label>
                  <input
                    id="lead-phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+1 555 010 2020"
                  />
                </div>
                <div className="field field-full">
                  <label htmlFor="lead-website">Website</label>
                  <input
                    id="lead-website"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    placeholder="https://northwind.com"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-city">City</label>
                  <input
                    id="lead-city"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Austin"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-state">State</label>
                  <input
                    id="lead-state"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    placeholder="TX"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-country">Country</label>
                  <input
                    id="lead-country"
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    placeholder="United States"
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-source">Source</label>
                  <select
                    id="lead-source"
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                  >
                    {mergeOptions(sourceOptions, [form.source]).map((src) => (
                      <option key={src} value={src}>
                        {formatOption(src)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="lead-type">Type</label>
                  <select
                    id="lead-type"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                  >
                    {mergeOptions(typeOptions, [form.type]).map((type) => (
                      <option key={type} value={type}>
                        {formatOption(type)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="lead-email-status">Email Status</label>
                  <select
                    id="lead-email-status"
                    value={form.emailStatus}
                    onChange={(e) => setForm({ ...form, emailStatus: e.target.value })}
                  >
                    {EMAIL_STATUSES.map(({ value, label }) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                {editingLead && (
                  <div className="field field-full outreach-flags">
                    <label className="checkbox-inline">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={form.contacted}
                        onChange={(e) => setForm({ ...form, contacted: e.target.checked })}
                      />
                      <span>Contacted</span>
                    </label>
                    <label className="checkbox-inline">
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={form.unsubscribed}
                        onChange={(e) => setForm({ ...form, unsubscribed: e.target.checked })}
                      />
                      <span>Unsubscribed (do not email)</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingLead ? 'Save Changes' : 'Create Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div className="modal-card modal-card-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="delete-modal-title">
                {deleteTarget.mode === 'single' ? 'Delete Lead' : 'Delete Selected Leads'}
              </h2>
              <button
                type="button"
                className="icon-btn icon-btn-neutral"
                onClick={() => !deleting && setDeleteTarget(null)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>
            <p className="muted">
              {deleteTarget.mode === 'single'
                ? `Are you sure you want to delete ${deleteTarget.lead.name} from ${deleteTarget.lead.company}? This cannot be undone.`
                : `Are you sure you want to permanently delete ${selectedIds.size} selected lead(s)? This cannot be undone.`}
            </p>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={deleting}
                onClick={confirmDelete}
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
