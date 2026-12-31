import { Fragment, useEffect, useMemo, useState } from 'react';
import { formatMetafield, metafieldLabel } from '../lib/metafieldDisplay.js';
import { api, assetUrl, formatDate, inr } from '../api.js';
import { Badge, EmptyState, Field, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

const SHOPIFY_FILTERS = [
  { value: 'all', label: 'All listings' },
  { value: 'waiting', label: 'Waiting to publish' },
  { value: 'live', label: 'Live on channel' },
  { value: 'none', label: 'Not on Marketplace' },
  { value: 'rejected', label: 'Rejected' },
];

const REJECT_REASONS = [
  'Images are unclear, low quality or do not show the product',
  'Title or description is incomplete or misleading',
  'Wrong category or HSN code',
  'Price or stock looks incorrect',
  'Duplicate of an existing listing',
  'This product is not allowed on MeChitrakar',
];

const canReject = (items) => !items.some((i) => i.shopify_published_at) && !items.every((i) => i.rejected_at);

function ReviewBadge({ items }) {
  const rejected = items.find((i) => i.rejected_at);
  if (rejected) {
    return (
      <div style={{ marginTop: 4 }}>
        <Badge status="rejected">Rejected</Badge>
        <div className="reject-reason" title={rejected.rejection_reason}>
          {rejected.rejection_reason.length > 90 ? `${rejected.rejection_reason.slice(0, 90)}…` : rejected.rejection_reason}
        </div>
      </div>
    );
  }
  if (items.some((i) => i.shopify_published_at)) return null;
  return (
    <div style={{ marginTop: 4 }}>
      <Badge status="in_review">In review</Badge>
    </div>
  );
}

// Sellers create the Shopify product unpublished, so "on Shopify" alone says
// nothing about whether buyers can see it.
const shopifyState = (product) => {
  if (!product.shopify_product_id) return 'none';
  return product.shopify_published_at ? 'live' : 'waiting';
};

const publishLabel = (product) => {
  const state = shopifyState(product);
  if (state === 'none') return 'Publish to Marketplace';
  return state === 'live' ? 'Update on Marketplace' : 'Publish to channel';
};

/** Full label on wide screens, a short one on phones so the row fits. */
function BtnLabel({ full, short }) {
  return (
    <>
      <span className="lbl-full">{full}</span>
      <span className="lbl-short" aria-hidden="true">{short}</span>
    </>
  );
}
const publishShort = (product) => (shopifyState(product) === 'live' ? 'Update' : 'Publish');

/**
 * Rows of one seller that share a handle (and have options) are the variants of
 * a single product, so they are listed as one product — like in Shopify.
 */
function groupProducts(products) {
  const groups = new Map();
  for (const product of products) {
    const key = product.option_names?.length ? `${product.seller_id}:${product.handle}` : `single:${product.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(product);
  }
  return [...groups.entries()].map(([key, items]) => {
    const lead = items.find((i) => i.shopify_product_id) || items[0];
    const prices = items.map((i) => Number(i.price));
    return {
      key,
      items,
      lead,
      isGroup: items.length > 1,
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
      stock: items.reduce((sum, i) => sum + Number(i.stock || 0), 0),
      image: items.find((i) => i.image_url)?.image_url || '',
      anyActive: items.some((i) => i.status === 'active'),
      // One Shopify product backs the whole group: live if any variant is live.
      live: items.find((i) => i.shopify_published_at) || null,
    };
  });
}

export default function AdminProducts() {
  const toast = useToast();
  const [data, setData] = useState({ products: [], sellers: [] });
  const [connection, setConnection] = useState(null);
  const [mfNames, setMfNames] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', seller: 'all', shopify: 'all' });
  const [detail, setDetail] = useState(null);
  const [publishing, setPublishing] = useState(null);
  const [open, setOpen] = useState({});
  const [rejectTarget, setRejectTarget] = useState(null); // { title, items }
  const [reject, setReject] = useState({ reason: '', details: '' });
  const [rejecting, setRejecting] = useState(false);
  const [rejectError, setRejectError] = useState('');

  const openReject = (title, items) => {
    setReject({ reason: '', details: '' });
    setRejectError('');
    setRejectTarget({ title, items });
  };

  const submitReject = async () => {
    const other = reject.reason === '__other';
    const details = reject.details.trim();
    if (!reject.reason) return setRejectError('Choose a reason.');
    if (other && details.length < 5) return setRejectError('Write the reason for rejection.');
    const text = other ? details : details ? `${reject.reason}. ${details}` : reject.reason;
    setRejecting(true);
    setRejectError('');
    try {
      const result = await api('/admin/products/reject', {
        method: 'POST',
        body: { product_ids: rejectTarget.items.map((i) => i.id), reason: text },
      });
      toast.success(
        `“${rejectTarget.title}” rejected.${result.emailed ? ' The seller has been emailed the reason.' : ''}`,
      );
      setRejectTarget(null);
      setDetail(null);
      await load();
    } catch (err) {
      setRejectError(err.message);
    } finally {
      setRejecting(false);
    }
  };

  const load = async (next = filters) => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        search: next.search,
        seller: next.seller,
        shopify: next.shopify,
      });
      const [list, shopify] = await Promise.all([
        api(`/admin/products?${query.toString()}`),
        api('/admin/shopify').catch(() => null),
      ]);
      setData(list);
      setConnection(shopify);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Typing in the search box should not fire a request per keystroke.
    const timer = setTimeout(() => load(filters), 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.search, filters.seller, filters.shopify]);

  useEffect(() => {
    if (!detail || mfNames) return;
    api('/admin/shopify/metafield-definitions')
      .then((d) => setMfNames(Object.fromEntries((d.definitions || []).map((x) => [x.key, x.name]))))
      .catch(() => setMfNames({}));
  }, [detail, mfNames]);

  const configured = Boolean(connection?.configuration?.configured);
  const products = data.products || [];
  const groups = useMemo(() => groupProducts(products), [products]);

  const publish = async (product) => {
    setPublishing(product.id);
    try {
      const result = await api('/admin/shopify/push-products', {
        method: 'POST',
        body: { product_ids: [product.id], publish: true },
      });
      const row = result.results?.[0];
      if (!row?.ok) throw new Error(row?.error || 'Marketplace did not accept this product.');
      if (row.published) {
        toast.success(`“${product.title}” published to ${row.sales_channel || 'Marketplace'}.`);
      } else {
        toast.info(
          `“${product.title}” was saved on Marketplace but not published to a sales channel${
            row.warnings?.length ? `: ${row.warnings[0]}` : '.'
          }`,
        );
      }
      await load();
      // The row now reflects the Shopify ids; a modal left open would show stale state.
      setDetail((current) => (current && current.id === product.id ? null : current));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPublishing(null);
    }
  };

  const renderRow = (product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                        {product.image_url ? (
                          <img className="thumb" src={assetUrl(product.image_url)} alt="" loading="lazy" />
                        ) : (
                          <span className="thumb thumb--empty">
                            <Icon name="box" size={16} />
                          </span>
                        )}
                        <div>
                          <strong>{product.title}</strong>
                          {product.variant_label ? <div className="tiny">{product.variant_label}</div> : null}
                          <div className="tiny muted">
                            SKU {product.sku}
                            {product.category_name ? ` · ${product.category_name}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {product.seller_name || '—'}
                      <div className="tiny muted">{product.seller_email}</div>
                    </td>
                    <td>
                      <Badge status={product.status} />
                      <ReviewBadge items={[product]} />
                    </td>
                    <td className="table__num">{inr(product.price)}</td>
                    <td className="table__num">{product.stock}</td>
                    <td>
                      {shopifyState(product) === 'live' ? (
                        <>
                          <span className="badge badge--shopify">Live on channel</span>
                          <div className="tiny muted">
                            since {formatDate(product.shopify_published_at)}
                          </div>
                        </>
                      ) : shopifyState(product) === 'waiting' ? (
                        <>
                          <span className="badge badge--pending">Waiting to publish</span>
                          <div className="tiny muted">in Marketplace, not on the channel</div>
                        </>
                      ) : (
                        <>
                          <span className="badge badge--draft">Not on Marketplace</span>
                          <div className="tiny muted">no store copy yet</div>
                        </>
                      )}
                    </td>
                    <td>
                      <div className="row row-actions" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn--outline btn--sm"
                          onClick={() => setDetail(product)}
                        >
                          <BtnLabel full="View details" short="View" />
                        </button>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={!configured || publishing === product.id}
                          onClick={() => publish(product)}
                        >
                          {publishing === product.id ? 'Publishing…' : <BtnLabel full={publishLabel(product)} short={publishShort(product)} />}
                        </button>
                        {canReject([product]) ? (
                          <button
                            type="button"
                            className="btn btn--danger-outline btn--sm"
                            onClick={() => openReject(product.title, [product])}
                          >
                            Reject
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
  );

  const updateFilter = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Seller products</h2>
          <p>Every listing sellers have added. Review one, then publish it to your Marketplace sales channel.</p>
        </div>
        <div className="page__actions">
          <button type="button" className="btn btn--ghost" onClick={() => load()} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card__body">
          <div className="form-grid product-filters">
            <Field label="Search" htmlFor="product_search">
              <input
                id="product_search"
                className="input"
                value={filters.search}
                onChange={updateFilter('search')}
                placeholder="Title, SKU or brand"
              />
            </Field>
            <Field label="Seller" htmlFor="product_seller">
              <select id="product_seller" className="input" value={filters.seller} onChange={updateFilter('seller')}>
                <option value="all">All sellers</option>
                {(data.sellers || []).map((seller) => (
                  <option key={seller.id} value={seller.id}>
                    {seller.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Marketplace" htmlFor="product_shopify">
              <select id="product_shopify" className="input" value={filters.shopify} onChange={updateFilter('shopify')}>
                {SHOPIFY_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {!configured ? (
            <div className="alert alert--warn">
              <Icon name="info" size={17} />
              <p>
                Marketplace is not configured for this environment, so publishing is disabled. Add{' '}
                <code>SHOPIFY_SHOP_DOMAIN</code> and <code>SHOPIFY_ACCESS_TOKEN</code> to the backend{' '}
                <code>.env</code> to enable it.
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <h3>Catalogue</h3>
            <p>
              {groups.length} product(s)
              {products.length !== groups.length ? ` · ${products.length} variants` : ''} match these filters.
            </p>
          </div>
        </div>
        {loading && !products.length ? (
          <Spinner label="Loading products…" />
        ) : products.length === 0 ? (
          <EmptyState
            icon="box"
            title="No products match"
            text="Clear the filters or wait for sellers to add products."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Seller</th>
                  <th>Status</th>
                  <th className="table__num">Price</th>
                  <th className="table__num">Stock</th>
                  <th>Marketplace</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  if (!group.isGroup) return renderRow(group.items[0]);
                  const { lead } = group;
                  const expanded = Boolean(open[group.key]);
                  const state = shopifyState(group.live || lead);
                  const shared = group.live || lead;
                  return (
                    <Fragment key={group.key}>
                      <tr
                        style={{ cursor: 'pointer' }}
                        onClick={() => setOpen((o) => ({ ...o, [group.key]: !o[group.key] }))}
                      >
                        <td>
                          <div className="row" style={{ gap: 10, alignItems: 'center' }}>
                            {group.image ? (
                              <img className="thumb" src={assetUrl(group.image)} alt="" loading="lazy" />
                            ) : (
                              <span className="thumb thumb--empty"><Icon name="box" size={16} /></span>
                            )}
                            <div>
                              <strong>{lead.title}</strong>
                              <div className="tiny muted">
                                {expanded ? '▾' : '▸'} {group.items.length} variants
                                {lead.category_name ? ` · ${lead.category_name}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          {lead.seller_name || '—'}
                          <div className="tiny muted">{lead.seller_email}</div>
                        </td>
                        <td>
                          <Badge status={group.anyActive ? 'active' : lead.status} />
                          <ReviewBadge items={group.items} />
                        </td>
                        <td className="table__num">
                          {group.minPrice === group.maxPrice ? inr(group.minPrice) : `${inr(group.minPrice)} – ${inr(group.maxPrice)}`}
                        </td>
                        <td className="table__num">{group.stock}</td>
                        <td>
                          {state === 'live' ? (
                            <>
                              <span className="badge badge--shopify">Live on channel</span>
                              <div className="tiny muted">since {formatDate(shared.shopify_published_at)}</div>
                            </>
                          ) : state === 'waiting' ? (
                            <>
                              <span className="badge badge--pending">Waiting to publish</span>
                              <div className="tiny muted">in Marketplace, not on the channel</div>
                            </>
                          ) : (
                            <>
                              <span className="badge badge--draft">Not on Marketplace</span>
                              <div className="tiny muted">no store copy yet</div>
                            </>
                          )}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="row row-actions" style={{ gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn--outline btn--sm"
                              onClick={() => setDetail({ ...lead, __variants: group.items })}
                            >
                              <BtnLabel full="View details" short="View" />
                            </button>
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              disabled={!configured || publishing === lead.id}
                              onClick={() => publish(lead)}
                            >
                              {publishing === lead.id ? 'Publishing…' : <BtnLabel full={publishLabel(shared)} short={publishShort(shared)} />}
                            </button>
                            {canReject(group.items) ? (
                              <button
                                type="button"
                                className="btn btn--danger-outline btn--sm"
                                onClick={() => openReject(lead.title.split(' - ')[0], group.items)}
                              >
                                Reject
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                      {expanded
                        ? group.items.map((item) => (
                            <tr key={item.id} style={{ background: 'var(--surface-2)' }}>
                              <td style={{ paddingLeft: 56 }}>
                                <strong>{item.variant_label || item.title}</strong>
                                <div className="tiny muted">SKU {item.sku}</div>
                              </td>
                              <td />
                              <td><Badge status={item.status} /></td>
                              <td className="table__num">{inr(item.price)}</td>
                              <td className="table__num">{item.stock}</td>
                              <td />
                              <td />
                            </tr>
                          ))
                        : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        size="lg"
        title={detail?.title || 'Product details'}
        subtitle={detail ? `Sold by ${detail.seller_name || 'a seller'}${detail.__variants?.length > 1 ? ` · ${detail.__variants.length} variants` : ` · SKU ${detail.sku}`}` : ''}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDetail(null)}>
              Close
            </button>
            {detail && canReject(detail.__variants || [detail]) ? (
              <button
                type="button"
                className="btn btn--danger-outline"
                onClick={() => openReject(detail.title.split(' - ')[0], detail.__variants || [detail])}
              >
                Reject
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn--primary"
              disabled={!configured || publishing === detail?.id}
              onClick={() => publish(detail)}
            >
              {publishing === detail?.id ? 'Publishing…' : publishLabel(detail || {})}
            </button>
          </>
        }
      >
        {detail ? (
          <ProductDetail
            detail={detail}
            names={mfNames}
            channel={connection?.connection?.sales_channel || 'Online Store'}
            shopDomain={connection?.configuration?.shop_domain}
            publishText={publishLabel(detail)}
          />
        ) : null}
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => !rejecting && setRejectTarget(null)}
        title="Reject this product?"
        subtitle={rejectTarget ? `“${rejectTarget.title}”${rejectTarget.items.length > 1 ? ` · all ${rejectTarget.items.length} variants` : ''}` : ''}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setRejectTarget(null)} disabled={rejecting}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger" onClick={submitReject} disabled={rejecting}>
              {rejecting ? 'Rejecting…' : 'Reject and email seller'}
            </button>
          </>
        }
      >
        <div className="stack">
          <Field label="Reason for rejection" htmlFor="reject_reason" required>
            <select
              id="reject_reason"
              className="input"
              value={reject.reason}
              onChange={(e) => { setRejectError(''); setReject((r) => ({ ...r, reason: e.target.value })); }}
            >
              <option value="">Choose a reason…</option>
              {REJECT_REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
              <option value="__other">Other (write the reason)</option>
            </select>
          </Field>
          <Field
            label={reject.reason === '__other' ? 'Reason' : 'Details for the seller (optional)'}
            htmlFor="reject_details"
            required={reject.reason === '__other'}
            hint="The seller sees this in their product list and in the email."
          >
            <textarea
              id="reject_details"
              className="input"
              rows={4}
              maxLength={900}
              value={reject.details}
              onChange={(e) => setReject((r) => ({ ...r, details: e.target.value }))}
              placeholder="e.g. The main photo is blurred. Upload a clear photo on a plain background."
            />
          </Field>
          {rejectError ? (
            <div className="alert alert--error">
              <Icon name="alert" size={17} />
              <p>{rejectError}</p>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}


function overallStatus(items) {
  const rejected = items.find((i) => i.rejected_at);
  if (rejected) return { badge: 'rejected', label: 'Rejected', note: rejected.rejection_reason };
  if (items.some((i) => i.shopify_published_at)) return { badge: 'complete', label: 'Live on store' };
  if (items.every((i) => i.status === 'draft')) return { badge: 'draft', label: 'Draft' };
  return { badge: 'in_review', label: 'Waiting for review' };
}

function MetafieldValue({ m }) {
  const f = formatMetafield(m);
  if (!f.text) return <span className="muted">—</span>;
  if (f.kind === 'tags') return <span className="pd-tags">{f.items.map((t, i) => <span key={`${t}-${i}`}>{t}</span>)}</span>;
  if (f.kind === 'url') return <a href={f.text} target="_blank" rel="noreferrer" className="pd-link">{f.text}</a>;
  if (f.kind === 'color') return <span className="pd-color"><i style={{ background: f.text }} /> {f.text}</span>;
  return <span className={f.kind === 'long' ? 'pd-long' : ''}>{f.text}</span>;
}

function ProductDetail({ detail, names, channel, shopDomain, publishText }) {
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [detail.id]);
  const images = detail.images || [];
  const variants = detail.__variants?.length > 1 ? detail.__variants : null;
  const status = overallStatus(detail.__variants || [detail]);
  const prices = variants ? variants.map((v) => Number(v.price)) : [Number(detail.price)];
  const priceText = Math.min(...prices) === Math.max(...prices) ? inr(prices[0]) : `${inr(Math.min(...prices))} – ${inr(Math.max(...prices))}`;
  const stock = variants ? variants.reduce((sum, v) => sum + Number(v.stock || 0), 0) : detail.stock;
  const compareAt = !variants && Number(detail.compare_at_price) > Number(detail.price) ? Number(detail.compare_at_price) : null;
  const metafields = (detail.metafields || []).filter((m) => String(m.value ?? '').trim() !== '');
  const shopifyNumber = detail.shopify_product_id ? String(detail.shopify_product_id).split('/').pop() : null;

  return (
    <div className="pd">
      <div className="pd__top">
        <div>
          <div className="pd__main">
            {images.length ? (
              <img src={assetUrl(images[active] || images[0])} alt={`${detail.title} – image ${active + 1}`} />
            ) : (
              <div className="pd__noimg"><Icon name="image" size={28} /><span>No images yet</span></div>
            )}
          </div>
          {images.length > 1 ? (
            <div className="pd__thumbs">
              {images.map((url, i) => (
                <button key={url} type="button" className={i === active ? 'is-active' : ''} onClick={() => setActive(i)} aria-label={`Show image ${i + 1}`}>
                  <img src={assetUrl(url)} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <div className="pd__status">
            <Badge status={status.badge}>{status.label}</Badge>
            {detail.category_name ? <span className="pd__chip">{detail.category_name}</span> : null}
          </div>
          {status.note ? <p className="pd__reject">Reason: {status.note}</p> : null}
          <div className="pd__price">
            <strong>{priceText}</strong>
            {compareAt ? <s>{inr(compareAt)}</s> : null}
            {compareAt ? <span className="pd__save">{Math.round((1 - Number(detail.price) / compareAt) * 100)}% off</span> : null}
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>GST {detail.gst_rate}%{variants ? ' · prices differ by variant' : ''}</p>
          <dl className="pd__facts">
            <div><dt>Stock</dt><dd className={Number(stock) <= 0 ? 'is-bad' : ''}>{Number(stock) <= 0 ? 'Out of stock' : `${stock} in stock`}</dd></div>
            <div><dt>{variants ? 'Variants' : 'SKU'}</dt><dd>{variants ? `${variants.length} (${(detail.option_names || []).join(' / ')})` : detail.sku || '—'}</dd></div>
            <div><dt>Brand</dt><dd>{detail.vendor || '—'}</dd></div>
            <div><dt>HSN</dt><dd>{detail.hsn_code || '—'}</dd></div>
          </dl>
          <div className="pd__seller">
            <span className="pd__avatar">{(detail.seller_name || '?').slice(0, 1).toUpperCase()}</span>
            <div><strong>{detail.seller_name || 'Seller'}</strong><small>{detail.seller_email}</small></div>
          </div>
        </div>
      </div>

      {variants ? (
        <section className="pd__section">
          <h4>Variants</h4>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Variant</th><th>SKU</th><th className="table__num">Price</th><th className="table__num">Stock</th></tr></thead>
              <tbody>
                {variants.map((v) => (
                  <tr key={v.id}><td>{v.variant_label || v.title}</td><td>{v.sku}</td><td className="table__num">{inr(v.price)}</td><td className="table__num">{v.stock}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {detail.description ? (
        <section className="pd__section"><h4>Description</h4><p className="pd-long">{detail.description}</p></section>
      ) : null}

      {metafields.length ? (
        <section className="pd__section">
          <h4>Product details (metafields)</h4>
          <dl className="pd__meta">
            {metafields.map((m) => (
              <div key={`${m.namespace}.${m.key}`} className={formatMetafield(m).kind === 'long' ? 'is-wide' : ''}>
                <dt title={`${m.namespace}.${m.key}`}>{metafieldLabel(m, names || {})}</dt>
                <dd><MetafieldValue m={m} /></dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <div className={`pd__notice ${detail.shopify_last_error ? 'is-error' : ''}`}>
        <Icon name={detail.shopify_last_error ? 'alert' : detail.shopify_published_at ? 'checkCircle' : 'spark'} size={17} />
        <div>
          {detail.shopify_last_error ? <p><strong>Last sync failed:</strong> {detail.shopify_last_error}</p> : null}
          {!detail.shopify_product_id ? (
            <p>Not on the store yet. <strong>{publishText}</strong> creates it with its images and variants and makes it live on {channel}.</p>
          ) : detail.shopify_published_at ? (
            <p>Live on {channel} since {formatDate(detail.shopify_published_at)}. Edits by the seller need <strong>{publishText}</strong> to show on the store.</p>
          ) : (
            <p>Saved on the store as a hidden product. Press <strong>{publishText}</strong> to make it live on {channel}.</p>
          )}
          {shopifyNumber && shopDomain ? (
            <a className="pd-link" href={`https://${shopDomain}/admin/products/${shopifyNumber}`} target="_blank" rel="noreferrer">
              Open in Shopify admin <Icon name="external" size={12} />
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}