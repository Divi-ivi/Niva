import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { MAX_SKILLS, STARTER_SKILLS } from '../../utils/constants';
import { Button } from './Button';
import { Chip } from './Chip';

export function SkillChips({
  value = [],
  onChange,
  maxSkills = MAX_SKILLS,
  hideCounter = false,
}) {
  const [customInput, setCustomInput] = useState('');

  const allSkills = [...new Set([...STARTER_SKILLS, ...value])];
  const atLimit = value.length >= maxSkills;

  function toggleSkill(skill) {
    if (value.includes(skill)) {
      onChange(value.filter((s) => s !== skill));
    } else if (!atLimit) {
      onChange([...value, skill]);
    }
  }

  function handleAddCustom() {
    if (atLimit) return;
    const clean = customInput.trim();
    if (!clean) return;
    if (!value.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onChange([...value, clean]);
    }
    setCustomInput('');
  }

  return (
    <div className="stack-sm">
      {!hideCounter && (
        <div className="row-between">
          <span className="text-small text-muted">
            {value.length}/{maxSkills} selected
          </span>
          {atLimit && (
            <span className="text-small text-muted">Up to {maxSkills} skills</span>
          )}
        </div>
      )}

      <div className="skill-chips__pills">
        {allSkills.map((skill) => {
          const active = value.includes(skill);
          const disabled = !active && atLimit;
          return (
            <Chip
              key={skill}
              softActive={active}
              disabled={disabled}
              onClick={() => toggleSkill(skill)}
              aria-pressed={active}
            >
              <span>{skill}</span>
              {active && <X size={15} strokeWidth={2} aria-hidden="true" />}
            </Chip>
          );
        })}
      </div>

      <div className="skill-chips__add-row">
        <input
          type="text"
          className="niva-input"
          placeholder={
            atLimit
              ? `Maximum ${maxSkills} skills reached`
              : 'Add another skill (e.g. Tailoring)'
          }
          value={customInput}
          maxLength={28}
          disabled={atLimit}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddCustom();
            }
          }}
        />
        <Button
          variant="soft"
          size="sm"
          disabled={atLimit || !customInput.trim()}
          onClick={handleAddCustom}
          aria-label="Add skill"
        >
          <Plus size={18} strokeWidth={2} />
          Add
        </Button>
      </div>
    </div>
  );
}
