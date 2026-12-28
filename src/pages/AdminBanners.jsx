import { useCallback, useEffect, useState } from 'react';
import { api, formatDate, uploadSrc } from '../api.js';
import { EmptyState, Field, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

// Admin: review seller banners before they show on mechitrakar.com.
const TABS = [
  { key: 'pending', label: 'Waiting for review' },
  { key: 'approved', label: 'Live' },
  { key: 'rejected', label: 'Rejected' },
];

const REASONS = [
  'Image is blurry, stretched or the wrong size',
  'Text on the image is hard to read',
  'Wrong collection for this banner',
  'Link does not open the right page',
  'Content is not allowed on MeChitrakar',
];

export default function AdminBanners() {
  const toast = useToast();
  const [tab, setTab] = useState('pending');
  const [data, setData] = useState({ banners: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState({ pick: '', text: '' });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api(`/admin/banners?status=${tab}`));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const approve = async (b) => {
    setBusy(b.id);
    try {
      await api(`/admin/banners/${b.id}/approve`, { method: 'POST' });
      toast.success(`“${b.title}” is live. The seller has been emailed.`);
      load();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    const text = reason.pick === '__other' ? reason.text.trim() : [reason.pick, reason.text.trim()].filter(Boolean).join('. ');
    if (text.length < 5) return setError('Choose or write a reason.');
    setBusy(rejecting.id);
    try {
      await api(`/admin/banners/${rejecting.id}/reject`, { method: 'POST', body: { reason: text } });
      toast.success(`“${rejecting.title}” ${rejecting.status === 'approved' ? 'taken down' : 'rejected'}. The seller has been emailed.`);
      setRejecting(null);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const counts = data.counts || {};
  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Banners</h2>
          <p>Seller banners for store and collection pages. Only approved ones show on mechitrakar.com.</p>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Banner status">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`tabs__tab ${tab === t.key ? 'tabs__tab--active' : ''}`}
            onClick={() => setTab(t.key)}
          >
            {t.label} <span className="tabs__count">({counts[t.key] || 0})</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card"><Spinner label="Loading banners…" /></div>
      ) : data.banners.length === 0 ? (
        <div className="card">
          <EmptyState icon="image" title={tab === 'pending' ? 'Nothing to review' : 'No banners here'} text="Banners sellers add from their Profile appear here." />
        </div>
      ) : (
        <div className="banner-grid">
          {data.banners.map((b) => (
            <article key={b.id} className="card banner-card">
              <a href={b.image_url} target="_blank" rel="noreferrer" className="banner-card__img">
                <img src={uploadSrc(b.image_path, b.image_url)} alt={b.title} loading="lazy" />
              </a>
              <div className="banner-card__body">
                <strong>{b.title}</strong>
                {b.subtitle ? <div className="small muted">{b.subtitle}</div> : null}
                <dl className="banner-card__meta">
                  <div><dt>Seller</dt><dd>{b.seller_name}</dd></div>
                  <div>
                    <dt>Shows on</dt>
                    <dd>{b.placement === 'collection' ? `Collection: ${b.collection_title || b.collection_handle}` : 'Seller store page'}</dd>
                  </div>
                  <div>
                    <dt>Dates</dt>
                    <dd>{b.starts_at ? formatDate(b.starts_at) : 'When approved'} → {b.ends_at ? formatDate(b.ends_at) : 'no end'}</dd>
                  </div>
                  <div><dt>Link</dt><dd className="mono small">{b.link_url || '—'}</dd></div>
                  {b.mobile_image_url ? (
                    <div><dt>Mobile image</dt><dd><a href={b.mobile_image_url} target="_blank" rel="noreferrer" className="link-btn">View</a></dd></div>
                  ) : null}
                  {b.rejection_reason ? <div><dt>Reason</dt><dd className="reject-reason">{b.rejection_reason}</dd></div> : null}
                  <div><dt>Updated</dt><dd>{formatDate(b.updated_at)}</dd></div>
                </dl>
                <div className="row-actions" style={{ display: 'flex', gap: 8, marginTop: 'auto' }}>
                  {b.status !== 'approved' ? (
                    <button type="button" className="btn btn--primary btn--sm" disabled={busy === b.id} onClick={() => approve(b)}>
                      <Icon name="check" size={15} /> Approve
                    </button>
                  ) : null}
                  {b.status !== 'rejected' ? (
                    <button
                      type="button"
                      className="btn btn--danger-outline btn--sm"
                      disabled={busy === b.id}
                      onClick={() => { setError(''); setReason({ pick: '', text: '' }); setRejecting(b); }}
                    >
                      {b.status === 'approved' ? 'Take down' : 'Reject'}
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(rejecting)}
        onClose={() => setRejecting(null)}
        title={rejecting?.status === 'approved' ? 'Take this banner down?' : 'Reject this banner?'}
        subtitle={rejecting ? `${rejecting.title} · ${rejecting.seller_name}` : ''}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setRejecting(null)}>Cancel</button>
            <button type="button" className="btn btn--danger" onClick={reject} disabled={busy === rejecting?.id}>
              {rejecting?.status === 'approved' ? 'Take down and email seller' : 'Reject and email seller'}
            </button>
          </>
        }
      >
        <div className="stack">
          <Field label="Reason" htmlFor="banner_reason" required>
            <select id="banner_reason" className="input" value={reason.pick} onChange={(e) => { setError(''); setReason((r) => ({ ...r, pick: e.target.value })); }}>
              <option value="">Choose a reason…</option>
              {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              <option value="__other">Other (write the reason)</option>
            </select>
          </Field>
          <Field label={reason.pick === '__other' ? 'Reason' : 'Details for the seller (optional)'} htmlFor="banner_reason_text">
            <textarea id="banner_reason_text" className="input" rows={3} maxLength={900} value={reason.text} onChange={(e) => setReason((r) => ({ ...r, text: e.target.value }))} placeholder="e.g. Use a 1920 × 500 px image so it is not stretched." />
          </Field>
          {error ? (
            <div className="alert alert--error"><Icon name="alert" size={17} /><p>{error}</p></div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}