import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Compass, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { user, needsSetup, authLoading, login, register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!authLoading && user) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (needsSetup) {
        await register(name.trim(), email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card panel">
        <div className="auth-brand">
          <div className="brand-mark">
            <Compass size={22} />
          </div>
          <div>
            <h1>BuyerFinder</h1>
            <p className="cell-secondary">
              {needsSetup ? 'Create your admin account' : 'Sign in to manage buyer outreach'}
            </p>
          </div>
        </div>

        {needsSetup && (
          <div className="notice notice-warning notice-flush">
            <p>
              First-time setup: create the admin login. Registration locks automatically once
              this account is created.
            </p>
          </div>
        )}

        {error && (
          <div className="notice notice-danger notice-flush">
            <p>{error}</p>
          </div>
        )}

        <form className="stack-md" onSubmit={handleSubmit}>
          {needsSetup && (
            <div className="field">
              <label htmlFor="auth-name">Full Name</label>
              <input
                id="auth-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dhruvil"
                autoComplete="name"
              />
            </div>
          )}

          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={needsSetup ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={needsSetup ? 'At least 8 characters' : 'Enter password'}
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
            />
          </div>

          <button type="submit" className="btn btn-primary auth-submit" disabled={submitting}>
            {submitting ? <Loader2 size={16} className="spin" /> : <Lock size={16} />}
            <span>
              {submitting
                ? needsSetup
                  ? 'Creating account...'
                  : 'Signing in...'
                : needsSetup
                  ? 'Create Admin Account'
                  : 'Sign In'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
