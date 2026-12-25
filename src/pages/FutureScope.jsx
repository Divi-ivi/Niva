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
      title: 'In-app UPI & escrow payments',
      current: 'Currently simulated only (“Mark paid (simulated)”).',
      next: 'Hold gig funds safely when an applicant is accepted and release to the worker on completion.',
    },
    {
      icon: MessageSquare,
      title: 'Live in-app chat',
      current: 'Currently no messaging tab in the MVP.',
      next: 'Moderated task threads between the poster and accepted worker with guardian CC options for minors.',
    },
    {
      icon: ShieldCheck,
      title: 'Real SMS OTP & ID verification',
      current: 'Email verification is active via Firebase Auth; phone SMS OTP is not yet integrated.',
      next: 'Real SMS OTP delivery and optional Aadhaar/DigiLocker verification for higher trust.',
    },
    {
      icon: BarChart3,
      title: 'Admin moderation & analytics dashboard',
      current: 'Reports are currently reviewed manually in Firebase Console.',
      next: 'Dedicated moderation queue, auto-flagging rules, and local earnings metrics.',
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
            Features intentionally kept out of the solo MVP so the core hiring and
            earning loop stays fast, clear, and reliable.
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
