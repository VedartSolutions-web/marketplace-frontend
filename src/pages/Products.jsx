import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, assetUrl, inr } from '../api.js';
import ProfileGate from '../components/ProfileGate.jsx';
import { Badge, EmptyState, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

export default function Products() {
  const { profileComplete, profile } = useAuth();
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
          ? `“${deleteTarget.title}” deleted from the marketplace and Shopify.`
          : `“${deleteTarget.title}” deleted from the marketplace.`,
      );
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (!profileComplete) return <ProfileGate message="Add products as soon as your seller profile is complete." />;

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Catalogue</h2>
          <p>
            {products.length} product{products.length === 1 ? '' : 's'} ·{' '}
            {profile?.shipping_mode === 'mechitrakar' ? 'Fulfilled by Mechitrakar' : 'You ship these products'}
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
          {['all', 'active', 'draft', 'archived'].map((s) => (
            <button
              key={s}
              type="button"
              className={`chip ${status === s ? 'chip--active' : ''}`}
              onClick={() => setStatus(s)}
            >
              {s === 'all' ? 'All products' : s[0].toUpperCase() + s.slice(1)}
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
                : 'Add your first product one at a time, or import your whole catalogue from a Shopify CSV.'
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
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div className="table__product">
                        {product.image_url ? (
                          <img className="thumb" src={assetUrl(product.image_url)} alt="" loading="lazy" />
                        ) : (
                          <span className="thumb thumb--empty">
                            <Icon name="box" size={18} />
                          </span>
                        )}
                        <div>
                          <strong>{product.title}</strong>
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
                      <Badge status={product.status} />
                      {product.shopify_synced_at ? (
                        <div style={{ marginTop: 4 }}>
                          <Badge status="shopify">Shopify</Badge>
                        </div>
                      ) : null}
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this product?"
        subtitle="This removes the listing from the marketplace and from Shopify. It cannot be undone."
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
          {deleteTarget?.shopify_product_id ? ' here and in Shopify' : ' from the marketplace'}. Past orders keep
          their line items and totals.
        </p>
      </Modal>
    </div>
  );
}
