import { useEffect, useMemo, useState } from 'react';
import { api, formatDate, inr, openDocument } from '../api.js';
import { Badge, EmptyState, Icon, Spinner, useToast } from '../components/UI.jsx';

export default function AdminSellers() {
  const toast = useToast();
  const [sellers, setSellers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    api('/admin/sellers')
      .then((data) => !cancelled && setSellers(data.sellers))
      .catch((err) => toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return sellers.filter((s) => {
      if (filter !== 'all' && s.profile_status !== filter) return false;
      if (!term) return true;
      return [s.name, s.email, s.business_name, s.gstin].filter(Boolean).some((v) => v.toLowerCase().includes(term));
    });
  }, [sellers, filter, search]);

  const complete = sellers.filter((s) => s.profile_status === 'complete').length;

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Sellers</h2>
          <p>{sellers.length} sellers · {complete} with a complete profile</p>
        </div>
      </div>

      <div className="grid-stats">
        <div className="stat stat--info">
          <div className="stat__top"><span className="stat__label">Total sellers</span><span className="stat__icon"><Icon name="store" size={18} /></span></div>
          <div className="stat__value">{sellers.length}</div>
        </div>
        <div className="stat stat--ok">
          <div className="stat__top"><span className="stat__label">Profiles complete</span><span className="stat__icon"><Icon name="checkCircle" size={18} /></span></div>
          <div className="stat__value">{complete}</div>
        </div>
        <div className="stat stat--warn">
          <div className="stat__top"><span className="stat__label">Pending onboarding</span><span className="stat__icon"><Icon name="alert" size={18} /></span></div>
          <div className="stat__value">{sellers.length - complete}</div>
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
          {['all', 'complete', 'pending'].map((f) => (
            <button key={f} type="button" className={`chip ${filter === f ? 'chip--active' : ''}`} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : f === 'complete' ? 'Complete' : 'Pending'}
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
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id}>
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
                      <Badge status={s.profile_status === 'complete' ? 'complete' : 'pending'} />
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}