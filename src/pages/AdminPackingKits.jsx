import { useEffect, useMemo, useState } from 'react';
import { api, formatDate } from '../api.js';
import { Badge, EmptyState, Field, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

const TABS = [
  { key: 'to_ship', label: 'To ship', match: (k) => k.status === 'approved' || k.status === 'packed' },
  { key: 'requested', label: 'Refill requests', match: (k) => k.status === 'requested' },
  { key: 'shipped', label: 'On the way', match: (k) => k.status === 'shipped' },
  { key: 'done', label: 'Done', match: (k) => k.status === 'delivered' || k.status === 'declined' },
];

const BADGE = {
  requested: ['pending', 'Refill request'],
  approved: ['pending', 'To pack'],
  packed: ['processing', 'Packed'],
  shipped: ['shipped', 'Shipped'],
  delivered: ['complete', 'Delivered'],
  declined: ['rejected', 'Declined'],
};

const DECLINE_REASONS = [
  'Out of stock this month, please request again later',
  'Pickup address is incomplete, please update your profile and request again',
  'A kit was sent recently',
];

const fullAddress = (s) => [s.name, s.address, s.city, s.state, s.pincode, s.phone ? `Ph: ${s.phone}` : ''].filter(Boolean).join(', ');

function KitContents() {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api('/admin/packing-kits/contents')
      .then((d) => {
        setItems(d.items);
        setText(d.items.join('\n'));
      })
      .catch((err) => toast.error(err.message));
  }, [toast]);

  const save = async () => {
    setSaving(true);
    try {
      const d = await api('/admin/packing-kits/contents', { method: 'PUT', body: { items: text } });
      setItems(d.items);
      setText(d.items.join('\n'));
      toast.success('Kit contents saved. New claims get this list.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card kit-contents">
      <div className="card__head">
        <div>
          <h3>Free starter kit contents</h3>
          <p>Shown to sellers when they claim. One item per line.</p>
        </div>
      </div>
      <div className="card__body">
        {items === null ? (
          <Spinner label="Loading…" />
        ) : (
          <>
            <textarea
              className="input"
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Kit contents, one item per line"
              placeholder={'e.g. Branded packing tape (1 roll)\n25 shipping mailers\n25 thank-you cards'}
            />
            <div className="row-between" style={{ marginTop: 10 }}>
              <span className="tiny muted">Kits already claimed keep the list they were promised.</span>
              <button type="button" className="btn btn--secondary btn--sm" onClick={save} disabled={saving || text === items.join('\n')}>
                {saving ? 'Saving…' : 'Save contents'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function AdminPackingKits() {
  const toast = useToast();
  const [kits, setKits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('to_ship');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(null);
  const [shipping, setShipping] = useState(null);
  const [shipForm, setShipForm] = useState({ courier: '', tracking_number: '', tracking_url: '' });
  const [approving, setApproving] = useState(null);
  const [approveItems, setApproveItems] = useState('');
  const [declining, setDeclining] = useState(null);
  const [reason, setReason] = useState(DECLINE_REASONS[0]);
  const [otherReason, setOtherReason] = useState('');

  useEffect(() => {
    api('/admin/packing-kits')
      .then((d) => {
        setKits(d.kits);
        if (!d.kits.some(TABS[0].match) && d.kits.some(TABS[1].match)) setTab('requested');
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [toast]);

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.key, kits.filter(t.match).length])), [kits]);
  const rows = useMemo(() => {
    const t = TABS.find((x) => x.key === tab);
    const term = search.trim().toLowerCase();
    return kits.filter(t.match).filter((k) =>
      !term ||
      [k.seller?.business_name, k.seller?.name, k.seller?.email, k.ship_to.city, k.ship_to.pincode, k.tracking_number]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(term)),
    );
  }, [kits, tab, search]);

  const act = async (kit, action, body) => {
    setBusy(`${kit.id}:${action}`);
    try {
      const d = await api(`/admin/packing-kits/${kit.id}/${action}`, { method: 'POST', body });
      setKits((list) => list.map((k) => (k.id === kit.id ? d.kit : k)));
      const who = kit.seller?.business_name || kit.seller?.name;
      const msg = {
        approve: `Refill approved for ${who}. They were emailed.`,
        pack: `Marked as packed for ${who}.`,
        ship: `Marked as shipped. ${who} was emailed the tracking details.`,
        deliver: `Marked as delivered for ${who}.`,
        decline: `Declined. ${who} was emailed the reason.`,
      }[action];
      toast.success(msg);
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const copyAddress = async (kit) => {
    try {
      await navigator.clipboard.writeText(fullAddress(kit.ship_to));
      toast.success('Address copied.');
    } catch {
      toast.error('Could not copy the address.');
    }
  };

  const openShip = (kit) => {
    setShipForm({ courier: '', tracking_number: '', tracking_url: '' });
    setShipping(kit);
  };
  const openApprove = (kit) => {
    setApproveItems(kit.note || '');
    setApproving(kit);
  };
  const openDecline = (kit) => {
    setReason(DECLINE_REASONS[0]);
    setOtherReason('');
    setDeclining(kit);
  };

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Packing kits</h2>
          <p>Free starter kits for new sellers and refill requests. Sellers are emailed at each step.</p>
        </div>
      </div>

      <KitContents />

      <div className="tabs" role="tablist" aria-label="Packing kit status" style={{ marginTop: 18 }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`tabs__tab ${tab === t.key ? 'tabs__tab--active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label} <span className="tabs__count">({counts[t.key] || 0})</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            className="input"
            placeholder="Search by seller, city, pincode or tracking number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search packing kits"
          />
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Spinner label="Loading packing kits…" />
        ) : rows.length === 0 ? (
          <EmptyState icon="package" title="Nothing here" text={search ? 'Try another search.' : 'No packing kits in this list.'} />
        ) : (
          <div className="table-wrap">
            <table className="table kits-table">
              <thead>
                <tr>
                  <th>Seller</th>
                  <th>Kit</th>
                  <th>Ship to</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {rows.map((k) => {
                  const [badge, label] = BADGE[k.status] || ['pending', k.status];
                  const isBusy = Boolean(busy && busy.startsWith(`${k.id}:`));
                  return (
                    <tr key={k.id}>
                      <td data-label="Seller">
                        <strong>{k.seller?.business_name || k.seller?.name}</strong>
                        <div className="tiny muted">{k.seller?.email}</div>
                      </td>
                      <td data-label="Kit">
                        <strong>{k.kind === 'refill' ? 'Refill' : 'Starter kit (free)'}</strong>
                        <div className="tiny muted kit-cell">
                          {k.kind === 'refill' && k.note ? <>Asked for: “{k.note}”<br /></> : null}
                          {k.items.length ? k.items.join(', ') : null}
                        </div>
                      </td>
                      <td data-label="Ship to">
                        <div className="kit-cell">{fullAddress(k.ship_to)}</div>
                        <button type="button" className="link-btn tiny" onClick={() => copyAddress(k)}>Copy address</button>
                      </td>
                      <td data-label="Status">
                        <Badge status={badge}>{label}</Badge>
                        <div className="tiny muted">
                          {k.status === 'shipped' || k.status === 'delivered' ? (
                            <>
                              {k.courier} · {k.tracking_number}
                              {k.tracking_url ? <> · <a href={k.tracking_url} target="_blank" rel="noreferrer">track</a></> : null}
                            </>
                          ) : k.status === 'declined' ? (
                            k.decline_reason
                          ) : (
                            `Requested ${formatDate(k.requested_at)}`
                          )}
                        </div>
                      </td>
                      <td data-label="">
                        <div className="row-actions">
                          {k.status === 'requested' ? (
                            <>
                              <button type="button" className="btn btn--primary btn--sm" disabled={isBusy} onClick={() => openApprove(k)}>Approve</button>
                              <button type="button" className="btn btn--ghost btn--sm" disabled={isBusy} onClick={() => openDecline(k)}>Decline</button>
                            </>
                          ) : null}
                          {k.status === 'approved' ? (
                            <button type="button" className="btn btn--secondary btn--sm" disabled={isBusy} onClick={() => act(k, 'pack')}>
                              {busy === `${k.id}:pack` ? 'Saving…' : 'Mark packed'}
                            </button>
                          ) : null}
                          {k.status === 'approved' || k.status === 'packed' ? (
                            <button type="button" className="btn btn--primary btn--sm" disabled={isBusy} onClick={() => openShip(k)}>
                              <Icon name="truck" size={14} /> Ship
                            </button>
                          ) : null}
                          {k.status === 'shipped' ? (
                            <button type="button" className="btn btn--secondary btn--sm" disabled={isBusy} onClick={() => act(k, 'deliver')}>
                              {busy === `${k.id}:deliver` ? 'Saving…' : 'Mark delivered'}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(shipping)}
        onClose={() => setShipping(null)}
        title="Ship packing kit"
        subtitle={shipping ? `To ${shipping.seller?.business_name || shipping.seller?.name}, ${shipping.ship_to.city} ${shipping.ship_to.pincode}` : ''}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setShipping(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!shipForm.courier.trim() || !shipForm.tracking_number.trim() || Boolean(busy)}
              onClick={async () => {
                if (await act(shipping, 'ship', shipForm)) setShipping(null);
              }}
            >
              {busy ? 'Saving…' : 'Mark shipped & email seller'}
            </button>
          </>
        }
      >
        <Field label="Courier" htmlFor="kit_courier" required>
          <input id="kit_courier" className="input" placeholder="e.g. Delhivery" value={shipForm.courier} onChange={(e) => setShipForm((f) => ({ ...f, courier: e.target.value }))} />
        </Field>
        <Field label="Tracking number" htmlFor="kit_tracking" required>
          <input id="kit_tracking" className="input" placeholder="e.g. 1234567890123" value={shipForm.tracking_number} onChange={(e) => setShipForm((f) => ({ ...f, tracking_number: e.target.value }))} />
        </Field>
        <Field label="Tracking link (optional)" htmlFor="kit_tracking_url" hint="Without it, the seller gets a search link for the tracking number.">
          <input id="kit_tracking_url" className="input" placeholder="https://…" value={shipForm.tracking_url} onChange={(e) => setShipForm((f) => ({ ...f, tracking_url: e.target.value }))} />
        </Field>
      </Modal>

      <Modal
        open={Boolean(approving)}
        onClose={() => setApproving(null)}
        title="Approve refill"
        subtitle={approving ? `For ${approving.seller?.business_name || approving.seller?.name}` : ''}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setApproving(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={Boolean(busy)}
              onClick={async () => {
                if (await act(approving, 'approve', { items: approveItems })) setApproving(null);
              }}
            >
              {busy ? 'Saving…' : 'Approve & email seller'}
            </button>
          </>
        }
      >
        {approving?.note ? <p className="small">They asked for: “{approving.note}”</p> : null}
        <Field label="What you will send" htmlFor="approve_items" hint="One item per line. The seller sees this.">
          <textarea id="approve_items" className="input" rows={4} value={approveItems} onChange={(e) => setApproveItems(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title="Decline request"
        subtitle={declining ? `The seller is emailed this reason.` : ''}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeclining(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn--danger"
              disabled={Boolean(busy) || (reason === 'other' && otherReason.trim().length < 5)}
              onClick={async () => {
                if (await act(declining, 'decline', { reason: reason === 'other' ? otherReason : reason })) setDeclining(null);
              }}
            >
              {busy ? 'Saving…' : 'Decline & email seller'}
            </button>
          </>
        }
      >
        <Field label="Reason" htmlFor="decline_reason">
          <select id="decline_reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
            {DECLINE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            <option value="other">Other reason…</option>
          </select>
        </Field>
        {reason === 'other' ? (
          <Field label="Your reason" htmlFor="decline_other">
            <textarea id="decline_other" className="input" rows={2} maxLength={300} value={otherReason} onChange={(e) => setOtherReason(e.target.value)} />
          </Field>
        ) : null}
      </Modal>
    </div>
  );
}