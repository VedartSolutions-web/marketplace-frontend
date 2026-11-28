import { useRef, useState } from 'react';
import { api, formatDate, openDocument } from '../api.js';
import { Icon, useToast } from './UI.jsx';

const MAX_BYTES = 3_000_000;
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('That file could not be read.'));
    reader.readAsDataURL(file);
  });

/**
 * Upload box for a KYC document (PAN card / GST certificate).
 * props: kind 'pan' | 'gst', label, uploaded (bool), fileName, uploadedAt,
 *        required, error, onUploaded(profile) — called with the saved profile.
 */
export default function DocumentUpload({ kind, label, uploaded, fileName, uploadedAt, required, error, onUploaded }) {
  const toast = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED.includes(file.type)) {
      setLocalError('Upload a PDF, JPG, PNG or WebP file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError(`That file is ${(file.size / 1_000_000).toFixed(1)} MB. Please upload one under 3 MB.`);
      return;
    }
    setLocalError('');
    setBusy(true);
    try {
      const data = await readAsDataUrl(file);
      const result = await api('/seller/documents', { method: 'POST', body: { kind, data, filename: file.name } });
      onUploaded?.(result.profile);
      toast.success(`${label} uploaded.`);
    } catch (err) {
      setLocalError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const view = () => openDocument(`/seller/documents/${kind}`).catch((err) => toast.error(err.message));
  const message = localError || error;

  return (
    <div className="field" style={{ marginTop: -4 }}>
      <div className="field__label-row">
        <label>
          {label}
          {required ? <span className="req"> *</span> : null}
        </label>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
          padding: '10px 12px',
          borderRadius: 12,
          border: `1.5px dashed ${message ? 'var(--danger)' : uploaded ? 'var(--ok)' : 'var(--line-strong)'}`,
          background: uploaded ? 'var(--ok-soft)' : 'var(--surface-2)',
        }}
      >
        <span style={{ color: uploaded ? 'var(--ok)' : 'var(--muted)', display: 'inline-flex' }}>
          <Icon name={uploaded ? 'checkCircle' : 'upload'} size={20} />
        </span>
        <div style={{ flex: 1, minWidth: 160 }}>
          {uploaded ? (
            <>
              <strong style={{ fontSize: 13.5, overflowWrap: 'anywhere' }}>{fileName || 'Document uploaded'}</strong>
              <div className="tiny muted">{uploadedAt ? `Uploaded ${formatDate(uploadedAt)}` : 'Uploaded'}</div>
            </>
          ) : (
            <>
              <strong style={{ fontSize: 13.5 }}>No file chosen</strong>
              <div className="tiny muted">PDF, JPG, PNG or WebP · up to 3 MB</div>
            </>
          )}
        </div>
        {uploaded ? (
          <button type="button" className="btn btn--ghost btn--sm" onClick={view}>
            View
          </button>
        ) : null}
        <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Uploading…' : uploaded ? 'Replace' : 'Choose file'}
        </button>
        <input
          ref={input}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={choose}
          hidden
          aria-label={label}
        />
      </div>
      {message ? <p className="field__error">{message}</p> : null}
    </div>
  );
}