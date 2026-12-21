import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, formatDate, formatDateTime } from '../api.js';
import { Icon, Spinner } from '../components/UI.jsx';
import logo from '../public/logo_tm.png';

/**
 * Public order tracking page for buyers: /track (optionally /track?order=1042).
 * Link it from the store (menu, footer, order emails). No login needed: the
 * buyer gives the order number and the email or phone used on the order.
 */

const STAGES = ['Order placed', 'Packed', 'Shipped', 'Out for delivery', 'Delivered'];

// Where a shipment is on the 5-stage bar. Live courier data wins over our own status.
function stageOf(shipment) {
  const live = shipment.live?.status;
  if (live === 'delivered' || shipment.status === 'delivered') return 4;
  if (live === 'out_for_delivery') return 3;
  if (live === 'in_transit' || live === 'picked_up' || shipment.status === 'shipped') return 2;
  if (live === 'booked' || shipment.status === 'packed') return 1;
  return 0;
}

function problemOf(shipment) {
  if (shipment.status === 'cancelled') return { tone: 'error', text: 'This part of your order was cancelled.' };
  if (shipment.status === 'returned' || shipment.live?.status === 'returned') {
    return { tone: 'warn', text: 'This shipment is being returned to the seller.' };
  }
  if (shipment.live?.status === 'exception') {
    return { tone: 'warn', text: shipment.live.status_text || 'The courier reported a delivery problem.' };
  }
  if (shipment.status === 'on_hold') return { tone: 'warn', text: 'This shipment is on hold. The seller will update it soon.' };
  return null;
}

