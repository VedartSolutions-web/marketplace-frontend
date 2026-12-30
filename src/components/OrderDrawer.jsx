import { useEffect, useState } from 'react';
import { Drawer, Badge, Icon } from './UI.jsx';
import { useAuth } from '../auth.jsx';
import { ORDER_STATUSES, ORDER_STATUS_HELP, nextStatuses, formatDate, formatDateTime, inr, titleCase } from '../api.js';
import { printPackingSlip, printInvoice } from '../lib/orderDocuments.js';

export const CARRIERS = [
  'Delhivery',
  'Blue Dart',
  'DTDC',
  'Xpressbees',
  'Ecom Express',
  'Shadowfax',
  'Ekart',
  'India Post',
  'Amazon Shipping',
  'Shiprocket',
  'FedEx',
  'DHL',
];
const OTHER = '__other';

// Profile partner key -> carrier name in the list above.
const PARTNER_CARRIER = {
  shiprocket: 'Shiprocket',
  delhivery: 'Delhivery',
  bluedart: 'Blue Dart',
  dtdc: 'DTDC',
  xpressbees: 'Xpressbees',
  ecom: 'Ecom Express',
  shadowfax: 'Shadowfax',
  ekart: 'Ekart',
  indiapost: 'India Post',
  amazon: 'Amazon Shipping',
  fedex: 'FedEx',
  dhl: 'DHL',
};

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
  allowedStatuses = ORDER_STATUSES,
}) {
  // A seller sees and moves their own lines, so their status is the status of
  // those lines; the order-wide status also depends on other sellers.
  const currentStatus = order ? (view === 'seller' ? order.items_status || order.status : order.status) : 'pending';
  const options = nextStatuses(currentStatus, allowedStatuses);
  const [status, setStatus] = useState('');
  const [carrier, setCarrier] = useState('');
  const [customCarrier, setCustomCarrier] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const { profile } = useAuth();
  // A seller's own courier (profile step 3) is pre-selected when shipping.
  const defaultCarrier = view === 'seller' ? PARTNER_CARRIER[profile?.shipping_partner] || '' : '';
  const defaultCustom = view === 'seller' && profile?.shipping_partner === 'other' ? profile?.shipping_partner_name || '' : '';

  useEffect(() => {
    setCarrier(defaultCustom ? OTHER : defaultCarrier);
    setCustomCarrier(defaultCustom);
    setTrackingNo('');
    setStatus(options[0] || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, currentStatus]);

  if (!order) return null;

  const needsTracking = status === 'shipped';
  const carrierName = carrier === OTHER ? customCarrier.trim() : carrier;
  const trackingReady = !needsTracking || (carrierName && trackingNo.trim().length >= 3);
  const submit = () =>
    onUpdate?.(
      status,
      needsTracking ? { tracking_number: trackingNo.trim(), tracking_carrier: carrierName } : {},
    );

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
          <div className="doc-actions" role="group" aria-label="Print documents">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => printPackingSlip(order)}>
              <Icon name="package" size={15} /> Packing slip
            </button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => printInvoice(order)}>
              <Icon name="printer" size={15} /> Print invoice
            </button>
            {onPrint ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={onPrint}>
                <Icon name="truck" size={15} /> Tracking slip
              </button>
            ) : null}
          </div>
          {canUpdate && options.length ? (
            <div className="status-update">
              <label htmlFor="order-status">Update order status</label>
              <div className="status-update__row">
                <select id="order-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {options.map((s) => (
                    <option key={s} value={s}>
                      {titleCase(s)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={updating || !status || !trackingReady}
                  onClick={submit}
                >
                  {updating ? 'Updating…' : 'Update status'}
                </button>
              </div>
              {needsTracking ? (
                <div style={{ display: 'grid', gap: 9, margin: '10px 0 4px' }}>
                  <div>
                    <label htmlFor="ship-carrier">Shipping carrier</label>
                    <select
                      id="ship-carrier"
                      className="input"
                      value={carrier}
                      onChange={(e) => setCarrier(e.target.value)}
                    >
                      <option value="">Select carrier…</option>
                      {CARRIERS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value={OTHER}>Other…</option>
                    </select>
                  </div>
                  {carrier === OTHER ? (
                    <input
                      className="input"
                      placeholder="Carrier name"
                      value={customCarrier}
                      onChange={(e) => setCustomCarrier(e.target.value)}
                      aria-label="Carrier name"
                      maxLength={60}
                    />
                  ) : null}
                  <div>
                    <label htmlFor="ship-tracking">Tracking number</label>
                    <input
                      id="ship-tracking"
                      className="input"
                      placeholder="Courier AWB / tracking number"
                      value={trackingNo}
                      onChange={(e) => setTrackingNo(e.target.value)}
                      autoComplete="off"
                      maxLength={40}
                    />
                  </div>
                  <p className="muted tiny">Sent to Marketplace and printed as the barcode on the tracking slip.</p>
                </div>
              ) : null}
              {status ? <p className="muted tiny">{ORDER_STATUS_HELP[status]}</p> : null}
            </div>
          ) : canUpdate ? (
            <div className="alert alert--info">
              <Icon name="info" size={18} />
              <p>No further status changes are available for this order.</p>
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
          <Badge status={currentStatus}>{titleCase(currentStatus)}</Badge>
          <Badge status={isMechitrakar ? 'mechitrakar' : 'seller-fulfil'}>
            {isMechitrakar ? 'Fulfilled by Mechitrakar' : 'Seller fulfilled'}
          </Badge>
          <Badge status={order.payment_status}>{titleCase(order.payment_status)}</Badge>
          <span className="muted small">{order.source === 'shopify' ? `Marketplace order` : 'Standard order'}</span>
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

        {order.tracking_number ? (
          <section className="panel">
            <h3>
              <Icon name="truck" size={17} /> Shipment
            </h3>
            <p className="strong">{order.tracking_number}</p>
            <p className="muted small">{order.tracking_carrier || 'Carrier not recorded'}</p>
          </section>
        ) : null}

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
          {['cancelled', 'returned'].includes(currentStatus) ? null : (
            <div className="payout-note">
              <Icon name="clock" size={16} />
              <p>
                {order.payout_paid ? (
                  <>{sellerView ? 'Your payout' : 'The seller payout'} for this order has been paid.</>
                ) : order.payout_release_at ? (
                  <>
                    {sellerView ? 'Your payout' : 'The seller payout'} will be generated on{' '}
                    <strong>{formatDate(order.payout_release_at)}</strong>: the {order.return_period_days ?? 7}-day return
                    period after delivery ({formatDate(order.delivered_at)}) + 2 working days.
                  </>
                ) : (
                  <>
                    {sellerView ? 'Your payout' : 'The seller payout'} will be generated after the return period
                    ({order.return_period_days ?? 7} days after delivery) + 2 working days.
                  </>
                )}
              </p>
            </div>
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