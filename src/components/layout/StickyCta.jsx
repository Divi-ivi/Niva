export function StickyCta({ children, withBottomNav = false }) {
  return (
    <div className={`sticky-cta ${withBottomNav ? 'sticky-cta--above-nav' : ''}`}>
      <div className="sticky-cta__inner">{children}</div>
    </div>
  );
}
