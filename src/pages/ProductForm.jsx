import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { rateFor, rateLabel, rateOptions, isOldRate } from '../lib/gst.js';
import { useAuth } from '../auth.jsx';
import { api, assetUrl, inr } from '../api.js';
import { Badge, Field, Icon, Spinner, Stepper, useToast } from '../components/UI.jsx';
import ProductPreview from '../components/ProductPreview.jsx';
import { imageAcceptAttribute, prepareImageForUpload } from '../lib/image.js';

const STEPS = [
  { key: 'details', label: 'Details' },
  { key: 'variants', label: 'Variants' },
  { key: 'metafields', label: 'Metafields' },
  { key: 'pricing', label: 'Pricing & tax' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'review', label: 'Review' },
];


// Mirrors MAX_PRODUCT_IMAGES in backend/lib/products.js.
const MAX_IMAGES = 8;

const MAX_VARIANTS = 100;
const MAX_OPTIONS = 3;
const SUGGESTED_OPTIONS = ['Size', 'Color', 'Material', 'Style'];
const BLANK_METAFIELD = { namespace: 'custom', key: '', type: 'single_line_text_field', value: '' };

const metaId = (m) => `${m.namespace}.${m.key}`.toLowerCase();
// Rich text is stored as JSON; the form edits it as plain lines of text.
const richToText = (value) => {
  try {
    const collect = (node) =>
      node?.type === 'text' ? node.value || '' : (node?.children || []).map(collect).join(node?.type === 'root' || node?.type === 'list' ? '\n' : '');
    return collect(JSON.parse(value));
  } catch {
    return String(value ?? '');
  }
};
const textToRich = (text) => {
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return '';
  return JSON.stringify({
    type: 'root',
    children: lines.map((line) => ({ type: 'paragraph', children: [{ type: 'text', value: line }] })),
  });
};
const metaToForm = (m) => (m.type === 'rich_text_field' ? richToText(m.value) : m.value);
const metaToApi = (m) => (m.type === 'rich_text_field' ? textToRich(m.value) : String(m.value).trim());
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
  product_type_id: '', // '' = not chosen yet, 'other' = not in the list, else a type id
  tags: '',
  images: [],
  sku: '',
  price: '',
  compare_at_price: '',
  gst_rate: '',
  stock: '',
  weight_grams: '',
  status: 'active',
  metafields: [],
};

