import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { checkHealth } from '../api/buyerApi.js';

export default function SettingsPage() {
  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(false);

  async function handleCheck() {
    setChecking(true);
    try {
      const data = await checkHealth();
      setStatus({ ok: true, message: `Connected (database: ${data.database})` });
    } catch (err) {
      setStatus({ ok: false, message: err.message });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="stack-lg">
      <section className="panel stack-md">
        <div>
          <h2>API Configuration</h2>
          <p className="muted">
            Configured via <code>VITE_API_BASE_URL</code> in <code>client/.env</code>.
          </p>
        </div>

        <div className="kv-row">
          <span className="muted">Axios Base URL</span>
          <code>{import.meta.env.VITE_API_BASE_URL || '/api'}</code>
        </div>

        <div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCheck}
            disabled={checking}
          >
            <RefreshCw size={15} />
            <span>{checking ? 'Testing...' : 'Test Backend Connection'}</span>
          </button>
        </div>

        {status && (
          <div className={`notice ${status.ok ? 'notice-success' : 'notice-danger'}`}>
            <p>{status.message}</p>
          </div>
        )}
      </section>
    </div>
  );
}
