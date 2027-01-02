import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, assetUrl, inr } from '../api.js';
import ProfileGate from '../components/ProfileGate.jsx';
import { Badge, EmptyState, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

/**
 * Products that share a handle (variants such as Size/Color from one CSV
 * product) are shown as a single expandable product.
 */
function groupProducts(products) {
  const byHandle = new Map();
  for (const product of products) {
    const key = product.handle || `__${product.id}`;
    if (!byHandle.has(key)) byHandle.set(key, []);
    byHandle.get(key).push(product);
  }
  return [...byHandle.entries()].map(([key, items]) => {
    const bases = items.map((i) => i.title.split(' - ')[0]);
    const same = items.every((i) => i.title === items[0].title);
    const baseTitle = same ? items[0].title : bases.every((b) => b === bases[0]) ? bases[0] : items[0].title;
    return { key, items, baseTitle, isGroup: items.length > 1 };
  });
}

const variantName = (product, baseTitle) =>
  product.variant_label ||
  (product.title.startsWith(baseTitle) ? product.title.slice(baseTitle.length).replace(/^\s*-\s*/, '') || product.title : product.title);

const FILTERS = [
  { value: 'all', label: 'All products' },
  { value: 'in_review', label: 'In review' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
];

/**
 * A listing is live only once an admin approves (publishes) it. Until then it
 * is "In review"; a rejected one shows the admin's reason.
 */
function ReviewStatus({ items }) {
  const rejected = items.find((i) => i.review_status === 'rejected');
  const lead = items[0];
  if (lead.status === 'archived' || lead.status === 'draft') return <Badge status={lead.status} />;
  if (rejected) {
    return (
      <>
        <Badge status="rejected">Rejected</Badge>
        <div className="reject-reason">{rejected.rejection_reason}</div>
        <div className="tiny muted">Edit and save to resubmit.</div>
      </>
    );
  }
  if (items.some((i) => i.review_status === 'approved')) return <Badge status="active">Active</Badge>;
  return (
    <>
      <Badge status="in_review">In review</Badge>
      <div className="tiny muted">Waiting for admin approval</div>
    </>
  );
}

const STORE_STATUS = {
  active: ['Active', 'Customers can find and buy it on mechitrakar.com.'],
  draft: ['Draft', 'Saved on mechitrakar.com but not shown to customers.'],
  unlisted: ['Unlisted', 'Can be bought from a direct link, but it is hidden from search and collections.'],
  archived: ['Archived', 'Hidden from customers and from the store.'],
  deleted: ['Removed', 'No longer on mechitrakar.com.'],
};

/** The product's status in the mechitrakar.com store, as Shopify reports it. */
function StoreStatus({ items }) {
  const status = items.map((i) => i.shopify_status).find(Boolean);
  if (!status) {
    return <div className="store-status store-status--none">Store: not added yet</div>;
  }
  const [label, help] = STORE_STATUS[status] || [status, ''];
  return (
    <div className={`store-status store-status--${status}`} title={help}>
      <span className="store-status__dot" aria-hidden="true" />
      Store: {label}
    </div>
  );
}

export default function Products() {
  const { profileComplete, profile } = useAuth();
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [open, setOpen] = useState({});
  const groups = useMemo(() => groupProducts(products), [products]);

  useEffect(() => {
    if (!profileComplete) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      setLoading(true);
      api(`/seller/products?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`)
        .then((data) => !cancelled && setProducts(data.products))
        .catch((err) => toast.error(err.message))
        .finally(() => !cancelled && setLoading(false));
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [profileComplete, search, status, toast]);

  const removeProduct = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await api(`/seller/products/${deleteTarget.id}`, { method: 'DELETE' });
      setProducts((list) => list.filter((p) => p.id !== deleteTarget.id));
      toast.success(
        deleteTarget.shopify_product_id && result.shopify?.ok
          ? `“${deleteTarget.title}” deleted from the marketplace.`
          : `“${deleteTarget.title}” deleted from the marketplace.`,
      );
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const renderRow = (product, baseTitle = null) => (
    <tr key={product.id} className={baseTitle ? 'variant-row' : undefined}>
                    <td>
                      <div className="table__product" style={baseTitle ? { paddingLeft: 26 } : undefined}>
                        {product.image_url ? (
                          <img className="thumb" src={assetUrl(product.image_url)} alt="" loading="lazy" />
                        ) : (
                          <span className="thumb thumb--empty">
                            <Icon name="box" size={18} />
                          </span>
                        )}
                        <div>
                          <strong>{baseTitle ? variantName(product, baseTitle) : product.title}</strong>
                          <span>SKU {product.sku}</span>
                        </div>
                      </div>
                    </td>
                    <td>{product.category_name || '—'}</td>
                    <td className="table__num">
                      {inr(product.price)}
                      {product.compare_at_price ? (
                        <div className="tiny muted" style={{ textDecoration: 'line-through' }}>
                          {inr(product.compare_at_price)}
                        </div>
                      ) : null}
                    </td>
                    <td className="table__num">{product.gst_rate}%</td>
                    <td className="table__num">
                      {product.stock}
                      {product.stock <= 5 ? <div className="tiny" style={{ color: 'var(--danger)' }}>Low</div> : null}
                    </td>
                    <td>
                      <ReviewStatus items={[product]} />
                      <StoreStatus items={[product]} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <Link className="icon-btn" to={`/products/${product.id}/edit`} title="Edit">
                          <Icon name="edit" size={17} />
                        </Link>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Delete"
                          onClick={() => setDeleteTarget(product)}
                        >
                          <Icon name="trash" size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
  );

  if (!profileComplete) return <ProfileGate message="Add products as soon as your seller profile is complete." />;

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Catalogue</h2>
          <p>
            {groups.length} product{groups.length === 1 ? '' : 's'}
            {products.length !== groups.length ? ` (${products.length} variants)` : ''} ·{' '}
            {profile?.shipping_mode === 'mechitrakar' ? 'Fulfilled by MeChitrakar' : 'You ship these products'}
          </p>
        </div>
        <div className="page__actions">
          <Link className="btn btn--outline" to="/products/bulk">
            <Icon name="upload" size={16} /> Bulk upload
          </Link>
          <Link className="btn btn--primary" to="/products/new">
            <Icon name="plus" size={16} /> Add product
          </Link>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            className="input"
            placeholder="Search by title or SKU"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search products"
          />
        </div>
        <div className="filters">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`chip ${status === f.value ? 'chip--active' : ''}`}
              onClick={() => setStatus(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Spinner label="Loading products…" />
        ) : products.length === 0 ? (
          <EmptyState
            icon="box"
            title={search ? 'No products match your search' : 'Your catalogue is empty'}
            text={
              search
                ? 'Try a different title or SKU.'
                : 'Add your first product one at a time, or import your whole catalogue from a Marketplace CSV.'
            }
            action={
              !search ? (
                <div className="row-between" style={{ gap: 10 }}>
                  <Link className="btn btn--primary" to="/products/new">
                    <Icon name="plus" size={16} /> Add product
                  </Link>
                  <Link className="btn btn--outline" to="/products/bulk">
                    Bulk upload
                  </Link>
                </div>
              ) : null
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th className="table__num">Price</th>
                  <th className="table__num">GST</th>
                  <th className="table__num">Stock</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  if (!group.isGroup) return renderRow(group.items[0]);
                  const first = group.items.find((i) => i.image_url) || group.items[0];
                  const prices = group.items.map((i) => Number(i.price));
                  const lo = Math.min(...prices);
                  const hi = Math.max(...prices);
                  const stock = group.items.reduce((sum, i) => sum + Number(i.stock || 0), 0);
                  const expanded = Boolean(open[group.key]);
                  return (
                    <Fragment key={group.key}>
                      <tr
                        className="group-row"
                        style={{ cursor: 'pointer' }}
                        onClick={() => setOpen((o) => ({ ...o, [group.key]: !o[group.key] }))}
                      >
                        <td>
                          <div className="table__product">
                            {first.image_url ? (
                              <img className="thumb" src={assetUrl(first.image_url)} alt="" loading="lazy" />
                            ) : (
                              <span className="thumb thumb--empty">
                                <Icon name="box" size={18} />
                              </span>
                            )}
                            <div>
                              <strong>{group.baseTitle}</strong>
                              <span>
                                {expanded ? '▾' : '▸'} {group.items.length} variants
                                {first.images?.length > 1 ? ` · ${first.images.length} images` : ''}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>{first.category_name || '—'}</td>
                        <td className="table__num">{lo === hi ? inr(lo) : `${inr(lo)} – ${inr(hi)}`}</td>
                        <td className="table__num">{first.gst_rate}%</td>
                        <td className="table__num">{stock}</td>
                        <td>
                          <ReviewStatus items={group.items} />
                          <StoreStatus items={group.items} />
                        </td>
                        <td>
                          <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                            <Link className="icon-btn" to={`/products/${group.items[0].id}/edit`} title="Edit product and variants">
                              <Icon name="edit" size={17} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                      {expanded ? group.items.map((item) => renderRow(item, group.baseTitle)) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this product?"
        subtitle="This removes the listing from the marketplace. It cannot be undone."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger" onClick={removeProduct} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete product'}
            </button>
          </>
        }
      >
        <p className="muted">
          <strong>{deleteTarget?.title}</strong> (SKU {deleteTarget?.sku}) will be deleted
          {' from the marketplace'}. Past orders keep
          their line items and totals.
        </p>
      </Modal>
    </div>
  );
}