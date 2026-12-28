import { useEffect, useState } from 'react';
import SettingsTabs from '../components/SettingsTabs.jsx';
import { Link } from 'react-router-dom';
import { api, inr } from '../api.js';
import { Field, Icon, Spinner, useToast } from '../components/UI.jsx';
import FormMetafieldsCard from '../components/FormMetafieldsCard.jsx';

export default function AdminSettings() {
  const toast = useToast();
  const [form, setForm] = useState({ platform_fee_percent: '', mechitrakar_shipping_fee: '', free_shipping_threshold: '', return_period_days: '7' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [shopify, setShopify] = useState(null);
  const [shopifyBusy, setShopifyBusy] = useState(false);

  const loadShopify = () =>
    api('/admin/shopify')
      .then((data) => setShopify(data))
      .catch(() => setShopify(null));

  useEffect(() => {
    let cancelled = false;
    api('/admin/settings')
      .then((data) => {
        if (cancelled) return;
        setForm({
          platform_fee_percent: String(data.settings.platform_fee_percent),
          mechitrakar_shipping_fee: String(data.settings.mechitrakar_shipping_fee),
          free_shipping_threshold: String(data.settings.free_shipping_threshold),
          return_period_days: String(data.settings.return_period_days ?? 7),
        });
      })
      .catch((err) => toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    loadShopify();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = await api('/admin/settings', {
        method: 'PUT',
        body: {
          platform_fee_percent: Number(form.platform_fee_percent),
          mechitrakar_shipping_fee: Number(form.mechitrakar_shipping_fee),
          free_shipping_threshold: Number(form.free_shipping_threshold),
          return_period_days: Number(form.return_period_days),
        },
      });
      setForm({
        platform_fee_percent: String(data.settings.platform_fee_percent),
        mechitrakar_shipping_fee: String(data.settings.mechitrakar_shipping_fee),
        free_shipping_threshold: String(data.settings.free_shipping_threshold),
        return_period_days: String(data.settings.return_period_days ?? 7),
      });
      toast.success('Marketplace settings updated. New orders use these values.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const updateLinkedProducts = async () => {
    setShopifyBusy(true);
    try {
      const result = await api('/admin/shopify/push-products', {
        method: 'POST',
        body: { update_linked: true },
      });
      toast.success(
        result.pushed
          ? `Updated ${result.pushed} product(s) on Shopify${
              result.unpublished ? `, ${result.unpublished} not published to a channel` : ''
            }.`
          : result.message || 'Every linked product is already up to date.',
      );
      await loadShopify();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setShopifyBusy(false);
    }
  };

  if (loading) {
    return <div className="card"><Spinner label="Loading settings…" /></div>;
  }

  const exampleSubtotal = 2000;
  const fee = (Number(form.platform_fee_percent) / 100) * exampleSubtotal;
  const shipApplied = exampleSubtotal >= Number(form.free_shipping_threshold) ? 0 : Number(form.mechitrakar_shipping_fee);

  return (
    <div className="page-fade">
      <SettingsTabs />
      <div className="page__head">
        <div>
          <h2>Marketplace settings</h2>
          <p>Fees apply to new orders only — existing order totals never change.</p>
        </div>
      </div>

      <div className="settings-columns">
      <form className="settings-form" onSubmit={save}>
        <div className="card">
          <div className="card__head">
            <div>
              <h3>Fees &amp; shipping</h3>
              <p>The only deductions in the marketplace.</p>
            </div>
          </div>
          <div className="card__body">
            <div className="form-grid">
            <Field
              label="Platform fee (%)"
              htmlFor="platform_fee_percent"
              required
              tooltip="Charged on the product value (GST excluded). Applied to every seller on every order. Keep it between 0 and 50."
            >
              <input
                id="platform_fee_percent"
                className="input"
                type="number"
                min="0"
                max="50"
                step="0.1"
                value={form.platform_fee_percent}
                onChange={set('platform_fee_percent')}
              />
            </Field>

            <Field
              label="Mechitrakar shipping fee (₹)"
              htmlFor="mechitrakar_shipping_fee"
              required
              tooltip="Added to the customer's order only when MeChitrakar fulfils it. Seller-fulfilled orders never carry this charge."
            >
              <input
                id="mechitrakar_shipping_fee"
                className="input"
                type="number"
                min="0"
                step="1"
                value={form.mechitrakar_shipping_fee}
                onChange={set('mechitrakar_shipping_fee')}
              />
            </Field>

            <Field
              label="Free shipping above (₹)"
              htmlFor="free_shipping_threshold"
              required
              tooltip="When the product subtotal crosses this value, Mechitrakar shipping is free for the customer."
            >
              <input
                id="free_shipping_threshold"
                className="input"
                type="number"
                min="0"
                step="1"
                value={form.free_shipping_threshold}
                onChange={set('free_shipping_threshold')}
              />
            </Field>

            <Field
              label="Return period (days)"
              htmlFor="return_period_days"
              required
              tooltip="Days after delivery a customer can return an item. A seller's payout is released after this period + 2 working days."
            >
              <input
                id="return_period_days"
                className="input"
                type="number"
                min="0"
                max="60"
                step="1"
                value={form.return_period_days}
                onChange={set('return_period_days')}
              />
            </Field>

            </div>

            <div className="alert alert--info">
              <Icon name="percent" size={17} />
              <p>
                On a {inr(exampleSubtotal)} order, the platform earns <strong>{inr(fee)}</strong>. With MeChitrakar
                fulfilment the customer pays <strong>{inr(shipApplied)}</strong> shipping
                ({shipApplied === 0 ? 'free above threshold' : 'below free-shipping threshold'}).
              </p>
            </div>

            <div className="row-between">
              <p className="form-note">
                Seller payout = product value + GST (only with a GSTIN) − platform fee, released{' '}
                {form.return_period_days || 0} days + 2 working days after delivery.
              </p>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          </div>
        </div>
      </form>

      <div className="settings-form">
        <div className="card">
          <div className="card__head">
            <div>
              <h3>Marketplace &amp; sales channels</h3>
              <p>Seller products reach shop.mechitrakar.com through this store connection.</p>
            </div>
            {shopify?.configuration?.configured ? (
              <span className="badge badge--active">
                <Icon name="checkCircle" size={13} /> Connected
              </span>
            ) : (
              <span className="badge badge--pending">Not configured</span>
            )}
          </div>
          <div className="card__body">
            <div className="form-grid">
              <div className="sync-block">
                <h4>Store</h4>
                <p className="tiny muted">
                  <strong>{shopify?.configuration?.shop_domain || 'Not set'}</strong>
                </p>
              </div>
              <div className="sync-block">
                <h4>Sales channel</h4>
                <p className="tiny muted">{shopify?.connection?.sales_channel || 'Online Store (default)'}</p>
              </div>
              <div className="sync-block">
                <h4>Listings on Marketplace</h4>
                <p className="tiny muted">{shopify?.synced_products || 0} seller product(s) linked</p>
              </div>
              <div className="sync-block">
                <h4>Publishing</h4>
                <p className="tiny muted">Admin-approved — sellers cannot publish on their own</p>
              </div>
            </div>

            <div className="alert alert--info">
              <Icon name="box" size={17} />
              <p>
                When a seller edits a product, Marketplace keeps its old copy until you refresh it. After a batch of
                seller edits, press <strong>Update linked products</strong>.
              </p>
            </div>

            <div className="row-between">
              <Link className="btn btn--outline" to="/admin/shopify">
                All Marketplace options, imports &amp; logs
              </Link>
              <button
                type="button"
                className="btn btn--primary"
                disabled={shopifyBusy || !shopify?.configuration?.configured}
                onClick={updateLinkedProducts}
              >
                {shopifyBusy ? 'Updating…' : 'Update linked products'}
              </button>
            </div>
          </div>
        </div>

        <FormMetafieldsCard />
      </div>
      </div>
    </div>
  );
}