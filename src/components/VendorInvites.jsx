import { useState } from 'react';
import { api, formatDate, formatDateTime } from '../api.js';
import { Badge, EmptyState, Field, Icon, Modal, Spinner, useToast } from './UI.jsx';

const EMPTY = { email: '', name: '', business_name: '', message: '' };

const STATUS = {
  pending: { label: 'Invited', badge: 'pending' },
  accepted: { label: 'Joined', badge: 'complete' },
  expired: { label: 'Expired', badge: 'rejected' },
  cancelled: { label: 'Cancelled', badge: 'rejected' },
};

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Shows the invite link after sending, so the admin can also share it on WhatsApp. */
function SentLink({ result, onDone }) {
  const toast = useToast();
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(
    `You're invited to sell on MeChitrakar. Create your seller account here: ${result.link}`,
  )}`;
  return (
    <div className="invite-sent">
      <div className={`alert ${result.email_sent ? 'alert--info' : 'alert--warn'}`}>
        <Icon name={result.email_sent ? 'checkCircle' : 'alert'} size={17} />
        <p>{result.message}</p>
      </div>
      <Field label="Invitation link" htmlFor="invite_link" hint="Anyone with this link can create the account for this email, so share it only with the vendor.">
        <div className="invite-sent__link">
          <input id="invite_link" className="input" value={result.link} readOnly onFocus={(e) => e.target.select()} />
          <button
            type="button"
            className="btn btn--secondary"
            onClick={async () => {
              if (await copyText(result.link)) toast.success('Link copied.');
              else toast.error('Could not copy. Select the link and copy it by hand.');
            }}
          >
            Copy
          </button>
        </div>
      </Field>
      <div className="invite-sent__actions">
        <a className="btn btn--ghost" href={whatsapp} target="_blank" rel="noreferrer">
          Share on WhatsApp
        </a>
        <button type="button" className="btn btn--primary" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

/** Admin: "Invite vendor" form. */
export function InviteVendorModal({ open, onClose, onSent }) {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const close = () => {
    setForm(EMPTY);
    setError('');
    setResult(null);
    onClose();
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const send = async (e) => {
    e?.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(form.email.trim())) {
      setError('Enter the vendor’s email address.');
      return;
    }
    setBusy(true);
    try {
      const data = await api('/admin/invites', { method: 'POST', body: { ...form, email: form.email.trim() } });
      setResult(data);
      onSent?.(data.invite);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={result ? 'Invitation sent' : 'Invite a vendor'}
      subtitle={
        result
          ? `For ${result.invite.email}. The link works for 14 days.`
          : 'They get an email with a link to create their seller account. No verification code needed.'
      }
      size="md"
      footer={
        result ? null : (
          <>
            <button type="button" className="btn btn--ghost" onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" onClick={send} disabled={busy}>
              <Icon name="mail" size={16} /> {busy ? 'Sending…' : 'Send invitation'}
            </button>
          </>
        )
      }
    >
      {result ? (
        <SentLink result={result} onDone={close} />
      ) : (
        <form onSubmit={send} noValidate>
          <Field label="Vendor email" htmlFor="invite_email" required>
            <input
              id="invite_email"
              type="email"
              className="input"
              placeholder="e.g. orders@kalakruti.in"
              value={form.email}
              onChange={set('email')}
              autoFocus
            />
          </Field>
          <div className="form-grid">
            <Field label="Contact name" htmlFor="invite_name" hint="Filled in on their sign-up page.">
              <input id="invite_name" className="input" placeholder="e.g. Ravi Patil" value={form.name} onChange={set('name')} />
            </Field>
            <Field label="Business name" htmlFor="invite_business" hint="Filled in on their seller profile.">
              <input
                id="invite_business"
                className="input"
                placeholder="e.g. Kalakruti Handicrafts"
                value={form.business_name}
                onChange={set('business_name')}
              />
            </Field>
          </div>
          <Field label="Personal note (optional)" htmlFor="invite_message" hint={`Shown in the email. ${form.message.length}/500`}>
            <textarea
              id="invite_message"
              className="input"
              rows={3}
              maxLength={500}
              placeholder="e.g. We loved your brass diyas at the Pune expo and would like them on mechitrakar.com."
              value={form.message}
              onChange={set('message')}
            />
          </Field>
          {error ? (
            <div className="alert alert--error" role="alert">
              <Icon name="alert" size={17} />
              <p>{error}</p>
            </div>
          ) : null}
        </form>
      )}
    </Modal>
  );
}

/** Admin: list of invitations with resend / cancel. */
export function InvitesList({ invites, loading, search, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const [sent, setSent] = useState(null);

  const term = search.trim().toLowerCase();
  const rows = invites.filter(
    (i) => !term || [i.email, i.name, i.business_name].filter(Boolean).some((v) => v.toLowerCase().includes(term)),
  );

  const act = async (invite, action) => {
    setBusy(`${invite.id}:${action}`);
    try {
      const data = await api(`/admin/invites/${invite.id}/${action}`, { method: 'POST' });
      onChanged(data.invite);
      if (action === 'resend') setSent(data);
      else toast.success(`Invitation for ${invite.email} cancelled. The link no longer works.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Spinner label="Loading invitations…" />;
  if (!rows.length) {
    return (
      <EmptyState
        icon="mail"
        title={term ? 'No invitations match' : 'No invitations yet'}
        text={term ? 'Try another search.' : 'Use “Invite vendor” to email a vendor a sign-up link.'}
      />
    );
  }

  return (
    <>
      <div className="table-wrap">
        <table className="table invites-table">
          <thead>
            <tr>
              <th>Vendor</th>
              <th>Status</th>
              <th>Sent</th>
              <th>Link valid until</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((i) => {
              const st = STATUS[i.status] || STATUS.pending;
              return (
                <tr key={i.id}>
                  <td data-label="Vendor">
                    <strong>{i.business_name || i.name || i.email}</strong>
                    <div className="tiny muted">
                      {[i.business_name ? i.name : '', i.email].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td data-label="Status">
                    <Badge status={st.badge}>{st.label}</Badge>
                    {i.accepted_at ? <div className="tiny muted">{formatDate(i.accepted_at)}</div> : null}
                  </td>
                  <td data-label="Sent">
                    {formatDateTime(i.last_sent_at)}
                    <div className="tiny muted">
                      {i.sent_count > 1 ? `${i.sent_count} times · ` : ''}
                      {i.invited_by ? `by ${i.invited_by}` : ''}
                    </div>
                  </td>
                  <td data-label="Valid until">{i.status === 'pending' ? formatDate(i.expires_at) : '—'}</td>
                  <td data-label="" className="table__actions">
                    {i.status !== 'accepted' ? (
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={Boolean(busy)}
                          onClick={() => act(i, 'resend')}
                          title="Send a new link (the old one stops working)"
                        >
                          <Icon name="refresh" size={14} />
                          {busy === `${i.id}:resend` ? 'Sending…' : 'Resend'}
                        </button>
                        {i.status === 'pending' ? (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            disabled={Boolean(busy)}
                            onClick={() => act(i, 'cancel')}
                          >
                            Cancel
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Modal
        open={Boolean(sent)}
        onClose={() => setSent(null)}
        title="Invitation sent again"
        subtitle={sent ? `For ${sent.invite.email}. The old link no longer works.` : ''}
        size="md"
      >
        {sent ? <SentLink result={sent} onDone={() => setSent(null)} /> : null}
      </Modal>
    </>
  );
}