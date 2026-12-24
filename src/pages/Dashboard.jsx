import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import { api, formatDate, inr, titleCase } from '../api.js';
import { Badge, EmptyState, Icon, Spinner, StatCard, useToast } from '../components/UI.jsx';

const STEP_CHECKS = [
  { key: 'business', label: 'Business information', fields: ['business_name', 'gstin', 'business_address', 'business_pincode'] },
  { key: 'seller', label: 'Seller contact details', fields: ['seller_name', 'seller_phone'] },
  { key: 'shipping', label: 'Shipping & pickup address', fields: ['pickup_address', 'pickup_pincode'] },
  { key: 'bank', label: 'Bank details for payouts', fields: ['bank_account_name', 'bank_account_number', 'bank_ifsc'] },
];

// Admins get the marketplace analytics page; sellers their own overview.
export default function Dashboard() {
  const { isAdmin } = useAuth();
  return isAdmin ? <AdminDashboard /> : <SellerDashboard />;
}

function SellerDashboard() {
  const { user, isAdmin, profile, profileComplete } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api(isAdmin ? '/admin/dashboard' : '/seller/dashboard')
      .then((res) => !cancelled && setData(res))
      .catch((err) => toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [isAdmin, toast]);

  if (loading) {
    return (
      <div className="card">
        <Spinner label="Loading dashboard…" />
      </div>
    );
  }
  if (!data) return null;

  const stats = data.stats || {};
  const recent = data.recent_orders || [];
  const firstName = (user?.name || '').split(' ')[0];

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>{isAdmin ? 'Marketplace overview' : `Welcome back, ${firstName}`}</h2>
          <p>
            {isAdmin
              ? 'Orders, sellers and platform revenue at a glance.'
              : 'Here is how your store is doing today.'}
          </p>
        </div>
        {isAdmin ? (
          <div className="page__actions">
            <Link className="btn btn--outline" to="/admin/sellers">
              <Icon name="store" size={16} /> Sellers
            </Link>
            <Link className="btn btn--primary" to="/admin/orders">
              <Icon name="orders" size={16} /> Manage orders
            </Link>
          </div>
        ) : (
          <div className="page__actions">
            <Link className="btn btn--outline" to="/products/bulk">
              <Icon name="upload" size={16} /> Bulk upload
            </Link>
            <Link className="btn btn--primary" to="/products/new">
              <Icon name="plus" size={16} /> Add product
            </Link>
          </div>
        )}
      </div>

      {!isAdmin && !profileComplete ? (
        <div className="profile-banner">
          <span className="profile-banner__icon">
            <Icon name="shield" size={21} />
          </span>
          <div className="profile-banner__text">
            <strong>Finish your seller profile to start selling</strong>
            <p>Products, orders and payouts unlock once your business, pickup and bank details are verified.</p>
          </div>
          <button type="button" className="btn btn--primary" onClick={() => navigate('/profile')}>
            Complete profile <Icon name="chevronRight" size={16} />
          </button>
        </div>
      ) : null}

      <div className="grid-stats">
        {isAdmin ? (
          <>
            <StatCard label="Gross merchandise value" value={inr(stats.gmv)} hint={`${stats.orders} paid orders`} icon="percent" />
            <StatCard label="Platform fees earned" value={inr(stats.platform_fees)} hint="Only fee charged to sellers" icon="wallet" tone="ok" />
            <StatCard label="Open orders" value={stats.open_orders} hint="Awaiting fulfilment" icon="truck" tone="info" />
            <StatCard label="Sellers" value={stats.sellers} hint={`${stats.complete_sellers} profiles complete`} icon="store" tone="warn" />
            <StatCard label="Payouts due" value={inr(stats.pending_payouts)} hint="Ready to be released" icon="card" tone="danger" />
          </>
        ) : (
          <>
            <StatCard label="Net earnings" value={inr(stats.net_earnings)} hint="After platform fee" icon="wallet" tone="ok" />
            <StatCard label="Orders" value={stats.orders} hint={`${stats.pending_orders} in progress`} icon="orders" tone="info" />
            <StatCard label="Active products" value={stats.active_products} hint={`${stats.products} total in catalogue`} icon="box" />
            <StatCard label="Available payout" value={inr(stats.available_payout)} hint={`${inr(stats.paid_payout)} paid so far`} icon="card" tone="warn" />
          </>
        )}
      </div>

      <div className="dash-grid">
        <div className="dash-col">
          <div className="card">
            <div className="card__head">
              <div>
                <h3>Recent orders</h3>
                <p>{isAdmin ? 'Latest activity across the marketplace.' : 'Orders that include your products.'}</p>
              </div>
              <Link className="btn btn--ghost btn--sm" to={isAdmin ? '/admin/orders' : '/orders'}>
                View all <Icon name="chevronRight" size={14} />
              </Link>
            </div>
            {recent.length === 0 ? (
              <EmptyState
                icon="orders"
                title="No orders yet"
                text={isAdmin ? 'Orders will appear here once customers check out on shop.mechitrakar.com.' : 'Once a buyer orders your product it will show up here instantly.'}
              />
            ) : isAdmin ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Seller</th>
                      <th>Fulfilment</th>
                      <th>Status</th>
                      <th className="table__num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.order_number}</strong>
                          <div className="tiny muted">{formatDate(o.placed_at)}</div>
                        </td>
                        <td>{o.seller_name || '—'}</td>
                        <td>
                          <Badge status={o.fulfillment_by === 'mechitrakar' ? 'mechitrakar' : 'seller-fulfil'}>
                            {o.fulfillment_by === 'mechitrakar' ? 'MeChitrakar' : 'Seller'}
                          </Badge>
                        </td>
                        <td><Badge status={o.status} /></td>
                        <td className="table__num">{inr(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="order-list" style={{ padding: 16 }}>
                {recent.map((o) => (
                  <button key={o.id} type="button" className="order-card" onClick={() => navigate('/orders')} style={{ textAlign: 'left' }}>
                    <div className="order-card__head">
                      <strong>{o.order_number}</strong>
                      <Badge status={o.status} />
                      <span className="muted">{formatDate(o.placed_at)}</span>
                    </div>
                    <div className="row-between">
                      <span className="small muted">
                        {o.items.length} item{o.items.length === 1 ? '' : 's'} · {o.customer_name}
                      </span>
                      <strong>{inr(o.seller_payout)}</strong>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {!isAdmin ? (
            <div className="card">
              <div className="card__head">
                <div>
                  <h3>Setup checklist</h3>
                  <p>Everything a healthy store needs.</p>
                </div>
              </div>
              <div className="card__body">
                <div className="checklist">
                  {STEP_CHECKS.map((check) => {
                    const done = check.fields.every((f) => profile?.[f]);
                    return (
                      <div key={check.key} className={`checklist__item ${done ? 'checklist__item--done' : ''}`}>
                        <span className="checklist__mark">
                          <Icon name={done ? 'check' : 'info'} size={12} />
                        </span>
                        <span style={{ flex: 1 }}>{check.label}</span>
                        {!done ? <Link className="link-btn" to="/profile">Add</Link> : null}
                      </div>
                    );
                  })}
                  <div className={`checklist__item ${stats.products > 0 ? 'checklist__item--done' : ''}`}>
                    <span className="checklist__mark">
                      <Icon name={stats.products > 0 ? 'check' : 'info'} size={12} />
                    </span>
                    <span style={{ flex: 1 }}>Add your first product</span>
                    {stats.products === 0 ? <Link className="link-btn" to="/products/new">Add</Link> : null}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="dash-col">
          <div className="card">
            <div className="card__head">
              <h3>{isAdmin ? 'Marketplace shortcuts' : 'Quick actions'}</h3>
            </div>
            <div className="card__body" style={{ paddingTop: 12 }}>
              <div className="quick-actions">
                {isAdmin ? (
                  <>
                    <button type="button" className="quick-action" onClick={() => navigate('/admin/orders')}>
                      <span className="quick-action__icon"><Icon name="orders" size={20} /></span>
                      <span><strong>Update order status</strong><span>MeChitrakar-fulfilled orders</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                    <button type="button" className="quick-action" onClick={() => navigate('/admin/sellers')}>
                      <span className="quick-action__icon"><Icon name="store" size={20} /></span>
                      <span><strong>Seller onboarding</strong><span>{stats.complete_sellers} of {stats.sellers} complete</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                    <button type="button" className="quick-action" onClick={() => navigate('/admin/payouts')}>
                      <span className="quick-action__icon"><Icon name="wallet" size={20} /></span>
                      <span><strong>Release payouts</strong><span>{inr(stats.pending_payouts)} pending</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                    <button type="button" className="quick-action" onClick={() => navigate('/admin/settings')}>
                      <span className="quick-action__icon"><Icon name="percent" size={20} /></span>
                      <span><strong>Fees &amp; shipping rules</strong><span>{data.settings?.platform_fee_percent}% platform fee</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="quick-action" onClick={() => navigate('/products/new')}>
                      <span className="quick-action__icon"><Icon name="plus" size={17} /></span>
                      <span><strong>Add a product</strong><span>Single product in 4 steps</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                    <button type="button" className="quick-action" onClick={() => navigate('/products/bulk')}>
                      <span className="quick-action__icon"><Icon name="upload" size={17} /></span>
                      <span><strong>Bulk upload</strong><span>Import a Marketplace CSV</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                    <button type="button" className="quick-action" onClick={() => navigate('/orders')}>
                      <span className="quick-action__icon"><Icon name="truck" size={17} /></span>
                      <span><strong>Ship orders</strong><span>{stats.pending_orders} waiting</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                    <button type="button" className="quick-action" onClick={() => navigate('/payouts')}>
                      <span className="quick-action__icon"><Icon name="wallet" size={17} /></span>
                      <span><strong>Payout summary</strong><span>{inr(stats.available_payout)} available</span></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <h3>{isAdmin ? 'Fee configuration' : 'How you get paid'}</h3>
            </div>
            <div className="card__body">
              {isAdmin ? (
                <dl className="detail-list">
                  <div className="detail-list__row">
                    <dt>Platform fee</dt>
                    <dd>{data.settings?.platform_fee_percent}%</dd>
                  </div>
                  <div className="detail-list__row">
                    <dt>MeChitrakar shipping</dt>
                    <dd>{inr(data.settings?.mechitrakar_shipping_fee)}</dd>
                  </div>
                  <div className="detail-list__row">
                    <dt>Free shipping above</dt>
                    <dd>{inr(data.settings?.free_shipping_threshold)}</dd>
                  </div>
                  <div className="detail-list__row">
                    <dt>Payouts paid</dt>
                    <dd>{inr(stats.paid_payouts)}</dd>
                  </div>
                </dl>
              ) : (
                <div className="stack" style={{ gap: 12 }}>
                  <div className="alert alert--success">
                    <Icon name="checkCircle" size={17} />
                    <p>Only the platform fee is deducted from each sale. No hidden charges.</p>
                  </div>
                  <dl className="detail-list">
                    <div className="detail-list__row">
                      <dt>Platform fees paid</dt>
                      <dd>{inr(stats.platform_fees)}</dd>
                    </div>
                    <div className="detail-list__row">
                      <dt>Shipping mode</dt>
                      <dd>{profile?.shipping_mode === 'mechitrakar' ? 'MeChitrakar ships' : 'You ship'}</dd>
                    </div>
                    <div className="detail-list__row">
                      <dt>Next payout</dt>
                      <dd>{inr(stats.available_payout)}</dd>
                    </div>
                    <div className="detail-list__row">
                      <dt>Packing kit</dt>
                      <dd>{profile?.packing_kit_requested ? 'Requested' : 'Not claimed'}</dd>
                    </div>
                  </dl>
                  <Link className="btn btn--outline btn--block btn--sm" to="/payouts">
                    View payout ledger
                  </Link>
                </div>
              )}
            </div>
          </div>

          {!isAdmin && profileComplete && !profile?.packing_kit_requested ? (
            <div className="card">
              <div className="card__body">
                <div className="kit__banner">
                  <span className="kit__icon"><Icon name="package" size={22} /></span>
                  <div>
                    <strong>Claim your free packing kit</strong>
                    <p>Branded tape, mailers and thank-you cards.</p>
                  </div>
                </div>
                <Link className="btn btn--outline btn--block btn--sm" to="/profile" style={{ marginTop: 12 }}>
                  Claim in profile
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}