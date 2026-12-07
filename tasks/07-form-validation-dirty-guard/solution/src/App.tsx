import { useRef, useState, type FormEvent } from 'react';

interface ProfileValues {
  username: string;
  email: string;
  bio: string;
}

interface FormErrors {
  username?: string;
  email?: string;
  bio?: string;
}

const INITIAL_PROFILE: ProfileValues = {
  username: 'alex_dev',
  email: 'alex@example.com',
  bio: 'Frontend engineer building reliable interfaces.',
};

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function App() {
  const [saved, setSaved] = useState<ProfileValues>(INITIAL_PROFILE);
  const [values, setValues] = useState<ProfileValues>(INITIAL_PROFILE);
  const [errors, setErrors] = useState<FormErrors>({});
  const [statusMessage, setStatusMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showGuardDialog, setShowGuardDialog] = useState(false);
  const [navigatedAway, setNavigatedAway] = useState(false);

  const usernameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const bioRef = useRef<HTMLTextAreaElement | null>(null);
  const checkSeqRef = useRef(0);

  const isDirty =
    values.username !== saved.username ||
    values.email !== saved.email ||
    values.bio !== saved.bio;

  const focusFirstError = (nextErrors: FormErrors) => {
    if (nextErrors.username) {
      usernameRef.current?.focus();
    } else if (nextErrors.email) {
      emailRef.current?.focus();
    } else if (nextErrors.bio) {
      bioRef.current?.focus();
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMessage('');

    const nextErrors: FormErrors = {};
    const u = values.username.trim();
    const em = values.email.trim();

    if (!u) {
      nextErrors.username = 'Username is required.';
    } else if (!USERNAME_RE.test(u)) {
      nextErrors.username =
        'Username must be 3-20 alphanumeric or underscore characters.';
    }

    if (!em) {
      nextErrors.email = 'Email is required.';
    } else if (!EMAIL_RE.test(em)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (values.bio.length > 120) {
      nextErrors.bio = 'Bio must be 120 characters or fewer.';
    }

    if (!nextErrors.username && u.toLowerCase() !== saved.username.toLowerCase()) {
      setSubmitting(true);
      const seq = ++checkSeqRef.current;
      try {
        const res = await fetch(
          `/api/check-username?u=${encodeURIComponent(u)}`,
        );
        if (!res.ok) throw new Error('Availability check failed');
        const data = (await res.json()) as { available: boolean };
        if (seq !== checkSeqRef.current) return;
        if (!data.available) {
          nextErrors.username = 'Username is already taken.';
        }
      } catch {
        nextErrors.username = 'Could not verify username availability.';
      } finally {
        setSubmitting(false);
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors);
      return;
    }

    const normalized: ProfileValues = { username: u, email: em, bio: values.bio };
    setValues(normalized);
    setSaved(normalized);
    setStatusMessage('Profile saved.');
  };

  const handleLeaveClick = () => {
    if (isDirty) {
      setShowGuardDialog(true);
    } else {
      setNavigatedAway(true);
    }
  };

  if (navigatedAway) {
    return (
      <main className="page">
        <h1>Dashboard</h1>
        <p role="status" className="status-banner">
          Navigated away safely.
        </p>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            setValues(saved);
            setErrors({});
            setStatusMessage('');
            setNavigatedAway(false);
          }}
        >
          Back to Profile
        </button>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="header">
        <h1>Profile Settings</h1>
        <p className="subtitle">
          Update your profile details with real-time validation and unsaved-changes protection.
        </p>
      </header>

      {statusMessage && (
        <p role="status" className="status-banner">
          {statusMessage}
        </p>
      )}

      <form className="profile-form" noValidate onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="profile-username">Username</label>
          <input
            ref={usernameRef}
            id="profile-username"
            type="text"
            value={values.username}
            aria-invalid={Boolean(errors.username)}
            aria-describedby={errors.username ? 'username-error' : undefined}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, username: e.target.value }));
              setErrors((prev) => ({ ...prev, username: undefined }));
              setStatusMessage('');
            }}
          />
          {errors.username && (
            <p id="username-error" role="alert" className="field-error">
              {errors.username}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="profile-email">Email</label>
          <input
            ref={emailRef}
            id="profile-email"
            type="email"
            value={values.email}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, email: e.target.value }));
              setErrors((prev) => ({ ...prev, email: undefined }));
              setStatusMessage('');
            }}
          />
          {errors.email && (
            <p id="email-error" role="alert" className="field-error">
              {errors.email}
            </p>
          )}
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="profile-bio">Bio</label>
            <span className="char-count">{values.bio.length}/120</span>
          </div>
          <textarea
            ref={bioRef}
            id="profile-bio"
            rows={3}
            value={values.bio}
            aria-invalid={Boolean(errors.bio)}
            aria-describedby={errors.bio ? 'bio-error' : undefined}
            onChange={(e) => {
              setValues((prev) => ({ ...prev, bio: e.target.value }));
              setErrors((prev) => ({ ...prev, bio: undefined }));
              setStatusMessage('');
            }}
          />
          {errors.bio && (
            <p id="bio-error" role="alert" className="field-error">
              {errors.bio}
            </p>
          )}
        </div>

        <div className="actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? 'Saving...' : 'Save Profile'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleLeaveClick}
          >
            Leave Page
          </button>
        </div>
      </form>

      {showGuardDialog && (
        <div className="modal-backdrop">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="unsaved-title"
            className="modal-panel"
          >
            <h2 id="unsaved-title">Unsaved Changes</h2>
            <p>
              You have unsaved edits. Are you sure you want to leave and discard them?
            </p>
            <div className="actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowGuardDialog(false)}
              >
                Stay
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setShowGuardDialog(false);
                  setNavigatedAway(true);
                }}
              >
                Discard Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
