import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section className="panel empty-card">
      <h2>Page not found</h2>
      <p className="muted">The route you opened does not exist.</p>
      <Link to="/" className="btn btn-primary">
        Back to Dashboard
      </Link>
    </section>
  );
}
