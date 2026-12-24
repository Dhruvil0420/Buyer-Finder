import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { createBuyer, deleteBuyer, getBuyers, updateBuyer } from '../api/buyerApi.js';

const STATUSES = ['new', 'contacted', 'replied', 'qualified', 'archived'];

const INITIAL_FORM = {
  name: '',
  email: '',
  company: '',
  role: '',
  status: 'new',
  notes: '',
};

export default function BuyersPage() {
  const [buyers, setBuyers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);

  const fetchBuyers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getBuyers({
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      });
      setBuyers(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchBuyers, 200);
    return () => clearTimeout(timer);
  }, [fetchBuyers]);

  async function handleCreate(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await createBuyer(form);
      setForm(INITIAL_FORM);
      setShowForm(false);
      await fetchBuyers();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(id, status) {
    try {
      const updated = await updateBuyer(id, { status });
      setBuyers((prev) => prev.map((b) => (b._id === id ? updated : b)));
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteBuyer(id);
      setBuyers((prev) => prev.filter((b) => b._id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="stack-lg">
      <div className="toolbar">
        <div className="search-field">
          <Search size={16} className="search-icon" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or company..."
          />
        </div>

        <div className="toolbar-actions">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowForm((v) => !v)}
          >
            <Plus size={16} />
            <span>{showForm ? 'Cancel' : 'Add Buyer'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-danger">
          <p>{error}</p>
        </div>
      )}

      {showForm && (
        <form className="panel form-grid" onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="buyer-name">Name *</label>
            <input
              id="buyer-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Jane Doe"
            />
          </div>
          <div className="field">
            <label htmlFor="buyer-email">Email *</label>
            <input
              id="buyer-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="jane@company.com"
            />
          </div>
          <div className="field">
            <label htmlFor="buyer-company">Company *</label>
            <input
              id="buyer-company"
              required
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="Acme Corp"
            />
          </div>
          <div className="field">
            <label htmlFor="buyer-role">Role</label>
            <input
              id="buyer-role"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              placeholder="Head of Procurement"
            />
          </div>
          <div className="field">
            <label htmlFor="buyer-status">Status</label>
            <select
              id="buyer-status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div className="field field-full">
            <label htmlFor="buyer-notes">Notes</label>
            <textarea
              id="buyer-notes"
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Context for outreach..."
            />
          </div>
          <div className="field-full form-actions">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Buyer'}
            </button>
          </div>
        </form>
      )}

      <section className="panel table-panel">
        {loading ? (
          <p className="empty-state">Loading buyers...</p>
        ) : buyers.length === 0 ? (
          <p className="empty-state">
            No buyers found. Add your first prospect to start outreach.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Company</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {buyers.map((buyer) => (
                  <tr key={buyer._id}>
                    <td>
                      <div className="cell-primary">{buyer.name}</div>
                      {buyer.role && <div className="cell-secondary">{buyer.role}</div>}
                    </td>
                    <td>{buyer.company}</td>
                    <td>{buyer.email}</td>
                    <td>
                      <select
                        className={`status-select status-${buyer.status}`}
                        value={buyer.status}
                        onChange={(e) => handleStatusChange(buyer._id, e.target.value)}
                        aria-label={`Status for ${buyer.name}`}
                      >
                        {STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {status.charAt(0).toUpperCase() + status.slice(1)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleDelete(buyer._id)}
                        aria-label={`Delete ${buyer.name}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
