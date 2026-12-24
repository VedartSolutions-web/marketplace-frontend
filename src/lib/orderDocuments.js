// Packing slip and tax invoice for an order, printed as A4 portrait pages.
// An order with items from several sellers gets one page per seller: each
// seller packs and invoices only their own items.
import { barcodeSvg } from './barcode.js';
import { amountInWords } from './trackingSlip.js';
// Small copy of the logo, built into the bundle so it is always ready when printing.
// import logoUrl from '../public/logo_print.png?inline';
import logoUrl from '../public/logo_tm.png';


const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const num = (value) => Number(value || 0);
const money = (value) => `₹${num(value).toFixed(2)}`;
const lines = (...parts) => parts.filter(Boolean).map(esc).join('<br />');
const sameState = (a, b) => Boolean(a && b) && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

function dateLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Items grouped by seller, in order of first appearance. */
function bySeller(order) {
  const groups = new Map();
  for (const item of order?.items || []) {
    const key = item.seller_id ?? 'seller';
    if (!groups.has(key)) groups.set(key, { seller: item.seller_business || {}, sellerName: item.seller_name || '', items: [] });
    groups.get(key).items.push(item);
  }
  return [...groups.values()];
}

function customer(order) {
  const a = order?.shipping_address || {};
  const name = a.name || order?.customer_name || 'Customer';
  const phone = a.phone || order?.customer_phone || '';
  const city = [a.city, a.state || a.province, a.pincode || a.zip].filter(Boolean).join(', ');
  return {
    state: a.state || a.province || '',
    html: `<strong>${esc(name)}</strong><br />${lines(a.line1, a.line2, city, a.country || 'India')}${
      phone ? `<br />Phone: ${esc(phone)}` : ''
    }`,
  };
}

const sellerLabel = (group) => group.seller.name || group.sellerName || 'Seller';

const pickupHtml = (s) =>
  lines(
    s.pickup_address || s.address,
    [s.pickup_city || s.city, s.pickup_state || s.state, s.pickup_pincode || s.pincode].filter(Boolean).join(', '),
    'India',
  ) + (s.pickup_phone || s.phone ? `<br />Phone: ${esc(s.pickup_phone || s.phone)}` : '');

const registeredHtml = (s) =>
  lines(s.address || s.pickup_address, [s.city || s.pickup_city, s.state || s.pickup_state, s.pincode || s.pickup_pincode].filter(Boolean).join(', '), 'India');

const orderNo = (order) => String(order?.order_number || `ORDER-${order?.id || ''}`);
const invoiceNo = (order, index, count) => `INV-${orderNo(order).replace(/^#/, '')}${count > 1 ? `-${index + 1}` : ''}`;

const STYLE = `
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, "Segoe UI", sans-serif; color: #111; font-size: 11px;
    -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 8px; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .brand img { height: 58px; width: auto; display: block; }
  .logo { font-size: 18px; font-weight: 800; letter-spacing: 1.2px; }
  .logo small { display: block; font-size: 10px; font-weight: 500; letter-spacing: .3px; color: #555; margin-top: 2px; }
  .doc-title { text-align: right; }
  .doc-title h1 { margin: 0; font-size: 16px; letter-spacing: 1px; }
  .doc-title small { display: block; font-size: 9.5px; color: #444; margin-top: 2px; }
  .code svg { height: 42px; width: 200px; display: block; margin-left: auto; margin-top: 4px; }
  .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; }
  .meta div { border: 1px solid #ccc; border-radius: 4px; padding: 6px 8px; }
  .meta small { display: block; font-size: 8.5px; color: #666; text-transform: uppercase; letter-spacing: .4px; }
  .meta strong { font-size: 11.5px; }
  .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 10px 0 12px; line-height: 1.5; }
  .parties h4 { margin: 0 0 3px; font-size: 10px; text-transform: uppercase; letter-spacing: .5px; color: #444; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #222; padding: 5px 6px; vertical-align: top; font-size: 10.5px; }
  th { background: #ececec; text-align: center; font-size: 9.5px; }
  td.c { text-align: center; } td.r { text-align: right; white-space: nowrap; }
  tr.total td { font-weight: 700; background: #f4f4f4; }
  .sku { color: #555; font-size: 9px; }
  .box { width: 14px; height: 14px; border: 1.5px solid #111; display: inline-block; }
  .words { border: 1px solid #222; border-top: 0; padding: 6px; }
  .sign { border: 1px solid #222; border-top: 0; padding: 6px 8px; text-align: right; min-height: 64px; }
  .sign strong { display: block; margin-bottom: 28px; }
  .note { margin-top: 10px; font-size: 9.5px; color: #444; line-height: 1.5; }
  .packed { margin-top: 16px; display: flex; align-items: center; gap: 22px; font-size: 11px; }
  .packed label { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 12px; }
  .packed .box { width: 18px; height: 18px; border-width: 2px; }
  .fine { margin-top: 14px; font-size: 8.5px; color: #666; text-align: center; }
`;

