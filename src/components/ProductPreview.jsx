import { useEffect, useMemo, useState } from 'react';
import { assetUrl, inr } from '../api.js';
import { Badge, Icon } from './UI.jsx';

const comboKey = (values) => values.map((v) => String(v).trim().toLowerCase()).join('\u0001');

const chip = (active) => ({
  padding: '5px 11px',
  borderRadius: 999,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: 'pointer',
  border: `1.5px solid ${active ? 'var(--ink)' : 'var(--line-strong)'}`,
  background: active ? 'var(--ink)' : 'var(--surface)',
  color: active ? '#fff' : 'var(--ink-2)',
});

const sectionTitle = {
  fontSize: 11,
  letterSpacing: 0.6,
  textTransform: 'uppercase',
  color: 'var(--muted)',
  fontWeight: 700,
  margin: 0,
};

/**
 * Live "how will this look" card for the product form. It mirrors everything
 * the seller has typed so far: images, title, price, options, stock, details,
 * tags and metafields.
 *
 * props: form, hasVariants, options [{name, values}], variants, categoryName,
 *        shippingLabel, metafieldRows [{label, value}]
 */
export default function ProductPreview({
  form,
  hasVariants,
  options = [],
  variants = [],
  categoryName,
  shippingLabel,
  metafieldRows = [],
}) {
  const images = form.images || [];
  const [shot, setShot] = useState(0);
  const [picked, setPicked] = useState([]); // chosen value per option
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (shot >= images.length) setShot(0);
  }, [images.length, shot]);

  // Default selection = first variant; follow along when options change.
  useEffect(() => {
    if (!hasVariants || !variants.length) return;
    const stillValid = picked.length === options.length && variants.some((v) => comboKey(v.option_values) === comboKey(picked));
    if (!stillValid) setPicked(variants[0].option_values);
  }, [hasVariants, variants, options.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = useMemo(() => {
    if (!hasVariants) return null;
    return variants.find((v) => comboKey(v.option_values) === comboKey(picked)) || variants[0] || null;
  }, [hasVariants, variants, picked]);

  const selectOption = (index, value) => {
    const base = picked.length ? picked : variants[0]?.option_values || [];
    setPicked(base.map((v, i) => (i === index ? value : v)));
  };

  const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  const price = hasVariants ? num(active?.price) : num(form.price);
  const compare = hasVariants ? num(active?.compare_at_price) : num(form.compare_at_price);
  const stock = hasVariants ? num(active?.stock) : num(form.stock);
  const sku = hasVariants ? active?.sku : form.sku;
  const weight = hasVariants ? active?.weight_grams : form.weight_grams;
  const discount = price !== null && compare !== null && compare > price ? Math.round((1 - price / compare) * 100) : 0;

  const prices = hasVariants ? variants.map((v) => num(v.price)).filter((p) => p !== null) : [];
  const range = prices.length > 1 && Math.min(...prices) !== Math.max(...prices)
    ? `${inr(Math.min(...prices))} – ${inr(Math.max(...prices))}`
    : null;
  const totalStock = hasVariants ? variants.reduce((sum, v) => sum + (num(v.stock) || 0), 0) : stock;

  const stockBadge =
    stock === null ? null : stock <= 0
      ? { text: 'Out of stock', color: 'var(--danger)', bg: 'var(--danger-soft)' }
      : stock <= 5
        ? { text: `Only ${stock} left`, color: 'var(--warn)', bg: 'var(--warn-soft)' }
        : { text: 'In stock', color: 'var(--ok)', bg: 'var(--ok-soft)' };

  const tags = String(form.tags || '').split(',').map((t) => t.trim()).filter(Boolean);
  const specs = [
    ['Category', categoryName],
    ['Brand', form.vendor],
    ['Type', form.product_type],
    ['SKU', sku],
    ['Weight', weight ? `${weight} g` : ''],
    ['GST', form.gst_rate !== '' && form.gst_rate !== undefined ? `${form.gst_rate}%` : ''],
    ['Shipping', shippingLabel],
    ...metafieldRows.map((m) => [m.label, m.value]),
  ].filter(([, value]) => value !== '' && value !== undefined && value !== null);

  const empty = !form.title;

  return (
    <aside
      className="preview-card"
      aria-label="Storefront preview"
      style={{ maxHeight: 'calc(75vh - 0px)', overflowY: 'auto', scrollbarWidth: 'none' }}
    >
      <div className="card__head" style={{ padding: '12px 14px' }}>
        <h3 style={{ fontSize: 13 }}>Storefront preview</h3>
        <Badge status={form.status} />
      </div>

      {/* gallery */}
      <div style={{ position: 'relative' }}>
        {images[shot] ? (
          <img className="preview-card__img" src={assetUrl(images[shot])} alt="" />
        ) : (
          <div className="preview-card__img preview-card__img--empty" style={{ aspectRatio: '1 / 1' }}>
            <Icon name="box" size={38} />
          </div>
        )}
        {discount ? (
          <span
            style={{
              position: 'absolute', top: 10, left: 10, background: 'var(--brand)', color: '#fff',
              fontSize: 11.5, fontWeight: 700, padding: '4px 9px', borderRadius: 999,
            }}
          >
            {discount}% OFF
          </span>
        ) : null}
        {images.length > 1 ? (
          <span
            style={{
              position: 'absolute', bottom: 10, right: 10, background: 'rgba(15,23,32,.72)', color: '#fff',
              fontSize: 11, padding: '3px 8px', borderRadius: 999,
            }}
          >
            {shot + 1} / {images.length}
          </span>
        ) : null}
      </div>
      {images.length > 1 ? (
        <div style={{ display: 'flex', gap: 6, padding: '8px 14px 0', overflowX: 'auto' }}>
          {images.map((url, i) => (
            <button
              key={`${url}-${i}`}
              type="button"
              onClick={() => setShot(i)}
              aria-label={`Show image ${i + 1}`}
              style={{
                flex: '0 0 auto', width: 70, height: 46, padding: 0, borderRadius: 8, overflow: 'hidden', cursor: 'pointer',
                border: `2px solid ${i === shot ? 'var(--brand)' : 'transparent'}`, background: 'var(--surface-2)',
              }}
            >
              <img src={assetUrl(url)} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} />
            </button>
          ))}
        </div>
      ) : null}

      <div className="preview-card__body" style={{ gap: 10, padding: 14 }}>
        {form.vendor ? (
          <div style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 600, letterSpacing: 0.3, textTransform: 'uppercase' }}>
            {form.vendor}
          </div>
        ) : null}
        <h4 style={{ fontSize: 16, lineHeight: 1.35, margin: 0, color: empty ? 'var(--muted)' : 'inherit' }}>
          {form.title || 'Your product title'}
        </h4>

        {/* price */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 21, fontWeight: 800 }}>
              {range && !active ? range : price !== null ? inr(price) : '₹0'}
            </span>
            {compare !== null && compare > (price ?? 0) ? (
              <span style={{ textDecoration: 'line-through', color: 'var(--muted)', fontSize: 14 }}>{inr(compare)}</span>
            ) : null}
            {discount ? <span style={{ color: 'var(--ok)', fontSize: 12.5, fontWeight: 700 }}>Save {discount}%</span> : null}
          </div>
          {hasVariants && range ? (
            <div className="tiny muted" style={{ marginTop: -6 }}>Price range across variants: {range}</div>
          ) : null}
          <div className="tiny muted" style={{ marginTop: -6 }}>
            {form.gst_rate !== '' && form.gst_rate !== undefined ? `Includes ${form.gst_rate}% GST` : 'GST not set'}
          </div>
        </div>

        {/* options */}
        {hasVariants && options.some((o) => o.values.length) ? (
          <div style={{ display: 'grid', gap: 10 }}>
            {options.map((option, index) =>
              option.values.length ? (
                <div key={index} style={{ display: 'grid', gap: 6 }}>
                  <p style={sectionTitle}>
                    {option.name || `Option ${index + 1}`}
                    {picked[index] ? <span style={{ color: 'var(--ink)', textTransform: 'none', letterSpacing: 0 }}> · {picked[index]}</span> : null}
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {option.values.map((value) => (
                      <button
                        key={value}
                        type="button"
                        style={chip(picked[index] === value)}
                        onClick={() => selectOption(index, value)}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null,
            )}
            <div className="tiny muted">
              {variants.length} variant{variants.length === 1 ? '' : 's'} · {totalStock} in stock overall
            </div>
          </div>
        ) : null}

        {/* stock + shipping */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {stockBadge ? (
            <span style={{ background: stockBadge.bg, color: stockBadge.color, fontSize: 11.5, fontWeight: 700, padding: '4px 10px', borderRadius: 999 }}>
              {stockBadge.text}
            </span>
          ) : null}
          {shippingLabel ? <span className="badge badge--mechitrakar">{shippingLabel}</span> : null}
        </div>

        {/* description */}
        {form.description ? (
          <div>
            <p style={{ ...sectionTitle, marginBottom: 4 }}>Description</p>
            <p
              style={{
                margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--ink-2)', whiteSpace: 'pre-line',
                ...(more ? {} : { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }),
              }}
            >
              {form.description}
            </p>
            {form.description.length > 160 ? (
              <button type="button" className="link-btn" onClick={() => setMore((m) => !m)} style={{ marginTop: 2 }}>
                {more ? 'Show less' : 'Show more'}
              </button>
            ) : null}
          </div>
        ) : null}

        {/* tags */}
        {tags.length ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {tags.map((tag) => (
              <span key={tag} style={{ background: 'var(--surface-2)', border: '1px solid var(--line)', borderRadius: 6, fontSize: 11.5, padding: '2px 8px', color: 'var(--ink-2)' }}>
                #{tag}
              </span>
            ))}
          </div>
        ) : null}

        {/* specs + metafields */}
        {specs.length ? (
          <div>
            <p style={{ ...sectionTitle, marginBottom: 6 }}>Details</p>
            <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(80px, 36%) 1fr', rowGap: 6, columnGap: 10, fontSize: 12.5 }}>
              {specs.map(([label, value]) => (
                <div key={label} style={{ display: 'contents' }}>
                  <dt style={{ color: 'var(--muted)' }}>{label}</dt>
                  <dd style={{ margin: 0, fontWeight: 600, overflowWrap: 'anywhere' }}>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </div>
    </aside>
  );
}