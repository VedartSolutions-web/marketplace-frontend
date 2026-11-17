import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, inr } from '../api.js';
import ProfileGate from '../components/ProfileGate.jsx';
import { Badge, EmptyState, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

export default function Products() {
  const { profileComplete, profile } = useAuth();
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [pushingId, setPushingId] = useState(null);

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

  const archive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await api(`/seller/products/${archiveTarget.id}`, { method: 'DELETE' });
      setProducts((list) => list.map((p) => (p.id === archiveTarget.id ? { ...p, status: 'archived' } : p)));
      toast.success(`“${archiveTarget.title}” archived.`);
      setArchiveTarget(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setArchiving(false);
    }
  };

  const pushToShopify = async (product) => {
    setPushingId(product.id);
    try {
      const result = await api(`/shopify/products/${product.id}/push`, { method: 'POST', body: {} });
      setProducts((list) =>
        list.map((p) =>
          p.id === product.id
            ? {
                ...p,
                shopify_product_id: result.shopify_product_id,
                shopify_variant_id: result.shopify_variant_id,
                shopify_synced_at: result.synced_at,
                shopify_last_error: null,
              }
            : p,
        ),
      );
      if (result.published) {
        toast.success(`“${product.title}” published to ${result.sales_channel || 'Shopify'}.`);
      } else {
        const reason = result.warnings?.[0];
        toast.error(
          `“${product.title}” was saved to Shopify but not published${reason ? `: ${reason}` : '.'}`,
        );
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPushingId(null);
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
                          <img className="thumb" src={product.image_url} alt="" loading="lazy" />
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
                        <button
                          type="button"
                          className="icon-btn"
                          title={product.shopify_synced_at ? 'Update on Shopify' : 'Push to Shopify'}
                          onClick={() => pushToShopify(product)}
                          disabled={pushingId === product.id}
                        >
                          <Icon name="upload" size={17} />
                        </button>
                        <Link className="icon-btn" to={`/products/${product.id}/edit`} title="Edit">
                          <Icon name="edit" size={17} />
                        </Link>
                        {product.status !== 'archived' ? (
                          <button
                            type="button"
                            className="icon-btn"
                            title="Archive"
                            onClick={() => setArchiveTarget(product)}
                          >
                            <Icon name="trash" size={17} />
                          </button>
                        ) : null}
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
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive this product?"
        subtitle="Archived products stop selling but stay in your order history."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setArchiveTarget(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger" onClick={archive} disabled={archiving}>
              {archiving ? 'Archiving…' : 'Archive product'}
            </button>
          </>
        }
      >
        <p className="muted">
          <strong>{archiveTarget?.title}</strong> (SKU {archiveTarget?.sku}) will be removed from the storefront.
        </p>
      </Modal>
    </div>
  );
}
