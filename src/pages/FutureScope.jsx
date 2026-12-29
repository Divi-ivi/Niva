import {
  BarChart3,
  MessageSquare,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';

export function FutureScope() {
  const items = [
    {
      icon: Wallet,
      title: 'Escrow & instant payouts',
      current: 'Direct UPI and Cash payments with two-way confirmation are live.',
      next: 'Optional held funds released automatically when a gig is marked completed.',
    },
    {
      icon: MessageSquare,
      title: 'Voice notes & guardian chat options',
      current: '1-to-1 text and photo chat unlocks once an applicant is accepted.',
      next: 'Voice updates inside chat and optional guardian oversight threads for young earners.',
    },
    {
      icon: ShieldCheck,
      title: 'Phone SMS & ID verification',
      current: 'Email verification is active on every account.',
      next: 'SMS verification and optional government ID badges for higher trust.',
    },
    {
      icon: BarChart3,
      title: 'Earnings insights & trust analytics',
      current: 'Automated report guardrails, disputes, appeals, and moderation are live.',
      next: 'Detailed local earnings summaries and proactive safety insights.',
    },
  ];

  return (
    <PageShell>
      <div className="stack-lg">
        <div className="stack-sm" style={{ gap: '6px' }}>
          <Badge variant="open" style={{ alignSelf: 'flex-start' }}>
            Roadmap
          </Badge>
          <h1>Coming Soon</h1>
          <p className="text-muted">
            Upcoming improvements planned for future releases of Niva.
          </p>
        </div>

        <div className="grid-cards">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} large className="stack-sm">
                <Icon size={20} strokeWidth={2} color="#4F6D4B" />
                <h3>{item.title}</h3>
                <p className="text-small">
                  <strong>Today:</strong> {item.current}
                </p>
                <p className="text-muted">
                  <strong>Next:</strong> {item.next}
                </p>
              </Card>
            );
          })}
        </div>

        <div>
          <Link to="/" className="niva-btn niva-btn--outline">
            Back to home
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
