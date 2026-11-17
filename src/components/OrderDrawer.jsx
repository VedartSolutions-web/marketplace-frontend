import { useEffect, useState } from 'react';
import { Drawer, Badge, Icon } from './UI.jsx';
import { ORDER_STATUSES, formatDateTime, inr, titleCase } from '../api.js';

export default function OrderDrawer({
  order,
  open,
  onClose,
  view = 'seller',
  canUpdate = false,
  onUpdate,
  updating = false,
  sellerNames = false,
  blockReason = '',
  onPrint,
}) {
  const [status, setStatus] = useState('confirmed');

  useEffect(() => {
    if (order) setStatus(order.status);
  }, [order?.id, order?.status]);

  if (!order) return null;

  const address = order.shipping_address || {};
  const isMechitrakar = order.fulfillment_by === 'mechitrakar';
  const sellerView = view === 'seller';
  const subtotal = sellerView ? order.seller_subtotal : order.subtotal;
  const tax = sellerView ? order.seller_tax : order.tax_total;
  const fee = sellerView ? order.seller_platform_fee : order.platform_fee_total;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={`Order ${order.order_number}`}
      subtitle={`Placed ${formatDateTime(order.placed_at)}`}
      footer={
        <div className="drawer-foot">
          {onPrint ? (
            <button type="button" className="btn btn--ghost btn--sm drawer-foot__print" onClick={onPrint}>
              <Icon name="printer" size={15} /> Print tracking slip
            </button>
          ) : null}
          {canUpdate ? (
            <div className="status-update">
            <label htmlFor="order-status">Update order status</label>
            <div className="status-update__row">
              <select id="order-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {titleCase(s)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--primary"
                disabled={updating || status === order.status}
                onClick={() => onUpdate?.(status)}
              >
                {updating ? 'Updating…' : 'Update status'}
              </button>
            </div>
            </div>
          ) : blockReason ? (
            <div className="alert alert--info">
              <Icon name="info" size={18} />
              <p>{blockReason}</p>
            </div>
          ) : null}
        </div>
      }
    >
      <div className="order-drawer">
        <div className="order-drawer__badges">
          <Badge status={order.status} />
          <Badge status={isMechitrakar ? 'mechitrakar' : 'seller-fulfil'}>
            {isMechitrakar ? 'Fulfilled by Mechitrakar' : 'Seller fulfilled'}
          </Badge>
          <Badge status={order.payment_status}>{titleCase(order.payment_status)}</Badge>
          <span className="muted small">{titleCase(order.source)} order</span>
        </div>

        <section className="panel">
          <h3>
            <Icon name="user" size={17} /> Customer
          </h3>
          <p className="strong">{order.customer_name}</p>
          <p className="muted small">{order.customer_email || 'No email'} · {order.customer_phone || 'No phone'}</p>
          <div className="address">
            <Icon name="pin" size={16} />
            <div>
              <p>{address.line1 || '—'}</p>
              {address.line2 ? <p>{address.line2}</p> : null}
              <p>
                {[address.city, address.state, address.pincode].filter(Boolean).join(', ')}
              </p>
              <p>{address.country || 'India'}</p>
            </div>
          </div>
        </section>

        <section className="panel">
          <h3>
            <Icon name="package" size={17} /> Items ({order.items_count})
          </h3>
          <div className="item-list">
            {order.items.map((item) => (
              <div className="item-row" key={item.id}>
                <div className="item-row__main">
                  <strong>{item.title}</strong>
                  <span className="muted small">
                    SKU {item.sku}
                    {sellerNames && item.seller_name ? ` · ${item.seller_name}` : ''}
                  </span>
                </div>
                <div className="item-row__qty">
                  {item.quantity} × {inr(item.unit_price)}
                </div>
                <div className="item-row__total">{inr(item.line_subtotal + item.tax_amount)}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h3>
            <Icon name="card" size={17} /> Payment summary
          </h3>
          <dl className="summary">
            <div>
              <dt>Item subtotal</dt>
              <dd>{inr(subtotal)}</dd>
            </div>
            <div>
              <dt>GST</dt>
              <dd>{inr(tax)}</dd>
            </div>
            <div>
              <dt>Shipping {isMechitrakar ? '(Mechitrakar)' : '(seller)'}</dt>
              <dd>{inr(order.shipping_total)}</dd>
            </div>
            <div className="summary__neg">
              <dt>Platform fee</dt>
              <dd>− {inr(fee)}</dd>
            </div>
            <div className="summary__total">
              <dt>{sellerView ? 'Your payout' : 'Order total'}</dt>
              <dd>{sellerView ? inr(order.seller_payout) : inr(order.total)}</dd>
            </div>
          </dl>
          {!sellerView ? (
            <p className="muted small">Seller net after platform fee: {inr(order.seller_net_total)}</p>
          ) : (
            <p className="muted small">Only the platform fee is deducted. Shipping is never charged to you.</p>
          )}
        </section>

        {order.events?.length ? (
          <section className="panel">
            <h3>
              <Icon name="orders" size={17} /> Timeline
            </h3>
            <ol className="timeline">
              {order.events.map((event) => (
                <li key={event.id} className={`timeline__item timeline__item--${event.status}`}>
                  <span className="timeline__dot" />
                  <div>
                    <strong>{titleCase(event.status)}</strong>
                    <span className="muted small">{formatDateTime(event.created_at)}</span>
                    {event.note ? <p className="small">{event.note}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <p className="muted tiny order-drawer__ref">Order ID #{order.id} · {titleCase(order.payment_method)}</p>
      </div>
    </Drawer>
  );
}
