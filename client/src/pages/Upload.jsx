import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  SkipForward,
  Upload as UploadIcon,
  X,
} from 'lucide-react';
import { uploadLeadsCsv } from '../api/leadApi.js';

const EXPECTED_HEADERS = [
  'name',
  'company',
  'email',
  'phone',
  'website',
  'city',
  'state',
  'country',
  'source',
  'type',
  'emailStatus',
];

const SAMPLE_CSV = [
  EXPECTED_HEADERS.join(','),
  'Alex Rivera,Northwind Sound,alex@northwind.example,+1 555 010 2020,https://northwind.example,Sedona,AZ,United States,csv,retailer,unknown',
].join('\n');

const EMAIL_STATUS_LABELS = {
  valid: 'Valid',
  invalid: 'Invalid',
  unknown: 'Unknown',
  'catch-all': 'Catch-all',
  pending: 'Pending',
  missing: 'Missing',
};

function formatSkippedHint(skippedByReason = {}) {
  const parts = ['email', 'domain', 'phone']
    .filter((key) => skippedByReason[key] > 0)
    .map((key) => `${skippedByReason[key]} ${key}`);
  return parts.length ? `Duplicates: ${parts.join(', ')}` : 'Duplicates ignored';
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function Upload() {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);

  function selectFile(candidate) {
    setError(null);
    setSummary(null);
    if (!candidate) return;

    if (!candidate.name.toLowerCase().endsWith('.csv')) {
      setError('Please choose a .csv file.');
      setFile(null);
      return;
    }

    setFile(candidate);
  }

  function handleFileChange(e) {
    selectFile(e.target.files?.[0]);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    selectFile(e.dataTransfer.files?.[0]);
  }

  function clearFile() {
    setFile(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  function handleDownloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'leads-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) {
      setError('Please select a CSV file first.');
      return;
    }

    setUploading(true);
    setError(null);
    setSummary(null);

    try {
      const result = await uploadLeadsCsv(file);
      setSummary(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="stack-lg">
      <section className="panel stack-md">
        <div className="panel-header-wrap">
          <div>
            <h2>Upload Leads via CSV</h2>
            <p className="muted">
              Import buyer leads in bulk (max 5 MB). Duplicate emails, websites, or company+city
              pairs are skipped automatically.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleDownloadTemplate}
          >
            <Download size={14} />
            <span>Sample CSV</span>
          </button>
        </div>

        <form className="stack-md" onSubmit={handleUpload}>
          <div
            className={`dropzone ${dragging ? 'dropzone-active' : ''} ${file ? 'dropzone-filled' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            aria-label="Choose a CSV file to upload"
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={handleFileChange}
            />

            {file ? (
              <div className="selected-file" onClick={(e) => e.stopPropagation()}>
                <div className="selected-file-info">
                  <FileSpreadsheet size={24} className="upload-accent-icon" />
                  <div>
                    <div className="cell-primary">{file.name}</div>
                    <div className="cell-secondary">{formatFileSize(file.size)}</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn-neutral"
                  onClick={clearFile}
                  disabled={uploading}
                  aria-label="Remove selected file"
                >
                  <X size={18} />
                </button>
              </div>
            ) : (
              <div className="dropzone-prompt">
                <span className="empty-card-icon" aria-hidden="true">
                  <UploadIcon size={22} />
                </span>
                <div>
                  <p className="cell-primary">Click to choose a CSV file or drag and drop</p>
                  <p className="cell-secondary">Accepted format: .csv up to 5 MB</p>
                </div>
              </div>
            )}
          </div>

          <div className="headers-hint">
            <span className="muted">Supported columns:</span>
            <div className="header-chips">
              {EXPECTED_HEADERS.map((col) => (
                <code key={col}>{col}</code>
              ))}
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={!file || uploading}>
              {uploading ? <Loader2 size={16} className="spin" /> : <UploadIcon size={16} />}
              <span>{uploading ? 'Uploading & importing...' : 'Upload CSV'}</span>
            </button>
          </div>
        </form>
      </section>

      {error && (
        <div className="notice notice-danger notice-flush">
          <p>{error}</p>
        </div>
      )}

      {summary && (
        <section className="stack-md" aria-label="Import summary">
          <div className="notice notice-success notice-flush notice-with-action">
            <p>{summary.message}</p>
            <Link to="/leads" className="btn btn-secondary btn-sm">
              View Leads
            </Link>
          </div>

          <div className="stats-grid upload-stats-grid">
            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-label">Added</span>
                <CheckCircle2 size={16} className="text-success" />
              </div>
              <div className="stat-value text-success">{summary.added}</div>
              <p className="stat-hint">New leads created</p>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-label">Skipped</span>
                <SkipForward size={16} className="text-warning" />
              </div>
              <div className="stat-value text-warning">{summary.skipped}</div>
              <p className="stat-hint">{formatSkippedHint(summary.skippedByReason)}</p>
            </div>

            <div className="stat-card">
              <div className="stat-card-header">
                <span className="stat-label">Failed</span>
                <AlertCircle size={16} className="text-danger" />
              </div>
              <div className="stat-value text-danger">{summary.failed}</div>
              <p className="stat-hint">Rows with validation errors</p>
            </div>
          </div>

          {summary.emailStatusCounts &&
            Object.values(summary.emailStatusCounts).some((count) => count > 0) && (
              <section className="panel email-validation-panel">
                <span className="muted">Email validation statuses (added leads):</span>
                <div className="status-summary-row">
                  {Object.entries(summary.emailStatusCounts)
                    .filter(([, count]) => count > 0)
                    .map(([status, count]) => (
                      <span key={status} className={`badge email-status-${status}`}>
                        {EMAIL_STATUS_LABELS[status] || status}: {count}
                      </span>
                    ))}
                </div>
              </section>
            )}

          {Array.isArray(summary.errors) && summary.errors.length > 0 && (
            <section className="panel table-panel">
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '100px' }}>Row</th>
                      <th>Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.errors.map((item, idx) => (
                      <tr key={`${item.row}-${idx}`}>
                        <td>Row {item.row}</td>
                        <td className="text-danger">{item.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </section>
      )}
    </div>
  );
}
