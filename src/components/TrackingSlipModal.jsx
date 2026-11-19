import { useEffect, useMemo, useState } from 'react';
import { Field, Icon, Modal } from './UI.jsx';
import { barcodeSvg } from '../lib/barcode.js';
import { printTrackingSlip, slipReference } from '../lib/trackingSlip.js';

export default function TrackingSlipModal({ order, open, onClose }) {
  const [tracking, setTracking] = useState('');
  const [carrier, setCarrier] = useState('');

  // Prefill with the tracking details the seller saved when shipping.
  useEffect(() => {
    if (open) {
      setTracking(order?.tracking_number || '');
      setCarrier(order?.tracking_carrier || '');
    }
  }, [open, order?.id, order?.tracking_number, order?.tracking_carrier]);

  const reference = order ? slipReference(order, tracking) : { code: '', source: 'marketplace' };
  const preview = useMemo(
    () => (order ? barcodeSvg(reference.code, { height: 48, unit: 0.9 }) : ''),
    [order, reference.code],
  );

  if (!order) return null;

  const fromShopify = reference.source === 'shopify';
  const label =
    reference.source === 'courier'
      ? 'Courier AWB barcode'
      : fromShopify
        ? 'Shopify order number barcode'
        : 'Order number barcode';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={`Packing slip · ${order.order_number}`}
      subtitle="Print the shipping label and tax invoice on one page."
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!preview}
            onClick={() => printTrackingSlip(order, { trackingNumber: tracking, carrier, sellerName: order.items?.[0]?.seller_name })}
          >
            <Icon name="printer" size={16} /> Print slip
          </button>
        </>
      }
    >
      <div className="slip-setup">
        <Field
          label="Courier / AWB number (optional)"
          htmlFor="slip_tracking"
          hint="Fill this once the courier assigns a tracking number — it then becomes the barcode."
        >
          <input
            id="slip_tracking"
            className="input"
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
            placeholder={order.order_number}
            autoComplete="off"
          />
        </Field>

        {tracking.trim() ? (
          <Field label="Shipping carrier" htmlFor="slip_carrier">
            <input
              id="slip_carrier"
              className="input"
              value={carrier}
              onChange={(e) => setCarrier(e.target.value)}
              placeholder="e.g. Delhivery"
              autoComplete="off"
            />
          </Field>
        ) : null}

        <div className="slip-preview">
          <span className="slip-preview__label">{label}</span>
          {preview ? (
            <div className="slip-preview__barcode" dangerouslySetInnerHTML={{ __html: preview }} />
          ) : (
            <p className="muted small">Enter a value that can be encoded.</p>
          )}
          <strong className="slip-preview__code">{reference.code}</strong>
        </div>

        <div className="alert alert--info">
          <Icon name="info" size={17} />
          <p>
            {fromShopify
              ? 'This order came from Shopify, so the barcode carries Shopify’s own order number.'
              : 'Leave the AWB empty to barcode this order’s marketplace number.'}{' '}
            The page prints a shipping label (left) and a tax invoice (right), A4 landscape.
          </p>
        </div>
      </div>
    </Modal>
  );
}