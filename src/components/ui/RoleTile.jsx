import { Briefcase, HandHelping } from 'lucide-react';

export function RoleTile({ selectedRole, onSelect }) {
  return (
    <div className="role-grid" role="radiogroup" aria-label="Choose your role">
      <button
        type="button"
        role="radio"
        aria-checked={selectedRole === 'poster'}
        className={`role-tile ${selectedRole === 'poster' ? 'role-tile--selected' : ''}`}
        onClick={() => onSelect('poster')}
      >
        <HandHelping size={20} strokeWidth={2} color="#4F6D4B" />
        <span className="role-tile__title">I want to hire</span>
        <span className="text-muted">Post gigs &amp; pick local or online help</span>
      </button>

      <button
        type="button"
        role="radio"
        aria-checked={selectedRole === 'worker'}
        className={`role-tile ${selectedRole === 'worker' ? 'role-tile--selected' : ''}`}
        onClick={() => onSelect('worker')}
      >
        <Briefcase size={20} strokeWidth={2} color="#4F6D4B" />
        <span className="role-tile__title">I want to work</span>
        <span className="text-muted">Browse flexible gigs &amp; apply</span>
      </button>
    </div>
  );
}
