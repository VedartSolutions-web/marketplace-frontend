import { useEffect, useState } from 'react';
import { api, ApiError } from '../api.js';
import { Field, Icon, useToast } from './UI.jsx';

export default function OtpForm({ email, devCode, message, onVerified, onBack }) {
  const toast = useToast();
  const [code, setCode] = useState(devCode || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(30);
  const [dev, setDev] = useState(devCode || '');
  const [note, setNote] = useState(message || '');
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const submit = async (e) => {
    e.preventDefault();
    if (code.replace(/\s/g, '').length !== 6) {
      setError('Enter the 6 digit code from your email.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api('/auth/verify-otp', { method: 'POST', body: { email, code } });
      setVerified(true);
      onVerified?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not verify this code.');
    } finally {
      setSubmitting(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError('');
    try {
      const data = await api('/auth/resend-otp', { method: 'POST', body: { email } });
      setCooldown(30);
      setNote(data.message || 'A new code has been sent.');
      if (data.devCode) setDev(data.devCode);
      toast.success(data.message || 'We sent you a new code.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not resend the code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      {onBack ? (
        <button type="button" className="auth-back" onClick={onBack}>
          <Icon name="chevronRight" size={14} style={{ transform: 'rotate(180deg)' }} /> Edit details
        </button>
      ) : null}

      <div className="auth-card__head">
        <h2>Verify your email</h2>
        <p>
          Enter the 6 digit code we sent to <strong>{email}</strong>. The code expires in 10 minutes.
        </p>
      </div>

      <Field label="Verification code" htmlFor="otp" required error={error}>
        <input
          id="otp"
          className="input otp-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="••••••"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6));
            setError('');
          }}
          autoFocus
        />
      </Field>

      {note ? <p className="form-note">{note}</p> : null}

      {dev ? (
        <div className="dev-code">
          <Icon name="info" size={16} />
          <span>
            Development mode — no email provider configured. Your code is <strong>{dev}</strong>
          </span>
        </div>
      ) : null}

      <button type="submit" className="btn btn--primary btn--block" disabled={submitting || verified}>
        {verified ? (
          <>
            <Icon name="checkCircle" size={16} /> Verified
          </>
        ) : submitting ? (
          'Verifying…'
        ) : (
          'Verify email'
        )}
      </button>

      <div className="resend-row">
        <span>Didn&apos;t get the email?</span>
        <button type="button" className="link-btn" onClick={resend} disabled={resending || cooldown > 0}>
          {resending ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
        </button>
      </div>
    </form>
  );
}
