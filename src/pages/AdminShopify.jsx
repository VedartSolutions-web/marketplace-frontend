import { useCallback, useEffect, useState } from 'react';
import { api, formatDateTime } from '../api.js';
import { Badge, EmptyState, Field, Icon, Spinner, useToast } from '../components/UI.jsx';

const SCOPES = [
  'read_products',
  'write_products',
  'write_publications',
  'read_orders',
  'read_inventory',
  'read_customers',
  'write_webhooks',
];

export default function AdminShopify() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState('');
  const [data, setData] = useState(null);
  const [sellers, setSellers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [channels, setChannels] = useState([]);
  const [channelsNote, setChannelsNote] = useState('');
  const [options, setOptions] = useState({
    seller_id: '',
    category_id: '',
    sales_channel: '',
    auto_import_orders: true,
    publish_seller_products: false,
  });
  const [importLimit, setImportLimit] = useState('50');
  const [orderLimit, setOrderLimit] = useState('25');
  const [orderQuery, setOrderQuery] = useState('');
  const [updateExisting, setUpdateExisting] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');

  const load = useCallback(async () => {
    const [shopify, sellerData, categoryData] = await Promise.all([
      api('/admin/shopify'),
      api('/admin/sellers'),
      api('/categories'),
    ]);
    setData(shopify);
    setSellers(sellerData.sellers);
    setCategories(categoryData.categories);

    const connection = shopify.connection || {};
    setOptions({
      seller_id: connection.seller_id ? String(connection.seller_id) : '',
      category_id: connection.category_id ? String(connection.category_id) : '',
      sales_channel: connection.sales_channel || '',
      auto_import_orders: connection.auto_import_orders !== false,
      publish_seller_products: Boolean(connection.publish_seller_products),
    });

    if (shopify.configuration?.configured) {
      try {
        const channelData = await api('/admin/shopify/channels');
        setChannels(channelData.channels || []);
        setChannelsNote('');
      } catch (err) {
        setChannels([]);
        setChannelsNote(err.message);
      }
    } else {
      setChannels([]);
      setChannelsNote('');
    }
    return shopify;
  }, []);

  useEffect(() => {
    let cancelled = false;
    load()
      .catch((err) => toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, toast]);

  useEffect(() => {
    if (typeof window !== 'undefined' && !baseUrl) setBaseUrl(window.location.origin);
  }, [baseUrl]);

  const setOption = (key) => (e) =>
    setOptions((current) => ({
      ...current,
      [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value,
    }));

  const saveOptions = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/admin/shopify/settings', {
        method: 'PUT',
        body: {
          seller_id: options.seller_id || null,
          category_id: options.category_id || null,
          sales_channel: options.sales_channel || null,
          auto_import_orders: options.auto_import_orders,
          publish_seller_products: options.publish_seller_products,
        },
      });
      toast.success('Shopify options saved.');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const run = async (key, path, body, successMessage) => {
    setBusy(key);
    try {
      const result = await api(path, { method: 'POST', body });
      toast.success(successMessage(result));
      await load();
      return result;
    } catch (err) {
      toast.error(err.message);
      return null;
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return (
      <div className="card">
        <Spinner label="Loading Shopify settings…" />
      </div>
    );
  }

  const connection = data?.connection || {};
  const configuration = data?.configuration || {};
  const configured = Boolean(configuration.configured);
  const logs = data?.logs || [];

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Shopify</h2>
          <p>
            The store connection is configured in the backend <code>.env</code> file. This page shows its status,
            sets what gets synced, and runs imports.
          </p>
        </div>
        <div className="page__actions">
          {configured ? (
            <span className="badge badge--active">
              <Icon name="checkCircle" size={13} /> {configuration.shop_domain}
            </span>
          ) : (
            <span className="badge badge--pending">Not configured</span>
          )}
        </div>
      </div>

      {connection.last_error ? (
        <div className="alert alert--error" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={17} />
          <p>
            Last Shopify error: <strong>{connection.last_error}</strong>
          </p>
        </div>
      ) : null}

      <div className="settings-form">
        <div className="card">
          <div className="card__head">
            <div>
              <h3>Connection</h3>
              <p>Credentials are read from backend/.env on startup — never saved in the database or the browser.</p>
            </div>
          </div>
          <div className="card__body">
            {!configured ? (
              <div className="alert alert--error" style={{ marginBottom: 14 }}>
                <Icon name="alert" size={17} />
                <p>
                  Set <strong>{configuration.missing?.join(', ') || 'SHOPIFY_SHOP_DOMAIN, SHOPIFY_ACCESS_TOKEN'}</strong>{' '}
                  in <code>backend/.env</code> and restart the API.
                </p>
              </div>
            ) : null}

            <div className="form-grid">
              <div className="sync-block">
                <h4>SHOPIFY_SHOP_DOMAIN</h4>
                <p className="tiny muted">
                  {configuration.shop_domain ? (
                    <strong>{configuration.shop_domain}</strong>
                  ) : (
                    'Not set — e.g. mechitrakar.myshopify.com'
                  )}
                </p>
              </div>
              <div className="sync-block">
                <h4>SHOPIFY_API_VERSION</h4>
                <p className="tiny muted">
                  <strong>{configuration.api_version}</strong>
                </p>
              </div>
              <div className="sync-block">
                <h4>SHOPIFY_ACCESS_TOKEN</h4>
                <p className="tiny muted">
                  {configuration.has_access_token ? 'Set (hidden)' : 'Not set'}
                </p>
              </div>
              <div className="sync-block">
                <h4>SHOPIFY_WEBHOOK_SECRET</h4>
                <p className="tiny muted">
                  {configuration.has_webhook_secret ? 'Set (hidden)' : 'Not set — order webhooks are ignored'}
                </p>
              </div>
            </div>

            <div className="row" style={{ marginTop: 14, gap: 8 }}>
              <button
                type="button"
                className="btn btn--outline"
                disabled={!configured || busy === 'test'}
                onClick={() => run('test', '/admin/shopify/test', {}, (r) => `Connected to ${r.shop.name}.`)}
              >
                {busy === 'test' ? 'Testing…' : 'Test connection'}
              </button>
              <span className="tiny muted">
                {connection.last_synced_at
                  ? `Last sync ${formatDateTime(connection.last_synced_at)}`
                  : 'No sync has run yet.'}
              </span>
            </div>
          </div>
        </div>

        <form className="card" onSubmit={saveOptions}>
          <div className="card__head">
            <div>
              <h3>Sync options</h3>
              <p>Where imported products land, and whether seller products go to the Shopify sales channel.</p>
            </div>
          </div>
          <div className="card__body">
            <div className="form-grid">
              <Field
                label="Products imported as"
                htmlFor="seller_id"
                hint="Shopify products are added to this seller's catalogue."
              >
                <select id="seller_id" className="input" value={options.seller_id} onChange={setOption('seller_id')}>
                  <option value="">Choose a seller…</option>
                  {sellers.map((seller) => (
                    <option key={seller.id} value={seller.id}>
                      {seller.business_name || seller.name} ({seller.email})
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Default category"
                htmlFor="category_id"
                hint="Used when the Shopify product type does not match a category."
              >
                <select
                  id="category_id"
                  className="input"
                  value={options.category_id}
                  onChange={setOption('category_id')}
                >
                  <option value="">Other / match automatically</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name} — GST {category.gst_rate}%
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <div className="form-grid">
              <Field
                label="Sales channel"
                htmlFor="sales_channel"
                hint={
                  channelsNote ||
                  'Products are published here so they are visible to customers. Defaults to Online Store.'
                }
              >
                <select
                  id="sales_channel"
                  className="input"
                  value={options.sales_channel}
                  onChange={setOption('sales_channel')}
                  disabled={!channels.length}
                >
                  <option value="">Online Store (default)</option>
                  {channels.map((channel) => (
                    <option key={channel.id} value={channel.name}>
                      {channel.name}
                    </option>
                  ))}
                  {options.sales_channel && !channels.some((c) => c.name === options.sales_channel) ? (
                    <option value={options.sales_channel}>{options.sales_channel}</option>
                  ) : null}
                </select>
              </Field>
              <div className="sync-block">
                <h4>Sales channels found</h4>
                <p className="tiny muted">
                  {!configured
                    ? 'Configure the connection first.'
                    : channels.length
                      ? channels.map((channel) => channel.name).join(', ')
                      : 'Could not read channels from Shopify — see the sync log.'}
                </p>
              </div>
            </div>

            <label className="check-row">
              <input
                type="checkbox"
                checked={options.auto_import_orders}
                onChange={setOption('auto_import_orders')}
              />
              <span>
                <strong>Import new orders automatically</strong>
                <small>Uses the Shopify order webhook; orders are matched to products by SKU.</small>
              </span>
            </label>

            <label className="check-row">
              <input
                type="checkbox"
                checked={options.publish_seller_products}
                onChange={setOption('publish_seller_products')}
              />
              <span>
                <strong>Send seller-added products to the Shopify sales channel</strong>
                <small>
                  When a seller adds a product, it is created in Shopify and published to the sales channel above.
                  A Shopify failure never blocks saving the product.
                </small>
              </span>
            </label>

            <div className="alert alert--info">
              <Icon name="info" size={17} />
              <p>
                Do not forget <code>write_publications</code>: without it Shopify creates the product but cannot
                publish it to the sales channel. Full scopes: <strong>{SCOPES.join(', ')}</strong>.
              </p>
            </div>

            <div className="row-between">
              <p className="form-note">Changes apply to the next sync — no restart needed for these options.</p>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save options'}
              </button>
            </div>
          </div>
        </form>

        <div className="card">
          <div className="card__head">
            <div>
              <h3>Sync</h3>
              <p>{data?.synced_products || 0} marketplace products are linked to Shopify.</p>
            </div>
          </div>
          <div className="card__body">
            <div className="form-grid">
              <div className="sync-block">
                <h4>Import products</h4>
                <p className="tiny muted">Pull products from Shopify into the marketplace catalogue (matched by SKU).</p>
                <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <Field label="How many" htmlFor="import_limit" className="grow">
                    <input
                      id="import_limit"
                      className="input"
                      type="number"
                      min="1"
                      max="250"
                      value={importLimit}
                      onChange={(e) => setImportLimit(e.target.value)}
                    />
                  </Field>
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={!configured || busy === 'import-products'}
                    onClick={() =>
                      run(
                        'import-products',
                        '/admin/shopify/import-products',
                        { limit: Number(importLimit), update_existing: updateExisting },
                        (r) => `Imported ${r.created} new product(s), updated ${r.updated}, skipped ${r.skipped}.`,
                      )
                    }
                  >
                    {busy === 'import-products' ? 'Importing…' : 'Import products'}
                  </button>
                </div>
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={updateExisting}
                    onChange={(e) => setUpdateExisting(e.target.checked)}
                  />
                  <span>
                    <small>Also refresh price, stock and title for existing SKUs</small>
                  </span>
                </label>
              </div>

              <div className="sync-block">
                <h4>Push products</h4>
                <p className="tiny muted">
                  Every seller's catalogue, in two directions: create products Shopify has not seen yet, or refresh
                  the ones that changed in the marketplace (title, description, price, status, new images, and
                  sales-channel publishing). 25 products per run.
                </p>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={!configured || busy === 'push-products'}
                    onClick={() =>
                      run('push-products', '/admin/shopify/push-products', {}, (r) =>
                        r.pushed
                          ? `Pushed ${r.pushed} product(s)${
                              r.unpublished ? `, ${r.unpublished} not published to a channel` : ''
                            }.`
                          : 'Every product already has a Shopify copy.',
                      )
                    }
                  >
                    {busy === 'push-products' ? 'Pushing…' : 'Push unsynced products'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--outline"
                    disabled={!configured || busy === 'update-linked'}
                    onClick={() =>
                      run('update-linked', '/admin/shopify/push-products', { update_linked: true }, (r) =>
                        r.pushed
                          ? `Updated ${r.pushed} product(s) on Shopify${
                              r.unpublished ? `, ${r.unpublished} not published to a channel` : ''
                            }.`
                          : r.message || 'Every linked product is already up to date.',
                      )
                    }
                  >
                    {busy === 'update-linked' ? 'Updating…' : 'Update linked products'}
                  </button>
                </div>
              </div>
            </div>

            <div className="sync-block">
              <h4>Import orders</h4>
              <p className="tiny muted">
                Fetches recent orders from Shopify. Each SKU is routed to the seller who owns it; unmatched SKUs are
                reported.
              </p>
              <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <Field label="How many" htmlFor="order_limit">
                  <input
                    id="order_limit"
                    className="input"
                    type="number"
                    min="1"
                    max="100"
                    value={orderLimit}
                    onChange={(e) => setOrderLimit(e.target.value)}
                  />
                </Field>
                <Field label="Shopify search (optional)" htmlFor="order_query" className="grow">
                  <input
                    id="order_query"
                    className="input"
                    placeholder="e.g. financial_status:paid"
                    value={orderQuery}
                    onChange={(e) => setOrderQuery(e.target.value)}
                  />
                </Field>
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={!configured || busy === 'import-orders'}
                  onClick={() =>
                    run(
                      'import-orders',
                      '/admin/shopify/import-orders',
                      { limit: Number(orderLimit), query: orderQuery },
                      (r) => `Imported ${r.created} order(s), skipped ${r.skipped}.`,
                    )
                  }
                >
                  {busy === 'import-orders' ? 'Importing…' : 'Import orders'}
                </button>
              </div>
            </div>

            <div className="sync-block">
              <h4>Automatic order webhooks</h4>
              <p className="tiny muted">
                Registers <code>/api/shopify/webhooks/orders</code> for orders/create, orders/updated and
                orders/cancelled.
              </p>
              <div className="row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <Field label="Public API URL" htmlFor="base_url" className="grow">
                  <input
                    id="base_url"
                    className="input"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder="https://shop.mechitrakar.com"
                  />
                </Field>
                <button
                  type="button"
                  className="btn btn--outline"
                  disabled={!configured || busy === 'webhooks'}
                  onClick={() =>
                    run('webhooks', '/admin/shopify/webhooks/register', { base_url: baseUrl }, (r) =>
                      r.ok ? 'Webhooks registered.' : 'Some webhooks could not be registered — see the sync log.',
                    )
                  }
                >
                  {busy === 'webhooks' ? 'Registering…' : 'Register webhooks'}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card__head">
            <div>
              <h3>Sync log</h3>
              <p>The last 10 Shopify operations.</p>
            </div>
          </div>
          {logs.length === 0 ? (
            <EmptyState icon="spark" title="No Shopify activity yet" text="Run a sync to see the results here." />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Operation</th>
                    <th>Result</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td>{formatDateTime(log.created_at)}</td>
                      <td>{log.kind.replace(/_/g, ' ')}</td>
                      <td>
                        <Badge status={log.status}>{log.status}</Badge>
                      </td>
                      <td>
                        <span className="tiny">
                          {log.message || '—'}
                          {log.created || log.updated || log.skipped || log.error_count ? (
                            <span className="muted">
                              {' '}
                              ({log.created} new, {log.updated} updated, {log.skipped} skipped,{' '}
                              {log.error_count} errors)
                            </span>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
