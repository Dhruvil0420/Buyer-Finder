import { Send } from 'lucide-react';

export default function CampaignsPage() {
  return (
    <section className="panel empty-card">
      <span className="empty-card-icon" aria-hidden="true">
        <Send size={22} />
      </span>
      <h2>Outreach Campaigns</h2>
      <p className="muted">
        Campaign templates, sequences, and scheduling will live here. Add models under{' '}
        <code>server/src/models</code> and endpoints under <code>server/src/routes</code> when
        you are ready to build this feature.
      </p>
    </section>
  );
}
