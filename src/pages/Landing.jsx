import {
  CheckCircle2,
  Flag,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  UserCheck,
} from 'lucide-react';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { Card } from '../components/ui/Card';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../utils/constants';

export function Landing() {
  const { user, role } = useAuth();
  const { hash } = useLocation();

  useEffect(() => {
    if (hash === '#how-it-works') {
      const el = document.getElementById('how-it-works');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  }, [hash]);

  const hireTarget = user
    ? role === ROLES.POSTER
      ? '/tasks/new'
      : '/my-applications'
    : '/signup?role=poster';

  const workTarget = user
    ? role === ROLES.WORKER
      ? '/tasks'
      : '/my-tasks'
    : '/signup?role=worker';

  return (
    <PageShell>
      <div className="stack-lg">
        {/* Hero */}
        <section className="hero">
          <div className="hero__card">
            <div className="stack-md" style={{ maxWidth: '680px' }}>
              <span className="niva-chip niva-chip--static" style={{ alignSelf: 'flex-start' }}>
                <Sparkles size={16} strokeWidth={2} color="#4F6D4B" />
                Flexible online &amp; neighborhood gigs
              </span>
              <h1>Work that fits your life.</h1>
              <p className="text-muted" style={{ fontSize: '16px', maxWidth: '580px' }}>
                Niva connects teens, students, homemakers, and local businesses for
                short-term tasks you can actually fit around school, family, and shop hours.
              </p>
            </div>

            <div className="row-wrap" style={{ gap: '12px' }}>
              <Link to={hireTarget} className="niva-btn niva-btn--primary">
                I need help
              </Link>
              <Link to={workTarget} className="niva-btn niva-btn--outline">
                I want work
              </Link>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="stack-md">
          <h2>How it works</h2>
          <div className="grid-cards">
            <Card large className="stack-sm">
              <span className="niva-badge niva-badge--open" style={{ alignSelf: 'flex-start' }}>
                Step 1
              </span>
              <h3>Post or pick a simple gig</h3>
              <p className="text-muted">
                Local shops and families post clear, short-term tasks—online from home or
                nearby in your city—with upfront pay in ₹.
              </p>
            </Card>

            <Card large className="stack-sm">
              <span className="niva-badge niva-badge--open" style={{ alignSelf: 'flex-start' }}>
                Step 2
              </span>
              <h3>Apply with a short note</h3>
              <p className="text-muted">
                Workers share their skills and a quick intro note. Posters compare
                profiles, ratings, and accept the best fit.
              </p>
            </Card>

            <Card large className="stack-sm">
              <span className="niva-badge niva-badge--open" style={{ alignSelf: 'flex-start' }}>
                Step 3
              </span>
              <h3>Finish &amp; build trust</h3>
              <p className="text-muted">
                Once the gig is done, the poster marks it completed and both sides leave
                honest ratings and reviews.
              </p>
            </Card>
          </div>
        </section>

        {/* Who it's for */}
        <section className="stack-md">
          <h2>Who it’s for</h2>
          <div className="grid-cards">
            <Card large className="stack-sm">
              <Store size={20} strokeWidth={2} color="#4F6D4B" />
              <h3>Small businesses</h3>
              <p className="text-muted">
                Get quick help with Canva flyers, menu updates, packaging, spreadsheets,
                or local errands without heavy agency fees.
              </p>
            </Card>

            <Card large className="stack-sm">
              <UserCheck size={20} strokeWidth={2} color="#4F6D4B" />
              <h3>Teens and students</h3>
              <p className="text-muted">
                Earn pocket money safely after classes on minor-friendly gigs with
                built-in guardian consent.
              </p>
            </Card>

            <Card large className="stack-sm">
              <HeartHandshake size={20} strokeWidth={2} color="#4F6D4B" />
              <h3>Women and homemakers</h3>
              <p className="text-muted">
                Find flexible home-based or neighborhood work that respects your schedule
                and values everyday skills.
              </p>
            </Card>
          </div>
        </section>

        {/* Trust strip */}
        <section className="stack-md" aria-label="Safety and trust features">
          <div className="row-between">
            <h2>Built with safety first</h2>
            <Link to="/safety" className="text-small" style={{ fontWeight: 600 }}>
              Read safety guide →
            </Link>
          </div>
          <div className="trust-strip">
            <div className="trust-pill">
              <CheckCircle2 size={20} strokeWidth={2} color="#4F7A65" />
              <span>Verified profiles</span>
            </div>
            <div className="trust-pill">
              <Star size={20} strokeWidth={2} color="#9A6D1B" />
              <span>Ratings</span>
            </div>
            <div className="trust-pill">
              <ShieldCheck size={20} strokeWidth={2} color="#4F6D4B" />
              <span>Guardian consent</span>
            </div>
            <div className="trust-pill">
              <Flag size={20} strokeWidth={2} color="#7D2E2E" />
              <span>Report and block</span>
            </div>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