const wrap = (title, pages) => `<!doctype html><html lang="en"><head><meta charset="utf-8" />
<title>${esc(title)}</title><style>${STYLE}</style></head><body>${pages.join('')}</body></html>`;

/** What to pack: items and quantities, no prices. */
export function packingSlipHtml(order) {
  const no = orderNo(order);
  const to = customer(order);
  const isCod = String(order?.payment_method || '').toLowerCase() === 'cod';
  const code = barcodeSvg(no, { height: 42, unit: 1.2 });
  const pages = bySeller(order).map((group) => {
    const count = group.items.reduce((s, i) => s + num(i.quantity), 0);
    const rows = group.items
      .map(
        (item, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td><strong>${esc(item.title)}</strong><br /><span class="sku">SKU: ${esc(item.sku || '—')}</span></td>
        <td class="c"><strong style="font-size:13px">${num(item.quantity)}</strong></td>
        <td class="c"><span class="box"></span></td>
      </tr>`,
      )
      .join('');
    return `<section class="page">
      <div class="head">
        <div class="brand"><img src="${logoUrl}" alt="MeChitrakar" /><div class="logo">MeChitrakar<small>mechitrakar.com</small></div></div>
        <div class="doc-title"><h1>PACKING SLIP</h1><small>Order ${esc(no)}</small><div class="code">${code}</div></div>
      </div>
      <div class="meta">
        <div><small>Order date</small><strong>${esc(dateLabel(order?.placed_at))}</strong></div>
        <div><small>Payment</small><strong>${isCod ? 'Cash on delivery' : 'Prepaid'}</strong></div>
        <div><small>Items</small><strong>${count}</strong></div>
        <div><small>Shipped by</small><strong>${order?.fulfillment_by === 'mechitrakar' ? 'MeChitrakar' : 'Seller'}</strong></div>
      </div>
      <div class="parties">
        <div><h4>Ship to</h4>${to.html}</div>
        <div><h4>Packed by</h4><strong>${esc(sellerLabel(group))}</strong><br />${pickupHtml(group.seller)}</div>
      </div>
      <table>
        <thead><tr><th style="width:34px">#</th><th>Item</th><th style="width:60px">Qty</th><th style="width:60px">Packed</th></tr></thead>
        <tbody>${rows}<tr class="total"><td></td><td>Total items</td><td class="c">${count}</td><td></td></tr></tbody>
      </table>
      <div class="packed">
        <label><span class="box"></span> Packed</label>
        <span>Packed by: ____________________</span>
        <span>Date: ______________</span>
      </div>
      <p class="fine">Thank you for shopping on mechitrakar.com. This slip lists items only; the invoice has the prices.</p>
    </section>`;
  });
  return wrap(`Packing slip ${no}`, pages);
}

/** GST tax invoice, one per seller. CGST+SGST within a state, IGST across states. */
export function invoiceHtml(order) {
  const no = orderNo(order);
  const to = customer(order);
  const groups = bySeller(order);
  const isCod = String(order?.payment_method || '').toLowerCase() === 'cod';
  const pages = groups.map((group, index) => {
    const s = group.seller;
    const intra = sameState(s.state || s.pickup_state, to.state);
    let net = 0;
    let tax = 0;
    const rows = group.items.map((item, i) => {
      const qty = num(item.quantity) || 1;
      const lineNet = num(item.line_subtotal) || num(item.unit_price) * qty;
      const lineTax = num(item.tax_amount);
      const rate = num(item.gst_rate);
      net += lineNet;
      tax += lineTax;
      const split = intra && rate > 0;
      return `<tr>
        <td class="c">${i + 1}</td>
        <td><strong>${esc(item.title)}</strong><br /><span class="sku">SKU: ${esc(item.sku || '—')}</span></td>
        <td class="c">${esc(item.hsn_code || '—')}</td>
        <td class="r">${money(lineNet / qty)}</td>
        <td class="c">${qty}</td>
        <td class="r">${money(lineNet)}</td>
        <td class="c">${split ? `CGST ${rate / 2}%<br />SGST ${rate / 2}%` : rate > 0 ? `IGST ${rate}%` : '0%'}</td>
        <td class="r">${split ? `${money(lineTax / 2)}<br />${money(lineTax / 2)}` : money(lineTax)}</td>
        <td class="r">${money(lineNet + lineTax)}</td>
      </tr>`;
    });
    // Shipping is charged by MeChitrakar, so it goes on a single-seller invoice only.
    const shipping = groups.length === 1 && order?.fulfillment_by === 'mechitrakar' ? num(order?.shipping_total) : 0;
    if (shipping > 0) {
      net += shipping;
      rows.push(`<tr><td></td><td>Shipping charges</td><td class="c">—</td><td class="r">${money(shipping)}</td><td class="c">1</td>
        <td class="r">${money(shipping)}</td><td class="c">—</td><td class="r">${money(0)}</td><td class="r">${money(shipping)}</td></tr>`);
    }
    const total = net + tax;
    return `<section class="page">
      <div class="head">
        <div class="brand"><img src="${logoUrl}" alt="MeChitrakar" /><div class="logo">MeChitrakar<small>mechitrakar.com</small></div></div>
        <div class="doc-title"><h1>TAX INVOICE</h1><small>${s.gstin ? 'Original for recipient' : 'Bill of supply / cash memo · Original for recipient'}</small></div>
      </div>
      <div class="meta">
        <div><small>Invoice no.</small><strong>${esc(invoiceNo(order, index, groups.length))}</strong></div>
        <div><small>Invoice date</small><strong>${esc(dateLabel(order?.placed_at))}</strong></div>
        <div><small>Order no.</small><strong>${esc(no)}</strong></div>
        <div><small>Payment</small><strong>${isCod ? 'Cash on delivery' : 'Prepaid'}</strong></div>
      </div>
      <div class="parties">
        <div>
          <h4>Sold by</h4><strong>${esc(sellerLabel(group))}</strong><br />${registeredHtml(s)}
          ${s.gstin ? `<br /><strong>GSTIN:</strong> ${esc(s.gstin)}` : ''}
          ${s.pan ? `<br /><strong>PAN:</strong> ${esc(s.pan)}` : ''}
        </div>
        <div><h4>Billed and shipped to</h4>${to.html}
          ${to.state ? `<br /><strong>Place of supply:</strong> ${esc(to.state)}` : ''}</div>
      </div>
      <table>
        <thead><tr>
          <th style="width:28px">#</th><th>Description</th><th>HSN</th><th>Unit price</th><th>Qty</th>
          <th>Taxable value</th><th>Tax rate</th><th>Tax</th><th>Total</th>
        </tr></thead>
        <tbody>${rows.join('')}
          <tr class="total"><td colspan="5" style="text-align:left">TOTAL</td><td class="r">${money(net)}</td><td></td>
          <td class="r">${money(tax)}</td><td class="r">${money(total)}</td></tr>
        </tbody>
      </table>
      <div class="words"><strong>Amount in words:</strong> ${esc(amountInWords(total))}</div>
      <div class="sign"><strong>For ${esc(sellerLabel(group))}</strong>Authorised signatory</div>
      <p class="note">${isCod ? `Cash on delivery: collect ${money(total)}.` : 'Paid online.'}
        ${order?.fulfillment_by === 'mechitrakar' ? 'Fulfilled by MeChitrakar.' : 'Shipped by the seller.'}
        Whether tax is payable on reverse charge: No.</p>
      <p class="fine">This is a computer generated invoice and needs no signature. Sold on mechitrakar.com.</p>
    </section>`;
  });
  return wrap(`Invoice ${no}`, pages);
}

/** Prints an HTML document through a hidden frame (the browser's print dialog, where "Save as PDF" also works). */
export function printHtml(html, title = 'Document') {
  if (typeof document === 'undefined') return false;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.title = title;
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const doc = frame.contentWindow?.document;
  if (!doc) {
    frame.remove();
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  // Print once the logo has been drawn (at most 2 s), so it is never missing.
  const images = [...doc.images].map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()));
  const ready = Promise.race([Promise.all(images), new Promise((resolve) => setTimeout(resolve, 2000))]);
  ready.then(() =>
    setTimeout(() => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } finally {
        setTimeout(() => frame.remove(), 60000);
      }
    }, 100),
  );
  return true;
}

export const printPackingSlip = (order) => printHtml(packingSlipHtml(order), `Packing slip ${orderNo(order)}`);
export const printInvoice = (order) => printHtml(invoiceHtml(order), `Invoice ${orderNo(order)}`);