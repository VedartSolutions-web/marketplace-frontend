// GST helpers shared by the profile, product form and admin pages.

/** GST 2.0 rates (from 22 Sep 2025): 0, 3 (jewellery), 5, 18 and 40. */
export const CURRENT_GST_RATES = [0, 3, 5, 18, 40];

/** Rate options for a select; keeps an old 12% / 28% value visible so it can be changed. */
export function rateOptions(current) {
  const n = Number(current);
  const list = CURRENT_GST_RATES.map((r) => ({ value: r, label: `${r}%` }));
  if (current !== '' && current !== null && current !== undefined && Number.isFinite(n) && !CURRENT_GST_RATES.includes(n)) {
    list.push({ value: n, label: `${n}% (old)` });
    list.sort((a, b) => a.value - b.value);
  }
  return list;
}

export const isOldRate = (rate) =>
  rate !== '' && rate !== null && rate !== undefined && !CURRENT_GST_RATES.includes(Number(rate));

const inrShort = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/** GST rate of a product type at a selling price (per piece, excl. GST). */
export function rateFor(type, price) {
  if (!type) return null;
  if (type.price_limit === null || type.price_limit === undefined || type.gst_rate_above === null || type.gst_rate_above === undefined) {
    return Number(type.gst_rate);
  }
  return Number(price) > Number(type.price_limit) ? Number(type.gst_rate_above) : Number(type.gst_rate);
}

/** "5%" or "5% up to ₹2,500 · 18% above" */
export function rateLabel(type) {
  if (!type) return '';
  if (type.price_limit === null || type.price_limit === undefined) return `${type.gst_rate}%`;
  return `${type.gst_rate}% up to ${inrShort(type.price_limit)} · ${type.gst_rate_above}% above`;
}
