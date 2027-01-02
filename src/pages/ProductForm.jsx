import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { rateOptions } from '../lib/gst.js';
import { useAuth } from '../auth.jsx';
import { api, assetUrl, inr } from '../api.js';
import { Badge, Field, Icon, Modal, Spinner, Stepper, useToast } from '../components/UI.jsx';
import ProductPreview from '../components/ProductPreview.jsx';
import { imageAcceptAttribute, prepareImageForUpload } from '../lib/image.js';
import { prepareVideoForUpload, videoAcceptAttribute } from '../lib/video.js';

const STEPS = [
  { key: 'details', label: 'Details' },
  { key: 'stock', label: 'Variants, pricing & inventory' },
  { key: 'metafields', label: 'Metafields' },
  { key: 'review', label: 'Review' },
];


// Mirrors MAX_PRODUCT_IMAGES in backend/lib/products.js.
const MAX_IMAGES = 6;

const MAX_VARIANTS = 100;
const MAX_OPTIONS = 3;
const SUGGESTED_OPTIONS = ['Size', 'Color', 'Material', 'Style'];
const BLANK_METAFIELD = { namespace: 'custom', key: '', type: 'single_line_text_field', value: '' };

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/**
 * Read-only earnings per sale. Mirrors priceOrder() in backend/lib/orders.js:
 * prices exclude GST, GST is added for the buyer, the commission is a % of
 * the selling price. A seller with a GSTIN receives price + GST − commission;
 * without one the marketplace keeps the GST and they receive price − commission.
 */
function FeeBreakdown({ rows, gstRate, feePercent, gstToSeller }) {
  const priced = rows.filter((r) => r.price !== '' && r.price !== null && !Number.isNaN(Number(r.price)));
  if (gstRate === null || gstRate === undefined || !priced.length) {
    return (
      <p className="small muted">
        Enter the selling price{rows.length > 1 ? 's' : ''} and choose an HSN code to see the GST and commission.
      </p>
    );
  }
  const pct = Number(feePercent) || 0;
  const calc = (price) => {
    const p = round2(price);
    const gst = round2((p * Number(gstRate)) / 100);
    const fee = round2((p * pct) / 100);
    return { price: p, gst, buyer: round2(p + gst), fee, receive: round2(p + (gstToSeller ? gst : 0) - fee) };
  };
  const footnote = (
    <p className="tiny muted" style={{ margin: '8px 0 0' }}>
      {gstToSeller
        ? 'What you receive includes the GST, because you gave your GSTIN. You pay that GST to the government.'
        : 'You have not added a GSTIN, so MeChitrakar keeps the GST and pays it to the government. Add your GSTIN in your profile to receive the GST in your payout.'}{' '}
      Shipping is charged to the buyer only when MeChitrakar fulfils the order.
      {feePercent === null ? ' The commission rate could not be loaded.' : ''}
    </p>
  );
  if (rows.length === 1) {
    const c = calc(priced[0].price);
    return (
      <div className="fee-box">
        <div className="fee-box__row"><span>Selling price</span><span>{inr(c.price)}</span></div>
        <div className="fee-box__row"><span>GST ({Number(gstRate)}%)</span><span>+ {inr(c.gst)}</span></div>
        <div className="fee-box__row fee-box__row--sub"><span>Buyer pays</span><span>{inr(c.buyer)}</span></div>
        {!gstToSeller ? (
          <div className="fee-box__row"><span>GST kept by MeChitrakar (no GSTIN)</span><span>− {inr(c.gst)}</span></div>
        ) : null}
        <div className="fee-box__row"><span>Platform commission ({pct}% of selling price)</span><span>− {inr(c.fee)}</span></div>
        <div className="fee-box__row fee-box__row--total"><span>You receive</span><span>{inr(c.receive)}</span></div>
        {footnote}
      </div>
    );
  }
  return (
    <div className="fee-box">
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Variant</th>
              <th className="table__num">Price</th>
              <th className="table__num">GST ({Number(gstRate)}%)</th>
              <th className="table__num">Buyer pays</th>
              <th className="table__num">Commission ({pct}%)</th>
              <th className="table__num">You receive</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const has = r.price !== '' && !Number.isNaN(Number(r.price));
              const c = has ? calc(r.price) : null;
              return (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td className="table__num">{c ? inr(c.price) : '—'}</td>
                  <td className="table__num">{c ? inr(c.gst) : '—'}</td>
                  <td className="table__num">{c ? inr(c.buyer) : '—'}</td>
                  <td className="table__num">{c ? `− ${inr(c.fee)}` : '—'}</td>
                  <td className="table__num"><strong>{c ? inr(c.receive) : '—'}</strong></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footnote}
    </div>
  );
}

const DIMENSION_FIELDS = [
  ['length_cm', 'Length'],
  ['width_cm', 'Width'],
  ['height_cm', 'Height'],
];
const validDimension = (v) => v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0.1 && Number(v) <= 1000;
const fmtNum = (n) => String(Math.round(Number(n) * 10) / 10);
const fmtKg = (grams) => String(Math.round(Number(grams)) / 1000);
const presetLabel = (p) =>
  `${p.name} — ${fmtNum(p.length_cm)} × ${fmtNum(p.width_cm)} × ${fmtNum(p.height_cm)} cm${
    p.weight_grams ? `, ${p.weight_grams >= 1000 ? `${fmtKg(p.weight_grams)} kg` : `${p.weight_grams} g`}` : ''
  }`;

const metaId = (m) => `${m.namespace}.${m.key}`.toLowerCase();
// Rich text is stored as JSON; the form edits it as plain lines of text.
// Bullet points show as lines starting with "• ".
const BULLET = /^[•\-*]\s+/;
const richToText = (value) => {
  try {
    const collect = (node) => {
      if (node?.type === 'text') return node.value || '';
      const inner = (node?.children || []).map(collect);
      if (node?.type === 'list-item') return `• ${inner.join('')}`;
      return inner.join(node?.type === 'root' || node?.type === 'list' ? '\n' : '');
    };
    return collect(JSON.parse(value));
  } catch {
    return String(value ?? '');
  }
};
const textToRich = (text) => {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return '';
  const children = [];
  for (const line of lines) {
    if (BULLET.test(line)) {
      const item = { type: 'list-item', children: [{ type: 'text', value: line.replace(BULLET, '') }] };
      const last = children[children.length - 1];
      if (last?.type === 'list') last.children.push(item);
      else children.push({ type: 'list', listType: 'unordered', children: [item] });
    } else {
      children.push({ type: 'paragraph', children: [{ type: 'text', value: line }] });
    }
  }
  return JSON.stringify({ type: 'root', children });
};
const metaToForm = (m) => (m.type === 'rich_text_field' ? richToText(m.value) : m.value);
// Unchanged rich text goes back exactly as Shopify stored it (bold, headings…).
const metaToApi = (m) => {
  if (m.type !== 'rich_text_field') return String(m.value).trim();
  if (m.original && richToText(m.original) === m.value) return m.original;
  return textToRich(m.value);
};
const metaDisplay = (m) => {
  const v = String(m.value ?? '');
  if (!v) return '—';
  if (m.type === 'rich_text_field') return v.length > 80 ? `${v.slice(0, 80)}…` : v;
  if (String(m.type).startsWith('list.')) {
    try {
      const a = JSON.parse(v);
      if (Array.isArray(a)) return m.type === 'list.single_line_text_field' ? a.join(', ') : `${a.length} selected`;
    } catch { /* fall through */ }
  }
  if (String(m.type).endsWith('_reference')) return '1 selected';
  return v.length > 80 ? `${v.slice(0, 80)}…` : v;
};
const parseList = (value) => {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const comboKey = (values) => values.map((v) => String(v).trim().toLowerCase()).join('\u0001');

/** Every combination of the option values (Size S/M × Color Blue/Red → 4 variants). */
function combinations(options) {
  if (!options.length || options.some((o) => !o.values.length)) return [];
  return options.reduce((acc, option) => acc.flatMap((row) => option.values.map((v) => [...row, v])), [[]]);
}

/** Rebuilds the variant rows after an option changed, keeping what was already typed. */
function syncVariants(options, previous, defaults = {}) {
  const known = new Map(previous.map((v) => [comboKey(v.option_values), v]));
  return combinations(options)
    .slice(0, MAX_VARIANTS)
    .map(
      (values) =>
        known.get(comboKey(values)) || {
          id: null,
          option_values: values,
          sku: '',
          price: defaults.price ?? '',
          compare_at_price: defaults.compare_at_price ?? '',
          stock: defaults.stock ?? '',
          weight_grams: '',
          image: '',
        },
    );
}

const skuPart = (value) => String(value).toUpperCase().replace(/[^A-Z0-9]+/g, '');

function ChipInput({ values, onAdd, onRemove, placeholder, label }) {
  const [text, setText] = useState('');
  const commit = () => {
    const parts = text.split(',').map((t) => t.trim()).filter(Boolean);
    if (parts.length) onAdd(parts);
    setText('');
  };
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 6,
        padding: 6,
        border: '1px solid #d6dbe3',
        borderRadius: 10,
        background: '#fff',
        minHeight: 42,
      }}
    >
      {values.map((v) => (
        <span
          key={v}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '3px 6px 3px 10px',
            borderRadius: 999,
            background: '#eef1f6',
            fontSize: 13,
          }}
        >
          {v}
          <button
            type="button"
            onClick={() => onRemove(v)}
            aria-label={`Remove ${v}`}
            style={{ border: 0, background: 'transparent', cursor: 'pointer', fontSize: 15, lineHeight: 1, color: '#667' }}
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={text}
        aria-label={label}
        placeholder={values.length ? 'Add another…' : placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Backspace' && !text && values.length) {
            onRemove(values[values.length - 1]);
          }
        }}
        onBlur={commit}
        style={{ flex: 1, minWidth: 110, border: 0, outline: 'none', fontSize: 14, background: 'transparent' }}
      />
    </div>
  );
}

