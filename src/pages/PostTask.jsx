import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageShell } from '../components/layout/PageShell';
import { StickyCta } from '../components/layout/StickyCta';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { createTask } from '../services/taskService';
import { CATEGORIES, CITIES, PAY_TYPES, TASK_MODES } from '../utils/constants';
import { validateTaskForm } from '../utils/validators';

export function PostTask() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [date, setDate] = useState('');
  const [mode, setMode] = useState('online');
  const [city, setCity] = useState(profile?.city || CITIES[0]);
  const [pay, setPay] = useState('');
  const [payType, setPayType] = useState('fixed');
  const [minorFriendly, setMinorFriendly] = useState(true);

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');

    const payload = {
      title,
      description,
      category,
      date,
      mode,
      city: mode === 'offline' ? city : '',
      pay,
      payType,
      minorFriendly,
    };

    const check = validateTaskForm(payload);
    setErrors(check.errors);
    if (!check.valid) return;

    setLoading(true);
    try {
      await createTask(profile, payload);
      navigate('/my-tasks');
    } catch (err) {
      setSubmitError(err.message || 'Could not post gig.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell hasStickyCta>
      <div className="page-narrow stack-md">
        <div className="stack-sm" style={{ gap: '4px' }}>
          <h1>Post a gig</h1>
          <p className="text-muted">
            Describe the task clearly so the right helper can apply.
          </p>
        </div>

        <form id="post-task-form" className="stack-md" onSubmit={handleSubmit} noValidate>
          {/* Section 1: What */}
          <Card large className="stack-md">
            <h2>What</h2>
            <Input
              id="task-title"
              label="Gig title"
              placeholder="e.g. Design 3 Canva menu cards for weekend pop-up"
              maxLength={90}
              value={title}
              error={errors.title}
              onChange={(e) => setTitle(e.target.value)}
            />

            <Input
              id="task-desc"
              as="textarea"
              label="Description"
              placeholder="Share what needs to be done, tools required, and expected timing…"
              maxLength={800}
              value={description}
              error={errors.description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <Input
              id="task-category"
              as="select"
              label="Category"
              value={category}
              error={errors.category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Input>
          </Card>

          {/* Section 2: When and where */}
          <Card large className="stack-md">
            <h2>When and where</h2>
            <Input
              id="task-date"
              type="date"
              label="Preferred gig date"
              value={date}
              error={errors.date}
              onChange={(e) => setDate(e.target.value)}
            />

            <div className="niva-field">
              <span className="niva-label">Work mode</span>
              <div className="segmented">
                {TASK_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    className={`segmented__btn ${
                      mode === m.value ? 'segmented__btn--active' : ''
                    }`}
                    onClick={() => setMode(m.value)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'offline' && (
              <Input
                id="task-city"
                as="select"
                label="City"
                value={city}
                error={errors.city}
                onChange={(e) => setCity(e.target.value)}
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Input>
            )}
          </Card>

          {/* Section 3: Pay */}
          <Card large className="stack-md">
            <h2>Pay</h2>
            <Input
              id="task-pay"
              type="number"
              min="50"
              step="50"
              label="Amount (INR ₹)"
              placeholder="e.g. 500"
              value={pay}
              error={errors.pay}
              onChange={(e) => setPay(e.target.value)}
            />

            <div className="niva-field">
              <span className="niva-label">Pay type</span>
              <div className="segmented">
                {PAY_TYPES.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    className={`segmented__btn ${
                      payType === p.value ? 'segmented__btn--active' : ''
                    }`}
                    onClick={() => setPayType(p.value)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-muted">
              Pay is displayed for clarity and marked as paid (simulated) in this MVP.
            </p>
          </Card>

          {/* Section 4: Safety */}
          <Card large className="stack-sm">
            <h2>Safety</h2>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={minorFriendly}
                onChange={(e) => setMinorFriendly(e.target.checked)}
              />
              <span>
                <strong>Minor-friendly gig</strong> — Safe and suitable for 16–17 year
                olds with guardian consent (e.g. online tasks or safe daytime public/shop
                support).
              </span>
            </label>
          </Card>

          {submitError && (
            <div className="notice notice--error" role="alert">
              {submitError}
            </div>
          )}

          <StickyCta withBottomNav>
            <Button
              type="submit"
              form="post-task-form"
              variant="primary"
              fullWidth
              loading={loading}
            >
              Post gig
            </Button>
          </StickyCta>
        </form>
      </div>
    </PageShell>
  );
}
