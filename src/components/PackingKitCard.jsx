import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Field, Icon, Modal, Spinner, useToast } from './UI.jsx';

const STEPS = [
  { key: 'approved', label: 'Confirmed', at: 'approved_at' },
  { key: 'packed', label: 'Packed', at: 'packed_at' },
  { key: 'shipped', label: 'Shipped', at: 'shipped_at' },
  { key: 'delivered', label: 'Delivered', at: 'delivered_at' },
];
const ORDER = { requested: -1, approved: 0, packed: 1, shipped: 2, delivered: 3 };

const address = (s) => [s.address, s.city, s.state, s.pincode].filter(Boolean).join(', ');

function KitProgress({ kit }) {
  if (kit.status === 'requested') {
    return <p className="kit-note"><Icon name="clock" size={14} /> Waiting for the MeChitrakar team to approve.</p>;
  }
  if (kit.status === 'declined') {
    return (
      <p className="kit-note kit-note--bad">
        <Icon name="alert" size={14} /> Declined{kit.decline_reason ? `: ${kit.decline_reason}` : ''}
      </p>
    );
  }
  const at = ORDER[kit.status] ?? 0;
  return (
    <ol className="kit-steps">
      {STEPS.map((s, i) => (
        <li key={s.key} className={i <= at ? 'is-done' : ''}>
          <span className="kit-steps__dot">{i <= at ? <Icon name="check" size={10} /> : null}</span>
          <span className="kit-steps__label">{s.label}</span>
          {kit[s.at] ? <span className="kit-steps__date">{formatDate(kit[s.at])}</span> : null}
        </li>
      ))}
    </ol>
  );
}

/**
 * Seller: free starter packing kit and refills.
 * compact = dashboard side card; otherwise the full card on the Profile page.
 */
export default function PackingKitCard({ compact = false }) {
  const { profile, profileComplete, updateProfileState } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [refilling, setRefilling] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api('/seller/packing-kit')
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setData({ kits: [], kit_items: [], error: true }));
    return () => {
      cancelled = true;
    };
  }, []);

  const claim = async () => {
    setBusy(true);
    try {
      const d = await api('/seller/packing-kit', { method: 'POST' });
      setData(d);
      if (d.profile) updateProfileState(d.profile);
      setConfirming(false);
      toast.success(d.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const requestRefill = async () => {
    setBusy(true);
    try {
      const d = await api('/seller/packing-kit/refill', { method: 'POST', body: { note } });
      setData(d);
      setRefilling(false);
      setNote('');
      toast.success(d.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return compact ? null : (
      <div className="card"><Spinner label="Loading packing kit…" /></div>
    );
  }
  if (data.error && compact) return null;

  const latest = data.kits[0] || null;
  const shipTo = {
    address: profile?.pickup_address,
    city: profile?.pickup_city,
    state: profile?.pickup_state,
    pincode: profile?.pickup_pincode,
  };
  // On the dashboard, hide the card once the kit has arrived and nothing is open.
  if (compact && !data.can_claim && (!latest || ['delivered', 'declined'].includes(latest.status))) return null;

  return (
    <div className="card packing-kit">
      {!compact ? (
        <div className="card__head">
          <div>
            <h3>Packing kit</h3>
            <p>Free branded packing material to get you started.</p>
          </div>
          <Icon name="package" size={16} />
        </div>
      ) : null}
      <div className="card__body">
        {data.can_claim ? (
          <>
            <div className="kit__banner">
              <span className="kit__icon"><Icon name="package" size={22} /></span>
              <div>
                <strong>Claim your free packing kit</strong>
                <p>{data.kit_items.join(', ')}.</p>
              </div>
            </div>
            <button type="button" className="btn btn--primary btn--block btn--sm" style={{ marginTop: 12 }} onClick={() => setConfirming(true)}>
              Claim free kit
            </button>
          </>
        ) : !profileComplete && !latest ? (
          <p className="tiny muted">Complete your seller profile to claim a free packing kit.</p>
        ) : latest ? (
          <div className="kit-status">
            <div className="kit-status__head">
              <strong>{latest.kind === 'refill' ? 'Packing material refill' : 'Free starter kit'}</strong>
              <span className="tiny muted">Requested {formatDate(latest.requested_at)}</span>
            </div>
            <KitProgress kit={latest} />
            {latest.status === 'shipped' && latest.tracking_number ? (
              <p className="kit-track">
                {latest.courier} · {latest.tracking_number}
                {latest.tracking_url ? (
                  <>
                    {' '}
                    <a href={latest.tracking_url} target="_blank" rel="noreferrer">
                      Track <Icon name="external" size={12} />
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
            {!compact ? (
              <dl className="kit-details">
                <div>
                  <dt>Contents</dt>
                  <dd>{latest.items.length ? latest.items.join(', ') : latest.note || '—'}</dd>
                </div>
                <div>
                  <dt>Ship to</dt>
                  <dd>{address(latest.ship_to) || '—'}</dd>
                </div>
              </dl>
            ) : null}
          </div>
        ) : null}

        {data.can_request_refill && !compact ? (
          <button type="button" className="btn btn--secondary btn--sm" style={{ marginTop: 12 }} onClick={() => setRefilling(true)}>
            <Icon name="plus" size={14} /> Request more packing material
          </button>
        ) : null}
        {compact && !data.can_claim ? (
          <Link className="btn btn--outline btn--block btn--sm" to="/settings" style={{ marginTop: 12 }}>
            Packing kit details
          </Link>
        ) : null}
        {!compact && data.kits.length > 1 ? (
          <details className="kit-history">
            <summary>Earlier requests ({data.kits.length - 1})</summary>
            <ul>
              {data.kits.slice(1).map((k) => (
                <li key={k.id}>
                  {k.kind === 'refill' ? 'Refill' : 'Starter kit'} · {formatDate(k.requested_at)} · {k.status_label}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Claim your free packing kit"
        subtitle="One free kit per seller. We send it to your business address."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={claim} disabled={busy}>
              {busy ? 'Claiming…' : 'Confirm & claim'}
            </button>
          </>
        }
      >
        <dl className="kit-details">
          <div>
            <dt>In the kit</dt>
            <dd>
              <ul className="kit-items">
                {data.kit_items.map((i) => <li key={i}>{i}</li>)}
              </ul>
            </dd>
          </div>
          <div>
            <dt>Ship to</dt>
            <dd>
              {address(shipTo) || 'No business address yet'}
              <div className="tiny muted">
                Wrong address? Change your business address in <Link to="/profile">your profile</Link> first.
              </div>
            </dd>
          </div>
        </dl>
      </Modal>

      <Modal
        open={refilling}
        onClose={() => setRefilling(false)}
        title="Request more packing material"
        subtitle="Free on request. The MeChitrakar team reviews each request."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setRefilling(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={requestRefill} disabled={busy || note.trim().length < 3}>
              {busy ? 'Sending…' : 'Send request'}
            </button>
          </>
        }
      >
        <Field label="What do you need?" htmlFor="refill_note" hint={`Sent to ${address(shipTo) || 'your business address'}.`}>
          <textarea
            id="refill_note"
            className="input"
            rows={3}
            maxLength={500}
            value={note}
            placeholder="e.g. 50 medium mailers and 2 rolls of tape"
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </Modal>
    </div>
  );
}