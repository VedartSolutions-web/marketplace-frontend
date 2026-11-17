import { barcodeSvg } from './barcode.js';

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const money = (value) => `₹${Number(value || 0).toFixed(2)}`;

function dateLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Shopify orders carry Shopify's own display number (#1042) as the order
 * number, so that is what the slip barcode encodes for them. Website orders
 * encode their marketplace number (MM-…). A courier AWB, when the seller
 * enters one, takes precedence over both.
 */
export function slipReference(order, trackingNumber = '') {
  const awb = String(trackingNumber || '').trim();
  if (awb) return { code: awb, source: 'courier' };
  return {
    code: String(order?.order_number || `ORDER-${order?.id || ''}`),
    source: order?.source === 'shopify' ? 'shopify' : 'marketplace',
  };
}

export function trackingSlipHtml(order, { trackingNumber = '', sellerName = '' } = {}) {
  const reference = slipReference(order, trackingNumber);
  const barcode = barcodeSvg(reference.code, { height: 64, unit: 1.5 });
  const address = order?.shipping_address || {};
  const items = order?.items || [];
  const isCod = String(order?.payment_method || '').toLowerCase() === 'cod';
  const isShopify = order?.source === 'shopify';
  const sourceLabel =
    reference.source === 'courier'
      ? 'Courier AWB'
      : isShopify
        ? 'Shopify order'
        : 'Order number';
  const cityLine = [address.city, address.state, address.pincode].filter(Boolean).join(', ');
  const seller = sellerName || items.find((item) => item.seller_name)?.seller_name || '';

  const rows = items
    .map(
      (item) => `<tr>
        <td class="qty">${esc(item.quantity)}</td>
        <td>
          <div class="title">${esc(item.title)}</div>
          <div class="sku">SKU ${esc(item.sku || '—')}</div>
        </td>
        <td class="amt">${money(Number(item.unit_price || 0) * Number(item.quantity || 1))}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Tracking slip ${esc(reference.code)}</title>
<style>
  @page { margin: 8mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 12px 14px 10px;
    font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #111;
    background: #fff;
    max-width: 420px;
  }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 6px; }
  .brand { font-size: 15px; font-weight: 800; letter-spacing: 1.4px; }
  .brand small { display: block; font-size: 9px; letter-spacing: .6px; font-weight: 500; color: #555; margin-top: 2px; }
  .doc { text-align: right; font-size: 10px; text-transform: uppercase; letter-spacing: 1.2px; color: #555; }
  .doc strong { display: block; font-size: 13px; color: #111; letter-spacing: .6px; margin-top: 2px; }
  .code-block { text-align: center; margin: 10px 0 8px; }
  .code-block svg { max-width: 100%; height: 64px; }
  .code-text { font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace; font-size: 12px; font-weight: 700; letter-spacing: 1px; margin-top: 2px; }
  .code-label { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: #666; margin-top: 1px; }
  .meta { display: flex; gap: 10px; border-top: 1px solid #ddd; border-bottom: 1px solid #ddd; padding: 6px 0; font-size: 10px; color: #444; }
  .meta div { flex: 1; }
  .meta span { display: block; text-transform: uppercase; letter-spacing: .8px; font-size: 8px; color: #777; margin-bottom: 1px; }
  .meta strong { font-size: 11px; color: #111; font-weight: 600; }
  h2 { font-size: 9px; text-transform: uppercase; letter-spacing: 1.1px; color: #666; margin: 10px 0 4px; font-weight: 700; }
  .to { font-size: 12px; line-height: 1.45; }
  .to strong { font-size: 13px; }
  .to .phone { font-size: 11px; color: #333; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; font-size: 8px; text-transform: uppercase; letter-spacing: .8px; color: #777; border-bottom: 1px solid #ddd; padding: 0 0 3px; font-weight: 700; }
  td { padding: 4px 0; border-bottom: 1px dotted #e3e3e3; vertical-align: top; }
  td.qty { width: 24px; font-weight: 700; }
  td.amt { text-align: right; white-space: nowrap; }
  .title { font-weight: 600; }
  .sku { font-size: 9px; color: #666; font-family: "SFMono-Regular", Consolas, monospace; }
  .pay { margin-top: 8px; display: flex; justify-content: space-between; align-items: center; font-size: 10px; color: #333; }
  .pay strong { font-size: 12px; }
  .pill { border: 1px solid #111; border-radius: 3px; padding: 1px 6px; font-size: 9px; font-weight: 700; letter-spacing: .8px; text-transform: uppercase; }
  .foot { margin-top: 10px; padding-top: 6px; border-top: 1px solid #ddd; font-size: 9px; color: #666; line-height: 1.5; }
</style>
</head>
<body>
  <div class="head">
    <div class="brand">MECHITRAKAR<small>shop.mechitrakar.com</small></div>
    <div class="doc">Tracking slip<strong>${isShopify ? '#SHOPIFY' : '#SELLER'}</strong></div>
  </div>

  <div class="code-block">
    ${barcode}
    <div class="code-text">${esc(reference.code)}</div>
    <div class="code-label">${esc(sourceLabel)}</div>
  </div>

  <div class="meta">
    <div><span>Order</span><strong>${esc(order?.order_number || '—')}</strong></div>
    <div><span>Placed</span><strong>${esc(dateLabel(order?.placed_at))}</strong></div>
    <div><span>Items</span><strong>${items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)}</strong></div>
  </div>

  <h2>Deliver to</h2>
  <div class="to">
    <strong>${esc(address.name || order?.customer_name || 'Customer')}</strong><br />
    ${address.line1 ? `${esc(address.line1)}<br />` : ''}
    ${address.line2 ? `${esc(address.line2)}<br />` : ''}
    ${cityLine ? `${esc(cityLine)}<br />` : ''}
    ${esc(address.country || 'India')}
    ${address.phone || order?.customer_phone ? `<div class="phone">Phone ${esc(address.phone || order?.customer_phone)}</div>` : ''}
  </div>

  <h2>Items</h2>
  <table>
    <thead><tr><th>Qty</th><th>Product</th><th style="text-align:right">Value</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="pay">
    <span>${isCod ? 'Cash on delivery' : 'Prepaid'}</span>
    <span class="pill">${isCod ? 'Collect payment' : 'Paid'}</span>
  </div>

  <div class="foot">
    ${seller ? `Sold by ${esc(seller)}<br />` : ''}
    ${order?.fulfillment_by === 'mechitrakar' ? 'Fulfilled by Mechitrakar.' : 'Seller fulfilled.'}
    ${reference.source === 'courier' ? '' : '<br />Scan the barcode on the parcel and the order screen.'}
    <br />If undeliverable, return to the seller above. Support: shop.mechitrakar.com
  </div>
</body>
</html>`;
}

/** Prints through a hidden same-origin iframe, so no pop-up blocker involved. */
export function printTrackingSlip(order, options = {}) {
  if (typeof document === 'undefined') return false;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.title = 'Tracking slip';
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);

  const doc = frame.contentWindow?.document;
  if (!doc) {
    frame.remove();
    return false;
  }

  doc.open();
  doc.write(trackingSlipHtml(order, options));
  doc.close();

  setTimeout(() => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } finally {
      setTimeout(() => frame.remove(), 5000);
    }
  }, 180);

  return true;
}
