import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, assetUrl, inr } from '../api.js';
import { Badge, Field, Icon, Spinner, Stepper, useToast } from '../components/UI.jsx';
import { imageAcceptAttribute, prepareImageForUpload } from '../lib/image.js';

const STEPS = [
  { key: 'details', label: 'Details' },
  { key: 'pricing', label: 'Pricing & tax' },
  { key: 'inventory', label: 'Inventory' },
  { key: 'review', label: 'Review' },
];

const GST_RATES = [0, 5, 12, 18, 28];

// Mirrors MAX_PRODUCT_IMAGES in backend/lib/products.js.
const MAX_IMAGES = 8;

const EMPTY = {
  title: '',
  description: '',
  category_id: '',
  vendor: '',
  product_type: '',
  tags: '',
  images: [],
  sku: '',
  price: '',
  compare_at_price: '',
  gst_rate: '',
  stock: '',
  weight_grams: '',
  status: 'active',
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
  const fileInput = useRef(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api('/categories'), editing ? api(`/seller/products/${id}`) : Promise.resolve(null)])
      .then(([catData, productData]) => {
        if (cancelled) return;
        setCategories(catData.categories);
        if (productData?.product) {
          const p = productData.product;
          const images =
            Array.isArray(p.images) && p.images.length ? p.images : p.image_url ? [p.image_url] : [];
          setForm({
            ...EMPTY,
            ...Object.fromEntries(
              Object.keys(EMPTY)
                .filter((k) => k !== 'images')
                .map((k) => [k, p[k] === null || p[k] === undefined ? '' : String(p[k])]),
            ),
            images,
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

  const pickCategory = (e) => {
    const categoryId = e.target.value;
    const category = categories.find((c) => String(c.id) === String(categoryId));
    const defaultRate = profile?.gst_defaults?.[String(categoryId)];
    setForm((f) => ({
      ...f,
      category_id: categoryId,
      gst_rate: defaultRate !== undefined ? String(defaultRate) : category ? String(category.gst_rate) : f.gst_rate,
    }));
    setErrors((prev) => ({ ...prev, category_id: undefined }));
  };

  const validate = (stepKey) => {
    const next = {};
    if (stepKey === 'details') {
      if (!form.title.trim()) next.title = 'Give your product a clear title.';
      if (!form.category_id) next.category_id = 'Choose the category buyers will browse.';
    }
    if (stepKey === 'pricing') {
      if (!form.sku.trim()) next.sku = 'A SKU is required to match orders to this product.';
      if (form.price === '' || Number(form.price) < 0) next.price = 'Enter a selling price of 0 or more.';
      if (form.compare_at_price !== '' && Number(form.compare_at_price) < Number(form.price)) {
        next.compare_at_price = 'Compare-at price should be higher than the selling price.';
      }
      if (form.gst_rate === '') next.gst_rate = 'Choose a GST rate.';
    }
    if (stepKey === 'inventory') {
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
    if (!validate('details') || !validate('pricing') || !validate('inventory')) {
      toast.error('Some required fields need attention.');
      setStep(0);
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        images: form.images,
        image_url: form.images[0] || '',
        category_id: Number(form.category_id),
        gst_rate: Number(form.gst_rate),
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

                  <Field
                    label="Product type"
                    htmlFor="product_type"
                    tooltip="An internal grouping, e.g. Drill bits or Safety gloves. Helps with bulk edits later."
                  >
                    <input id="product_type" className="input" value={form.product_type} onChange={set('product_type')} placeholder="Drill bits" />
                  </Field>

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

              {current === 'pricing' ? (
                <div className="form-grid">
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

                  <Field
                    label="GST rate"
                    htmlFor="gst_rate"
                    required
                    error={errors.gst_rate}
                    tooltip="Pre-filled from your category default (or the category rate). Override only when this specific product attracts a different rate."
                    hint={selectedCategory ? `${selectedCategory.name} default: ${selectedCategory.gst_rate}%` : undefined}
                  >
                    <select id="gst_rate" className="input" value={form.gst_rate} onChange={set('gst_rate')}>
                      <option value="">Select GST rate</option>
                      {GST_RATES.map((r) => (
                        <option key={r} value={r}>{r}%</option>
                      ))}
                    </select>
                  </Field>

                  <div className="field field--full">
                    <div className="alert alert--info">
                      <Icon name="percent" size={17} />
                      <p>
                        You receive the product value plus GST minus the platform fee. Shipping is charged to the
                        buyer only when Mechitrakar fulfils the order.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {current === 'inventory' ? (
                <div className="form-grid">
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
                        <strong>{profile?.shipping_mode === 'mechitrakar' ? 'Mechitrakar' : 'you'}</strong>. You can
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
                      <button type="button" className="link-btn" onClick={() => setStep(1)}>Edit</button>
                    </div>
                    <div className="review-grid">
                      <div><span>SKU</span><strong>{form.sku || '—'}</strong></div>
                      <div><span>Selling price</span><strong>{form.price ? inr(form.price) : '—'}</strong></div>
                      <div><span>Compare at</span><strong>{form.compare_at_price ? inr(form.compare_at_price) : '—'}</strong></div>
                      <div><span>GST</span><strong>{form.gst_rate !== '' ? `${form.gst_rate}%` : '—'}</strong></div>
                    </div>
                  </div>

                  <div className="review-block">
                    <div className="review-block__head">
                      <strong>Inventory</strong>
                      <button type="button" className="link-btn" onClick={() => setStep(2)}>Edit</button>
                    </div>
                    <div className="review-grid">
                      <div><span>Stock</span><strong>{form.stock || '0'}</strong></div>
                      <div><span>Weight</span><strong>{form.weight_grams ? `${form.weight_grams} g` : '—'}</strong></div>
                      <div><span>Status</span><strong>{form.status}</strong></div>
                      <div><span>Fulfilment</span><strong>{profile?.shipping_mode === 'mechitrakar' ? 'Mechitrakar' : 'Seller'}</strong></div>
                    </div>
                  </div>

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

          <aside className="preview-card">
            <div className="card__head" style={{ padding: '12px 14px' }}>
              <h3 style={{ fontSize: 13 }}>Storefront preview</h3>
              <Badge status={form.status} />
            </div>
            {form.images[0] ? (
              <img className="preview-card__img" src={assetUrl(form.images[0])} alt="" />
            ) : (
              <div className="preview-card__img preview-card__img--empty">
                <Icon name="box" size={34} />
              </div>
            )}
            <div className="preview-card__body">
              <h4>{form.title || 'Your product title'}</h4>
              <div className="preview-card__price">
                {form.price !== '' ? inr(form.price) : '₹0'}
                {form.compare_at_price ? (
                  <span className="muted small" style={{ textDecoration: 'line-through', marginLeft: 8, fontWeight: 400 }}>
                    {inr(form.compare_at_price)}
                  </span>
                ) : null}
              </div>
              <div className="preview-card__meta">
                <span>{selectedCategory?.name || 'Category'}</span>
                <span>·</span>
                <span>{form.gst_rate !== '' ? `${form.gst_rate}% GST` : 'GST not set'}</span>
              </div>
              <div className="preview-card__meta">
                <span className="badge badge--mechitrakar">
                  {profile?.shipping_mode === 'mechitrakar' ? 'Mechitrakar shipping' : 'Seller shipping'}
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
