import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Card } from '../components/ui/Card';

export function NotFound() {
  return (
    <PageShell>
      <div className="page-center-card">
        <Card large className="empty-state">
          <Compass size={40} strokeWidth={2} color="#4F6D4B" aria-hidden="true" />
          <h1>Page not found</h1>
          <p className="text-muted">
            This gig or link may have been moved or removed.
          </p>
          <Link to="/" className="niva-btn niva-btn--primary">
            Back to Browse
          </Link>
        </Card>
      </div>
    </PageShell>
  );
}