export default function ProductForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { profile } = useAuth();

  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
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
  const [productTypes, setProductTypes] = useState([]);
  const fileInput = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api('/categories'),
      editing ? api(`/seller/products/${id}`) : Promise.resolve(null),
      api('/product-types').catch(() => ({ product_types: [] })),
    ])
      .then(([catData, productData, typeData]) => {
        if (cancelled) return;
        setCategories(catData.categories);
        const typeList = typeData.product_types || [];
        const saved = productData?.product;
        // A product saved with a type an admin has since hidden keeps showing it.
        if (saved?.product_type_id && !typeList.some((t) => t.id === saved.product_type_id)) {
          typeList.push({
            id: saved.product_type_id,
            category_id: saved.category_id,
            name: saved.product_type || 'Current product type',
            hsn_code: saved.hsn_code || '—',
            gst_rate: saved.gst_rate,
            price_limit: null,
            gst_rate_above: null,
            note: 'No longer listed',
          });
        }
        setProductTypes(typeList);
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
            // Products saved before product types existed keep their own rate ("Other").
            product_type_id: p.product_type_id ? String(p.product_type_id) : 'other',
            metafields: Array.isArray(p.metafields)
              ? p.metafields.map((m) => ({ ...BLANK_METAFIELD, ...m, value: metaToForm(m) }))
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

  // Product types of the chosen category; the seller's own picks (Default GST step) first.
  const myTypeIds = useMemo(() => (profile?.product_type_ids || []).map(Number), [profile]);
  const categoryTypes = useMemo(
    () => productTypes.filter((t) => String(t.category_id) === String(form.category_id)),
    [productTypes, form.category_id],
  );
  const myTypes = categoryTypes.filter((t) => myTypeIds.includes(t.id));
  const otherTypes = categoryTypes.filter((t) => !myTypeIds.includes(t.id));
  const selectedType =
    form.product_type_id && form.product_type_id !== 'other'
      ? categoryTypes.find((t) => String(t.id) === String(form.product_type_id)) || null
      : null;
  const needsType = categoryTypes.length > 0;
  // The GST that will be charged: from the type (price based for some types) or the form.
  const effectiveRate = selectedType ? rateFor(selectedType, form.price) : form.gst_rate === '' ? null : Number(form.gst_rate);
  const priceBased = Boolean(selectedType && selectedType.price_limit !== null && selectedType.price_limit !== undefined);

  const categoryDefaultRate = (categoryId) => {
    const category = categories.find((c) => String(c.id) === String(categoryId));
    const defaultRate = profile?.gst_defaults?.[String(categoryId)];
    return defaultRate !== undefined ? String(defaultRate) : category ? String(category.gst_rate) : '';
  };

  const pickCategory = (e) => {
    const categoryId = e.target.value;
    // If the seller sells exactly one type in this category, pick it for them.
    const mine = productTypes.filter((t) => String(t.category_id) === String(categoryId) && myTypeIds.includes(t.id));
    setForm((f) => ({
      ...f,
      category_id: categoryId,
      product_type_id: mine.length === 1 ? String(mine[0].id) : '',
      product_type: mine.length === 1 ? mine[0].name : f.product_type_id && f.product_type_id !== 'other' ? '' : f.product_type,
      gst_rate: categoryDefaultRate(categoryId) || f.gst_rate,
    }));
    setErrors((prev) => ({ ...prev, category_id: undefined, product_type_id: undefined }));
  };

  const pickType = (e) => {
    const value = e.target.value;
    const type = productTypes.find((t) => String(t.id) === value);
    setForm((f) => ({
      ...f,
      product_type_id: value,
      // Shopify "Product type" follows the chosen type; "Other" lets the seller type their own.
      product_type: type ? type.name : f.product_type_id && f.product_type_id !== 'other' ? '' : f.product_type,
      gst_rate: type ? String(type.gst_rate) : isOldRate(f.gst_rate) || f.gst_rate === '' ? categoryDefaultRate(f.category_id) : f.gst_rate,
    }));
    setErrors((prev) => ({ ...prev, product_type_id: undefined, gst_rate: undefined }));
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
        }),
      )
      .catch((err) => setDefs({ loading: false, configured: true, error: err.message || 'Could not load Shopify metafields.', list: [], productOptions: [] }));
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
      const entry = { namespace: def.namespace, key: def.key, type: def.type, value };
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
      else if (needsType && !form.product_type_id) {
        next.product_type_id = 'Choose what this product is, or "Other" if it is not in the list.';
      }
    }
    if (stepKey === 'variants' && hasVariants) {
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
        }
      }
    }
    if (stepKey === 'pricing') {
      if (!hasVariants && !form.sku.trim()) next.sku = 'A SKU is required to match orders to this product.';
      if (!hasVariants && (form.price === '' || Number(form.price) < 0)) next.price = 'Enter a selling price of 0 or more.';
      if (!hasVariants && form.compare_at_price !== '' && Number(form.compare_at_price) < Number(form.price)) {
        next.compare_at_price = 'Compare-at price should be higher than the selling price.';
      }
      if (!selectedType && form.gst_rate === '') next.gst_rate = 'Choose a GST rate.';
    }
    if (stepKey === 'inventory' && !hasVariants) {
      if (form.stock === '' || !Number.isInteger(Number(form.stock)) || Number(form.stock) < 0) {
        next.stock = 'Enter the available stock as a whole number.';
      }
      if (form.weight_grams !== '' && Number(form.weight_grams) <= 0) {
        next.weight_grams = 'Weight must be greater than zero.';
      }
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
    const failing = ['details', 'variants', 'pricing', 'inventory'].find((key) => !validate(key));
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
              weight_grams: v.weight_grams === '' ? null : Number(v.weight_grams),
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
        product_type_id: selectedType ? selectedType.id : null,
        gst_rate: selectedType ? undefined : Number(form.gst_rate),
        price: Number(form.price),
        compare_at_price: form.compare_at_price === '' ? null : Number(form.compare_at_price),
        stock: Number(form.stock),
        weight_grams: form.weight_grams === '' ? null : Number(form.weight_grams),
      };
      if (editing) {
        const updated = await api(`/seller/products/${id}`, { method: 'PUT', body: payload });
        if (updated.shopify?.ok) {
          toast.success('Product updated and synced to Shopify.');
        } else if (updated.shopify && !updated.shopify.ok) {
          toast.info('Product updated. The Shopify sync failed — an admin can retry it from Seller products.');
        } else {
          toast.success('Product updated.');
        }
      } else {
        const result = await api('/seller/products', { method: 'POST', body: payload });
        if (result.shopify?.ok) {
          toast.success('Product added and saved to Shopify. An admin publishes it to the sales channel.');
        } else if (result.shopify && !result.shopify.ok) {
          toast.info('Product added. The Shopify sync failed — an admin can retry it from Seller products.');
        } else {
          toast.success('Product added. An admin publishes it to Shopify.');
        }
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
          <p>Six steps. Every field has a hint — hover the ⓘ icon for details.</p>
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
                    tooltip="What the buyer sees first. Include the key spec (size, power, pack size) so the product is easy to find."
                    className="field--full"
                  >
                    <input
                      id="title"
                      className="input"
                      value={form.title}
                      onChange={set('title')}
                      placeholder="HSS Twist Drill Bit Set (1–10mm, 19 pcs)"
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
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({c.gst_rate}% GST)</option>
                      ))}
                    </select>
                  </Field>

                  <Field
                    label="Brand / vendor"
                    htmlFor="vendor"
                    tooltip="The manufacturer or brand. Buyers filter by brand on the storefront."
                  >
                    <input id="vendor" className="input" value={form.vendor} onChange={set('vendor')} placeholder="Sharma Tools" />
                  </Field>

                  {needsType ? (
                    <Field
                      label="Product type"
                      htmlFor="product_type_id"
                      required
                      error={errors.product_type_id}
                      tooltip="What this product is. Each type has its HSN code and GST rate, which are added to the product for you."
                      hint={
                        selectedType
                          ? `HSN ${selectedType.hsn_code} · GST ${rateLabel(selectedType)}${
                              selectedType.note && selectedType.price_limit == null ? ` · ${selectedType.note}` : ''
                            }`
                          : form.product_type_id === 'other'
                            ? 'You will choose the GST rate on the Pricing step.'
                            : undefined
                      }
                    >
                      <select id="product_type_id" className="input" value={form.product_type_id} onChange={pickType}>
                        <option value="">Select product type</option>
                        {myTypes.length ? (
                          <optgroup label="Your product types">
                            {myTypes.map((t) => (
                              <option key={t.id} value={t.id}>{t.name} — {rateLabel(t)}</option>
                            ))}
                          </optgroup>
                        ) : null}
                        {otherTypes.length ? (
                          <optgroup label={myTypes.length ? `More in ${selectedCategory?.name || 'this category'}` : selectedCategory?.name || 'Product types'}>
                            {otherTypes.map((t) => (
                              <option key={t.id} value={t.id}>{t.name} — {rateLabel(t)}</option>
                            ))}
                          </optgroup>
                        ) : null}
                        <option value="other">Other — not in the list</option>
                      </select>
                    </Field>
                  ) : null}

                  {!needsType || form.product_type_id === 'other' ? (
                    <Field
                      label={needsType ? 'Describe the product type' : 'Product type'}
                      htmlFor="product_type"
                      tooltip="Your own grouping, e.g. Brass bells or Rangoli stencils. Shown as the product type in Shopify."
                    >
                      <input id="product_type" className="input" value={form.product_type} onChange={set('product_type')} placeholder="Brass bells" />
                    </Field>
                  ) : null}

                  <Field
                    label="Tags"
                    htmlFor="tags"
                    tooltip="Comma separated keywords buyers can search for, e.g. hss, cobalt, metal drilling."
                  >
                    <input id="tags" className="input" value={form.tags} onChange={set('tags')} placeholder="hss, cobalt, metal drilling" />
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
                      placeholder="Cobalt-coated HSS drill bits for steel, wood and plastic. 19 sizes from 1mm to 10mm in a metal index case."
                    />
                  </Field>

                  <Field
                    label="Product images"
                    htmlFor="image_files"
                    tooltip="Add up to 8 photos. Drag several in at once, or pick them together — the first image is the main one buyers see in search results and on Shopify. Use the ✓ button to make another photo the main one."
                    hint={`${form.images.length} of ${MAX_IMAGES} images added. Optional — JPG, PNG or WebP up to 15 MB each, resized automatically.`}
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
                                JPG, PNG or WebP · up to {MAX_IMAGES} images · first one is the main image
                              </span>
                            </>
                          )}
                        </label>
                      ) : null}
                    </div>
                  </Field>

                </div>
              ) : null}

              {current === 'variants' ? (
                <div className="stack">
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
                                placeholder="Option name, e.g. Size"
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
                              placeholder="Type a value and press Enter (S, M, L)"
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
                              <input className="input" style={{ width: 130 }} placeholder="TSHIRT" value={bulk.prefix} onChange={(e) => setBulk((b) => ({ ...b, prefix: e.target.value }))} />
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
                                  <th>Variant</th>
                                  <th>SKU</th>
                                  <th>Price (₹)</th>
                                  <th>Compare at</th>
                                  <th>Stock</th>
                                  <th>Weight (g)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {variants.map((v, index) => (
                                  <tr key={comboKey(v.option_values)}>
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
                            its variants when you save. The product images above are shared by every variant.
                          </p>
                        </>
                      ) : (
                        <p className="small muted">Add values to your options and the variants appear here.</p>
                      )}
                    </>
                  ) : (
                    <p className="small muted">
                      Skip this step for a single product. You will enter its SKU, price and stock next.
                    </p>
                  )}
                </div>
              ) : null}

              {current === 'metafields' ? (
                <div className="stack">
                  <p className="small muted">
                    These are the metafields that exist in your Shopify store. Fill the ones that apply to this
                    product; blank ones are skipped. They are saved on the Shopify product.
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
                  {!defs.configured ? <p className="small muted">Shopify is not connected yet.</p> : null}
                  {defs.loading && !defs.list.length ? <Spinner label="Loading Shopify metafields…" /> : null}
                  {!defs.loading && defs.configured && !defs.error && !defs.list.length ? (
                    <p className="small muted">No product metafields exist in your Shopify store.</p>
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
                      Not editable here (set them in Shopify): {defs.list.filter((d) => !isEditable(d)).map((d) => d.name).join(', ')}.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {current === 'pricing' ? (
                <div className="form-grid">
                  {hasVariants ? (
                    <div className="field field--full">
                      <div className="alert alert--info">
                        <Icon name="package" size={17} />
                        <p>
                          SKU, price and compare-at price are set per variant on the <strong>Variants</strong> step.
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
                    tooltip="Your unique stock keeping code. Website and Shopify orders are matched to your product using this SKU, so keep it stable."
                  >
                    <input id="sku" className="input" value={form.sku} onChange={set('sku')} placeholder="MT-DRILL-01" />
                  </Field>

                  <Field
                    label="Selling price (₹)"
                    htmlFor="price"
                    required
                    error={errors.price}
                    tooltip="The price buyers pay, excluding GST. GST is added at checkout."
                  >
                    <input id="price" className="input" type="number" min="0" step="0.01" value={form.price} onChange={set('price')} placeholder="649" />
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
                      placeholder="899"
                    />
                  </Field>

                    </>
                  )}

                  {selectedType ? (
                    <Field
                      label="GST & HSN"
                      tooltip="Set by the product type you chose on the first step. To use a different rate, choose Other as the product type."
                      className="field--full"
                    >
                      <div className="tax-box">
                        <span className="tax-box__rate">
                          {hasVariants && priceBased ? rateLabel(selectedType).split(' ')[0] : `${effectiveRate}%`}
                        </span>
                        <span className="tax-box__meta">
                          <strong>{selectedType.name}</strong> · HSN {selectedType.hsn_code}
                          <br />
                          {priceBased
                            ? hasVariants
                              ? `${rateLabel(selectedType)} — each variant is taxed by its own price.`
                              : `${rateLabel(selectedType)} per piece.`
                            : 'Applies to every variant.'}
                        </span>
                      </div>
                    </Field>
                  ) : (
                    <Field
                      label="GST rate"
                      htmlFor="gst_rate"
                      required
                      error={errors.gst_rate || (isOldRate(form.gst_rate) ? 'This rate is no longer used for most goods since GST 2.0 (22 Sep 2025). Please check it.' : undefined)}
                      tooltip="Pre-filled from your category default (or the category rate). Override only when this specific product attracts a different rate."
                      hint={selectedCategory ? `${selectedCategory.name} default: ${selectedCategory.gst_rate}%` : undefined}
                    >
                      <select id="gst_rate" className="input" value={form.gst_rate} onChange={set('gst_rate')}>
                        <option value="">Select GST rate</option>
                        {rateOptions(form.gst_rate).map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    </Field>
                  )}

                  <div className="field field--full">
                    <div className="alert alert--info">
                      <Icon name="percent" size={17} />
                      <p>
                        You receive the product value plus GST minus the platform fee. Shipping is charged to the
                        buyer only when MeChitrakar fulfils the order.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {current === 'inventory' ? (
                <div className="form-grid">
                  {hasVariants ? null : (
                    <>
                  <Field
                    label="Stock quantity"
                    htmlFor="stock"
                    required
                    error={errors.stock}
                    tooltip="How many units you can ship right now. Set 0 to keep the product listed but unavailable."
                  >
                    <input id="stock" className="input" type="number" min="0" step="1" value={form.stock} onChange={set('stock')} placeholder="120" />
                  </Field>

                  <Field
                    label="Weight (grams)"
                    htmlFor="weight_grams"
                    error={errors.weight_grams}
                    tooltip="Packed weight per unit. Couriers use it to calculate shipping, so an accurate value avoids charge corrections."
                  >
                    <input
                      id="weight_grams"
                      className="input"
                      type="number"
                      min="1"
                      step="1"
                      value={form.weight_grams}
                      onChange={set('weight_grams')}
                      placeholder="480"
                    />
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
                      <div><span>Product type</span><strong>{selectedType?.name || form.product_type || '—'}</strong></div>
                      <div><span>Brand</span><strong>{form.vendor || '—'}</strong></div>
                      <div><span>Tags</span><strong>{form.tags || '—'}</strong></div>
                      <div>
                        <span>Images</span>
                        <strong>{form.images.length ? `${form.images.length} added` : '—'}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="review-block">
                    <div className="review-block__head">
                      <strong>Pricing &amp; tax</strong>
                      <button type="button" className="link-btn" onClick={() => setStep(3)}>Edit</button>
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
                      <div>
                        <span>GST</span>
                        <strong>
                          {selectedType
                            ? hasVariants && priceBased
                              ? rateLabel(selectedType)
                              : `${effectiveRate}%`
                            : form.gst_rate !== '' ? `${form.gst_rate}%` : '—'}
                        </strong>
                      </div>
                      <div><span>HSN</span><strong>{selectedType ? selectedType.hsn_code : 'Your category default'}</strong></div>
                    </div>
                  </div>

                  <div className="review-block">
                    <div className="review-block__head">
                      <strong>Inventory</strong>
                      <button type="button" className="link-btn" onClick={() => setStep(4)}>Edit</button>
                    </div>
                    <div className="review-grid">
                      <div>
                        <span>Stock</span>
                        <strong>{hasVariants ? variants.reduce((sum, v) => sum + Number(v.stock || 0), 0) : form.stock || '0'}</strong>
                      </div>
                      {hasVariants ? null : (
                        <div><span>Weight</span><strong>{form.weight_grams ? `${form.weight_grams} g` : '—'}</strong></div>
                      )}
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
                  {saving ? 'Saving…' : editing ? 'Save changes' : 'Publish product'}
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
            form={form}
            hasVariants={hasVariants}
            options={options}
            variants={variants}
            categoryName={selectedCategory?.name}
            shippingLabel={profile?.shipping_mode === 'mechitrakar' ? 'MeChitrakar shipping' : 'Seller shipping'}
            metafieldRows={previewMetafields}
          />
        </div>
      </div>
    </div>
  );
}