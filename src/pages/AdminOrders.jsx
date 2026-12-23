import { useCallback, useEffect, useState } from 'react';
import { api, formatDate, inr, ORDER_STATUSES, nextStatuses, titleCase } from '../api.js';
import OrderDrawer from '../components/OrderDrawer.jsx';
import { Badge, EmptyState, Icon, Spinner, useToast } from '../components/UI.jsx';

const FILTERS = ['all', ...ORDER_STATUSES];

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

  const update = async (orderId, nextStatus, extra = {}) => {
    setBusyId(orderId);
    try {
      const data = await api(`/admin/orders/${orderId}/status`, { method: 'PATCH', body: { status: nextStatus, ...extra } });
      setOrders((list) => list.map((o) => (o.id === orderId ? { ...o, ...(data.order || { status: data.status }) } : o)));
      if (selected?.id === orderId && data.order) setSelected(data.order);
      toast.success(`Order updated to ${titleCase(nextStatus)}.`);
      if (data.shopify_sync && !data.shopify_sync.skipped && !data.shopify_sync.synced) {
        toast.error(data.shopify_sync.message || 'Marketplace could not be updated.');
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>All orders</h2>
          <p>Orders from shop.mechitrakar.com. Status changes for MeChitrakar-fulfilled orders happen here.</p>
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
                          {order.source === 'shopify' ? ' · Marketplace' : ''}
                        </div>
                      </td>
                      <td>
                        {order.customer_name}
                        <div className="tiny muted">{order.shipping_address?.city || '—'}</div>
                      </td>
                      <td className="small">{sellers.join(', ') || '—'}</td>
                      <td>
                        <Badge status={isMechitrakar ? 'mechitrakar' : 'seller-fulfil'}>
                          {isMechitrakar ? 'MeChitrakar' : 'Seller'}
                        </Badge>
                      </td>
                      <td className="table__num">
                        {inr(order.total)}
                        <div className="tiny muted">fee {inr(order.platform_fee_total)}</div>
                      </td>
                      <td><Badge status={order.status} /></td>
                      <td>
                        {(() => {
                          // Only Mechitrakar-fulfilled orders can be updated here.
                          // Seller-fulfilled orders are managed by the seller.
                          const options = isMechitrakar ? nextStatuses(order.status, ORDER_STATUSES) : [];
                          const draft = options.includes(drafts[order.id]) ? drafts[order.id] : options[0];
                          if (!options.length) {
                            return (
                              <span className="fulfil-note">
                                <Icon name="truck" size={14} />{' '}
                                {isMechitrakar ? 'No further changes' : 'Seller manages status'}
                              </span>
                            );
                          }
                          return (
                            <div className="admin-inline-update">
                              <select
                                className="input"
                                value={draft}
                                onChange={(e) => setDrafts((d) => ({ ...d, [order.id]: e.target.value }))}
                                aria-label={`Status for ${order.order_number}`}
                              >
                                {options.map((s) => (
                                  <option key={s} value={s}>{titleCase(s)}</option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="btn btn--primary"
                                disabled={busyId === order.id || !draft}
                                onClick={() => update(order.id, draft)}
                              >
                                {busyId === order.id ? '…' : 'Update'}
                              </button>
                            </div>
                          );
                        })()}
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
        allowedStatuses={ORDER_STATUSES}
        onUpdate={(next, extra) => update(selected.id, next, extra)}
        updating={busyId === selected?.id}
        blockReason={
          selected?.fulfillment_by === 'seller'
            ? 'This order is seller-fulfilled. The seller updates its status from their own panel.'
            : ''
        }
      />
    </div>
  );
}