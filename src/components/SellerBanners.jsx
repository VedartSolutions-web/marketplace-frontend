import { useEffect, useRef, useState } from 'react';
import { api, formatDate, uploadSrc } from '../api.js';
import { useAuth } from '../auth.jsx';
import { imageAcceptAttribute, prepareImageForUpload } from '../lib/image.js';
import { Badge, EmptyState, Icon, Modal, Spinner, useToast } from './UI.jsx';

// Seller: banner images for their own collection page on mechitrakar.com.
// That collection is made automatically when the seller is approved; an
// approved banner becomes its banner. Editing sends it back for review.
const EMPTY = {
  image_path: '',
  image_url: '',
  mobile_image_path: '',
  mobile_image_url: '',
};

const STATUS = {
  pending: { label: 'In review', badge: 'in_review' },
  approved: { label: 'Live', badge: 'approved' },
  rejected: { label: 'Rejected', badge: 'rejected' },
};

function ImagePick({ label, hint, url, busy, onPick, onClear, wide }) {
  const input = useRef(null);
  return (
    <div className="banner-pick">
      <div className="banner-pick__label">
        <strong>{label}</strong>
        <span className="tiny muted">{hint}</span>
      </div>
      <button
        type="button"
        className={`banner-pick__box ${wide ? 'banner-pick__box--wide' : ''}`}
        onClick={() => input.current?.click()}
        disabled={busy}
      >
        {url ? <img src={url} alt="" /> : busy ? <Spinner label="Uploading…" /> : (
          <span className="banner-pick__empty"><Icon name="upload" size={20} /> Choose image</span>
        )}
      </button>
      <input ref={input} type="file" accept={imageAcceptAttribute()} hidden onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
      {url ? (
        <div className="banner-pick__actions">
          <button type="button" className="link-btn" onClick={() => input.current?.click()} disabled={busy}>Replace</button>
          {onClear ? <button type="button" className="link-btn" onClick={onClear} disabled={busy}>Remove</button> : null}
        </div>
      ) : null}
    </div>
  );
}

