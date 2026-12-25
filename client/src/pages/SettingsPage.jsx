import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import api from '../api/axios.js';
import { checkHealth } from '../api/buyerApi.js';

function StatusPill({ ok, okText = 'Configured', offText = 'Not set' }) {
  return (
    <span className={`badge ${ok ? 'badge-success' : 'email-status-pending'}`}>
      {ok ? okText : offText}
    </span>
  );
}

export default function SettingsPage() {
  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(false);
  const [config, setConfig] = useState(null);

  async function loadConfig() {
    try {
      const { data } = await api.get('/settings/status');
      setConfig(data.data);
    } catch {
      setConfig(null);
    }
  }

  useEffect(() => {
    loadConfig();
  }, []);

  async function handleCheck() {
    setChecking(true);
    try {
      const data = await checkHealth();
      setStatus({ ok: true, message: `Connected (database: ${data.database})` });
      await loadConfig();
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
          <div className={`notice notice-flush ${status.ok ? 'notice-success' : 'notice-danger'}`}>
            <p>{status.message}</p>
          </div>
        )}
      </section>

      <section className="panel stack-md">
        <div>
          <h2>Integrations & Outreach Limits</h2>
          <p className="muted">
            Live readiness from <code>server/.env</code> (secret keys are never sent to the browser).
          </p>
        </div>

        {!config ? (
          <p className="muted">Unable to load backend configuration status.</p>
        ) : (
          <div className="kv-list">
            <div className="kv-row">
              <span className="muted">MongoDB</span>
              <StatusPill
                ok={config.database === 'connected'}
                okText="Connected"
                offText={config.database}
              />
            </div>
            <div className="kv-row">
              <span className="muted">Buyer Discovery</span>
              <span className="badge badge-success">
                {config.discoveryProvider === 'google_places'
                  ? 'Google Places API'
                  : 'OpenStreetMap (Free — no billing)'}
              </span>
            </div>
            <div className="kv-row">
              <span className="muted">Google Places Key (optional)</span>
              <StatusPill ok={config.googlePlacesConfigured} offText="Using OpenStreetMap" />
            </div>
            <div className="kv-row">
              <span className="muted">Gemini Classification</span>
              <div className="toolbar-actions">
                {config.geminiModel && <code>{config.geminiModel}</code>}
                <StatusPill ok={config.geminiConfigured} />
              </div>
            </div>
            <div className="kv-row">
              <span className="muted">Gmail SMTP (App Password)</span>
              <StatusPill ok={config.gmailConfigured} />
            </div>
            <div className="kv-row">
              <span className="muted">Sender Name</span>
              <strong>{config.emailFromName}</strong>
            </div>
            <div className="kv-row">
              <span className="muted">Daily Send Limit</span>
              <strong>{config.dailyLimit} emails / UTC day</strong>
            </div>
            <div className="kv-row">
              <span className="muted">Delay Between Sends</span>
              <strong>{(config.sendDelayMs / 1000).toFixed(1)}s</strong>
            </div>
            <div className="kv-row">
              <span className="muted">Sample Data Command</span>
              <code>npm run seed</code>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