const EMPTY = {
  title: '',
  description: '',
  category_id: '',
  vendor: '',
  product_type: '',
  hsn_id: '', // HSN code picked on Pricing & tax; its GST rate is used
  video_url: '', // one product video (our upload, max 5 MB)
  tags: '',
  seo_title: '', // search engine listing; blank uses the title
  seo_description: '', // blank uses the description
  images: [],
  sku: '',
  price: '',
  compare_at_price: '',
  gst_rate: '',
  stock: '',
  weight_grams: '',
  // Packed parcel size in cm (shared by all variants)
  length_cm: '',
  width_cm: '',
  height_cm: '',
  status: 'active',
  metafields: [],
};

export default function ProductForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();
  // Brand / vendor is always the seller's business name (set by the server too).
  const vendorName = profile?.shopify_collection?.vendor || profile?.business_name || '';

  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
  const [feePercent, setFeePercent] = useState(null);
  // Package details: saved dimensions and the weight unit shown to the seller.
  const [presets, setPresets] = useState([]);
  const [presetId, setPresetId] = useState('');
  const [weightUnit, setWeightUnit] = useState('g');
  const [weightText, setWeightText] = useState(null); // what the seller typed, in weightUnit
  const [savePreset, setSavePreset] = useState(null); // { name, busy, error }
  const [managePresets, setManagePresets] = useState(false);
  const [gstToSeller, setGstToSeller] = useState(true);
  const [rejection, setRejection] = useState('');
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 });
  const [imageError, setImageError] = useState('');
  const [dragOver, setDragOver] = useState(false);
  // Variants: options (Size, Color …) and one row per combination.
  const [hadVariants, setHadVariants] = useState(false); // the product already is a variant product
  const [hasVariants, setHasVariants] = useState(false);
  const [options, setOptions] = useState([{ name: 'Size', values: [] }]);
  const [variants, setVariants] = useState([]);
  const [bulk, setBulk] = useState({ prefix: '', price: '', compare_at_price: '', stock: '' });
  // Metafield definitions that already exist in the Shopify store.
  const [defs, setDefs] = useState({ loading: true, configured: true, error: '', list: [], productOptions: [] });
  const [metaSearch, setMetaSearch] = useState('');
  const [hsnList, setHsnList] = useState([]);
  const [categoryModal, setCategoryModal] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [categorySaving, setCategorySaving] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoError, setVideoError] = useState('');
  const videoInput = useRef(null);
  const [submitted, setSubmitted] = useState(null); // title of the product just submitted for approval
  const [hsnModal, setHsnModal] = useState(false);
  const [hsnForm, setHsnForm] = useState({ code: '', gst_rate: '18', description: '' });
  const [hsnErrors, setHsnErrors] = useState({});
  const [hsnSaving, setHsnSaving] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api('/categories'),
      editing ? api(`/seller/products/${id}`) : Promise.resolve(null),
      api('/hsn').catch(() => ({ hsn: [] })),
      api('/seller/products/fees').catch(() => null),
    ])
      .then(([catData, productData, hsnData, feeData]) => {
        if (cancelled) return;
        setCategories(catData.categories);
        setFeePercent(feeData ? Number(feeData.platform_fee_percent) : null);
        setGstToSeller(feeData ? feeData.gst_registered !== false : true);
        const rejected = [productData?.product, ...(productData?.variants || [])].find((r) => r?.rejection_reason);
        setRejection(rejected?.rejection_reason || '');
        // HSN list (platform list + the seller's own). A product saved with an
        // HSN that is not in the list any more keeps showing it.
        const list = [...(hsnData.hsn || [])];
        let savedHsnId = '';
        const saved = productData?.product;
        if (saved?.hsn_code) {
          const match = list.find((h) => h.code === saved.hsn_code && Number(h.gst_rate) === Number(saved.gst_rate));
          if (match) savedHsnId = String(match.id);
          else {
            list.push({
              id: 'saved',
              code: saved.hsn_code,
              description: saved.hsn_description || 'Saved on this product',
              gst_rate: Number(saved.gst_rate),
              custom: true,
            });
            savedHsnId = 'saved';
          }
        }
        setHsnList(list);
        if (productData?.product) {
          const p = productData.product;
          if (productData.variants?.length) {
            const names = p.option_names || [];
            const rows = productData.variants;
            setHadVariants(true);
            setHasVariants(true);
            setOptions(
              names.map((name, i) => ({
                name,
                values: [...new Set(rows.map((r) => r.option_values?.[i]).filter(Boolean))],
              })),
            );
            setVariants(
              rows.map((r) => ({
                id: r.id,
                option_values: r.option_values || [],
                sku: r.sku || '',
                price: r.price === null || r.price === undefined ? '' : String(r.price),
                compare_at_price: r.compare_at_price === null || r.compare_at_price === undefined ? '' : String(r.compare_at_price),
                stock: r.stock === null || r.stock === undefined ? '' : String(r.stock),
                weight_grams: r.weight_grams === null || r.weight_grams === undefined ? '' : String(r.weight_grams),
                image: r.variant_image || '',
              })),
            );
          }
          const images =
            Array.isArray(p.images) && p.images.length ? p.images : p.image_url ? [p.image_url] : [];
          setForm({
            ...EMPTY,
            ...Object.fromEntries(
              Object.keys(EMPTY)
                .filter((k) => k !== 'images' && k !== 'metafields')
                .map((k) => [k, p[k] === null || p[k] === undefined ? '' : String(p[k])]),
            ),
            images,
            hsn_id: savedHsnId,
            metafields: Array.isArray(p.metafields)
              ? p.metafields.map((m) => ({
                  ...BLANK_METAFIELD,
                  ...m,
                  value: metaToForm(m),
                  ...(m.type === 'rich_text_field' ? { original: m.value } : {}),
                }))
              : [],
          });
        }
      })
      .catch((err) => toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [id, editing, toast]);

  const selectedCategory = useMemo(
    () => categories.find((c) => String(c.id) === String(form.category_id)),
    [categories, form.category_id],
  );

  const set = (key) => (e) => {
    const value = e.target ? e.target.value : e;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  // --- Package details ---------------------------------------------------
  const loadPresets = () =>
    api('/seller/products/package-presets')
      .then((data) => setPresets(data.presets || []))
      .catch(() => setPresets([]));

  useEffect(() => {
    loadPresets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setDimension = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    setPresetId('');
    setErrors((prev) => ({ ...prev, package: undefined }));
  };

  // Weight is stored in grams; the seller can type it in g or kg.
  const weightDisplay =
    weightText ??
    (form.weight_grams === '' || form.weight_grams === null || form.weight_grams === undefined
      ? ''
      : weightUnit === 'kg'
        ? String(Number(form.weight_grams) / 1000)
        : String(form.weight_grams));

  const onWeightChange = (e) => {
    const text = e.target.value;
    setWeightText(text);
    const n = Number(text);
    const grams = text === '' || !Number.isFinite(n) || n <= 0 ? '' : String(Math.round(n * (weightUnit === 'kg' ? 1000 : 1)));
    setForm((f) => ({ ...f, weight_grams: grams === '0' ? '' : grams }));
    setPresetId('');
    setErrors((prev) => ({ ...prev, weight_grams: undefined }));
  };

  const volumetricKg = DIMENSION_FIELDS.every(([key]) => validDimension(form[key]))
    ? fmtNum((Number(form.length_cm) * Number(form.width_cm) * Number(form.height_cm)) / 5000)
    : null;

  const pickPreset = (value) => {
    setPresetId(value);
    const preset = presets.find((p) => String(p.id) === String(value));
    if (!preset) return;
    setForm((f) => ({
      ...f,
      length_cm: fmtNum(preset.length_cm),
      width_cm: fmtNum(preset.width_cm),
      height_cm: fmtNum(preset.height_cm),
      ...(preset.weight_grams && !hasVariants ? { weight_grams: String(preset.weight_grams) } : {}),
    }));
    if (preset.weight_grams && hasVariants) {
      setVariants((list) => list.map((v) => ({ ...v, weight_grams: String(preset.weight_grams) })));
    }
    setWeightText(null);
    setErrors((prev) => ({ ...prev, package: undefined, weight_grams: undefined }));
  };

  const openSavePreset = () => {
    if (!DIMENSION_FIELDS.every(([key]) => validDimension(form[key]))) {
      setErrors((prev) => ({ ...prev, package: 'Enter the length, width and height first, then save them.' }));
      return;
    }
    setSavePreset({
      name: `Box ${fmtNum(form.length_cm)}×${fmtNum(form.width_cm)}×${fmtNum(form.height_cm)}`,
      busy: false,
      error: '',
    });
  };

  const submitSavePreset = async () => {
    const name = savePreset.name.trim();
    if (name.length < 2) return setSavePreset((p) => ({ ...p, error: 'Give these dimensions a name.' }));
    setSavePreset((p) => ({ ...p, busy: true, error: '' }));
    try {
      const data = await api('/seller/products/package-presets', {
        method: 'POST',
        body: {
          name,
          length_cm: Number(form.length_cm),
          width_cm: Number(form.width_cm),
          height_cm: Number(form.height_cm),
          weight_grams: !hasVariants && form.weight_grams ? Number(form.weight_grams) : null,
        },
      });
      await loadPresets();
      setPresetId(String(data.preset.id));
      setSavePreset(null);
      toast.success(data.updated ? `“${name}” updated.` : `“${name}” saved. Pick it next time from Saved dimensions.`);
    } catch (err) {
      setSavePreset((p) => ({ ...p, busy: false, error: err.message }));
    }
  };

  const deletePreset = async (preset) => {
    if (!window.confirm(`Delete “${preset.name}”? Products that used it keep their sizes.`)) return;
    try {
      await api(`/seller/products/package-presets/${preset.id}`, { method: 'DELETE' });
      if (String(presetId) === String(preset.id)) setPresetId('');
      await loadPresets();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const selectedHsn = hsnList.find((h) => String(h.id) === String(form.hsn_id)) || null;

  const pickCategory = (e) => {
    if (e.target.value === '__other') {
      setCategoryName('');
      setCategoryError('');
      setCategoryModal(true);
      return;
    }
    setForm((f) => ({ ...f, category_id: e.target.value }));
    setErrors((prev) => ({ ...prev, category_id: undefined }));
  };

  // "Other": the seller names a category that is not listed; it is added and selected.
  const saveCategory = async () => {
    const name = categoryName.replace(/\s+/g, ' ').trim();
    if (name.length < 2 || name.length > 60) {
      setCategoryError('Enter a category name of 2 to 60 characters.');
      return;
    }
    setCategorySaving(true);
    try {
      const data = await api('/categories', { method: 'POST', body: { name } });
      setCategories((list) =>
        list.some((c) => c.id === data.category.id) ? list : [...list, data.category],
      );
      setForm((f) => ({ ...f, category_id: String(data.category.id) }));
      setErrors((prev) => ({ ...prev, category_id: undefined }));
      setCategoryModal(false);
      toast.success(data.created ? `Category “${data.category.name}” added.` : `“${data.category.name}” already exists and is selected.`);
    } catch (err) {
      setCategoryError(err.message);
    } finally {
      setCategorySaving(false);
    }
  };

  // The HSN code decides the GST rate.
  const pickHsn = (e) => {
    const value = e.target.value;
    if (value === '__new') {
      setHsnForm({ code: '', gst_rate: '18', description: '' });
      setHsnErrors({});
      setHsnModal(true);
      return;
    }
    const hsn = hsnList.find((h) => String(h.id) === value);
    setForm((f) => ({ ...f, hsn_id: value, gst_rate: hsn ? String(hsn.gst_rate) : '' }));
    setErrors((prev) => ({ ...prev, hsn_id: undefined, gst_rate: undefined }));
  };

  // "Not in the list": the seller adds their own HSN (only they see it); it is then selected.
  const saveCustomHsn = async () => {
    const errs = {};
    if (!/^\d{4}(\d{2}|\d{4})?$/.test(hsnForm.code)) errs.code = 'HSN code must be 4, 6 or 8 digits, e.g. 4419.';
    if (hsnForm.description.trim().length < 3) errs.description = 'Add a short description of the goods.';
    if (Object.keys(errs).length) {
      setHsnErrors(errs);
      return;
    }
    setHsnSaving(true);
    try {
      const data = await api('/hsn', {
        method: 'POST',
        body: { code: hsnForm.code, gst_rate: Number(hsnForm.gst_rate), description: hsnForm.description.trim() },
      });
      setHsnList((list) => [...list, data.hsn]);
      setForm((f) => ({ ...f, hsn_id: String(data.hsn.id), gst_rate: String(data.hsn.gst_rate) }));
      setErrors((prev) => ({ ...prev, hsn_id: undefined }));
      setHsnModal(false);
      toast.success(`HSN ${data.hsn.code} added and selected.`);
    } catch (err) {
      setHsnErrors({ code: err.message });
    } finally {
      setHsnSaving(false);
    }
  };

  const loadDefinitions = (refresh = false) => {
    setDefs((d) => ({ ...d, loading: true, error: '' }));
    api(`/seller/products/metafield-definitions${refresh ? '?refresh=1' : ''}`)
      .then((data) =>
        setDefs({
          loading: false,
          configured: data.configured !== false,
          error: data.error || '',
          list: data.definitions || [],
          productOptions: data.productOptions || [],
          limited: Boolean(data.limited),
        }),
      )
      .catch((err) => setDefs({ loading: false, configured: true, error: err.message || 'Could not load Marketplace metafields.', list: [], productOptions: [] }));
  };
  useEffect(() => {
    loadDefinitions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- variants -----------------------------------------------------------
  const applyOptions = (nextOptions, defaults = {}) => {
    setOptions(nextOptions);
    setVariants((prev) => syncVariants(nextOptions, prev, defaults));
    setErrors((prev) => ({ ...prev, variants: undefined }));
  };

  const toggleVariants = (on) => {
    if (!on && hadVariants) return; // a variant product cannot go back to a single product
    setHasVariants(on);
    if (on && !variants.length) {
      const first = options.filter((o) => o.values.length);
      if (first.length === options.length) {
        const seeded = syncVariants(options, [], { price: form.price, compare_at_price: form.compare_at_price, stock: form.stock });
        // Keep the product being edited as the first variant instead of deleting it.
        if (editing && seeded[0]) {
          seeded[0] = { ...seeded[0], id: Number(id), sku: form.sku, price: form.price, compare_at_price: form.compare_at_price, stock: form.stock, weight_grams: form.weight_grams };
        }
        setVariants(seeded);
      }
    }
  };

  const setOptionName = (index, name) =>
    setOptions((prev) => prev.map((o, i) => (i === index ? { ...o, name } : o)));

  const addOptionValues = (index, values) => {
    const next = options.map((o, i) =>
      i === index
        ? {
            ...o,
            values: [...o.values, ...values.filter((v) => !o.values.some((x) => x.toLowerCase() === v.toLowerCase()))],
          }
        : o,
    );
    if (combinations(next).length > MAX_VARIANTS) {
      toast.error(`That makes more than ${MAX_VARIANTS} variants. Remove a value first.`);
      return;
    }
    // A product being edited with one blank option gets its first variant from the existing product.
    const wasEmpty = !variants.length && editing && !hadVariants;
    applyOptions(next, { price: form.price, compare_at_price: form.compare_at_price, stock: form.stock });
    if (wasEmpty) {
      setVariants((prev) =>
        prev.map((v, i) =>
          i === 0
            ? { ...v, id: Number(id), sku: form.sku, price: form.price, compare_at_price: form.compare_at_price, stock: form.stock, weight_grams: form.weight_grams }
            : v,
        ),
      );
    }
  };

  const removeOptionValue = (index, value) =>
    applyOptions(options.map((o, i) => (i === index ? { ...o, values: o.values.filter((v) => v !== value) } : o)));

  const addOption = () => {
    if (options.length >= MAX_OPTIONS) return;
    const suggestion = SUGGESTED_OPTIONS.find((n) => !options.some((o) => o.name.toLowerCase() === n.toLowerCase())) || '';
    applyOptions([...options, { name: suggestion, values: [] }]);
  };

  const removeOption = (index) => {
    if (hadVariants) {
      toast.info('Options cannot be removed from a product that is already saved. Create a new product instead.');
      return;
    }
    applyOptions(options.filter((_, i) => i !== index));
  };

  const setVariant = (index, key) => (e) => {
    const value = e.target.value;
    setVariants((prev) => prev.map((v, i) => (i === index ? { ...v, [key]: value } : v)));
    setErrors((prev) => ({ ...prev, variants: undefined }));
  };

  // ---- variant photos ----------------------------------------------------
  // `photoFor` is the index of the variant whose photo picker is open.
  const [photoFor, setPhotoFor] = useState(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const photoInput = useRef(null);

  const setVariantPhoto = (index, image) => {
    setVariants((prev) => prev.map((v, i) => (i === index ? { ...v, image } : v)));
  };

  // Same photo for every variant that shares one option value (e.g. all "Red").
  const usePhotoForValue = (index, optionIndex) => {
    const source = variants[index];
    if (!source?.image) return;
    const value = source.option_values[optionIndex];
    setVariants((prev) => prev.map((v) => (v.option_values[optionIndex] === value ? { ...v, image: source.image } : v)));
    toast.success(`Photo used for every “${value}” variant.`);
  };

  const uploadVariantPhoto = async (file) => {
    if (!file || photoFor === null) return;
    setPhotoUploading(true);
    try {
      const data = await prepareImageForUpload(file);
      const result = await api('/seller/products/image', { method: 'POST', body: { data } });
      const stored = result?.image?.path || result?.image?.url;
      if (!stored) throw new Error('The image was uploaded but no URL came back. Please try again.');
      setVariantPhoto(photoFor, stored);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPhotoUploading(false);
      if (photoInput.current) photoInput.current.value = '';
    }
  };

  const applyBulk = () => {
    setVariants((prev) =>
      prev.map((v) => ({
        ...v,
        price: bulk.price !== '' ? bulk.price : v.price,
        compare_at_price: bulk.compare_at_price !== '' ? bulk.compare_at_price : v.compare_at_price,
        stock: bulk.stock !== '' ? bulk.stock : v.stock,
        sku: bulk.prefix.trim()
          ? [skuPart(bulk.prefix), ...v.option_values.map(skuPart)].filter(Boolean).join('-')
          : v.sku,
      })),
    );
  };

  // ---- metafields -----------------------------------------------------------
  const setDefinedMeta = (def, value) =>
    setForm((f) => {
      const id = metaId(def);
      const index = f.metafields.findIndex((m) => metaId(m) === id);
      if (String(value).trim() === '') {
        return index < 0 ? f : { ...f, metafields: f.metafields.filter((_, i) => i !== index) };
      }
      const previous = index < 0 ? null : f.metafields[index];
      const entry = { namespace: def.namespace, key: def.key, type: def.type, value, ...(previous?.original ? { original: previous.original } : {}) };
      return {
        ...f,
        metafields: index < 0 ? [...f.metafields, entry] : f.metafields.map((m, i) => (i === index ? entry : m)),
      };
    });
  const definedValue = (def) => form.metafields.find((m) => metaId(m) === metaId(def))?.value ?? '';

  /** The choices for a metafield: allowed values, metaobject entries or the seller's products. */
  const optionsFor = (def) => {
    if (def.choices?.length) return def.choices.map((c) => ({ value: c, label: c }));
    if (def.type.endsWith('metaobject_reference')) return def.options || [];
    if (def.type.endsWith('product_reference')) return defs.productOptions;
    return null;
  };
  const isEditable = (def) => def.editable && (optionsFor(def) === null || optionsFor(def).length > 0);

  /** Metafields as readable "label: value" rows for the preview card. */
  const previewMetafields = form.metafields
    .filter((m) => m.key.trim() && String(m.value).trim())
    .map((m) => {
      const def = defs.list.find((d) => metaId(d) === metaId(m));
      const labelOf = (v) => (def ? optionsFor(def)?.find((o) => o.value === v)?.label : null) || v;
      let value = String(m.value);
      if (m.type === 'boolean') value = value === 'true' ? 'Yes' : 'No';
      else if (String(m.type).startsWith('list.')) value = parseList(value).map(labelOf).join(', ');
      else if (String(m.type).endsWith('_reference')) value = labelOf(value);
      return { label: def?.name || m.key, value };
    })
    .filter((m) => m.value);

  const metaInput = ({ type, options, value, onChange, label, id }) => {
    const isList = String(type).startsWith('list.');
    if (options?.length && isList) {
      const selected = parseList(value);
      const toggle = (v) => {
        const next = selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v];
        onChange(next.length ? JSON.stringify(next) : '');
      };
      return (
        <div
          role="group"
          aria-label={label}
          style={{ display: 'grid', gap: 4, maxHeight: 170, overflowY: 'auto', padding: 8, border: '1px solid #d6dbe3', borderRadius: 10, background: '#fff' }}
        >
          {options.map((o) => (
            <label key={o.value} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      );
    }
    if (options?.length) {
      return (
        <select id={id} className="input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    }
    if (type === 'list.single_line_text_field') {
      const items = parseList(value);
      return (
        <ChipInput
          label={label}
          values={items}
          placeholder="Type a value and press Enter"
          onAdd={(parts) => {
            const next = [...items, ...parts.filter((p) => !items.includes(p))];
            onChange(JSON.stringify(next));
          }}
          onRemove={(v) => {
            const next = items.filter((x) => x !== v);
            onChange(next.length ? JSON.stringify(next) : '');
          }}
        />
      );
    }
    if (type === 'boolean') {
      return (
        <select id={id} className="input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          <option value="true">True</option>
          <option value="false">False</option>
        </select>
      );
    }
    if (type === 'multi_line_text_field' || type === 'json' || type === 'rich_text_field') {
      return (
        <textarea
          id={id}
          className="input"
          rows={type === 'rich_text_field' ? 4 : 3}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={type === 'json' ? '{"key": "value"}' : type === 'rich_text_field' ? 'One paragraph per line' : ''}
        />
      );
    }
    const htmlType = type === 'date' ? 'date' : type === 'date_time' ? 'datetime-local' : 'text';
    const placeholder = type === 'color' ? '#1a2b3c' : type === 'url' ? 'https://…' : 'Value';
    return (
      <input
        id={id}
        className="input"
        aria-label={label}
        type={htmlType}
        inputMode={type === 'number_integer' || type === 'number_decimal' ? 'decimal' : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  };

  const validate = (stepKey) => {
    const next = {};
    if (stepKey === 'details') {
      if (!form.title.trim()) next.title = 'Give your product a clear title.';
      if (!form.category_id) next.category_id = 'Choose the category buyers will browse.';
    }
    if (stepKey === 'stock' && hasVariants) {
      const names = options.map((o) => o.name.trim().toLowerCase());
      if (options.some((o) => !o.name.trim())) next.variants = 'Give every option a name, like Size or Color.';
      else if (new Set(names).size !== names.length) next.variants = 'Each option needs a different name.';
      else if (options.some((o) => !o.values.length)) next.variants = 'Add at least one value to every option.';
      else if (!variants.length) next.variants = 'Add option values to create variants.';
      else {
        const skus = new Set();
        for (const v of variants) {
          const label = v.option_values.join(' / ');
          if (!v.sku.trim()) { next.variants = `Enter a SKU for ${label}.`; break; }
          if (skus.has(v.sku.trim().toLowerCase())) { next.variants = `SKU ${v.sku} is used twice.`; break; }
          skus.add(v.sku.trim().toLowerCase());
          if (v.price === '' || Number(v.price) < 0) { next.variants = `Enter a price for ${label}.`; break; }
          if (v.compare_at_price !== '' && Number(v.compare_at_price) < Number(v.price)) { next.variants = `Compare-at price for ${label} should be higher than its price.`; break; }
          if (v.stock === '' || !Number.isInteger(Number(v.stock)) || Number(v.stock) < 0) { next.variants = `Enter stock (a whole number) for ${label}.`; break; }
          if (v.weight_grams === '' || !Number.isInteger(Number(v.weight_grams)) || Number(v.weight_grams) <= 0) { next.variants = `Enter the weight in grams for ${label}.`; break; }
        }
      }
    }
    if (stepKey === 'stock') {
      if (!hasVariants && !form.sku.trim()) next.sku = 'A SKU is required to match orders to this product.';
      if (!hasVariants && (form.price === '' || Number(form.price) < 0)) next.price = 'Enter a selling price of 0 or more.';
      if (!hasVariants && form.compare_at_price !== '' && Number(form.compare_at_price) < Number(form.price)) {
        next.compare_at_price = 'Compare-at price should be higher than the selling price.';
      }
      if (!form.hsn_id) next.hsn_id = 'Choose the HSN code for this product.';
    }
    if (stepKey === 'stock' && !hasVariants) {
      if (form.stock === '' || !Number.isInteger(Number(form.stock)) || Number(form.stock) < 0) {
        next.stock = 'Enter the available stock as a whole number.';
      }
      if (form.weight_grams === '' || !Number.isInteger(Number(form.weight_grams)) || Number(form.weight_grams) <= 0) {
        next.weight_grams = 'Enter the packed weight (above 0).';
      }
    }
    if (stepKey === 'stock' && !DIMENSION_FIELDS.every(([key]) => validDimension(form[key]))) {
      next.package = 'Enter the packed length, width and height in cm (each between 0.1 and 1000).';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  // Uploads run one at a time so a phone on a slow connection does not stall
  // and each file gets its own resize + validation pass.
  const addImages = async (fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length || uploading) return;

    const room = MAX_IMAGES - form.images.length;
    if (room <= 0) {
      setImageError(`You can add up to ${MAX_IMAGES} images. Remove one to add another.`);
      return;
    }
    const batch = files.slice(0, room);
    setImageError(
      files.length > room
        ? `Only ${room} more image${room === 1 ? '' : 's'} fit — ${files.length - room} skipped.`
        : '',
    );
    setUploading(true);
    setUploadProgress({ done: 0, total: batch.length });

    const added = [];
    try {
      for (const [index, file] of batch.entries()) {
        try {
          const data = await prepareImageForUpload(file);
          const result = await api('/seller/products/image', { method: 'POST', body: { data } });
          // `url` is what the catalogue stores; older upload responses only
          // carried `path`. Never push undefined — it fails the product save
          // with a confusing "must be uploaded files" error.
          // Store the relative `/uploads/...` path: it is what the catalogue
          // accepts, and it stays valid whatever PUBLIC_API_URL is set to.
          const stored = result?.image?.path || result?.image?.url;
          if (!stored) throw new Error('The image was uploaded but no URL came back. Please try again.');
          added.push(stored);
        } catch (err) {
          setImageError(batch.length > 1 ? `${file.name}: ${err.message}` : err.message);
        }
        setUploadProgress({ done: index + 1, total: batch.length });
      }
    } finally {
      if (added.length) {
        setForm((f) => ({ ...f, images: [...f.images, ...added].slice(0, MAX_IMAGES) }));
        toast.success(`${added.length} image${added.length === 1 ? '' : 's'} uploaded.`);
      }
      setUploading(false);
      setUploadProgress({ done: 0, total: 0 });
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  // One product video, max 5 MB.
  const addVideo = async (file) => {
    if (!file || videoUploading) return;
    setVideoError('');
    setVideoUploading(true);
    try {
      const data = await prepareVideoForUpload(file);
      const result = await api('/seller/products/video', { method: 'POST', body: { data } });
      const stored = result?.video?.path || result?.video?.url;
      if (!stored) throw new Error('The video was uploaded but no address came back. Please try again.');
      setForm((f) => ({ ...f, video_url: stored }));
      toast.success('Video uploaded.');
    } catch (err) {
      setVideoError(err.message);
    } finally {
      setVideoUploading(false);
      if (videoInput.current) videoInput.current.value = '';
    }
  };

  const onFileChange = (e) => {
    if (e.target.files?.length) addImages(e.target.files);
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer?.files?.length) addImages(e.dataTransfer.files);
  };

  const removeImage = (index) => {
    setImageError('');
    setForm((f) => ({ ...f, images: f.images.filter((_, i) => i !== index) }));
  };

  // The first image is the featured one, in the storefront and on Shopify.
  const makeMain = (index) => {
    setForm((f) => {
      const images = [...f.images];
      const [picked] = images.splice(index, 1);
      return { ...f, images: [picked, ...images] };
    });
  };

  const next = () => {
    if (uploading) {
      toast.info('Hold on — the images are still uploading.');
      return;
    }
    if (!validate(STEPS[step].key)) {
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const back = () => {
    setErrors({});
    setStep((s) => Math.max(s - 1, 0));
  };

  const submit = async () => {
    if (uploading) {
      toast.info('Hold on — the images are still uploading.');
      return;
    }
    const failing = ['details', 'stock'].find((key) => !validate(key));
    if (failing) {
      toast.error('Some required fields need attention.');
      setStep(STEPS.findIndex((st) => st.key === failing));
      return;
    }
    setSaving(true);
    try {
      const metafields = form.metafields
        .filter((m) => m.key.trim() || String(m.value).trim())
        .map((m) => ({ namespace: m.namespace.trim() || 'custom', key: m.key.trim(), type: m.type, value: metaToApi(m) }));
      const variantFields = hasVariants
        ? {
            option_names: options.map((o) => o.name.trim()),
            variants: variants.map((v) => ({
              id: v.id || undefined,
              option_values: v.option_values,
              sku: v.sku.trim(),
              price: Number(v.price),
              compare_at_price: v.compare_at_price === '' ? null : Number(v.compare_at_price),
              stock: Number(v.stock),
              weight_grams: Number(v.weight_grams),
              image: v.image || null,
            })),
          }
        : {};
      const payload = {
        ...form,
        ...variantFields,
        metafields,
        images: form.images,
        image_url: form.images[0] || '',
        category_id: Number(form.category_id),
        // With a product type the server sets HSN + GST from it (by price where needed).
        product_type_id: null,
        // The server takes the HSN code and GST rate from the chosen HSN.
        hsn_id: form.hsn_id && form.hsn_id !== 'saved' ? Number(form.hsn_id) : undefined,
        gst_rate: Number(form.gst_rate),
        price: Number(form.price),
        compare_at_price: form.compare_at_price === '' ? null : Number(form.compare_at_price),
        stock: Number(form.stock),
        weight_grams: Number(form.weight_grams),
        video_url: form.video_url || null,
      };
      if (editing) {
        const updated = await api(`/seller/products/${id}`, { method: 'PUT', body: payload });
        if (updated.shopify?.ok) {
          toast.success('Product updated and synced to Marketplace.');
        } else if (updated.shopify && !updated.shopify.ok) {
          toast.info('Product updated. The Marketplace sync failed — an admin can retry it from Seller products.');
        } else {
          toast.success('Product updated.');
        }
      } else {
        await api('/seller/products', { method: 'POST', body: payload });
        // New products go live only after MeChitrakar reviews and publishes them.
        setSubmitted(form.title.trim() || 'Your product');
        return;
      }
      navigate('/products');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="card">
        <Spinner label="Loading product…" />
      </div>
    );
  }

  const current = STEPS[step].key;
  const isLast = step === STEPS.length - 1;

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>{editing ? 'Edit product' : 'Add a product'}</h2>
          <p>Four steps. Every field has a hint — hover the ⓘ icon for details.</p>
        </div>
        <div className="page__actions">
          <Link className="btn btn--ghost" to="/products">
            Cancel
          </Link>
        </div>
      </div>

      <div className="wizard">
        <div className="card">
          <div className="card__body" style={{ paddingBottom: 16 }}>
            <Stepper steps={STEPS} current={step} />
          </div>
        </div>

        <div className="product-form-layout">
          <div className="card">
            <div className="wizard__body">
              {current === 'details' ? (
                <div className="form-grid">
                  <Field
                    label="Product title"
                    htmlFor="title"
                    required
                    error={errors.title}
                    tooltip="What the buyer sees first. Include the key detail (material, size, pack size) so the product is easy to find."
                    className="field--full"
                  >
                    <input
                      id="title"
                      className="input"
                      value={form.title}
                      onChange={set('title')}
                      placeholder="e.g. Handcrafted Brass Diya Set (Pack of 2)"
                    />
                  </Field>

                  <Field
                    label="Category"
                    htmlFor="category_id"
                    required
                    error={errors.category_id}
                    tooltip="Category decides where buyers browse and supplies the default GST rate for this product."
                  >
                    <select id="category_id" className="input" value={form.category_id} onChange={pickCategory}>
                      <option value="">Select category</option>
                      {categories
                        // The "Other" choice below opens the add-category popup, so a
                        // category literally named Other is not listed twice.
                        .filter((c) => c.name.trim().toLowerCase() !== 'other' || String(c.id) === String(form.category_id))
                        .map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      <option value="__other">Other</option>
                    </select>
                  </Field>

                  <Field
                    label="Brand / vendor"
                    htmlFor="vendor"
                    tooltip="Your business name is used as the brand. Every product you add shows up on your store page on mechitrakar.com."
                  >
                    <input id="vendor" className="input" value={vendorName} readOnly aria-readonly="true" placeholder="Your business name" />
                  </Field>

                  <Field
                    label="Product type"
                    htmlFor="product_type"
                    tooltip="What the product is, in your own words, e.g. Wooden serving tray or Brass diya. Shown as the product type in Marketplace."
                  >
                    <input id="product_type" className="input" value={form.product_type} onChange={set('product_type')} placeholder="e.g. Brass diya" maxLength={120} />
                  </Field>

                  <Field
                    label="Tags"
                    htmlFor="tags"
                    tooltip="Comma separated keywords buyers can search for, e.g. diya, brass, diwali decor."
                  >
                    <input id="tags" className="input" value={form.tags} onChange={set('tags')} placeholder="e.g. diya, brass, diwali decor" />
                  </Field>

                  <Field
                    label="Description"
                    htmlFor="description"
                    tooltip="Explain what it is, what is included and who it is for. Specifications and warranty reduce returns."
                    className="field--full"
                  >
                    <textarea
                      id="description"
                      className="input"
                      value={form.description}
                      onChange={set('description')}
                      placeholder="Describe the product: what it is made of, its size, finish, what is in the box and how to care for it. e.g. Pair of hand-polished solid brass diyas, 3 inch each, ideal for Diwali puja and home decor."
                    />
                  </Field>

                  <div className="seo-box field--full">
                    <div className="seo-box__head">
                      <div>
                        <strong>Search engine listing</strong>
                        <p className="tiny muted">How this product appears on Google. Leave blank to use the title and description.</p>
                      </div>
                    </div>
                    <div className="seo-preview" aria-label="Google preview">
                      <span className="seo-preview__site">mechitrakar.com › products</span>
                      <span className="seo-preview__title">{(form.seo_title || form.title || 'Product title').slice(0, 70)}</span>
                      <span className="seo-preview__desc">
                        {(form.seo_description || String(form.description || '').replace(/\s+/g, ' ') || 'Product description').slice(0, 160)}
                      </span>
                    </div>
                    <Field
                      label="Page title"
                      htmlFor="seo_title"
                      hint={`${form.seo_title.length} of 70 characters recommended`}
                      tooltip="The blue headline on Google. Put the main search words first, e.g. Chhatrapati Shivaji Maharaj 3D Wooden Frame | Sunder Arts."
                    >
                      <input
                        id="seo_title"
                        className="input"
                        value={form.seo_title}
                        onChange={set('seo_title')}
                        placeholder={form.title || 'Same as the product title'}
                        maxLength={255}
                      />
                    </Field>
                    <Field
                      label="Meta description"
                      htmlFor="seo_description"
                      hint={`${form.seo_description.length} of 160 characters recommended`}
                      tooltip="The short text under the headline on Google. Say what it is and why to buy it, in one or two sentences."
                    >
                      <textarea
                        id="seo_description"
                        className="input"
                        rows={3}
                        value={form.seo_description}
                        onChange={set('seo_description')}
                        placeholder="e.g. Handcrafted 3D wooden shadow frame with acrylic glass. Perfect for home, office or gifting. Free shipping across India."
                        maxLength={320}
                      />
                    </Field>
                  </div>

                  <Field
                    label="Product images"
                    htmlFor="image_files"
                    tooltip="Add up to 8 photos. Drag several in at once, or pick them together — the first image is the main one buyers see in search results and on Marketplace. Use the ✓ button to make another photo the main one."
                    hint={`${form.images.length} of ${MAX_IMAGES} images added. JPG, PNG or WebP, up to 2 MB each.`}
                    error={imageError}
                    className="field--full"
                  >
                    <input
                      ref={fileInput}
                      id="image_files"
                      className="img-upload__input"
                      type="file"
                      accept={imageAcceptAttribute()}
                      multiple
                      onChange={onFileChange}
                      disabled={uploading}
                    />

                    <div
                      className={`gallery ${dragOver ? 'gallery--drag' : ''}`}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={onDrop}
                    >
                      {form.images.map((url, index) => (
                        <figure
                          key={url}
                          className={`gallery__item ${index === 0 ? 'gallery__item--main' : ''}`}
                        >
                          <img
                            className="gallery__img"
                            src={assetUrl(url)}
                            alt={`Product image ${index + 1}`}
                          />
                          {index === 0 ? <figcaption className="gallery__badge">Main</figcaption> : null}
                          <div className="gallery__actions">
                            {index > 0 ? (
                              <button
                                type="button"
                                className="gallery__btn"
                                onClick={() => makeMain(index)}
                                disabled={uploading}
                                title="Make this the main image"
                                aria-label={`Make image ${index + 1} the main image`}
                              >
                                <Icon name="check" size={14} />
                                <span>Main</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="gallery__btn gallery__btn--danger"
                              onClick={() => removeImage(index)}
                              disabled={uploading}
                              title="Remove this image"
                              aria-label={`Remove image ${index + 1}`}
                            >
                              <Icon name="trash" size={14} />
                            </button>
                          </div>
                        </figure>
                      ))}

                      {form.images.length < MAX_IMAGES ? (
                        <label
                          htmlFor="image_files"
                          className={`gallery__add ${form.images.length === 0 ? 'gallery__add--solo' : ''}`}
                        >
                          {uploading ? (
                            <Spinner
                              label={
                                uploadProgress.total > 1
                                  ? `Uploading ${Math.min(uploadProgress.done + 1, uploadProgress.total)} of ${uploadProgress.total}…`
                                  : 'Uploading image…'
                              }
                            />
                          ) : (
                            <>
                              <span className="gallery__icon">
                                <Icon name="plus" size={20} />
                              </span>
                              <strong>{form.images.length ? 'Add more images' : 'Drag images here, or click to upload'}</strong>
                              <span className="small muted">
                                JPG, PNG or WebP · max 2 MB each · up to {MAX_IMAGES} images · first one is the main image
                              </span>
                            </>
                          )}
                        </label>
                      ) : null}
                    </div>
                  </Field>

                  <Field
                    label="Product video"
                    htmlFor="product_video"
                    className="field--full"
                    error={videoError}
                    tooltip="A short clip showing the product from all sides or in use. Optional. One video per product."
                    hint="Optional — one MP4, MOV or WebM video, up to 5 MB."
                  >
                    <input
                      ref={videoInput}
                      id="product_video"
                      type="file"
                      accept={videoAcceptAttribute()}
                      hidden
                      onChange={(e) => addVideo(e.target.files?.[0])}
                    />
                    {form.video_url ? (
                      <div className="video-box">
                        <video className="video-box__player" src={assetUrl(form.video_url)} controls preload="metadata" />
                        <div className="video-box__actions">
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => videoInput.current?.click()} disabled={videoUploading}>
                            {videoUploading ? 'Uploading…' : 'Replace video'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            onClick={() => setForm((f) => ({ ...f, video_url: '' }))}
                            disabled={videoUploading}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="video-box video-box--empty"
                        onClick={() => videoInput.current?.click()}
                        disabled={videoUploading}
                      >
                        <span className="gallery__icon"><Icon name={videoUploading ? 'upload' : 'plus'} size={18} /></span>
                        <strong>{videoUploading ? 'Uploading video…' : 'Add a product video'}</strong>
                        <span className="small muted">MP4, MOV or WebM · up to 5 MB</span>
                      </button>
                    )}
                  </Field>
                </div>
              ) : null}

              {current === 'stock' && rejection ? (
                <div className="alert alert--error" style={{ marginBottom: 16 }}>
                  <Icon name="alert" size={17} />
                  <p>
                    <strong>Not approved:</strong> {rejection}
                    <br />
                    Fix this and save the product to send it back for review.
                  </p>
                </div>
              ) : null}

              {current === 'stock' ? (
                <div className="stack">
                  <h3 className="form-section__title">Variants</h3>
                  <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', cursor: hadVariants ? 'default' : 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hasVariants}
                      disabled={hadVariants}
                      onChange={(e) => toggleVariants(e.target.checked)}
                      style={{ marginTop: 3 }}
                    />
                    <span>
                      <strong>This product has options</strong>
                      <span className="small muted" style={{ display: 'block' }}>
                        Use options when it comes in different sizes, colors or materials. Each combination becomes a
                        variant with its own SKU, price and stock, all under one product.
                      </span>
                    </span>
                  </label>

                  {errors.variants ? <div className="alert alert--warn"><Icon name="alert" size={17} /><p>{errors.variants}</p></div> : null}

                  {hasVariants ? (
                    <>
                      <div style={{ display: 'grid', gap: 12 }}>
                        {options.map((option, index) => (
                          <div key={index} style={{ border: '1px solid #e1e5ec', borderRadius: 12, padding: 12, display: 'grid', gap: 8 }}>
                            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                              <input
                                className="input"
                                list="option-suggestions"
                                aria-label={`Option ${index + 1} name`}
                                placeholder="Option name, e.g. Size or Colour"
                                value={option.name}
                                disabled={hadVariants}
                                onChange={(e) => setOptionName(index, e.target.value)}
                                style={{ maxWidth: 240 }}
                              />
                              {options.length > 1 && !hadVariants ? (
                                <button type="button" className="btn btn--ghost btn--sm" onClick={() => removeOption(index)}>
                                  <Icon name="trash" size={14} /> Remove option
                                </button>
                              ) : null}
                            </div>
                            <ChipInput
                              label={`${option.name || 'Option'} values`}
                              values={option.values}
                              placeholder="Type a value and press Enter, e.g. Small, Medium, Large"
                              onAdd={(values) => addOptionValues(index, values)}
                              onRemove={(value) => removeOptionValue(index, value)}
                            />
                          </div>
                        ))}
                        <datalist id="option-suggestions">
                          {SUGGESTED_OPTIONS.map((n) => <option key={n} value={n} />)}
                        </datalist>
                        {options.length < MAX_OPTIONS && !hadVariants ? (
                          <div>
                            <button type="button" className="btn btn--outline btn--sm" onClick={addOption}>
                              <Icon name="plus" size={14} /> Add another option
                            </button>
                          </div>
                        ) : null}
                      </div>

                      {variants.length ? (
                        <>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                            <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                              SKU prefix
                              <input className="input" style={{ width: 130 }} placeholder="e.g. DIYA" value={bulk.prefix} onChange={(e) => setBulk((b) => ({ ...b, prefix: e.target.value }))} />
                            </label>
                            <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                              Price (₹)
                              <input className="input" style={{ width: 100 }} type="number" min="0" step="0.01" value={bulk.price} onChange={(e) => setBulk((b) => ({ ...b, price: e.target.value }))} />
                            </label>
                            <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                              Compare at (₹)
                              <input className="input" style={{ width: 100 }} type="number" min="0" step="0.01" value={bulk.compare_at_price} onChange={(e) => setBulk((b) => ({ ...b, compare_at_price: e.target.value }))} />
                            </label>
                            <label style={{ display: 'grid', gap: 3, fontSize: 12 }}>
                              Stock
                              <input className="input" style={{ width: 90 }} type="number" min="0" step="1" value={bulk.stock} onChange={(e) => setBulk((b) => ({ ...b, stock: e.target.value }))} />
                            </label>
                            <button type="button" className="btn btn--outline btn--sm" onClick={applyBulk}>
                              Apply to all variants
                            </button>
                          </div>

                          <div className="table-wrap">
                            <table className="table">
                              <thead>
                                <tr>
                                  <th>Photo</th>
                                  <th>Variant</th>
                                  <th>SKU</th>
                                  <th>Price (₹)</th>
                                  <th>Compare at</th>
                                  <th>Stock</th>
                                  <th>Weight (g) <span className="req">*</span></th>
                                </tr>
                              </thead>
                              <tbody>
                                {variants.map((v, index) => (
                                  <tr key={comboKey(v.option_values)}>
                                    <td>
                                      <button
                                        type="button"
                                        className={`variant-photo ${v.image ? 'has-photo' : ''}`}
                                        onClick={() => setPhotoFor(index)}
                                        aria-label={`${v.image ? 'Change' : 'Add'} photo for ${v.option_values.join(' / ')}`}
                                        title={v.image ? 'Change photo' : 'Add photo'}
                                      >
                                        {v.image ? <img src={assetUrl(v.image)} alt="" /> : <Icon name="image" size={18} />}
                                      </button>
                                    </td>
                                    <td><strong>{v.option_values.join(' / ')}</strong></td>
                                    <td><input className="input" style={{ minWidth: 130 }} aria-label={`SKU for ${v.option_values.join(' / ')}`} value={v.sku} onChange={setVariant(index, 'sku')} /></td>
                                    <td><input className="input" style={{ width: 96 }} type="number" min="0" step="0.01" aria-label={`Price for ${v.option_values.join(' / ')}`} value={v.price} onChange={setVariant(index, 'price')} /></td>
                                    <td><input className="input" style={{ width: 96 }} type="number" min="0" step="0.01" aria-label={`Compare at price for ${v.option_values.join(' / ')}`} value={v.compare_at_price} onChange={setVariant(index, 'compare_at_price')} /></td>
                                    <td><input className="input" style={{ width: 80 }} type="number" min="0" step="1" aria-label={`Stock for ${v.option_values.join(' / ')}`} value={v.stock} onChange={setVariant(index, 'stock')} /></td>
                                    <td><input className="input" style={{ width: 90 }} type="number" min="1" step="1" aria-label={`Weight for ${v.option_values.join(' / ')}`} value={v.weight_grams} onChange={setVariant(index, 'weight_grams')} /></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <p className="small muted">
                            {variants.length} variant{variants.length === 1 ? '' : 's'}. Removing an option value deletes
                            its variants when you save. The product images above are shared by every variant; add a photo to a
                            variant to show it when a customer picks that option.
                          </p>
                        </>
                      ) : (
                        <p className="small muted">Add values to your options and the variants appear here.</p>
                      )}
                    </>
                  ) : (
                    <p className="small muted">
                      Leave this unticked for a single product and enter its SKU, price and stock below.
                    </p>
                  )}
                </div>
              ) : null}

              {current === 'metafields' ? (
                <div className="stack">
                  <p className="small muted">
                    These are the metafields that exist in your Marketplace store. Fill the ones that apply to this
                    product; blank ones are skipped. They are saved on the Marketplace product.
                  </p>

                  {defs.list.filter(isEditable).length > 8 ? (
                    <input
                      className="input"
                      style={{ maxWidth: 260 }}
                      placeholder="Search metafields"
                      aria-label="Search metafields"
                      value={metaSearch}
                      onChange={(e) => setMetaSearch(e.target.value)}
                    />
                  ) : null}

                  {defs.error ? (
                    <div className="alert alert--warn"><Icon name="alert" size={17} /><p>{defs.error}</p></div>
                  ) : null}
                  {!defs.configured ? <p className="small muted">Marketplace is not connected yet.</p> : null}
                  {defs.loading && !defs.list.length ? <Spinner label="Loading Marketplace metafields…" /> : null}
                  {!defs.loading && defs.configured && !defs.error && !defs.list.length ? (
                    <p className="small muted">
                      {defs.limited
                        ? 'There are no extra details to fill in for this product. Continue to the next step.'
                        : 'No product metafields exist in your Marketplace store.'}
                    </p>
                  ) : null}

                  <div style={{ display: 'grid', gap: 12 }}>
                    {defs.list
                      .filter(isEditable)
                      .filter((d) => {
                        const q = metaSearch.trim().toLowerCase();
                        return !q || `${d.name} ${d.namespace}.${d.key}`.toLowerCase().includes(q);
                      })
                      .map((def) => {
                        const inputId = `meta-${def.namespace}-${def.key}`;
                        return (
                          <div
                            key={metaId(def)}
                            style={{ display: 'grid', gridTemplateColumns: 'minmax(160px, 1fr) minmax(200px, 1.6fr)', gap: 10, alignItems: 'start' }}
                          >
                            <label htmlFor={inputId} style={{ display: 'grid', gap: 2 }}>
                              <strong>{def.name}</strong>
                              {def.description ? <span className="tiny muted">{def.description}</span> : null}
                            </label>
                            {metaInput({
                              id: inputId,
                              type: def.type,
                              options: optionsFor(def),
                              value: definedValue(def),
                              label: def.name,
                              onChange: (value) => setDefinedMeta(def, value),
                            })}
                          </div>
                        );
                      })}
                  </div>

                  {defs.list.some((d) => !isEditable(d)) ? (
                    <p className="tiny muted">
                      Not editable here (set them in Marketplace): {defs.list.filter((d) => !isEditable(d)).map((d) => d.name).join(', ')}.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {current === 'stock' ? (
                <div className="form-grid form-section">
                  <h3 className="form-section__title field--full">Pricing &amp; tax</h3>
                  {hasVariants ? (
                    <div className="field field--full">
                      <div className="alert alert--info">
                        <Icon name="package" size={17} />
                        <p>
                          SKU, price and compare-at price are set per variant in the table above.
                          GST below applies to every variant.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                  <Field
                    label="SKU (product code)"
                    htmlFor="sku"
                    required
                    error={errors.sku}
                    tooltip="Your unique stock keeping code. Website and Marketplace orders are matched to your product using this SKU, so keep it stable."
                  >
                    <input id="sku" className="input" value={form.sku} onChange={set('sku')} placeholder="e.g. KK-DIYA-02" />
                  </Field>

                  <Field
                    label="Selling price (₹)"
                    htmlFor="price"
                    required
                    error={errors.price}
                    tooltip="The price buyers pay, excluding GST. GST is added at checkout."
                  >
                    <input id="price" className="input" type="number" min="0" step="0.01" value={form.price} onChange={set('price')} placeholder="e.g. 499" />
                  </Field>

                  <Field
                    label="Compare at price (₹)"
                    htmlFor="compare_at_price"
                    error={errors.compare_at_price}
                    tooltip="The original or MRP price. It is shown struck through to highlight your discount."
                  >
                    <input
                      id="compare_at_price"
                      className="input"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.compare_at_price}
                      onChange={set('compare_at_price')}
                      placeholder="e.g. 699"
                    />
                  </Field>

                    </>
                  )}

                  <Field
                    label="HSN code"
                    htmlFor="hsn_id"
                    required
                    error={errors.hsn_id}
                    tooltip="The HSN code of the goods. It decides the GST rate and is printed on the tax invoice."
                    hint={selectedHsn ? selectedHsn.description : 'Not in the list? Choose “Add an HSN code” at the bottom.'}
                  >
                    <select id="hsn_id" className="input" value={form.hsn_id} onChange={pickHsn}>
                      <option value="">Select HSN code…</option>
                      {hsnList.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.code} — {h.description.length > 70 ? `${h.description.slice(0, 70)}…` : h.description}
                          {h.custom ? ' · yours' : ''}
                        </option>
                      ))}
                      <option value="__new">+ Add an HSN code not in the list…</option>
                    </select>
                  </Field>
                  <Field label="GST rate" htmlFor="gst_rate" tooltip="Set by the HSN code you choose.">
                    <input
                      id="gst_rate"
                      className="input"
                      value={selectedHsn ? `${selectedHsn.gst_rate}%` : ''}
                      placeholder="Choose an HSN code"
                      readOnly
                    />
                  </Field>

                  <div className="field field--full">
                    <strong className="small" style={{ display: "block", marginBottom: 6 }}>GST &amp; commission per sale</strong>
                    <FeeBreakdown
                      rows={
                        hasVariants
                          ? variants.map((v) => ({ label: v.option_values.join(' / '), price: v.price }))
                          : [{ label: 'single', price: form.price }]
                      }
                      gstRate={selectedHsn ? selectedHsn.gst_rate : null}
                      feePercent={feePercent}
                      gstToSeller={gstToSeller}
                    />
                  </div>
                </div>
              ) : null}

              {current === 'stock' ? (
                <div className="form-grid form-section">
                  <h3 className="form-section__title field--full">Inventory</h3>
                  {hasVariants ? null : (
                    <>
                  <Field
                    label="Stock quantity"
                    htmlFor="stock"
                    required
                    error={errors.stock}
                    tooltip="How many units you can ship right now. Set 0 to keep the product listed but unavailable."
                  >
                    <input id="stock" className="input" type="number" min="0" step="1" value={form.stock} onChange={set('stock')} placeholder="e.g. 25" />
                  </Field>


                    </>
                  )}

                  <Field
                    label="Listing status"
                    htmlFor="status"
                    tooltip="Active products are visible to buyers. Draft keeps it private until you are ready. Archived hides it permanently."
                  >
                    <select id="status" className="input" value={form.status} onChange={set('status')}>
                      <option value="active">Active — visible to buyers</option>
                      <option value="draft">Draft — hidden</option>
                      <option value="archived">Archived</option>
                    </select>
                  </Field>

                  <div className="field field--full">
                    <div className="alert alert--warn">
                      <Icon name="truck" size={17} />
                      <p>
                        This product will be fulfilled by{' '}
                        <strong>{profile?.shipping_mode === 'mechitrakar' ? 'MeChitrakar' : 'you'}</strong>. You can
                        change that in your seller profile.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {current === 'stock' ? (
                <div className="form-section package">
                  <h3 className="form-section__title">
                    Package details <span className="req">*</span>
                  </h3>
                  <p className="small muted package__intro">
                    Size and weight of one packed parcel. Couriers charge for the higher of the actual weight and the
                    volumetric weight (length × width × height ÷ 5000).
                  </p>

                  <div className="package__presets">
                    <label className="float-field package__select">
                      <span className="float-field__label">Saved dimensions</span>
                      <Icon name="package" size={16} className="float-field__icon" />
                      <select className="input" value={presetId} onChange={(e) => pickPreset(e.target.value)} aria-label="Saved dimensions">
                        <option value="">Custom dimensions</option>
                        {presets.map((p) => (
                          <option key={p.id} value={p.id}>{presetLabel(p)}</option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className="link-btn package__link" onClick={() => setManagePresets(true)}>
                      <Icon name="settings" size={15} /> Manage dimensions
                    </button>
                  </div>

                  <button type="button" className="link-btn package__link package__save" onClick={openSavePreset}>
                    <Icon name="bookmark" size={15} /> <u>Save these dimensions</u>
                  </button>

                  <div className={`package__grid ${hasVariants ? 'package__grid--dims' : ''}`}>
                    {DIMENSION_FIELDS.map(([key, label]) => (
                      <label key={key} className={`float-field ${errors.package && !validDimension(form[key]) ? 'float-field--error' : ''}`}>
                        <span className="float-field__label">{label}</span>
                        <input
                          id={key}
                          className="input"
                          type="number"
                          min="0.1"
                          step="0.1"
                          inputMode="decimal"
                          value={form[key]}
                          onChange={setDimension(key)}
                          placeholder="0"
                        />
                        <span className="float-field__suffix">cm</span>
                      </label>
                    ))}
                    {hasVariants ? null : (
                      <>
                        <label className={`float-field ${errors.weight_grams ? 'float-field--error' : ''}`}>
                          <span className="float-field__label">Weight</span>
                          <input
                            id="weight_grams"
                            className="input"
                            type="number"
                            min="0"
                            step={weightUnit === 'kg' ? '0.001' : '1'}
                            inputMode="decimal"
                            value={weightDisplay}
                            onChange={onWeightChange}
                            placeholder="0"
                          />
                        </label>
                        <label className="float-field package__unit">
                          <span className="float-field__label">Unit</span>
                          <select className="input" value={weightUnit} onChange={(e) => { setWeightUnit(e.target.value); setWeightText(null); }} aria-label="Weight unit">
                            <option value="g">g</option>
                            <option value="kg">kg</option>
                          </select>
                        </label>
                      </>
                    )}
                  </div>
                  {errors.package ? <p className="field__error">{errors.package}</p> : null}
                  {errors.weight_grams && !hasVariants ? <p className="field__error">{errors.weight_grams}</p> : null}
                  {volumetricKg ? (
                    <p className="tiny muted package__vol">
                      Volumetric weight: <strong>{volumetricKg} kg</strong>
                      {!hasVariants && form.weight_grams ? ` · actual weight ${fmtKg(form.weight_grams)} kg` : ''}
                    </p>
                  ) : null}
                  {hasVariants ? (
                    <p className="tiny muted package__vol">
                      Weight is set for each variant in the table above. Picking saved dimensions that include a weight
                      fills it into every variant.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {current === 'review' ? (
                <div className="stack">
                  <div className="review-block">
                    <div className="review-block__head">
                      <strong>Product details</strong>
                      <button type="button" className="link-btn" onClick={() => setStep(0)}>Edit</button>
                    </div>
                    <div className="review-grid">
                      <div><span>Title</span><strong>{form.title || '—'}</strong></div>
                      <div><span>Category</span><strong>{selectedCategory?.name || '—'}</strong></div>
                      <div><span>Product type</span><strong>{form.product_type || '—'}</strong></div>
                      <div><span>Brand</span><strong>{vendorName || '—'}</strong></div>
                      <div><span>Tags</span><strong>{form.tags || '—'}</strong></div>
                      <div><span>Search title</span><strong>{form.seo_title || form.title || '—'}</strong></div>
                      <div><span>Search description</span><strong>{form.seo_description || 'Uses the description'}</strong></div>
                      <div>
                        <span>Images</span>
                        <strong>{form.images.length ? `${form.images.length} added` : '—'}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="review-block">
                    <div className="review-block__head">
                      <strong>Pricing &amp; tax</strong>
                      <button type="button" className="link-btn" onClick={() => setStep(1)}>Edit</button>
                    </div>
                    <div className="review-grid">
                      {hasVariants ? (
                        <div><span>Variants</span><strong>{variants.length} ({options.map((o) => o.name).join(' / ')})</strong></div>
                      ) : (
                        <>
                          <div><span>SKU</span><strong>{form.sku || '—'}</strong></div>
                          <div><span>Selling price</span><strong>{form.price ? inr(form.price) : '—'}</strong></div>
                          <div><span>Compare at</span><strong>{form.compare_at_price ? inr(form.compare_at_price) : '—'}</strong></div>
                        </>
                      )}
                      <div><span>HSN</span><strong>{selectedHsn ? selectedHsn.code : '—'}</strong></div>
                      <div><span>GST</span><strong>{selectedHsn ? `${selectedHsn.gst_rate}%` : '—'}</strong></div>
                    </div>
                  </div>

                  <div className="review-block">
                    <div className="review-block__head">
                      <strong>Inventory</strong>
                      <button type="button" className="link-btn" onClick={() => setStep(1)}>Edit</button>
                    </div>
                    <div className="review-grid">
                      <div>
                        <span>Stock</span>
                        <strong>{hasVariants ? variants.reduce((sum, v) => sum + Number(v.stock || 0), 0) : form.stock || '0'}</strong>
                      </div>
                      {hasVariants ? null : (
                        <div><span>Weight</span><strong>{form.weight_grams ? `${form.weight_grams} g` : '—'}</strong></div>
                      )}
                      <div>
                        <span>Package</span>
                        <strong>
                          {DIMENSION_FIELDS.every(([key]) => form[key])
                            ? `${fmtNum(form.length_cm)} × ${fmtNum(form.width_cm)} × ${fmtNum(form.height_cm)} cm`
                            : '—'}
                        </strong>
                      </div>
                      <div><span>Status</span><strong>{form.status}</strong></div>
                      <div><span>Fulfilment</span><strong>{profile?.shipping_mode === 'mechitrakar' ? 'MeChitrakar' : 'Seller'}</strong></div>
                    </div>
                  </div>

                  {hasVariants && variants.length ? (
                    <div className="review-block">
                      <div className="review-block__head">
                        <strong>Variants</strong>
                        <button type="button" className="link-btn" onClick={() => setStep(1)}>Edit</button>
                      </div>
                      <div className="table-wrap">
                        <table className="table">
                          <thead><tr><th>Variant</th><th>SKU</th><th className="table__num">Price</th><th className="table__num">Stock</th></tr></thead>
                          <tbody>
                            {variants.map((v) => (
                              <tr key={comboKey(v.option_values)}>
                                <td>{v.option_values.join(' / ')}</td>
                                <td>{v.sku}</td>
                                <td className="table__num">{inr(v.price)}</td>
                                <td className="table__num">{v.stock}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  {form.metafields.some((m) => m.key.trim()) ? (
                    <div className="review-block">
                      <div className="review-block__head">
                        <strong>Metafields</strong>
                        <button type="button" className="link-btn" onClick={() => setStep(2)}>Edit</button>
                      </div>
                      <div className="review-grid">
                        {form.metafields.filter((m) => m.key.trim()).map((m, i) => (
                          <div key={i}><span>{m.namespace || 'custom'}.{m.key}</span><strong>{metaDisplay(m)}</strong></div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {form.description ? (
                    <div className="review-block">
                      <strong>Description</strong>
                      <p className="small muted" style={{ lineHeight: 1.6 }}>{form.description}</p>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="wizard__foot">
              <button type="button" className="btn btn--ghost" onClick={back} disabled={saving}>
                {step === 0 ? 'Back to catalogue' : 'Back'}
              </button>
              {isLast ? (
                <button type="button" className="btn btn--primary" onClick={submit} disabled={saving}>
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Submit for approval'}
                  <Icon name="check" size={16} />
                </button>
              ) : (
                <button type="button" className="btn btn--primary" onClick={next}>
                  Continue <Icon name="arrowRight" size={16} />
                </button>
              )}
            </div>
          </div>

          <ProductPreview
            form={{ ...form, vendor: vendorName }}
            hasVariants={hasVariants}
            options={options}
            variants={variants}
            categoryName={selectedCategory?.name}
            shippingLabel={profile?.shipping_mode === 'mechitrakar' ? 'MeChitrakar shipping' : 'Seller shipping'}
            metafieldRows={previewMetafields}
          />
        </div>
      </div>

      <Modal
        open={Boolean(savePreset)}
        onClose={() => !savePreset?.busy && setSavePreset(null)}
        title="Save these dimensions"
        subtitle={
          savePreset
            ? `${fmtNum(form.length_cm)} × ${fmtNum(form.width_cm)} × ${fmtNum(form.height_cm)} cm${
                !hasVariants && form.weight_grams ? ` · ${form.weight_grams} g` : ''
              }`
            : ''
        }
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setSavePreset(null)} disabled={savePreset?.busy}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" onClick={submitSavePreset} disabled={savePreset?.busy}>
              {savePreset?.busy ? 'Saving…' : 'Save'}
            </button>
          </>
        }
      >
        {savePreset ? (
          <div className="stack">
            <Field label="Name" htmlFor="preset_name" required hint="Saving with a name you already use updates that set." error={savePreset.error}>
              <input
                id="preset_name"
                className="input"
                maxLength={60}
                value={savePreset.name}
                onChange={(e) => setSavePreset((p) => ({ ...p, name: e.target.value, error: '' }))}
                onKeyDown={(e) => e.key === 'Enter' && submitSavePreset()}
                placeholder="e.g. Small diya box"
                autoFocus
              />
            </Field>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={managePresets}
        onClose={() => setManagePresets(false)}
        title="Saved dimensions"
        subtitle="Package sizes you can pick in any product."
        size="sm"
        footer={
          <button type="button" className="btn btn--ghost" onClick={() => setManagePresets(false)}>
            Close
          </button>
        }
      >
        {presets.length ? (
          <ul className="preset-list">
            {presets.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>{p.name}</strong>
                  <div className="tiny muted">
                    {fmtNum(p.length_cm)} × {fmtNum(p.width_cm)} × {fmtNum(p.height_cm)} cm
                    {p.weight_grams ? ` · ${p.weight_grams} g` : ''}
                  </div>
                </div>
                <div className="preset-list__actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => {
                      pickPreset(String(p.id));
                      setManagePresets(false);
                    }}
                  >
                    Use
                  </button>
                  <button type="button" className="icon-btn icon-btn--danger" title="Delete" aria-label={`Delete ${p.name}`} onClick={() => deletePreset(p)}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">
            Nothing saved yet. Enter a length, width and height, then press “Save these dimensions”.
          </p>
        )}
      </Modal>

      <Modal
        open={categoryModal}
        onClose={() => setCategoryModal(false)}
        title="Add a category"
        subtitle="Name the category your product belongs to. It is added to the list for everyone."
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setCategoryModal(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={saveCategory} disabled={categorySaving}>
              {categorySaving ? 'Adding…' : 'Add and select'}
            </button>
          </>
        }
      >
        <Field label="Category name" htmlFor="new_category_name" required error={categoryError} hint="e.g. Pooja Essentials, Festive Decor, Handloom Textiles">
          <input
            id="new_category_name"
            className="input"
            value={categoryName}
            maxLength={60}
            autoFocus
            placeholder="e.g. Pooja Essentials"
            onChange={(e) => {
              setCategoryName(e.target.value);
              setCategoryError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                saveCategory();
              }
            }}
          />
        </Field>
      </Modal>

      <Modal
        open={Boolean(submitted)}
        onClose={() => navigate('/products')}
        title="Submitted for approval"
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => window.location.assign('/products/new')}
            >
              Add another product
            </button>
            <button type="button" className="btn btn--primary" onClick={() => navigate('/products')}>
              Go to my products
            </button>
          </>
        }
      >
        <div className="submitted">
          <span className="submitted__icon"><Icon name="checkCircle" size={30} /></span>
          <p>
            <strong>{submitted}</strong> has been submitted. The MeChitrakar team will review it, and it goes live on
            the store once approved. You can still edit it from My products while it is under review.
          </p>
        </div>
      </Modal>

      <Modal
        open={hsnModal}
        onClose={() => setHsnModal(false)}
        title="Add an HSN code"
        subtitle="Use this when your HSN code is not in the list. Only you will see it."
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setHsnModal(false)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={saveCustomHsn} disabled={hsnSaving}>
              {hsnSaving ? 'Saving…' : 'Save and select'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="HSN code" htmlFor="new_hsn_code" required error={hsnErrors.code} hint="4, 6 or 8 digits, e.g. 4419">
            <input id="new_hsn_code" className="input" value={hsnForm.code} inputMode="numeric" maxLength={8} placeholder="4419" onChange={(e) => setHsnForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, '') }))} />
          </Field>
          <Field label="GST rate" htmlFor="new_hsn_rate" required tooltip="The GST rate for this HSN code. Check with your CA if unsure.">
            <select id="new_hsn_rate" className="input" value={hsnForm.gst_rate} onChange={(e) => setHsnForm((f) => ({ ...f, gst_rate: e.target.value }))}>
              {rateOptions(hsnForm.gst_rate).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="Description of the goods" htmlFor="new_hsn_description" required error={hsnErrors.description} className="field--full">
            <textarea id="new_hsn_description" className="input" rows={2} maxLength={200} value={hsnForm.description} placeholder="e.g. Wooden tableware and kitchenware" onChange={(e) => setHsnForm((f) => ({ ...f, description: e.target.value }))} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={photoFor !== null && Boolean(variants[photoFor])}
        onClose={() => setPhotoFor(null)}
        title={photoFor !== null && variants[photoFor] ? `Photo for ${variants[photoFor].option_values.join(' / ')}` : 'Variant photo'}
        subtitle="Customers see this photo when they pick this option. Choose one of the product images or upload a new one."
        footer={
          <>
            {photoFor !== null && variants[photoFor]?.image ? (
              <button type="button" className="btn btn--ghost" onClick={() => setVariantPhoto(photoFor, '')}>
                Remove photo
              </button>
            ) : null}
            <button type="button" className="btn btn--primary" onClick={() => setPhotoFor(null)}>
              Done
            </button>
          </>
        }
      >
        {photoFor !== null && variants[photoFor] ? (
          <div className="stack">
            <div className="variant-photo-grid">
              {[...new Set([...form.images, ...variants.map((v) => v.image).filter(Boolean)])].map((src) => (
                <button
                  key={src}
                  type="button"
                  className={`variant-photo-pick ${variants[photoFor].image === src ? 'is-active' : ''}`}
                  onClick={() => setVariantPhoto(photoFor, src)}
                  aria-pressed={variants[photoFor].image === src}
                >
                  <img src={assetUrl(src)} alt="" loading="lazy" />
                  {variants[photoFor].image === src ? <span className="variant-photo-pick__tick"><Icon name="check" size={14} /></span> : null}
                </button>
              ))}
              <button
                type="button"
                className="variant-photo-pick variant-photo-pick--upload"
                onClick={() => photoInput.current?.click()}
                disabled={photoUploading}
              >
                {photoUploading ? <Spinner /> : <Icon name="upload" size={20} />}
                <span>{photoUploading ? 'Uploading…' : 'Upload photo'}</span>
              </button>
            </div>
            <input
              ref={photoInput}
              type="file"
              accept={imageAcceptAttribute()}
              hidden
              onChange={(e) => uploadVariantPhoto(e.target.files?.[0])}
            />
            {variants[photoFor].image && variants[photoFor].option_values.length ? (
              <div className="variant-photo-apply">
                {variants[photoFor].option_values.map((value, optionIndex) =>
                  variants.filter((v) => v.option_values[optionIndex] === value).length > 1 ? (
                    <button key={value} type="button" className="btn btn--ghost btn--sm" onClick={() => usePhotoForValue(photoFor, optionIndex)}>
                      Use for every “{value}” variant
                    </button>
                  ) : null,
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}