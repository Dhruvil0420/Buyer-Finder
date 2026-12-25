import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookmarkPlus, ExternalLink, Loader2, Search as SearchIcon } from 'lucide-react';
import { saveDiscoveredLeads, searchBuyers } from '../api/discoveryApi.js';

const SCRAPE_STATUS_META = {
  email_found: { label: 'Email found', className: 'badge-success' },
  no_email_found: { label: 'No email found', className: 'badge-neutral' },
  robots_disallowed: { label: 'Blocked by robots.txt', className: 'email-status-pending' },
  robots_unreachable: { label: 'robots.txt unreachable', className: 'email-status-pending' },
  timeout: { label: 'Timed out', className: 'badge-danger' },
  no_website: { label: 'No website', className: 'badge-neutral' },
  error: { label: 'Scan failed', className: 'badge-danger' },
};

const EMAIL_STATUS_LABELS = {
  valid: 'Valid',
  pending: 'Pending',
  unknown: 'Unknown',
  'catch-all': 'Catch-all',
  invalid: 'Invalid',
  missing: 'Missing',
};

function formatSkippedBreakdown(skippedByReason = {}) {
  const parts = ['email', 'domain', 'phone', 'invalid']
    .filter((key) => skippedByReason[key] > 0)
    .map((key) => `${skippedByReason[key]} ${key}`);
  return parts.length ? ` (${parts.join(', ')})` : '';
}

function getRowKey(item, index) {
  return item.placeId || `${item.company}-${item.website || index}`;
}

function formatLocation(item) {
  return [item.city, item.state, item.country].filter(Boolean).join(', ') || item.address || '—';
}

