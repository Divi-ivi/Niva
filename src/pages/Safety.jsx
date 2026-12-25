import { Flag, PhoneCall, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';

export function Safety() {
  const { user } = useAuth();

  return (
    <PageShell>
      <div className="page-narrow stack-lg">
        <div className="stack-sm" style={{ gap: '6px' }}>
          <h1>Safety on niva</h1>
          <p className="text-muted">
            Practical guardrails for teens, students, homemakers, and neighborhood
            businesses.
          </p>
        </div>

        <div className="safety-callout stack-sm">
          <div className="row-wrap">
            <ShieldCheck size={20} strokeWidth={2} color="#7D2E2E" />
            <strong>Important MVP Notice</strong>
          </div>
          <p className="text-small">
            Accounts require email link verification via Firebase Auth before browsing,
            posting, or applying to gigs, while gig payments remain simulated in this
            MVP. Never share bank passwords or sensitive personal IDs with anyone.
          </p>
        </div>

        {/* Section 1: Profile verification */}
        <Card large className="stack-md">
          <div className="row-wrap" style={{ gap: '12px' }}>
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <rect width="48" height="48" rx="12" fill="#D6C9B8" />
              <path
                d="M24 11L34 15.5V23.5C34 29.8 29.7 35.1 24 37C18.3 35.1 14 29.8 14 23.5V15.5L24 11Z"
                stroke="#4F6D4B"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M19.5 24L22.5 27L28.5 20.5"
                stroke="#4F7A65"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <h2>1. Profile verification</h2>
              <span className="text-muted">What the Verified badge means</span>
            </div>
          </div>
          <p>
            Members verify their email address via Firebase Auth confirmation links to
            unlock gig access and earn a <strong>Verified</strong> badge. Unverified
            profiles display an <strong>Unverified</strong> badge with an{' '}
            <strong>i</strong> risk button highlighting higher risk of unconfirmed
            contact or no-shows. Email verification does <strong>not</strong> imply
            government ID checks or criminal background screening. Always review ratings,
            bio details, and past reviews before committing to an offline gig.
          </p>
        </Card>

        {/* Section 2: Reporting and blocking */}
        <Card large className="stack-md">
          <div className="row-wrap" style={{ gap: '12px' }}>
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <rect width="48" height="48" rx="12" fill="#D6C9B8" />
              <path
                d="M17 35V14H31L28 20L31 26H17"
                stroke="#B85D5D"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div>
              <h2>2. Reporting and blocking</h2>
              <span className="text-muted">Reachable in two taps or fewer</span>
            </div>
          </div>
          <p>
            Every gig detail page and user profile includes a{' '}
            <strong>Report / Block</strong> menu. Blocking someone hides their gigs,
            applications, and profile from your lists—and hides you from theirs
            immediately. Reports are saved for manual review.
          </p>
          <div className="row-wrap text-small text-muted">
            <Flag size={16} strokeWidth={2} color="#7D2E2E" />
            <span>Look for the “Report / Block” button on any gig or profile.</span>
          </div>
        </Card>

        {/* Section 3: Guardian guidance for 16-17 year olds */}
        <Card large className="stack-md">
          <div className="row-wrap" style={{ gap: '12px' }}>
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <rect width="48" height="48" rx="12" fill="#D6C9B8" />
              <circle cx="20" cy="19" r="4.5" stroke="#4F6D4B" strokeWidth="2.2" />
              <circle cx="30" cy="21" r="3.5" stroke="#4F6D4B" strokeWidth="2.2" />
              <path
                d="M12 34C12 29.5 15.6 26.5 20 26.5C24.4 26.5 28 29.5 28 34"
                stroke="#4F6D4B"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <path
                d="M27.5 27.5C30.8 27.5 34.5 29.8 35 34"
                stroke="#4F6D4B"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <div>
              <h2>3. Guardian guidance for ages 12–14 and 15–17</h2>
              <span className="text-muted">Age-tiered protection for young earners</span>
            </div>
          </div>
          <ul style={{ margin: 0, paddingLeft: '20px' }} className="stack-sm">
            <li>
              Signups under 18 require two explicit consent confirmations plus a parent
              or guardian’s name and phone number.
            </li>
            <li>
              <strong>Ages 12–14:</strong> Guardian guidance is required even on{' '}
              <strong>non-harm</strong> work. Tasks involving cooking, baking/heat,
              electrical equipment, or possibly harmful effort are strictly blocked.
            </li>
            <li>
              <strong>Ages 15–17:</strong> Non-harm work is open; gigs marked{' '}
              <strong>possibly harmful</strong> require reading and confirming guardian
              safety guidance. Cooking, baking, and electrical gigs remain 18+ only.
            </li>
            <li>
              When attaching optional photos or files, never upload government IDs, home
              addresses, or financial details.
            </li>
          </ul>
        </Card>

        <div className="row-wrap">
          <Link
            to={user ? '/tasks' : '/signup'}
            className="niva-btn niva-btn--primary"
          >
            <PhoneCall size={18} strokeWidth={2} />
            <span>{user ? 'Back to app' : 'Create a safe account'}</span>
          </Link>
          <Link to="/coming-soon" className="niva-btn niva-btn--outline">
            See Coming Soon
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
