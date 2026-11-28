import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell.jsx';
import OtpForm from '../components/OtpForm.jsx';
import { Field, Icon, useToast } from '../components/UI.jsx';
import { useAuth } from '../auth.jsx';
import { ApiError } from '../api.js';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifyEmail, setVerifyEmail] = useState('');

  if (user) return <Navigate to="/dashboard" replace />;

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await login(form.email.trim(), form.password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setVerifyEmail(err.details?.email || form.email.trim());
      }
      setError(err instanceof ApiError ? err.message : 'Could not sign you in.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (role) => {
    setForm(
      role === 'admin'
        ? { email: 'admin@mechitrakar.com', password: 'Admin@12345' }
        : { email: 'seller@mechitrakar.com', password: 'Seller@12345' },
    );
    setError('');
  };

  if (verifyEmail) {
    return (
      <AuthShell>
        <div className="auth-card">
          <OtpForm
            email={verifyEmail}
            onVerified={() => {
              toast.success('Email verified. You can sign in now.');
              setVerifyEmail('');
              setError('');
            }}
            onBack={() => setVerifyEmail('')}
          />
          <p className="auth-card__foot">
            Already verified?{' '}
            <button type="button" className="link-btn" onClick={() => setVerifyEmail('')}>
              Back to sign in
            </button>
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="auth-card">
        <div className="auth-card__head">
          <h2>Sign in to Seller Central</h2>
          <p>Manage your products, orders and payouts.</p>
        </div>

        <form onSubmit={submit} noValidate>
          <Field label="Email address" htmlFor="email" required>
            <input
              id="email"
              type="email"
              className="input"
              autoComplete="email"
              placeholder="you@business.com"
              value={form.email}
              onChange={update('email')}
              required
            />
          </Field>

          <Field label="Password" htmlFor="password" required>
            <input
              id="password"
              type="password"
              className="input"
              autoComplete="current-password"
              placeholder="Your password"
              value={form.password}
              onChange={update('password')}
              required
            />
          </Field>

          {error ? (
            <div className="alert alert--error">
              <Icon name="alert" size={17} />
              <p>{error}</p>
            </div>
          ) : null}

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="auth-card__foot">
          New to MeChitrakar? <Link to="/register">Create a seller account</Link>
        </p>

        <div className="auth-demo">
          <strong>Demo accounts</strong>
          <div className="row-between" style={{ marginTop: 6 }}>
            <span>Seller · seller@mechitrakar.com</span>
            <button type="button" onClick={() => fillDemo('seller')}>
              Use seller
            </button>
          </div>
          <div className="row-between" style={{ marginTop: 4 }}>
            <span>Admin · admin@mechitrakar.com</span>
            <button type="button" onClick={() => fillDemo('admin')}>
              Use admin
            </button>
          </div>
          <p style={{ marginTop: 6 }}>Password: Seller@12345 / Admin@12345</p>
        </div>
      </div>
    </AuthShell>
  );
}
