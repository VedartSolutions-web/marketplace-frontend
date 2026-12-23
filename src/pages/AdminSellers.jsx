import { useEffect, useMemo, useState } from 'react';
import { api, formatDate, inr, openDocument } from '../api.js';
import { Badge, EmptyState, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

export default function AdminSellers() {
  const toast = useToast();
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [removing, setRemoving] = useState(null); // seller row being removed
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    api('/admin/sellers')
      .then((data) => setSellers(data.sellers))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sellers.filter((s) => {
      if (filter !== 'all' && s.profile_status !== filter) return false;
      if (!term) return true;
      return [s.name, s.email, s.business_name, s.gstin].filter(Boolean).some((v) => v.toLowerCase().includes(term));
    });
  }, [sellers, filter, search]);

  const complete = sellers.filter((s) => s.profile_status === 'complete').length;
  const removedCount = sellers.filter((s) => s.profile_status === 'removed').length;
  const activeCount = sellers.length - removedCount;

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Sellers</h2>
          <p>
            {activeCount} sellers · {complete} with a complete profile
            {removedCount ? ` · ${removedCount} removed` : ''}
          </p>
        </div>
      </div>

      <div className="grid-stats">
        <div className="stat stat--info">
          <div className="stat__top"><span className="stat__label">Total sellers</span><span className="stat__icon"><Icon name="store" size={18} /></span></div>
          <div className="stat__value">{activeCount}</div>
        </div>
        <div className="stat stat--ok">
          <div className="stat__top"><span className="stat__label">Profiles complete</span><span className="stat__icon"><Icon name="checkCircle" size={18} /></span></div>
          <div className="stat__value">{complete}</div>
        </div>
        <div className="stat stat--warn">
          <div className="stat__top"><span className="stat__label">Pending onboarding</span><span className="stat__icon"><Icon name="alert" size={18} /></span></div>
          <div className="stat__value">{activeCount - complete}</div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            className="input"
            placeholder="Search seller, business or GSTIN"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search sellers"
          />
        </div>
        <div className="filters">
          {['all', 'complete', 'pending', ...(removedCount ? ['removed'] : [])].map((f) => (
            <button key={f} type="button" className={`chip ${filter === f ? 'chip--active' : ''}`} onClick={() => setFilter(f)}>
              {{ all: 'All', complete: 'Complete', pending: 'Pending', removed: 'Removed' }[f]}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Spinner label="Loading sellers…" />
        ) : filtered.length === 0 ? (
          <EmptyState icon="store" title="No sellers found" text="Adjust the search or filter to see more sellers." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Seller</th>
                  <th>Business</th>
                  <th>Profile</th>
                  <th>Shipping</th>
                  <th className="table__num">Products</th>
                  <th className="table__num">Orders</th>
                  <th className="table__num">Net earnings</th>
                  <th>Joined</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id} style={s.profile_status === 'removed' ? { opacity: 0.6 } : undefined}>
                    <td>
                      <strong>{s.name}</strong>
                      <div className="tiny muted">{s.email}</div>
                      <div className="tiny muted">{s.seller_phone || '—'}</div>
                    </td>
                    <td>
                      {s.business_name || <span className="muted">Not provided</span>}
                      <div className="tiny muted mono">PAN {s.pan || 'pending'}</div>
                      <div className="tiny muted mono">{s.gstin ? `GSTIN ${s.gstin}` : 'No GSTIN'}</div>
                      <div className="tiny" style={{ display: 'flex', gap: 10, marginTop: 2 }}>
                        {s.has_pan_document ? (
                          <button type="button" className="link-btn" onClick={() => openDocument(`/admin/sellers/${s.id}/documents/pan`).catch((e) => toast.error(e.message))}>
                            PAN card
                          </button>
                        ) : (
                          <span className="muted">PAN card missing</span>
                        )}
                        {s.gstin ? (
                          s.has_gst_document ? (
                            <button type="button" className="link-btn" onClick={() => openDocument(`/admin/sellers/${s.id}/documents/gst`).catch((e) => toast.error(e.message))}>
                              GST certificate
                            </button>
                          ) : (
                            <span className="muted">GST certificate missing</span>
                          )
                        ) : null}
                      </div>
                      <div className="tiny muted">{[s.business_city, s.business_state].filter(Boolean).join(', ') || '—'}</div>
                    </td>
                    <td>
                      {s.profile_status === 'removed' ? (
                        <Badge status="cancelled">Removed</Badge>
                      ) : (
                        <Badge status={s.profile_status === 'complete' ? 'complete' : 'pending'} />
                      )}
                      {s.packing_kit_requested ? <div className="tiny muted">Kit requested</div> : null}
                    </td>
                    <td className="small">
                      {s.profile_status === 'complete'
                        ? s.shipping_mode === 'mechitrakar'
                          ? 'MeChitrakar'
                          : 'Seller'
                        : '—'}
                    </td>
                    <td className="table__num">{s.products}</td>
                    <td className="table__num">{s.orders}</td>
                    <td className="table__num">{inr(s.net_earnings)}</td>
                    <td className="muted small">{formatDate(s.created_at)}</td>
                    <td>
                      {s.profile_status === 'removed' ? (
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => restoreSeller(s)}>
                          Restore
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="icon-btn"
                          title="Remove seller"
                          aria-label={`Remove ${s.name}`}
                          onClick={() => openRemove(s)}
                        >
                          <Icon name="trash" size={17} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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