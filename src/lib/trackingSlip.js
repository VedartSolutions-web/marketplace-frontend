import { barcodeSvg } from './barcode.js';

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const num = (value) => Number(value || 0);
const money = (value) => `₹${num(value).toFixed(2)}`;

function dateLabel(value, short = false) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', short
    ? { day: '2-digit', month: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Shopify orders carry Shopify's own display number (#1042) as the order
 * number, so that is what the slip barcode encodes for them. Website orders
 * encode their marketplace number (MM-…). A courier AWB, when the seller
 * enters one, takes precedence over both.
 */
export function slipReference(order, trackingNumber = '') {
  const awb = String(trackingNumber || order?.tracking_number || '').trim();
  if (awb) return { code: awb, source: 'courier' };
  return {
    code: String(order?.order_number || `ORDER-${order?.id || ''}`),
    source: order?.source === 'shopify' ? 'shopify' : 'marketplace',
  };
}

// ---- amount in words (Indian numbering) -----------------------------------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven',
  'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below1000(n) {
  const parts = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ''));
  else if (n > 0) parts.push(ONES[n]);
  return parts.join(' ');
}

function wholeInWords(n) {
  if (n === 0) return 'Zero';
  const units = [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']];
  const out = [];
  for (const [size, label] of units) {
    if (n >= size) {
      out.push(`${below1000(Math.floor(n / size))} ${label}`);
      n %= size;
    }
  }
  if (n > 0) out.push(below1000(n));
  return out.join(' ');
}

export function amountInWords(amount) {
  const total = Math.round(num(amount) * 100);
  const rupees = Math.floor(total / 100);
  const paise = total % 100;
  return `${wholeInWords(rupees)}${paise ? ` and ${wholeInWords(paise)} Paise` : ''} only`;
}

const sameState = (a, b) =>
  Boolean(a && b) && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

const joinLines = (...parts) => parts.filter(Boolean).map(esc).join('<br />');

export function trackingSlipHtml(order, { trackingNumber = '', carrier = '', sellerName = '' } = {}) {
  const carrierName = String(carrier || order?.tracking_carrier || '').trim();
  const reference = slipReference(order, trackingNumber);
  const address = order?.shipping_address || {};
  const items = order?.items || [];
  const isCod = String(order?.payment_method || '').toLowerCase() === 'cod';
  const isShopify = order?.source === 'shopify';

  const seller = items.find((i) => i.seller_business)?.seller_business || {};
  const sellerLabel = seller.name || sellerName || items.find((i) => i.seller_name)?.seller_name || '';
  const sellerState = seller.state || seller.pickup_state;
  const customerState = address.state || address.province;
  const intraState = sameState(sellerState, customerState);

  const orderNo = String(order?.order_number || `ORDER-${order?.id || ''}`);
  const invoiceNo = `INV-${orderNo.replace(/^#/, '')}`;
  const invoiceDate = dateLabel(order?.placed_at);

  // ---- invoice lines -------------------------------------------------------
  let netTotal = 0;
  let taxTotal = 0;
  let grandTotal = 0;
  const lines = items.map((item, index) => {
    const qty = num(item.quantity) || 1;
    const net = num(item.line_subtotal) || num(item.unit_price) * qty;
    const tax = num(item.tax_amount);
    const rate = num(item.gst_rate);
    const total = net + tax;
    netTotal += net;
    taxTotal += tax;
    grandTotal += total;
    const split = intraState && rate > 0;
    const taxType = split ? 'CGST<br />SGST' : rate > 0 ? 'IGST' : '—';
    const taxRate = split ? `${rate / 2}%<br />${rate / 2}%` : rate > 0 ? `${rate}%` : '0%';
    const taxAmt = split ? `${money(tax / 2)}<br />${money(tax / 2)}` : money(tax);
    return `<tr>
      <td class="c">${index + 1}</td>
      <td><strong>${esc(item.title)}</strong><br /><span class="sku">SKU: ${esc(item.sku || '—')}</span></td>
      <td class="r">${money(net / qty)}</td>
      <td class="c">${qty}</td>
      <td class="r">${money(net)}</td>
      <td class="c">${taxRate}</td>
      <td class="c">${taxType}</td>
      <td class="r">${taxAmt}</td>
      <td class="r">${money(total)}</td>
    </tr>`;
  });

  const shipping = num(order?.shipping_total);
  if (shipping > 0 && order?.fulfillment_by === 'mechitrakar') {
    netTotal += shipping;
    grandTotal += shipping;
    lines.push(`<tr>
      <td></td><td>Shipping Charges</td><td class="r">${money(shipping)}</td><td class="c">1</td>
      <td class="r">${money(shipping)}</td><td class="c">0%</td><td class="c">—</td>
      <td class="r">${money(0)}</td><td class="r">${money(shipping)}</td>
    </tr>`);
  }

  const itemCount = items.reduce((sum, item) => sum + num(item.quantity), 0);
  const cityLine = [address.city, address.state || address.province, address.pincode || address.zip]
    .filter(Boolean)
    .join(', ');
  const pin = address.pincode || address.zip || '';
  const phone = address.phone || order?.customer_phone || '';
  const customerName = address.name || order?.customer_name || 'Customer';

  const shipToHtml = `<strong>${esc(customerName)}</strong><br />${joinLines(
    address.line1,
    address.line2,
    cityLine,
    address.country || 'India',
  )}${phone ? `<br />Phone: ${esc(phone)}` : ''}`;

  const fromAddress = [
    seller.pickup_address || seller.address,
    [seller.pickup_city || seller.city, seller.pickup_state || seller.state, seller.pickup_pincode || seller.pincode]
      .filter(Boolean)
      .join(', '),
    'India',
  ];
  const soldByAddress = [
    seller.address || seller.pickup_address,
    [seller.city || seller.pickup_city, seller.state || seller.pickup_state, seller.pincode || seller.pickup_pincode]
      .filter(Boolean)
      .join(', '),
    'IN',
  ];

  const awbBarcode = barcodeSvg(reference.code, { height: 70, unit: 1.6 });
  const orderBarcode = barcodeSvg(orderNo, { height: 40, unit: 1 });

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Packing slip ${esc(reference.code)}</title>
<style>
  @page { size: A4 landscape; margin: 6mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: Arial, Helvetica, "Segoe UI", sans-serif;
    color: #000;
    background: #fff;
    font-size: 10px;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  .sheet { display: flex; width: 100%; min-height: 190mm; border: 1px dashed #000; }
  .panel { width: 50%; padding: 5mm 5mm 4mm; position: relative; }
  .panel + .panel { border-left: 1px dashed #000; }

  /* ===== left: shipping label ===== */
  .top { display: flex; gap: 8px; }
  .top__code { flex: 1.35; min-width: 0; }
  .top__code svg { width: 100%; height: 62px; display: block; }
  .awb { font-size: 11px; font-weight: 700; margin-top: 3px; letter-spacing: .4px; }
  .top__boxes { flex: 1; display: grid; gap: 4px; align-content: start; }
  .box { border: 1.5px solid #000; text-align: center; padding: 3px 4px; }
  .box--lg { font-size: 19px; font-weight: 800; line-height: 1.1; padding: 5px 4px; }
  .box--md { font-size: 15px; font-weight: 700; padding: 4px; }
  .box small { display: block; font-size: 8px; font-weight: 600; letter-spacing: .5px; }
  .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
  .ship-to { margin-top: 8px; font-size: 11px; line-height: 1.45; }
  .ship-to .lbl { font-size: 12px; font-weight: 700; }
  .stations { display: flex; margin: 8px 0 4px auto; width: 78%; border: 1.5px solid #000; }
  .stations div { flex: 1; text-align: center; border-left: 1.5px solid #000; }
  .stations div:first-child { border-left: 0; }
  .stations small { display: block; font-size: 7px; letter-spacing: .5px; padding: 1px 0; }
  .stations strong { display: block; font-size: 13px; padding: 3px 2px; white-space: nowrap; }
  .stations .dark { background: #000; color: #fff; }
  .orderid { font-size: 11px; font-weight: 700; border-bottom: 2px solid #000; padding: 6px 0 3px; margin-top: 4px; }
  .from { display: flex; gap: 8px; margin-top: 8px; align-items: flex-start; }
  .from__text { flex: 1; font-size: 10px; line-height: 1.4; }
  .from__text strong { font-size: 10.5px; }
  .from__code { width: 38%; text-align: center; }
  .from__code svg { width: 100%; height: 40px; display: block; }
  .from__code span { font-size: 8px; display: block; margin-top: 2px; }
  .declare { font-size: 9px; margin: 10px 0 4px; }
  table.decl, table.inv { width: 100%; border-collapse: collapse; }
  table.decl th, table.decl td { border: 1px solid #000; padding: 3px 4px; font-size: 8.5px; text-align: left; }
  table.decl th { font-weight: 700; }
  .label-foot { position: absolute; left: 5mm; right: 5mm; bottom: 4mm; display: flex; justify-content: space-between; align-items: flex-end; }
  .big { font-size: 17px; font-weight: 800; border: 2px solid #000; padding: 1px 6px; letter-spacing: 1px; }
  .soldon { font-size: 9px; margin-top: 3px; }
  .by { font-size: 18px; font-weight: 800; letter-spacing: 3px; }

  /* ===== right: tax invoice ===== */
  .inv-head { display: flex; justify-content: space-between; align-items: flex-start; }
  .logo { font-size: 19px; font-weight: 800; letter-spacing: 1.5px; }
  .logo small { display: block; font-size: 8px; font-weight: 500; letter-spacing: .5px; color: #444; }
  .inv-title { text-align: right; font-size: 10px; font-weight: 700; }
  .inv-title small { display: block; font-weight: 400; font-size: 9px; }
  .two { display: flex; justify-content: space-between; gap: 10px; margin-top: 10px; font-size: 9px; line-height: 1.45; }
  .two > div { flex: 1; }
  .two .right { text-align: right; }
  .two h4 { margin: 0 0 1px; font-size: 9.5px; }
  .ids { display: flex; justify-content: space-between; margin-top: 8px; font-size: 9px; line-height: 1.5; }
  .ids .right { text-align: right; }
  table.inv { margin-top: 8px; }
  table.inv th, table.inv td { border: 1px solid #000; padding: 3px 4px; font-size: 8.5px; vertical-align: top; }
  table.inv th { background: #e6e6e6; font-weight: 700; text-align: center; }
  table.inv td.c { text-align: center; }
  table.inv td.r { text-align: right; white-space: nowrap; }
  table.inv tr.total td { font-weight: 700; background: #f2f2f2; }
  .sku { color: #555; font-size: 8px; }
  .words { border: 1px solid #000; border-top: 0; padding: 4px 6px; font-size: 9px; }
  .words strong { display: block; }
  .sign { border: 1px solid #000; border-top: 0; padding: 5px 6px 4px; text-align: right; font-size: 9px; min-height: 52px; }
  .sign strong { display: block; margin-bottom: 20px; }
  .fine { margin-top: 8px; font-size: 7.5px; color: #555; text-align: center; line-height: 1.4; }
</style>
</head>
<body>
<div class="sheet">

  <!-- ============ SHIPPING LABEL ============ -->
  <section class="panel">
    <div class="top">
      <div class="top__code">
        ${awbBarcode}
        <div class="awb">${reference.source === 'courier' ? 'AWB' : isShopify ? 'SHOPIFY' : 'ORDER'} ${esc(reference.code)}</div>
      </div>
      <div class="top__boxes">
        <div class="box box--lg">${esc((carrierName || 'SELLER').toUpperCase().slice(0, 14))}</div>
        <div class="row2">
          <div class="box"><small>QTY</small><strong>${itemCount}</strong></div>
          <div class="box"><small>DATE</small><strong>${esc(dateLabel(order?.placed_at, true))}</strong></div>
        </div>
        <div class="box box--md">${isCod ? `COD ${money(grandTotal)}` : 'PREPAID'}</div>
      </div>
    </div>

    <div class="ship-to"><span class="lbl">Ship To:</span><br />${shipToHtml}</div>

    <div class="stations">
      <div><small>PINCODE</small><strong>${esc(pin || '—')}</strong></div>
      <div class="dark"><small>CITY</small><strong>${esc((address.city || '—').toUpperCase().slice(0, 10))}</strong></div>
      <div><small>STATE</small><strong>${esc(String(customerState || '—').toUpperCase().slice(0, 12))}</strong></div>
    </div>

    <div class="orderid">Order Id: ${esc(orderNo)}</div>

    <div class="from">
      <div class="from__text">
        <strong>Ship From:</strong><br />
        ${esc(sellerLabel || 'Seller')}<br />
        <strong>Return Address:</strong><br />
        ${joinLines(...fromAddress)}
        ${seller.pickup_phone || seller.phone ? `<br />Phone: ${esc(seller.pickup_phone || seller.phone)}` : ''}
      </div>
      <div class="from__code">${orderBarcode}<span>Scan order</span></div>
    </div>

    <p class="declare">Customer Self Declaration : The goods sold are intended for end user consumption. Not for resale.</p>
    <table class="decl">
      <thead><tr><th>#</th><th>SELLER</th><th>GSTIN</th><th>INVOICE#</th><th>DATE</th><th>ITEM TYPE</th></tr></thead>
      <tbody><tr>
        <td>1</td><td>${esc(sellerLabel || '—')}</td><td>${esc(seller.gstin || '—')}</td>
        <td>${esc(invoiceNo)}</td><td>${esc(invoiceDate)}</td><td>Goods</td>
      </tr></tbody>
    </table>

    <div class="label-foot">
      <div><div class="big">${esc((reference.source === 'courier' && carrierName ? carrierName : 'MeChitrakar').toUpperCase().slice(0, 14))}</div>
      <div class="soldon">Sold on: shop.mechitrakar.com</div></div>
      <div class="by">${order?.fulfillment_by === 'mechitrakar' ? 'MeChitrakar' : 'SELLER'}</div>
    </div>
  </section>

  <!-- ============ TAX INVOICE ============ -->
  <section class="panel">
    <div class="inv-head">
      <div class="logo">MeChitrakar<small>shop.mechitrakar.com</small></div>
      <div class="inv-title">Tax Invoice/Bill of Supply/Cash Memo<small>(Triplicate for Supplier)</small></div>
    </div>

    <div class="two">
      <div>
        <h4>Sold By :</h4>
        <strong>${esc(sellerLabel || '—')}</strong><br />
        ${joinLines(...soldByAddress)}
        ${seller.pan ? `<br /><br /><strong>PAN No:</strong> ${esc(seller.pan)}` : ''}
        ${seller.gstin ? `<br /><strong>GST Registration No:</strong> ${esc(seller.gstin)}` : ''}
      </div>
      <div class="right">
        <h4>Billing Address :</h4>
        ${shipToHtml}
        <br /><br />
        <h4>Shipping Address :</h4>
        ${shipToHtml}
      </div>
    </div>

    <div class="ids">
      <div>
        <strong>Order Number:</strong> ${esc(orderNo)}<br />
        <strong>Order Date:</strong> ${esc(invoiceDate)}
      </div>
      <div class="right">
        <strong>Invoice Number :</strong> ${esc(invoiceNo)}<br />
        <strong>Invoice Date :</strong> ${esc(invoiceDate)}
        ${reference.source === 'courier' ? `<br /><strong>${esc(carrierName || 'Tracking')} AWB :</strong> ${esc(reference.code)}` : ''}
      </div>
    </div>

    <table class="inv">
      <thead>
        <tr>
          <th>Sl.<br />No</th><th>Description</th><th>Unit<br />Price</th><th>Qty</th><th>Net<br />Amount</th>
          <th>Tax<br />Rate</th><th>Tax<br />Type</th><th>Tax<br />Amount</th><th>Total<br />Amount</th>
        </tr>
      </thead>
      <tbody>
        ${lines.join('')}
        <tr class="total">
          <td colspan="7" style="text-align:left">TOTAL:</td>
          <td class="r">${money(taxTotal)}</td>
          <td class="r">${money(grandTotal)}</td>
        </tr>
      </tbody>
    </table>
    <div class="words"><strong>Amount in Words:</strong>${esc(amountInWords(grandTotal))}</div>
    <div class="sign"><strong>For ${esc(sellerLabel || 'Seller')}:</strong>Authorized Signatory</div>

    <p class="fine">
      ${isCod ? 'Payment: Cash on delivery — collect ' + money(grandTotal) + '.' : 'Payment: Prepaid.'}
      ${order?.fulfillment_by === 'mechitrakar' ? 'Fulfilled by Mechitrakar.' : 'Seller fulfilled.'}
      This is a computer generated document. If undeliverable, return to the seller. Support: shop.mechitrakar.com
    </p>
  </section>

</div>
</body>
</html>`;
}

// ---- PDF (always a real A4 landscape page) --------------------------------
// Browser print dialogs and some "Print to PDF" drivers turn a landscape layout
// into a portrait page with rotated content. Building the PDF ourselves
// guarantees a horizontal A4 page everywhere.
const PAGE_W = 297; // mm, A4 landscape
const PAGE_H = 210;
const MARGIN = 6;

export async function trackingSlipPdfBlob(order, options = {}) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-12000px;top:0;width:1077px;height:820px;border:0;';
  document.body.appendChild(frame);
  try {
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(trackingSlipHtml(order, options));
    doc.close();
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (doc.fonts?.ready) await doc.fonts.ready;

    const canvas = await html2canvas(doc.body, {
      scale: 3,
      backgroundColor: '#ffffff',
      useCORS: true,
      windowWidth: 1077,
    });

    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const maxW = PAGE_W - MARGIN * 2;
    const maxH = PAGE_H - MARGIN * 2;
    const ratio = canvas.width / canvas.height;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.96), 'JPEG', MARGIN, MARGIN, w, h);
    return pdf.output('blob');
  } finally {
    frame.remove();
  }
}

const slipFileName = (order) =>
  `packing-slip-${String(order?.order_number || order?.id || 'order').replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`;

/** Saves the slip as a landscape PDF. */
export async function downloadTrackingSlipPdf(order, options = {}) {
  const blob = await trackingSlipPdfBlob(order, options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = slipFileName(order);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

/**
 * Opens the landscape PDF in a new tab, ready to print. The tab is opened
 * straight from the click so pop-up blockers allow it; if it still fails the
 * slip is printed the old way.
 */
export async function printTrackingSlip(order, options = {}) {
  if (typeof document === 'undefined') return false;
  const tab = window.open('', '_blank');
  try {
    const blob = await trackingSlipPdfBlob(order, options);
    const url = URL.createObjectURL(blob);
    if (tab) {
      tab.location.href = url;
    } else {
      window.location.assign(url);
    }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    return true;
  } catch (err) {
    if (tab) tab.close();
    return printTrackingSlipDirect(order, options);
  }
}

/** Fallback: prints through a hidden same-origin iframe (browser print dialog). */
export function printTrackingSlipDirect(order, options = {}) {
  if (typeof document === 'undefined') return false;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.title = 'Packing slip';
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