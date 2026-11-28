import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api, formatDate, inr, ORDER_STATUSES, SELLER_STATUSES, ORDER_STATUS_HELP, titleCase } from '../api.js';
import ProfileGate from '../components/ProfileGate.jsx';
import OrderDrawer from '../components/OrderDrawer.jsx';
import TrackingSlipModal from '../components/TrackingSlipModal.jsx';
import { Badge, EmptyState, Icon, Spinner, useToast } from '../components/UI.jsx';

const FILTERS = ['all', ...ORDER_STATUSES];

export default function Orders() {
  const { profileComplete } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [slipOrder, setSlipOrder] = useState(null);
  const [updating, setUpdating] = useState(false);

  const loadOrders = async ({ quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const data = await api(
        `/seller/orders?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`,
      );
      setOrders(data.orders);
      // Keep an open drawer in step with the freshly fetched row.
      setSelected((current) => (current ? data.orders.find((o) => o.id === current.id) || null : null));
    } catch (err) {
      if (!quiet) toast.error(err.message);
    } finally {
      if (!quiet) setLoading(false);
    }
  };

  useEffect(() => {
    if (!profileComplete) return undefined;
    const timer = setTimeout(() => loadOrders(), 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileComplete, status, search]);

  // Shopify imports and admin status changes land out of band, so poll while the
  // page is open (silently) and refresh as soon as the tab regains focus.
  useEffect(() => {
    if (!profileComplete) return undefined;
    const interval = setInterval(() => loadOrders({ quiet: true }), 10000);
    const onFocus = () => loadOrders({ quiet: true });
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileComplete, status, search]);

  const updateStatus = async (nextStatus, extra = {}) => {
    if (!selected) return;
    setUpdating(true);
    try {
      const data = await api(`/seller/orders/${selected.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus, ...extra },
      });
      setSelected(data.order);
      setOrders((list) => list.map((o) => (o.id === data.order.id ? data.order : o)));
      toast.success(`Order ${data.order.order_number} marked ${titleCase(nextStatus)}.`);
      if (data.shopify_sync && !data.shopify_sync.skipped && !data.shopify_sync.synced) {
        toast.error(data.shopify_sync.message || 'Shopify could not be updated.');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUpdating(false);
    }
  };

  if (!profileComplete) return <ProfileGate message="See and fulfil orders as soon as your profile is complete." />;

  const counts = orders.reduce((acc, o) => {
    const st = o.items_status || o.status;
    acc[st] = (acc[st] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Your orders</h2>
          <p>Orders placed on shop.mechitrakar.com that include your products.</p>
        </div>
        <div className="page__actions">
          <span className="badge badge--mechitrakar">
            {orders.filter((o) => o.fulfillment_by === 'mechitrakar').length} MeChitrakar fulfilled
          </span>
          <span className="badge badge--seller-fulfil">
            {orders.filter((o) => o.fulfillment_by === 'seller').length} seller fulfilled
          </span>
          <button type="button" className="btn btn--ghost" onClick={() => loadOrders()} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            className="input"
            placeholder="Search order number, customer or product"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search orders"
          />
        </div>
        <div className="filters">
          {FILTERS.map((f) => (
            <button key={f} type="button" className={`chip ${status === f ? 'chip--active' : ''}`} onClick={() => setStatus(f)}>
              {f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1)}
              {counts[f] ? <span className="count-pill">{counts[f]}</span> : null}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card"><Spinner label="Loading orders…" /></div>
      ) : orders.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="orders"
            title={status === 'all' ? 'No orders yet' : `No ${status} orders`}
            text="When a customer buys one of your products, the order appears here in real time."
          />
        </div>
      ) : (
        <div className="order-list">
          {orders.map((order) => (
            <article key={order.id} className="order-card" onClick={() => setSelected(order)}>
              <div className="order-card__head">
                <strong>{order.order_number}</strong>
                {order.source === 'shopify' ? <Badge status="shopify">Shopify</Badge> : null}
                <Badge status={order.items_status || order.status} />
                <Badge status={order.fulfillment_by === 'mechitrakar' ? 'mechitrakar' : 'seller-fulfil'}>
                  {order.fulfillment_by === 'mechitrakar' ? 'MeChitrakar ships' : 'You ship'}
                </Badge>
                <span className="muted">{formatDate(order.placed_at)}</span>
              </div>

              <div className="order-card__items">
                {order.items.map((item) => (
                  <div className="order-card__item" key={item.id}>
                    <span>
                      {item.title} <span className="muted">× {item.quantity}</span>
                    </span>
                    <span>{inr(item.line_subtotal + item.tax_amount)}</span>
                  </div>
                ))}
              </div>

              <div className="order-card__foot">
                <div className="order-card__totals">
                  <div className="meta">
                    <span className="meta__label">Customer</span>
                    <strong>{order.customer_name}</strong>
                  </div>
                  <div className="meta">
                    <span className="meta__label">Your payout</span>
                    <strong>{inr(order.seller_payout)}</strong>
                  </div>
                  <div className="meta">
                    <span className="meta__label">Platform fee</span>
                    <strong className="muted">− {inr(order.seller_platform_fee)}</strong>
                  </div>
                </div>
                <div className="order-card__actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSlipOrder(order);
                    }}
                  >
                    <Icon name="printer" size={15} /> Print slip
                  </button>
                  <span className="btn btn--ghost btn--sm">
                    View details <Icon name="chevronRight" size={14} />
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <OrderDrawer
        order={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        view="seller"
        canUpdate={selected?.fulfillment_by === 'seller'}
        onUpdate={updateStatus}
        updating={updating}
        onPrint={() => setSlipOrder(selected)}
        allowedStatuses={SELLER_STATUSES}
        blockReason={
          selected?.fulfillment_by === 'mechitrakar'
            ? 'This order is fulfilled by MeChitrakar. Our team updates the status here and you will see it change.'
            : ''
        }
      />

      <TrackingSlipModal order={slipOrder} open={Boolean(slipOrder)} onClose={() => setSlipOrder(null)} />

      <div style={{ border: '1px solid #0000002f', padding: 10, borderRadius: 6, marginTop: 20 }}>
        <p className="muted tiny">
          <b>Statuses follow Shopify :</b> {SELLER_STATUSES.map((s) => `${titleCase(s)} (${ORDER_STATUS_HELP[s].toLowerCase()})`).join(' *** ')}.
          Returns are recorded by the MeChitrakar team.
        </p>
      </div>
    </div>
  );
}
