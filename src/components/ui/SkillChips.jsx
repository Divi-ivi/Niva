import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { STARTER_SKILLS } from '../../utils/constants';
import { Button } from './Button';
import { Chip } from './Chip';

export function SkillChips({ value = [], onChange }) {
  const [customInput, setCustomInput] = useState('');

  const allSkills = [...new Set([...STARTER_SKILLS, ...value])];

  function toggleSkill(skill) {
    if (value.includes(skill)) {
      onChange(value.filter((s) => s !== skill));
    } else {
      onChange([...value, skill]);
    }
  }

  function handleAddCustom() {
    const clean = customInput.trim();
    if (!clean) return;
    if (!value.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      onChange([...value, clean]);
    }
    setCustomInput('');
  }

  return (
    <div className="stack-sm">
      <div className="skill-chips__pills">
        {allSkills.map((skill) => {
          const active = value.includes(skill);
          return (
            <Chip
              key={skill}
              softActive={active}
              onClick={() => toggleSkill(skill)}
              aria-pressed={active}
            >
              <span>{skill}</span>
              {active && <X size={16} strokeWidth={2} aria-hidden="true" />}
            </Chip>
          );
        })}
      </div>

      <div className="skill-chips__add-row">
        <input
          type="text"
          className="niva-input"
          placeholder="Add another skill (e.g. Tailoring)"
          value={customInput}
          maxLength={28}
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
          onClick={handleAddCustom}
          aria-label="Add skill"
        >
          <Plus size={20} strokeWidth={2} />
          Add
        </Button>
      </div>
    </div>
  );
}