function normalizeWebsiteHref(rawUrl) {
  if (!rawUrl || !rawUrl.trim()) return null;
  const candidate = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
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

export default function Search() {
  const [keyword, setKeyword] = useState('singing bowls');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('');
  const [maxResults, setMaxResults] = useState(12);

  const [results, setResults] = useState([]);
  const [provider, setProvider] = useState('openstreetmap');
  const [lastQuery, setLastQuery] = useState('');
  const [withEmailCount, setWithEmailCount] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);

  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saveFeedback, setSaveFeedback] = useState(null);

  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [chosenEmails, setChosenEmails] = useState({});
  const selectAllRef = useRef(null);

  const allSelected = results.length > 0 && selectedKeys.size === results.length;
  const someSelected = selectedKeys.size > 0 && selectedKeys.size < results.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  async function handleSearch(e) {
    e.preventDefault();
    setSearching(true);
    setError(null);
    setSaveFeedback(null);
    setSelectedKeys(new Set());

    try {
      const response = await searchBuyers({
        keyword: keyword.trim(),
        city: city.trim(),
        state: state.trim(),
        country: country.trim(),
        maxResults,
      });

      setResults(response.results);
      setProvider(response.provider || 'openstreetmap');
      setLastQuery(response.query);
      setWithEmailCount(response.withEmailCount);
      setHasSearched(true);

      const initialEmailMap = {};
      response.results.forEach((item, idx) => {
        if (item.email) {
          initialEmailMap[getRowKey(item, idx)] = item.email;
        }
      });
      setChosenEmails(initialEmailMap);
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  }

  function toggleRow(key) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(results.map((item, idx) => getRowKey(item, idx))));
    }
  }

  function selectWithEmail() {
    const keys = results
      .map((item, idx) => ({ item, key: getRowKey(item, idx) }))
      .filter(({ item }) => Boolean(item.email))
      .map(({ key }) => key);
    setSelectedKeys(new Set(keys));
  }

  async function handleSaveSelected() {
    const selectedLeads = results
      .map((item, idx) => ({ item, key: getRowKey(item, idx) }))
      .filter(({ key }) => selectedKeys.has(key))
      .map(({ item, key }) => {
        const email = chosenEmails[key] ?? item.email ?? '';
        return {
          clientKey: key,
          name: item.name,
          company: item.company,
          email,
          phone: item.phone,
          website: item.website,
          city: item.city,
          state: item.state,
          country: item.country,
          source: item.source || provider || 'openstreetmap',
          type: item.type || 'buyer',
          emailStatus: email ? 'unknown' : 'missing',
        };
      });

    if (selectedLeads.length === 0) return;

    setSaving(true);
    setError(null);
    setSaveFeedback(null);

    try {
      const response = await saveDiscoveredLeads(selectedLeads);
      setSaveFeedback(response);

      if (Array.isArray(response.outcomes) && response.outcomes.length > 0) {
        const outcomeMap = new Map(response.outcomes.map((o) => [o.clientKey, o]));
        setResults((prev) =>
          prev.map((item, idx) => {
            const key = getRowKey(item, idx);
            const outcome = outcomeMap.get(key);
            if (!outcome) return item;
            return {
              ...item,
              email: outcome.email !== undefined ? outcome.email : item.email,
              emailStatus: outcome.emailStatus || item.emailStatus,
              saveResult: outcome.status,
              skippedBy: outcome.matchedBy || null,
            };
          })
        );
      }

      setSelectedKeys(new Set());
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="stack-lg">
      <section className="panel stack-md">
        <div>
          <h2>Discover Singing Bowl Buyers</h2>
          <p className="muted">
            Uses <strong>OpenStreetMap (free, no billing)</strong> automatically when no Google
            Places key is configured, then scans home and contact pages for public emails
            (respecting <code>robots.txt</code>).
          </p>
        </div>

        <form className="discovery-form" onSubmit={handleSearch}>
          <div className="form-grid">
            <div className="field field-keyword">
              <label htmlFor="discovery-keyword">Keyword *</label>
              <input
                id="discovery-keyword"
                required
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="e.g. singing bowls wholesale, sound healing studio"
              />
            </div>

            <div className="field">
              <label htmlFor="discovery-city">City</label>
              <input
                id="discovery-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Sedona"
              />
            </div>

            <div className="field">
              <label htmlFor="discovery-state">State</label>
              <input
                id="discovery-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="AZ"
              />
            </div>

            <div className="field">
              <label htmlFor="discovery-country">Country</label>
              <input
                id="discovery-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="United States"
              />
            </div>

            <div className="field">
              <label htmlFor="discovery-max">Max results</label>
              <select
                id="discovery-max"
                value={maxResults}
                onChange={(e) => setMaxResults(Number(e.target.value))}
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={12}>12</option>
                <option value={15}>15</option>
                <option value={20}>20</option>
              </select>
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={searching}>
              {searching ? <Loader2 size={16} className="spin" /> : <SearchIcon size={16} />}
              <span>{searching ? 'Searching & scanning websites...' : 'Search Buyers'}</span>
            </button>
          </div>
        </form>
      </section>

      {error && (
        <div className="notice notice-danger notice-flush">
          <p>{error}</p>
        </div>
      )}

      {saveFeedback && (
        <div className="notice notice-success notice-flush notice-with-action">
          <div>
            <p>
              <strong>{saveFeedback.savedCount ?? 0}</strong> saved,{' '}
              <strong>{saveFeedback.skippedCount ?? 0}</strong> skipped
              {formatSkippedBreakdown(saveFeedback.skippedByReason)}.
            </p>
            {saveFeedback.emailStatusCounts && (
              <div className="status-summary-row">
                {Object.entries(saveFeedback.emailStatusCounts)
                  .filter(([, count]) => count > 0)
                  .map(([status, count]) => (
                    <span key={status} className={`badge email-status-${status}`}>
                      {EMAIL_STATUS_LABELS[status] || status}: {count}
                    </span>
                  ))}
              </div>
            )}
          </div>
          <Link to="/leads" className="btn btn-secondary btn-sm">
            View Leads
          </Link>
        </div>
      )}

      {hasSearched && (
        <>
          <div className="discovery-toolbar">
            <p className="muted">
              Results for <strong>{lastQuery}</strong>: {results.length} business
              {results.length === 1 ? '' : 'es'}, {withEmailCount} with public email
              {withEmailCount === 1 ? '' : 's'}.{' '}
              <span className="badge badge-neutral">
                {provider === 'google_places' ? 'Google Places' : 'OpenStreetMap (Free)'}
              </span>
            </p>

            <div className="toolbar-actions">
              {withEmailCount > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={selectWithEmail}
                  disabled={saving}
                >
                  Select with email ({withEmailCount})
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveSelected}
                disabled={selectedKeys.size === 0 || saving}
              >
                {saving ? <Loader2 size={14} className="spin" /> : <BookmarkPlus size={14} />}
                <span>
                  {saving ? 'Saving...' : `Save selected (${selectedKeys.size})`}
                </span>
              </button>
            </div>
          </div>

          <section className="panel table-panel">
            {results.length === 0 ? (
              <p className="empty-state">
                No businesses were returned for this query. Try broadening your location or keyword.
              </p>
            ) : (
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
                          onChange={toggleSelectAll}
                          aria-label="Select all results"
                        />
                      </th>
                      <th>Company</th>
                      <th>Location</th>
                      <th>Phone</th>
                      <th>Website</th>
                      <th>Public Email</th>
                      <th>Email Status</th>
                      <th>Type</th>
                      <th>Scan Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((item, idx) => {
                      const key = getRowKey(item, idx);
                      const isSelected = selectedKeys.has(key);
                      const website = normalizeWebsiteHref(item.website);
                      const statusMeta = SCRAPE_STATUS_META[item.scrapeStatus] || {
                        label: item.scrapeStatus || 'Unknown',
                        className: 'badge-neutral',
                      };
                      const emailStatus = item.emailStatus || (item.email ? 'unknown' : 'missing');
                      const emails = Array.isArray(item.emails) ? item.emails : [];

                      return (
                        <tr key={key} className={isSelected ? 'row-selected' : ''}>
                          <td className="col-check">
                            <input
                              type="checkbox"
                              className="checkbox"
                              checked={isSelected}
                              onChange={() => toggleRow(key)}
                              aria-label={`Select ${item.name}`}
                            />
                          </td>
                          <td>
                            <div className="cell-primary">{item.name}</div>
                            {item.category && (
                              <div className="cell-secondary">{item.category}</div>
                            )}
                          </td>
                          <td className="cell-secondary-dark">{formatLocation(item)}</td>
                          <td className="cell-secondary-dark">{item.phone || '—'}</td>
                          <td>
                            {website ? (
                              <a
                                href={website.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="cell-link"
                              >
                                <span>{website.label}</span>
                                <ExternalLink size={11} />
                              </a>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td>
                            {emails.length > 1 ? (
                              <select
                                className="email-picker"
                                value={chosenEmails[key] || emails[0]}
                                onChange={(e) =>
                                  setChosenEmails((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                aria-label={`Choose email for ${item.name}`}
                              >
                                {emails.map((email) => (
                                  <option key={email} value={email}>
                                    {email}
                                  </option>
                                ))}
                              </select>
                            ) : item.email ? (
                              <span className="cell-primary">{item.email}</span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td>
                            <span className={`badge email-status-${emailStatus}`}>
                              {EMAIL_STATUS_LABELS[emailStatus] || emailStatus}
                            </span>
                            {item.saveResult === 'skipped' && item.skippedBy && (
                              <div className="cell-secondary">
                                Duplicate ({item.skippedBy})
                              </div>
                            )}
                          </td>
                          <td>
                            <span className="chip chip-muted">
                              {(item.type || 'buyer').charAt(0).toUpperCase() +
                                (item.type || 'buyer').slice(1)}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${statusMeta.className}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
