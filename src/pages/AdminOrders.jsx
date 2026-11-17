import { useCallback, useEffect, useState } from 'react';
import { api, formatDate, inr, ORDER_STATUSES, titleCase } from '../api.js';
import OrderDrawer from '../components/OrderDrawer.jsx';
import { Badge, EmptyState, Icon, Spinner, useToast } from '../components/UI.jsx';

const FILTERS = ['all', 'pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];

export default function AdminOrders() {
  const toast = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('all');
  const [fulfillment, setFulfillment] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api(`/admin/orders?status=${encodeURIComponent(status)}&fulfillment=${encodeURIComponent(fulfillment)}&search=${encodeURIComponent(search)}`)
      .then((data) => setOrders(data.orders))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [status, fulfillment, search, toast]);

  useEffect(() => {
    const timer = setTimeout(load, 220);
    return () => clearTimeout(timer);
  }, [load]);

  const update = async (orderId, nextStatus) => {
    setBusyId(orderId);
    try {
      const data = await api(`/admin/orders/${orderId}/status`, { method: 'PATCH', body: { status: nextStatus } });
      setOrders((list) => list.map((o) => (o.id === orderId ? { ...o, status: data.status, events: data.order?.events || o.events } : o)));
      if (selected?.id === orderId && data.order) setSelected(data.order);
      toast.success(`Order updated to ${titleCase(nextStatus)}.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const createTestOrder = async () => {
    setCreating(true);
    try {
      const data = await api('/admin/orders/test-order', { method: 'POST', body: {} });
      toast.success(`Test order ${data.order.order_number} created.`);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>All orders</h2>
          <p>Orders from shop.mechitrakar.com. Status changes for Mechitrakar-fulfilled orders happen here.</p>
        </div>
        <div className="page__actions">
          <button type="button" className="btn btn--outline" onClick={createTestOrder} disabled={creating}>
            <Icon name="spark" size={16} /> {creating ? 'Creating…' : 'Simulate order'}
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            className="input"
            placeholder="Search order, customer or product"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search orders"
          />
        </div>
        <div className="filters">
          {FILTERS.map((f) => (
            <button key={f} type="button" className={`chip ${status === f ? 'chip--active' : ''}`} onClick={() => setStatus(f)}>
              {f === 'all' ? 'All statuses' : f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
        <div className="filters">
          {['all', 'mechitrakar', 'seller'].map((f) => (
            <button key={f} type="button" className={`chip ${fulfillment === f ? 'chip--active' : ''}`} onClick={() => setFulfillment(f)}>
              {f === 'all' ? 'All fulfilment' : f === 'mechitrakar' ? 'Mechitrakar ships' : 'Seller ships'}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Spinner label="Loading orders…" />
        ) : orders.length === 0 ? (
          <EmptyState icon="orders" title="No orders match these filters" text="Try clearing the status or fulfilment filter." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Seller</th>
                  <th>Fulfilment</th>
                  <th className="table__num">Total</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const sellers = [...new Set(order.items.map((i) => i.seller_name).filter(Boolean))];
                  const isMechitrakar = order.fulfillment_by === 'mechitrakar';
                  return (
                    <tr key={order.id}>
                      <td>
                        <button type="button" className="link-btn" onClick={() => setSelected(order)}>
                          {order.order_number}
                        </button>
                        <div className="tiny muted">
                          {formatDate(order.placed_at)} · {order.items_count} item(s)
                          {order.source === 'shopify' ? ' · Shopify' : ''}
                        </div>
                      </td>
                      <td>
                        {order.customer_name}
                        <div className="tiny muted">{order.shipping_address?.city || '—'}</div>
                      </td>
                      <td className="small">{sellers.join(', ') || '—'}</td>
                      <td>
                        <Badge status={isMechitrakar ? 'mechitrakar' : 'seller-fulfil'}>
                          {isMechitrakar ? 'Mechitrakar' : 'Seller'}
                        </Badge>
                      </td>
                      <td className="table__num">
                        {inr(order.total)}
                        <div className="tiny muted">fee {inr(order.platform_fee_total)}</div>
                      </td>
                      <td><Badge status={order.status} /></td>
                      <td>
                        {isMechitrakar ? (
                          <div className="admin-inline-update">
                            <select
                              className="input"
                              value={drafts[order.id] || order.status}
                              onChange={(e) => setDrafts((d) => ({ ...d, [order.id]: e.target.value }))}
                              aria-label={`Status for ${order.order_number}`}
                            >
                              {ORDER_STATUSES.map((s) => (
                                <option key={s} value={s}>{titleCase(s)}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="btn btn--primary"
                              disabled={busyId === order.id || (drafts[order.id] || order.status) === order.status}
                              onClick={() => update(order.id, drafts[order.id] || order.status)}
                            >
                              {busyId === order.id ? '…' : 'Update'}
                            </button>
                          </div>
                        ) : (
                          <span className="fulfil-note">
                            <Icon name="truck" size={14} /> Seller manages status
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <OrderDrawer
        order={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        view="admin"
        sellerNames
        canUpdate={selected?.fulfillment_by === 'mechitrakar'}
        onUpdate={(next) => update(selected.id, next)}
        updating={busyId === selected?.id}
        blockReason={
          selected?.fulfillment_by === 'seller'
            ? 'This order is seller-fulfilled. The seller updates fulfilment status from their own panel.'
            : ''
        }
      />

      <p className="muted tiny" style={{ marginTop: 16 }}>
        “Simulate order” creates a test order from live seller products so you can see the flow end to end.
      </p>
    </div>
  );
}
