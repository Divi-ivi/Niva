import { ShieldCheck } from 'lucide-react';
import { Badge } from '../ui/Badge';

export function VerifiedBadge({ showDemoHint = false }) {
  return (
    <Badge
      variant="verified"
      title="Phone verified using demo placeholder (does not imply government ID check)"
      aria-label="Phone verified (demo placeholder)"
    >
      <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
      <span>{showDemoHint ? 'Verified (demo phone)' : 'Verified'}</span>
    </Badge>
  );
}
