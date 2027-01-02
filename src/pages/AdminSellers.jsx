import { useEffect, useMemo, useState } from 'react';
import { api, formatDate, inr, openDocument } from '../api.js';
import { useAuth } from '../auth.jsx';
import { EmptyState, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';
import { InviteVendorModal, InvitesList } from '../components/VendorInvites.jsx';

const AVATAR_COLORS = ['#3f5f73', '#0f5a4f', '#2e8de8', '#8a4fd1', '#d9622b', '#b8346a', '#2f7d32', '#7a5b14'];
const avatarColor = (name = '') =>
  AVATAR_COLORS[[...String(name)].reduce((sum, c) => sum + c.charCodeAt(0), 0) % AVATAR_COLORS.length];

function CollectionStatus({ c }) {
  if (c?.id && c.error) {
    return <div className="seller-collection seller-collection--error" title={c.error}>Collection: needs attention</div>;
  }
  if (c?.id) {
    return (
      <div className="seller-collection muted">
        <Icon name="globe" size={12} />
        {c.url ? <a href={c.url} target="_blank" rel="noreferrer">/collections/{c.handle}</a> : c.handle}
      </div>
    );
  }
  if (c?.error) {
    return <div className="seller-collection seller-collection--error" title={c.error}>Collection not made: {c.error}</div>;
  }
  return <div className="seller-collection muted">No collection yet</div>;
}

export default function AdminSellers() {
  const toast = useToast();
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('approved');
  const [viewing, setViewing] = useState(null);
  const [opening, setOpening] = useState(null);
  const { loginAsSeller } = useAuth();
  const [search, setSearch] = useState('');
  const [removing, setRemoving] = useState(null); // seller row being removed
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const [invites, setInvites] = useState([]);
  const [invitesLoading, setInvitesLoading] = useState(true);
  const [inviting, setInviting] = useState(false);

  const load = () =>
    api('/admin/sellers')
      .then((data) => setSellers(data.sellers))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));

  const loadInvites = () =>
    api('/admin/invites')
      .then((data) => setInvites(data.invites))
      .catch((err) => toast.error(err.message))
      .finally(() => setInvitesLoading(false));

  const upsertInvite = (invite) => {
    setInvites((list) => {
      // A new invite for the same email replaces the open one.
      const rest = list
        .filter((x) => x.id !== invite.id)
        .map((x) => (x.email === invite.email && x.status === 'pending' ? { ...x, status: 'cancelled' } : x));
      return [invite, ...rest].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    });
  };

  useEffect(() => {
    load();
    loadInvites();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openRemove = (seller) => {
    setRemoving(seller);
    setConfirmText('');
  };

  const removeSeller = async () => {
    setBusy(true);
    try {
      const data = await api(`/admin/sellers/${removing.id}`, { method: 'DELETE' });
      toast.success(
        data.result === 'deleted'
          ? `${removing.name}'s account was deleted.`
          : `${removing.name}'s account was closed. Their order history and payouts are kept.`,
      );
      setRemoving(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const restoreSeller = async (seller) => {
    if (!window.confirm(`Re-open ${seller.name}'s account? They can sign in again; their products stay archived until they relist them.`)) return;
    try {
      await api(`/admin/sellers/${seller.id}/restore`, { method: 'POST' });
      toast.success(`${seller.name} can sign in again.`);
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const [syncing, setSyncing] = useState(null); // seller id, or 'all'

  const syncCollection = async (seller) => {
    setSyncing(seller.id);
    try {
      const data = await api(`/admin/sellers/${seller.id}/shopify-collection`, { method: 'POST' });
      toast.success(
        data.created
          ? `Collection “${data.collection.title}” created on mechitrakar.com.`
          : `Collection “${data.collection.title}” updated.`,
      );
      setSellers((list) => list.map((x) => (x.id === seller.id ? { ...x, shopify_collection: data.shopify_collection } : x)));
    } catch (err) {
      toast.error(err.message);
      await load();
    } finally {
      setSyncing(null);
    }
  };

  const syncMissing = async () => {
    setSyncing('all');
    try {
      const data = await api('/admin/sellers/shopify-collections', { method: 'POST', body: { only_missing: true } });
      if (data.failed) toast.error(`${data.done} collections made, ${data.failed} failed. See the seller rows for the reason.`);
      else toast.success(data.done ? `${data.done} seller collections made.` : 'Every approved seller already has a collection.');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSyncing(null);
    }
  };

  const missingCollections = sellers.filter((s) => s.profile_status === 'complete' && !s.shopify_collection?.id).length;

  const counts = useMemo(
    () => ({
      approved: sellers.filter((s) => s.profile_status === 'complete').length,
      pending: sellers.filter((s) => s.profile_status !== 'complete' && s.profile_status !== 'removed').length,
      removed: sellers.filter((s) => s.profile_status === 'removed').length,
      invites: invites.filter((i) => i.status === 'pending').length,
    }),
    [sellers, invites],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sellers.filter((s) => {
      const tab = s.profile_status === 'complete' ? 'approved' : s.profile_status === 'removed' ? 'removed' : 'pending';
      if (tab !== filter) return false;
      if (!term) return true;
      return [s.name, s.email, s.business_name, s.gstin, s.seller_phone, s.business_city]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(term));
    });
  }, [sellers, filter, search]);

  const loginAs = async (seller) => {
    setOpening(seller.id);
    try {
      await loginAsSeller(seller.id);
    } catch (err) {
      toast.error(err.message);
      setOpening(null);
    }
  };

  const TABS = [
    { key: 'approved', label: 'Approved' },
    { key: 'pending', label: 'Pending' },
    ...(counts.removed ? [{ key: 'removed', label: 'Removed' }] : []),
    { key: 'invites', label: 'Invites' },
  ];

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Manage sellers</h2>
          <p>
            {counts.approved + counts.pending} sellers · {counts.approved} approved · {counts.pending} still onboarding
          </p>
        </div>
        <div className="page__actions">
          {missingCollections ? (
            <button type="button" className="btn btn--secondary" disabled={syncing === 'all'} onClick={syncMissing}>
              <Icon name="refresh" size={16} />
              {syncing === 'all' ? 'Creating collections…' : `Create ${missingCollections} missing collection${missingCollections === 1 ? '' : 's'}`}
            </button>
          ) : null}
          <button type="button" className="btn btn--primary" onClick={() => setInviting(true)}>
            <Icon name="plus" size={16} /> Invite vendor
          </button>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Seller status">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={filter === t.key}
            className={`tabs__tab ${filter === t.key ? 'tabs__tab--active' : ''}`}
            onClick={() => setFilter(t.key)}
          >
            {t.label} <span className="tabs__count">({counts[t.key]})</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            className="input"
            placeholder={filter === 'invites' ? 'Search invitations by email, name or business' : 'Search by seller, business, phone or GSTIN'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search sellers"
          />
        </div>
      </div>

      <div className="card">
        {filter === 'invites' ? (
          <InvitesList invites={invites} loading={invitesLoading} search={search} onChanged={upsertInvite} />
        ) : loading ? (
          <Spinner label="Loading sellers…" />
        ) : filtered.length === 0 ? (
          <EmptyState icon="store" title="No sellers here" text="Try another tab or search." />
        ) : (
          <div className="table-wrap">
            <table className="table sellers-table">
              <thead>
                <tr>
                  <th>Seller</th>
                  <th>Type</th>
                  <th>Contact</th>
                  <th>Last active</th>
                  <th className="table__num">Products</th>
                  <th className="table__num">Sales<div className="th-sub">30 days · all time</div></th>
                  <th className="table__num">Seller earning<div className="th-sub">30 days · all time</div></th>
                  <th className="table__num">Pending to pay</th>
                  <th className="table__center">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const removed = s.profile_status === 'removed';
                  return (
                    <tr key={s.id} className={removed ? 'row--muted' : undefined}>
                      <td>
                        <div className="seller-cell">
                          <span className="seller-avatar" style={{ background: avatarColor(s.name) }} aria-hidden="true">
                            {(s.business_name || s.name || '?').trim()[0].toUpperCase()}
                          </span>
                          <div>
                            <strong>{s.business_name || s.name}</strong>
                            {s.business_name ? <div className="tiny muted">{s.name}</div> : null}
                            <div className="tiny muted">Joined {formatDate(s.created_at)}</div>
                            {s.profile_status === 'complete' ? <CollectionStatus c={s.shopify_collection} /> : null}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`type-pill ${s.shipping_mode === 'mechitrakar' ? 'type-pill--mc' : ''}`}>
                          {s.shipping_mode === 'mechitrakar' ? 'MeChitrakar ships' : 'Self-ship'}
                        </span>
                        <div className="tiny muted" style={{ marginTop: 4 }}>
                          {!s.gstin ? 'No GSTIN' : s.gst_verification?.active ? 'GST verified ✓' : s.gst_verification ? `GST ${String(s.gst_verification.status || 'not active').toLowerCase()}` : 'GST not verified'}
                        </div>
                      </td>
                      <td>
                        <a className="link-btn" href={`mailto:${s.email}`}>{s.email}</a>
                        {s.seller_phone ? <div className="tiny muted">{s.seller_phone}</div> : null}
                        <div className="tiny muted">{[s.business_city, s.business_state].filter(Boolean).join(', ') || '—'}</div>
                      </td>
                      <td className="small nowrap">
                        {s.last_active_at ? (
                          <>
                            {formatDate(s.last_active_at)}
                            <div className="tiny muted">
                              {new Date(s.last_active_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                            </div>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="table__num">{s.products}</td>
                      <td className="table__num">
                        {inr(s.sales_30d)}
                        <div className="tiny accent-text">{inr(s.sales_all)} all time</div>
                      </td>
                      <td className="table__num">
                        {inr(s.earnings_30d)}
                        <div className="tiny accent-text">{inr(s.net_earnings)} all time</div>
                      </td>
                      <td className="table__num">{inr(s.pending_payout)}</td>
                      <td>
                        <div className="seller-actions">
                          <span className={`status-pill status-pill--${removed ? 'removed' : s.profile_status === 'complete' ? 'active' : 'pending'}`}>
                            {removed ? 'Removed' : s.profile_status === 'complete' ? 'Active' : 'Onboarding'}
                          </span>
                          <div className="seller-actions__icons">
                            {!removed ? (
                              <button
                                type="button"
                                className="icon-btn icon-btn--accent"
                                title="Log in as this seller"
                                aria-label={`Log in as ${s.name}`}
                                disabled={opening === s.id}
                                onClick={() => loginAs(s)}
                              >
                                <Icon name="login" size={17} />
                              </button>
                            ) : null}
                            {s.profile_status === 'complete' ? (
                              <button
                                type="button"
                                className="icon-btn icon-btn--accent"
                                title={s.shopify_collection?.id ? 'Refresh Shopify collection (logo, banner, description)' : 'Create Shopify collection'}
                                aria-label={`${s.shopify_collection?.id ? 'Refresh' : 'Create'} collection for ${s.name}`}
                                disabled={syncing === s.id || syncing === 'all'}
                                onClick={() => syncCollection(s)}
                              >
                                <Icon name="refresh" size={17} />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="icon-btn icon-btn--accent"
                              title="View details and documents"
                              aria-label={`View ${s.name}`}
                              onClick={() => setViewing(s)}
                            >
                              <Icon name="eye" size={17} />
                            </button>
                            {removed ? (
                              <button type="button" className="btn btn--ghost btn--sm" onClick={() => restoreSeller(s)}>
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="icon-btn icon-btn--danger"
                                title="Remove seller"
                                aria-label={`Remove ${s.name}`}
                                onClick={() => openRemove(s)}
                              >
                                <Icon name="trash" size={17} />
                              </button>
                            )}
                          </div>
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

      <InviteVendorModal open={inviting} onClose={() => setInviting(false)} onSent={upsertInvite} />

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.business_name || viewing.name : ''}
        subtitle={viewing ? `${viewing.name} · ${viewing.email}` : ''}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setViewing(null)}>
              Close
            </button>
            {viewing && viewing.profile_status !== 'removed' ? (
              <button type="button" className="btn btn--primary" onClick={() => loginAs(viewing)}>
                <Icon name="login" size={16} /> Log in as seller
              </button>
            ) : null}
          </>
        }
      >
        {viewing ? (
          <div className="detail-grid">
            <div><div className="tiny muted">Business type</div>{viewing.business_type || '—'}</div>
            <div><div className="tiny muted">Phone</div>{viewing.seller_phone || '—'}</div>
            <div><div className="tiny muted">PAN</div><span className="mono">{viewing.pan || 'Pending'}</span></div>
            <div><div className="tiny muted">GSTIN</div><span className="mono">{viewing.gstin || 'Not given'}</span></div>
            {viewing.gstin ? (
              <div>
                <div className="tiny muted">GST portal check</div>
                {viewing.gst_verification ? (
                  <>
                    <span style={{ color: viewing.gst_verification.active ? 'var(--ok)' : 'var(--danger, #c0392b)', fontWeight: 600 }}>
                      {viewing.gst_verification.status || 'Checked'}
                    </span>
                    <div className="tiny muted">{viewing.gst_verification.legal_name}{viewing.gst_verification.trade_name ? ` · ${viewing.gst_verification.trade_name}` : ''}</div>
                  </>
                ) : (
                  <span className="muted">Not verified</span>
                )}
              </div>
            ) : null}
            <div>
              <div className="tiny muted">PAN card</div>
              {viewing.has_pan_document ? (
                <button type="button" className="link-btn" onClick={() => openDocument(`/admin/sellers/${viewing.id}/documents/pan`).catch((e) => toast.error(e.message))}>
                  Open PAN card
                </button>
              ) : (
                <span className="muted">Missing</span>
              )}
            </div>
            <div>
              <div className="tiny muted">GST certificate</div>
              {!viewing.gstin ? (
                <span className="muted">Not needed</span>
              ) : viewing.has_gst_document ? (
                <button type="button" className="link-btn" onClick={() => openDocument(`/admin/sellers/${viewing.id}/documents/gst`).catch((e) => toast.error(e.message))}>
                  Open certificate
                </button>
              ) : (
                <span className="muted">Missing</span>
              )}
            </div>
            <div><div className="tiny muted">Location</div>{[viewing.business_city, viewing.business_state].filter(Boolean).join(', ') || '—'}</div>
            <div><div className="tiny muted">Shipping</div>{viewing.shipping_mode === 'mechitrakar' ? 'MeChitrakar ships' : 'Seller ships'}{viewing.packing_kit_requested ? ' · kit requested' : ''}</div>
            <div><div className="tiny muted">Orders</div>{viewing.orders}</div>
            <div><div className="tiny muted">Profile completed</div>{viewing.completed_at ? formatDate(viewing.completed_at) : 'Not yet'}</div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(removing)}
        onClose={() => !busy && setRemoving(null)}
        title={removing ? `Remove ${removing.name}?` : ''}
        subtitle={removing ? `${removing.email}${removing.business_name ? ` · ${removing.business_name}` : ''}` : ''}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setRemoving(null)} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={removeSeller}
              disabled={busy || confirmText.trim().toLowerCase() !== 'remove'}
            >
              {busy ? 'Removing…' : 'Remove seller'}
            </button>
          </>
        }
      >
        {removing ? (
          <div className="stack">
            {removing.orders > 0 ? (
              <div className="alert alert--warn">
                <Icon name="alert" size={17} />
                <p>
                  This seller has {removing.orders} order{removing.orders === 1 ? '' : 's'}, so the account is
                  <strong> closed</strong>, not deleted: they can no longer sign in, their {removing.products} product
                  {removing.products === 1 ? '' : 's'} are taken off sale and removed from Marketplace, and their orders and
                  payouts stay for your records. Any unpaid payouts still need to be paid. You can restore the account later.
                </p>
              </div>
            ) : (
              <div className="alert alert--error">
                <Icon name="alert" size={17} />
                <p>
                  This seller has no orders, so the account is <strong>deleted permanently</strong>: their profile, KYC
                  documents and {removing.products} product{removing.products === 1 ? '' : 's'} are removed, including
                  from Marketplace. This cannot be undone.
                </p>
              </div>
            )}
            <div className="field">
              <label htmlFor="confirm_remove">Type REMOVE to confirm</label>
              <input
                id="confirm_remove"
                className="input"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                autoComplete="off"
              />
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}