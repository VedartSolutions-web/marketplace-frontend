import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from './AuthShell.jsx';
import { Field, Icon, Spinner } from './UI.jsx';
import { api, ApiError, formatDate } from '../api.js';
import { useAuth } from '../auth.jsx';

/**
 * Sign-up from an admin's invitation link (/register?invite=TOKEN).
 * The email is fixed to the invited address and needs no verification code,
 * because the link itself was emailed there.
 */
export default function InviteSignup({ token }) {
  const navigate = useNavigate();
  const { acceptSession, user, logout } = useAuth();
  const [invite, setInvite] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState({ name: '', password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api(`/auth/invite/${encodeURIComponent(token)}`)
      .then((data) => {
        if (cancelled) return;
        setInvite(data);
        setForm((f) => ({ ...f, name: data.name || '' }));
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof ApiError ? err.message : 'This invitation could not be opened.');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Enter your full name.';
    if (form.password.length < 8) next.password = 'Use at least 8 characters.';
    else if (!/[A-Za-z]/.test(form.password) || !/[0-9]/.test(form.password)) {
      next.password = 'Include at least one letter and one number.';
    }
    if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords do not match.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!validate()) return;
    setSubmitting(true);
    try {
      if (user) logout(); // someone else signed in on this browser
      const data = await api('/auth/register-invite', {
        method: 'POST',
        body: { token, name: form.name.trim(), password: form.password, confirmPassword: form.confirmPassword },
      });
      acceptSession(data);
      navigate('/profile', { replace: true });
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Could not create your account. Please try again.');
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <AuthShell>
        <div className="auth-card">
          <div className="gate">
            <span className="gate__icon">
              <Icon name="mail" size={48} />
            </span>
            <h2 style={{ margin: '6px 0' }}>Invitation not available</h2>
            <p className="muted">{loadError}</p>
            <div className="invite-links">
              <Link className="btn btn--primary" to="/login">Sign in</Link>
              <Link className="btn btn--ghost" to="/register">Create an account</Link>
            </div>
          </div>
        </div>
      </AuthShell>
    );
  }

  if (!invite) {
    return (
      <AuthShell>
        <div className="auth-card">
          <Spinner label="Opening your invitation…" />
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="auth-card">
        <div className="auth-card__head">
          <span className="invite-chip">
            <Icon name="mail" size={14} /> You are invited
          </span>
          <h2>Join MeChitrakar as a seller</h2>
          <p>
            {invite.business_name ? (
              <>
                Set up the seller account for <strong>{invite.business_name}</strong>.
              </>
            ) : (
              'Create your password to start selling on mechitrakar.com.'
            )}
          </p>
        </div>

        <form onSubmit={submit} noValidate>
          <Field label="Email address" htmlFor="email" hint={`This invitation is for this email. It works until ${formatDate(invite.expires_at)}.`}>
            <input id="email" type="email" className="input" value={invite.email} readOnly aria-readonly="true" />
          </Field>

          <Field label="Full name" htmlFor="name" required error={errors.name}>
            <input
              id="name"
              className="input"
              autoComplete="name"
              placeholder="Ravi Sharma"
              value={form.name}
              onChange={update('name')}
              required
            />
          </Field>

          <div className="form-grid">
            <Field label="Password" htmlFor="password" required error={errors.password} hint="At least 8 characters, with a letter and a number.">
              <input
                id="password"
                type="password"
                className="input"
                autoComplete="new-password"
                placeholder="Create a password"
                value={form.password}
                onChange={update('password')}
                required
              />
            </Field>
            <Field label="Confirm password" htmlFor="confirmPassword" required error={errors.confirmPassword}>
              <input
                id="confirmPassword"
                type="password"
                className="input"
                autoComplete="new-password"
                placeholder="Type it again"
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                required
              />
            </Field>
          </div>

          {submitError ? (
            <div className="alert alert--error" role="alert">
              <Icon name="alert" size={17} />
              <p>{submitError}</p>
            </div>
          ) : null}

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Creating your account…' : 'Accept invitation & create account'}
          </button>
        </form>

        <p className="auth-card__foot">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}