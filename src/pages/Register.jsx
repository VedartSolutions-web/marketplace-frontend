import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import InviteSignup from '../components/InviteSignup.jsx';
import AuthShell from '../components/AuthShell.jsx';
import OtpForm from '../components/OtpForm.jsx';
import { Field, Icon, Modal } from '../components/UI.jsx';
import { api, ApiError } from '../api.js';

const EMPTY = { name: '', email: '', password: '', confirmPassword: '' };

export default function Register() {
  // /register?invite=TOKEN opens the invited-vendor sign-up instead.
  const invite = new URLSearchParams(useLocation().search).get('invite');
  return invite ? <InviteSignup token={invite} /> : <SellerRegister />;
}

function SellerRegister() {
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState('details');
  const [otpContext, setOtpContext] = useState({ email: '', devCode: '', message: '' });
  const [thankYou, setThankYou] = useState(false);

  const update = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(form.email.trim())) next.email = 'Enter a valid email address.';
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
      const data = await api('/auth/register', {
        method: 'POST',
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          confirmPassword: form.confirmPassword,
        },
      });
      setOtpContext({
        email: data.email || form.email.trim(),
        devCode: data.devCode || '',
        message: data.message || '',
      });
      setStep('otp');
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'otp') {
    return (
      <AuthShell>
        <div className="auth-card">
          <OtpForm
            email={otpContext.email}
            devCode={otpContext.devCode}
            message={otpContext.message}
            onVerified={() => setThankYou(true)}
            onBack={() => setStep('details')}
          />

          <Modal
            open={thankYou}
            onClose={() => navigate('/login')}
            title="Thank you for joining MeChitrakar"
            subtitle="Your email is verified and your seller account is ready."
            size="sm"
            footer={
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => navigate('/login', { replace: true })}
              >
                Continue to sign in
                <Icon name="chevronRight" size={16} />
              </button>
            }
          >
            <div className="gate">
              <span className="gate__icon" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
                <Icon name="checkCircle" size={60} />
              </span>
              <p className="muted">
                Sign in with your email and password, then complete your seller profile to unlock products,
                orders and payouts.
              </p>
            </div>
          </Modal>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="auth-card">
        <div className="auth-card__head">
          <h2>Create your seller account</h2>
          <p>Start selling on MeChitrakar in three steps.</p>
        </div>

        <form onSubmit={submit} noValidate>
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

          <Field
            label="Email address"
            htmlFor="email"
            required
            error={errors.email}
            hint="We will send a 6 digit verification code to this address."
          >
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

          <div className="form-grid">
            <Field
              label="Password"
              htmlFor="password"
              required
              error={errors.password}
              hint="Minimum 8 characters with a letter and number."
            >
              <input
                id="password"
                type="password"
                className="input"
                autoComplete="new-password"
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
                value={form.confirmPassword}
                onChange={update('confirmPassword')}
                required
              />
            </Field>
          </div>

          {submitError ? (
            <div className="alert alert--error">
              <Icon name="alert" size={17} />
              <p>{submitError}</p>
            </div>
          ) : null}

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? 'Creating account…' : 'Next — verify email'}
            {!submitting ? <Icon name="chevronRight" size={16} /> : null}
          </button>
        </form>

        <p className="auth-card__foot">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </AuthShell>
  );
}