export default function SellerBanners() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [limit, setLimit] = useState(10);
  const { profile } = useAuth();
  const storeUrl = profile?.shopify_collection?.url;
  const [form, setForm] = useState(null); // { ...fields, id? }
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(null);

  const load = () =>
    api('/seller/banners')
      .then((d) => {
        setList(d.banners);
        setLimit(d.limit || 10);
      })
      .catch((e) => {
        setList([]);
        toast.error(e.message);
      });

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const upload = async (file, which) => {
    if (!file) return;
    setBusy(which);
    setError('');
    try {
      const data = await prepareImageForUpload(file, { maxEdge: which === 'image' ? 1920 : 1080 });
      const saved = await api('/seller/banners/image', { method: 'POST', body: { data } });
      setForm((f) => ({ ...f, [`${which}_path`]: saved.path, [`${which}_url`]: saved.url }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    setBusy('save');
    setError('');
    const body = {
      image_path: form.image_path,
      mobile_image_path: form.mobile_image_path || null,
    };
    try {
      await api(form.id ? `/seller/banners/${form.id}` : '/seller/banners', { method: form.id ? 'PUT' : 'POST', body });
      toast.success(form.id ? 'Banner updated and sent for review.' : 'Banner sent for review. It goes live once approved.');
      setForm(null);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };

  const remove = async () => {
    try {
      await api(`/seller/banners/${deleting.id}`, { method: 'DELETE' });
      toast.success('Banner deleted.');
      setDeleting(null);
      load();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const openEdit = (b) => {
    setError('');
    setForm({ id: b.id, image_path: b.image_path, image_url: b.image_url, mobile_image_path: b.mobile_image_path || '', mobile_image_url: b.mobile_image_url || '' });
  };

  return (
    <div className="card">
      <div className="card__head">
        <div>
          <h3>Collection page banner</h3>
          <p>
            Shown at the top of your collection page on mechitrakar.com after approval
            {storeUrl ? <> (<a href={storeUrl} target="_blank" rel="noreferrer">view page</a>)</> : null}.
            Your newest approved banner is the one shown.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--sm"
          onClick={() => { setError(''); setForm({ ...EMPTY }); }}
          disabled={list && list.length >= limit}
        >
          <Icon name="plus" size={15} /> Add banner
        </button>
      </div>
      <div className="card__body">
        {list === null ? (
          <Spinner label="Loading banners…" />
        ) : list.length === 0 ? (
          <EmptyState icon="image" title="No banners yet" text="Add a banner image for the top of your collection page." />
        ) : (
          <ul className="banner-list">
            {list.map((b) => (
              <li key={b.id} className="banner-row">
                <img className="banner-row__img" src={uploadSrc(b.image_path, b.image_url)} alt="" loading="lazy" />
                <div className="banner-row__body">
                  <div className="banner-row__top">
                    <strong>Banner #{b.id}</strong>
                    <Badge status={STATUS[b.status]?.badge || 'pending'}>{STATUS[b.status]?.label || b.status}</Badge>
                  </div>
                  <div className="tiny muted">
                    Your collection page · {b.mobile_image_url ? 'desktop + mobile image' : 'one image for desktop and mobile'} · added {formatDate(b.created_at)}
                  </div>
                  {b.status === 'rejected' && b.rejection_reason ? (
                    <div className="reject-reason">Not approved: {b.rejection_reason}</div>
                  ) : null}
                </div>
                <div className="banner-row__actions">
                  <button type="button" className="icon-btn icon-btn--accent" title="Edit" aria-label={`Edit banner ${b.id}`} onClick={() => openEdit(b)}>
                    <Icon name="edit" size={17} />
                  </button>
                  <button type="button" className="icon-btn icon-btn--danger" title="Delete" aria-label={`Delete banner ${b.id}`} onClick={() => setDeleting(b)}>
                    <Icon name="trash" size={17} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {list && list.length >= limit ? <p className="tiny muted">You have {limit} banners, the most allowed. Delete one to add another.</p> : null}
      </div>

      <Modal
        open={Boolean(form)}
        onClose={() => !busy && setForm(null)}
        title={form?.id ? 'Edit banner' : 'Add a banner'}
        subtitle="It shows on your collection page on mechitrakar.com after the MeChitrakar team approves it."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setForm(null)} disabled={Boolean(busy)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={save} disabled={Boolean(busy) || !form?.image_path}>
              {busy === 'save' ? 'Sending…' : 'Send for review'}
            </button>
          </>
        }
      >
        {form ? (
          <div className="stack">
            <ImagePick
              label="Banner image *"
              hint="Wide image, best 1920 × 500 px. JPG, PNG or WebP, up to 2 MB."
              url={uploadSrc(form.image_path, form.image_url)}
              busy={busy === 'image'}
              onPick={(f) => upload(f, 'image')}
              wide
            />
            <ImagePick
              label="Mobile image (optional)"
              hint="Shown on phones, best 1080 × 600 px. Without it, the main image is used."
              url={uploadSrc(form.mobile_image_path, form.mobile_image_url)}
              busy={busy === 'mobile_image'}
              onPick={(f) => upload(f, 'mobile_image')}
              onClear={() => setForm((f) => ({ ...f, mobile_image_path: '', mobile_image_url: '' }))}
            />
            {error ? (
              <div className="alert alert--error">
                <Icon name="alert" size={17} />
                <p>{error}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this banner?"
        subtitle={deleting ? `Banner #${deleting.id}` : ''}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleting(null)}>Cancel</button>
            <button type="button" className="btn btn--danger" onClick={remove}>Delete banner</button>
          </>
        }
      >
        <p className="small">If it is the banner on your collection page, it is taken off mechitrakar.com within a minute.</p>
      </Modal>
    </div>
  );
}