function Progress({ stage, stopped }) {
  return (
    <ol className={`track-progress ${stopped ? 'track-progress--stopped' : ''}`} aria-label="Delivery progress">
      {STAGES.map((label, i) => (
        <li
          key={label}
          className={`track-progress__step ${i < stage ? 'is-done' : ''} ${i === stage ? 'is-current' : ''}`}
          aria-current={i === stage ? 'step' : undefined}
        >
          <span className="track-progress__dot">{i < stage || (i === stage && stage === 4) ? <Icon name="check" size={13} /> : null}</span>
          <span className="track-progress__label">{label}</span>
        </li>
      ))}
    </ol>
  );
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: the number is still visible */
    }
  };
  return (
    <button type="button" className="btn btn--ghost btn--sm" onClick={copy} aria-label={`Copy tracking number ${text}`}>
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

function Shipment({ shipment, index, total }) {
  const stage = stageOf(shipment);
  const problem = problemOf(shipment);
  const live = shipment.live;
  const [showAll, setShowAll] = useState(false);
  const events = live?.events || [];
  const visible = showAll ? events : events.slice(0, 4);

  return (
    <section className="card track-shipment">
      <div className="track-shipment__head">
        <div>
          <p className="track-eyebrow">{total > 1 ? `Shipment ${index + 1} of ${total}` : 'Shipment'}</p>
          <h3>{live?.status_text || shipment.status_label}</h3>
          {live?.location ? (
            <p className="muted small">
              <Icon name="pin" size={14} /> {live.location}
              {live.updated_at ? ` · ${formatDateTime(live.updated_at)}` : ''}
            </p>
          ) : null}
        </div>
        {live?.expected_delivery && stage < 4 ? (
          <div className="track-eta">
            <span>Expected by</span>
            <strong>{formatDate(live.expected_delivery)}</strong>
          </div>
        ) : null}
      </div>

      {problem ? (
        <div className={`alert alert--${problem.tone}`}>
          <Icon name="alert" size={17} />
          <p>{problem.text}</p>
        </div>
      ) : (
        <Progress stage={stage} />
      )}

      <div className="track-shipment__grid">
        <div>
          <p className="track-eyebrow">Items</p>
          <ul className="track-items">
            {shipment.items.map((item, i) => (
              <li key={i}>
                <span>{item.title}</span>
                <span className="muted">× {item.quantity}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="track-eyebrow">Courier</p>
          {shipment.awb ? (
            <>
              <p className="track-courier">{shipment.carrier || 'Courier'}</p>
              <div className="track-awb">
                <span>
                  AWB <strong>{shipment.awb}</strong>
                </span>
                <CopyButton text={shipment.awb} />
              </div>
              {shipment.tracking_url ? (
                <a className="btn btn--outline btn--sm" href={shipment.tracking_url} target="_blank" rel="noopener noreferrer">
                  Open {shipment.carrier_site_label || shipment.carrier || 'courier'} tracking <Icon name="arrowRight" size={14} />
                </a>
              ) : null}
            </>
          ) : (
            <p className="muted small">The tracking number appears here as soon as the seller ships this item.</p>
          )}
        </div>
      </div>

      {events.length ? (
        <div>
          <p className="track-eyebrow">Courier updates</p>
          <ol className="track-events">
            {visible.map((e, i) => (
              <li key={i} className={i === 0 ? 'is-latest' : ''}>
                <strong>{e.status || 'Update'}</strong>
                <span className="muted small">
                  {[e.location, e.time ? formatDateTime(e.time) : null].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ol>
          {events.length > 4 ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show fewer updates' : `Show all ${events.length} updates`}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export default function TrackOrder() {
  const [params] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(params.get('order') || '');
  const [contact, setContact] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState('');
  const resultRef = useRef(null);

  useEffect(() => {
    document.title = 'Track your order · MeChitrakar';
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!orderNumber.trim()) errs.order = 'Enter your order number.';
    const c = contact.trim();
    const isEmail = c.includes('@');
    if (!c) errs.contact = 'Enter the email or mobile number used on the order.';
    else if (isEmail && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(c)) errs.contact = 'Enter a valid email address.';
    else if (!isEmail && c.replace(/\D/g, '').length < 10) errs.contact = 'Enter a 10 digit mobile number.';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setLoading(true);
    setFailure('');
    setResult(null);
    try {
      const data = await api('/track', { method: 'POST', body: { order_number: orderNumber.trim(), contact: c } });
      setResult(data);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (err) {
      setFailure(err.message);
    } finally {
      setLoading(false);
    }
  };

  const shipments = result?.shipments || [];

  return (
    <div className="track-page">
      <header className="track-top">
        <a className="track-brand" href="https://mechitrakar.com">
          <img src={logo} alt="" width={32} height={32} />
          MeChitrakar
        </a>
      </header>

      <main className="track-main">
        <div className="track-hero">
          <span className="track-hero__icon">
            <Icon name="truck" size={22} />
          </span>
          <h1>Track your order</h1>
          <p className="muted">Enter your order number and the email or mobile number you used at checkout.</p>
        </div>

        <form className="card track-form" onSubmit={submit} noValidate>
          <div className={`field ${errors.order ? 'field--error' : ''}`}>
            <label htmlFor="order_number">Order number</label>
            <input
              id="order_number"
              className="input"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="#1042"
              autoComplete="off"
              inputMode="text"
            />
            {errors.order ? <p className="field__error">{errors.order}</p> : (
              <p className="field__hint">Shown in your order confirmation email, e.g. #1042.</p>
            )}
          </div>
          <div className={`field ${errors.contact ? 'field--error' : ''}`}>
            <label htmlFor="contact">Email or mobile number</label>
            <input
              id="contact"
              className="input"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="you@example.com or 98220 11234"
              autoComplete="email"
            />
            {errors.contact ? <p className="field__error">{errors.contact}</p> : null}
          </div>
          <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
            {loading ? 'Finding your order…' : 'Track order'}
          </button>
          {failure ? (
            <div className="alert alert--error" role="alert">
              <Icon name="alert" size={17} />
              <p>{failure}</p>
            </div>
          ) : null}
        </form>

        {loading ? <Spinner label="Checking with the courier…" /> : null}

        {result ? (
          <div className="track-result" ref={resultRef}>
            <section className="card track-summary">
              <div>
                <p className="track-eyebrow">Order</p>
                <h2>{result.order.number}</h2>
                <p className="muted small">
                  Placed {formatDate(result.order.placed_at)} · {result.order.item_count} item
                  {result.order.item_count === 1 ? '' : 's'}
                </p>
              </div>
              <span className={`badge badge--${result.order.status}`}>{result.order.status_label}</span>
            </section>

            {shipments.length > 1 ? (
              <p className="muted small track-note">
                Your order ships in {shipments.length} parts, from different sellers. Each part has its own tracking.
              </p>
            ) : null}

            {shipments.map((s, i) => (
              <Shipment key={`${s.awb || 'pending'}-${i}`} shipment={s} index={i} total={shipments.length} />
            ))}

            <p className="muted small track-note">
              Questions about your order? Reply to your order confirmation email and our team will help.
            </p>
          </div>
        ) : null}
      </main>
    </div>
  );
}
