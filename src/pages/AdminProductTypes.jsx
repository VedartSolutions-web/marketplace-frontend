import { useEffect, useMemo, useState } from 'react';
import SettingsTabs from '../components/SettingsTabs.jsx';
import { api } from '../api.js';
import { Badge, EmptyState, Field, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';
import { CURRENT_GST_RATES, isOldRate, rateLabel, rateOptions } from '../lib/gst.js';

const EMPTY = {
  category_id: '',
  name: '',
  hsn_code: '',
  gst_rate: '5',
  by_price: false,
  price_limit: '2500',
  gst_rate_above: '18',
  note: '',
};

/**
 * Admin → Product types. Each type belongs to a category and carries an HSN
 * code and a GST rate (optionally a second rate above a price, as for textile
 * made-ups). Sellers pick types in Default GST and when adding products.
 */
export default function AdminProductTypes() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editing, setEditing] = useState(null); // null | 'new' | row
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [rateEdit, setRateEdit] = useState(null); // { id, name, gst_rate }

  const load = () =>
    api('/admin/product-types')
      .then((data) => {
        setRows(data.product_types);
        setCategories(data.categories);
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    return categories
      .filter((c) => categoryFilter === 'all' || String(c.id) === categoryFilter)
      .map((c) => ({
        category: c,
        types: rows.filter(
          (r) =>
            r.category_id === c.id &&
            (!term || `${r.name} ${r.hsn_code} ${r.note || ''}`.toLowerCase().includes(term)),
        ),
      }))
      .filter((g) => !term || g.types.length);
  }, [rows, categories, search, categoryFilter]);

  const canLoadDefaults = categories.length > 0;
  const oldRateCategories = categories.filter((c) => isOldRate(c.gst_rate));

  const openEditor = (row, categoryId = '') => {
    setEditing(row);
    setErrors({});
    setForm(
      row === 'new'
        ? { ...EMPTY, category_id: String(categoryId || (categoryFilter !== 'all' ? categoryFilter : '')) }
        : {
            category_id: String(row.category_id),
            name: row.name,
            hsn_code: row.hsn_code,
            gst_rate: String(row.gst_rate),
            by_price: row.price_limit !== null,
            price_limit: row.price_limit !== null ? String(row.price_limit) : '2500',
            gst_rate_above: row.gst_rate_above !== null ? String(row.gst_rate_above) : '18',
            note: row.note || '',
          },
    );
  };

  const save = async () => {
    const next = {};
    if (!form.category_id) next.category_id = 'Choose a category.';
    if (form.name.trim().length < 2) next.name = 'Enter a name sellers will recognise.';
    if (!/^\d{4}(\d{2}|\d{4})?$/.test(form.hsn_code)) next.hsn_code = 'HSN code must be 4, 6 or 8 digits.';
    if (form.by_price && !(Number(form.price_limit) > 0)) next.price_limit = 'Enter the price per piece.';
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setSaving(true);
    try {
      const body = {
        category_id: Number(form.category_id),
        name: form.name.trim(),
        hsn_code: form.hsn_code,
        gst_rate: Number(form.gst_rate),
        price_limit: form.by_price ? Number(form.price_limit) : null,
        gst_rate_above: form.by_price ? Number(form.gst_rate_above) : null,
        note: form.note.trim(),
      };
      if (editing === 'new') await api('/admin/product-types', { method: 'POST', body });
      else await api(`/admin/product-types/${editing.id}`, { method: 'PUT', body });
      toast.success(editing === 'new' ? 'Product type added.' : 'Product type updated. Products pick up the change when they are next saved.');
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (row) => {
    try {
      await api(`/admin/product-types/${row.id}`, { method: 'PUT', body: { active: !row.active } });
      toast.success(row.active ? `“${row.name}” hidden from sellers.` : `“${row.name}” visible again.`);
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete “${row.name}”? This cannot be undone.`)) return;
    try {
      await api(`/admin/product-types/${row.id}`, { method: 'DELETE' });
      toast.success('Product type deleted.');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const loadDefaults = async () => {
    try {
      const data = await api('/admin/product-types/load-defaults', { method: 'POST', body: {} });
      const parts = [
        data.created ? `${data.created} product types` : null,
        data.hsn_created ? `${data.hsn_created} HSN codes` : null,
      ].filter(Boolean);
      toast.success(parts.length ? `Added ${parts.join(' and ')} from the starter list.` : 'The starter list is already loaded.');
      if (data.categories_without_list?.length) {
        toast.error(`No starter list for ${data.categories_without_list.join(', ')}. Add their product types with “Add type”.`);
      }
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const saveCategoryRate = async () => {
    setSaving(true);
    try {
      await api(`/admin/categories/${rateEdit.id}/gst`, { method: 'PUT', body: { gst_rate: Number(rateEdit.gst_rate) } });
      toast.success(`${rateEdit.name} default GST updated.`);
      setRateEdit(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const activeCount = rows.filter((r) => r.active).length;

  return (
    <div className="page-fade">
      <SettingsTabs />
      <div className="page__head">
        <div>
          <h2>Product types</h2>
          <p>
            {activeCount} active across {categories.length} categories. Sellers pick a type and its HSN code and GST
            rate are added to the product.
          </p>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {canLoadDefaults ? (
            <button type="button" className="btn btn--outline" onClick={loadDefaults}>
              <Icon name="download" size={16} /> Load starter list
            </button>
          ) : null}
          <button type="button" className="btn btn--primary" onClick={() => openEditor('new')}>
            <Icon name="plus" size={16} /> Add product type
          </button>
        </div>
      </div>

      {oldRateCategories.length ? (
        <div className="alert alert--warn" style={{ marginBottom: 14 }}>
          <Icon name="alert" size={17} />
          <p>
            {oldRateCategories.map((c) => `${c.name} (${c.gst_rate}%)`).join(', ')}{' '}
            {oldRateCategories.length === 1 ? 'still uses a GST rate' : 'still use GST rates'} that GST 2.0 removed for
            most goods on 22 Sep 2025. Update the category default below.
          </p>
        </div>
      ) : null}

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input className="input" placeholder="Search name, HSN or note" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search product types" />
        </div>
        <div className="filters">
          <button type="button" className={`chip ${categoryFilter === 'all' ? 'chip--active' : ''}`} onClick={() => setCategoryFilter('all')}>
            All
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" className={`chip ${categoryFilter === String(c.id) ? 'chip--active' : ''}`} onClick={() => setCategoryFilter(String(c.id))}>
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card">
          <Spinner label="Loading product types…" />
        </div>
      ) : !groups.length ? (
        <div className="card">
          <EmptyState icon="box" title="No product types found" text="Try another search, or add a product type." />
        </div>
      ) : (
        <div className="stack">
          {groups.map(({ category, types }) => (
            <div className="card" key={category.id}>
              <div className="card__head">
                <div>
                  <h3>{category.name}</h3>
                  <p>
                    Category default GST{' '}
                    <strong style={isOldRate(category.gst_rate) ? { color: 'var(--danger)' } : undefined}>{category.gst_rate}%</strong>{' '}
                    — used for products with no type.{' '}
                    <button type="button" className="link-btn" onClick={() => setRateEdit({ id: category.id, name: category.name, gst_rate: String(category.gst_rate) })}>
                      Change
                    </button>
                  </p>
                </div>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => openEditor('new', category.id)}>
                  <Icon name="plus" size={15} /> Add type
                </button>
              </div>
              {types.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Product type</th>
                        <th>HSN</th>
                        <th>GST</th>
                        <th className="table__num">Products</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {types.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.name}</strong>
                            {r.note ? <div className="tiny muted">{r.note}</div> : null}
                          </td>
                          <td className="mono">{r.hsn_code}</td>
                          <td>{rateLabel(r)}</td>
                          <td className="table__num">{r.product_count ?? 0}</td>
                          <td><Badge status={r.active ? 'active' : 'draft'}>{r.active ? 'Active' : 'Hidden'}</Badge></td>
                          <td>
                            <div className="row-actions">
                              <button type="button" className="btn btn--ghost btn--sm" onClick={() => toggle(r)}>
                                {r.active ? 'Hide' : 'Show'}
                              </button>
                              <button type="button" className="icon-btn" title="Edit" aria-label={`Edit ${r.name}`} onClick={() => openEditor(r)}>
                                <Icon name="edit" size={17} />
                              </button>
                              <button type="button" className="icon-btn" title="Delete" aria-label={`Delete ${r.name}`} onClick={() => remove(r)}>
                                <Icon name="trash" size={17} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="card__body muted small">
                  No product types yet. Sellers enter the GST rate themselves for products in this category.
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add product type' : 'Edit product type'}
        subtitle="Products already saved keep their HSN and rate until the seller saves them again."
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Category" htmlFor="pt_category" required error={errors.category_id}>
            <select id="pt_category" className="input" value={form.category_id} onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}>
              <option value="">Select category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Product type name" htmlFor="pt_name" required error={errors.name}>
            <input id="pt_name" className="input" value={form.name} maxLength={120} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Handcrafted candles" />
          </Field>
          <Field label="HSN code" htmlFor="pt_hsn" required error={errors.hsn_code} hint="4, 6 or 8 digits">
            <input id="pt_hsn" className="input" value={form.hsn_code} inputMode="numeric" maxLength={8} onChange={(e) => setForm((f) => ({ ...f, hsn_code: e.target.value.replace(/\D/g, '') }))} placeholder="3406" />
          </Field>
          <Field label={form.by_price ? 'GST up to the price limit' : 'GST rate'} htmlFor="pt_rate" required>
            <select id="pt_rate" className="input" value={form.gst_rate} onChange={(e) => setForm((f) => ({ ...f, gst_rate: e.target.value }))}>
              {rateOptions(form.gst_rate).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <div className="field field--full">
            <label className="check-row">
              <input type="checkbox" checked={form.by_price} onChange={(e) => setForm((f) => ({ ...f, by_price: e.target.checked }))} />
              <span>The rate depends on the selling price (e.g. textiles: 5% up to ₹2,500 per piece, 18% above)</span>
            </label>
          </div>
          {form.by_price ? (
            <>
              <Field label="Price limit per piece (₹)" htmlFor="pt_limit" required error={errors.price_limit}>
                <input id="pt_limit" className="input" type="number" min="1" value={form.price_limit} onChange={(e) => setForm((f) => ({ ...f, price_limit: e.target.value }))} />
              </Field>
              <Field label="GST above the limit" htmlFor="pt_above" required>
                <select id="pt_above" className="input" value={form.gst_rate_above} onChange={(e) => setForm((f) => ({ ...f, gst_rate_above: e.target.value }))}>
                  {CURRENT_GST_RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              </Field>
            </>
          ) : null}
          <Field label="Note for sellers" htmlFor="pt_note" hint="Optional, e.g. Handcrafted items only" className="field--full">
            <input id="pt_note" className="input" value={form.note} maxLength={160} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(rateEdit)}
        onClose={() => setRateEdit(null)}
        title={rateEdit ? `${rateEdit.name} default GST` : ''}
        subtitle="Used for products in this category that have no product type."
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setRateEdit(null)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={saveCategoryRate} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </>
        }
      >
        {rateEdit ? (
          <Field label="GST rate" htmlFor="cat_rate">
            <select id="cat_rate" className="input" value={rateEdit.gst_rate} onChange={(e) => setRateEdit((r) => ({ ...r, gst_rate: e.target.value }))}>
              {rateOptions(rateEdit.gst_rate).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
        ) : null}
      </Modal>
    </div>
  );
}