import { useEffect, useRef, useState } from 'react';
import { api, formatDateTime, uploadSrc } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Field, Icon, useToast } from './UI.jsx';
import { imageAcceptAttribute, prepareImageForUpload } from '../lib/image.js';

const MAX_DESCRIPTION = 600;

/**
 * Logo and short description for the seller's own collection on
 * mechitrakar.com. The collection is made when the seller is approved, and
 * refreshed whenever the logo, description or an approved store banner changes.
 */
export default function SellerStorePage() {
  const { profile: p, profileComplete, updateProfileState } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);
  const [description, setDescription] = useState(p?.store_description || '');
  const [busy, setBusy] = useState('');
  const [logoFailed, setLogoFailed] = useState(false);
  const logoSrc = uploadSrc(p?.store_logo_path, p?.store_logo_url);
  useEffect(() => setLogoFailed(false), [logoSrc]);

  useEffect(() => {
    setDescription(p?.store_description || '');
  }, [p?.store_description]);

  const collection = p?.shopify_collection || {};
  const dirty = description.trim() !== (p?.store_description || '');

  const run = async (kind, fn, done) => {
    setBusy(kind);
    try {
      const data = await fn();
      updateProfileState(data.profile);
      if (done) toast.success(done);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy('');
    }
  };

  const uploadLogo = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await run(
      'logo',
      async () => {
        const data = await prepareImageForUpload(file, { maxEdge: 800 });
        return api('/seller/store/logo', { method: 'POST', body: { data } });
      },
      profileComplete ? 'Logo saved. Your store page on mechitrakar.com will update in a minute.' : 'Logo saved.',
    );
  };

  const removeLogo = () => run('remove', () => api('/seller/store/logo', { method: 'DELETE' }), 'Logo removed.');

  const saveDescription = () =>
    run(
      'description',
      () => api('/seller/store', { method: 'PUT', body: { description } }),
      'Store description saved.',
    );

  return (
    <div className="card store-page">
      <div className="card__head">
        <h3>Store page on mechitrakar.com</h3>
        <Icon name="globe" size={15} />
      </div>
      <div className="card__body">
        <div className="store-page__status">
          {collection.url ? (
            <>
              <span className="badge badge--complete">Live</span>
              <a href={collection.url} target="_blank" rel="noreferrer" className="store-page__link">
                {collection.url.replace(/^https?:\/\//, '')} <Icon name="external" size={13} />
              </a>
            </>
          ) : profileComplete ? (
            <>
              <span className="badge badge--pending">Being set up</span>
              <span className="tiny muted">Your store page is being made. Check back in a few minutes.</span>
            </>
          ) : (
            <>
              <span className="badge">After approval</span>
              <span className="tiny muted">Your store page is made when your profile is approved.</span>
            </>
          )}
        </div>
        {collection.synced_at ? (
          <p className="tiny muted" style={{ margin: '6px 0 0' }}>Last updated {formatDateTime(collection.synced_at)}</p>
        ) : null}

        <div className="store-page__row">
          <div className="store-page__logo">
            {logoSrc && !logoFailed ? (
              <img src={logoSrc} alt="Store logo" onError={() => setLogoFailed(true)} />
            ) : (
              <Icon name="image" size={26} />
            )}
          </div>
          <div className="store-page__logo-text">
            <strong>Store logo</strong>
            <p className="tiny muted">Square image, at least 400 × 400 px. JPG, PNG or WebP up to 2 MB.</p>
            {logoFailed ? (
              <p className="tiny" style={{ color: '#b91c1c', margin: '0 0 8px' }}>
                Your logo is saved, but its preview could not be loaded. Try uploading it again.
              </p>
            ) : null}
            <div className="store-page__buttons">
              <button type="button" className="btn btn--secondary btn--sm" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
                <Icon name="upload" size={14} /> {busy === 'logo' ? 'Uploading…' : p?.store_logo_url ? 'Change logo' : 'Upload logo'}
              </button>
              {p?.store_logo_url ? (
                <button type="button" className="btn btn--ghost btn--sm" disabled={Boolean(busy)} onClick={removeLogo}>
                  Remove
                </button>
              ) : null}
            </div>
            <input ref={fileRef} type="file" accept={imageAcceptAttribute()} hidden onChange={uploadLogo} />
          </div>
        </div>

        <Field
          label="Short description"
          htmlFor="store_description"
          className="store-page__field"
          hint={`Shown under your banner on your store page. ${description.length}/${MAX_DESCRIPTION}`}
        >
          <textarea
            id="store_description"
            className="input"
            rows={3}
            maxLength={MAX_DESCRIPTION}
            value={description}
            placeholder="E.g. Handmade brass and terracotta pooja items from Kolhapur, made by our family since 1985."
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <div className="store-page__buttons">
          <button type="button" className="btn btn--primary btn--sm" disabled={!dirty || Boolean(busy)} onClick={saveDescription}>
            {busy === 'description' ? 'Saving…' : 'Save description'}
          </button>
        </div>
        <p className="tiny muted" style={{ marginTop: 12 }}>
          Your store page banner is your approved store banner below.
        </p>
      </div>
    </div>
  );
}