import { useEffect, useMemo, useState } from 'react';
import SettingsTabs from '../components/SettingsTabs.jsx';
import { api } from '../api.js';
import { Badge, EmptyState, Field, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';
import { rateOptions } from '../lib/gst.js';
const EMPTY = { code: '', gst_rate: '18', description: '' };

export default function AdminHsn() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null); // null | 'new' | row
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkResult, setBulkResult] = useState(null);

  const load = () =>
    api('/admin/hsn')
      .then((data) => setRows(data.hsn))
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter === 'platform' && r.custom) return false;
      if (filter === 'seller' && !r.custom) return false;
      if (!term) return true;
      return `${r.code} ${r.description} ${r.seller_name || ''}`.toLowerCase().includes(term);
    });
  }, [rows, search, filter]);

  const openEditor = (row) => {
    setEditing(row);
    setErrors({});
    setForm(row === 'new' ? EMPTY : { code: row.code, gst_rate: String(row.gst_rate), description: row.description });
  };

  const save = async () => {
    const next = {};
    if (!/^\d{4}(\d{2}|\d{4})?$/.test(form.code.replace(/\s+/g, ''))) next.code = 'HSN code must be 4, 6 or 8 digits.';
    if (form.description.trim().length < 3) next.description = 'Add a short description.';
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setSaving(true);
    try {
      const body = { code: form.code, gst_rate: Number(form.gst_rate), description: form.description };
      if (editing === 'new') await api('/admin/hsn', { method: 'POST', body });
      else await api(`/admin/hsn/${editing.id}`, { method: 'PUT', body });
      toast.success(editing === 'new' ? 'HSN code added.' : 'HSN code updated.');
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const patch = async (row, body, message) => {
    try {
      await api(`/admin/hsn/${row.id}`, { method: 'PUT', body });
      toast.success(message);
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Delete HSN ${row.code}? Sellers who already chose it keep their saved default.`)) return;
    try {
      await api(`/admin/hsn/${row.id}`, { method: 'DELETE' });
      toast.success('HSN code deleted.');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const bulkAdd = async () => {
    setSaving(true);
    try {
      const result = await api('/admin/hsn/bulk', { method: 'POST', body: { text: bulkText } });
      setBulkResult(result);
      toast.success(`${result.created} HSN code${result.created === 1 ? '' : 's'} added.`);
      if (!result.errors.length) {
        setBulkOpen(false);
        setBulkText('');
        setBulkResult(null);
      }
      await load();
    } catch (err) {
      setBulkResult({ created: 0, errors: err.details?.errors || [{ line: 0, message: err.message }] });
    } finally {
      setSaving(false);
    }
  };

  const platformCount = rows.filter((r) => !r.custom).length;
  const sellerCount = rows.length - platformCount;

  return (
    <div className="page-fade">
      <SettingsTabs />
      <div className="page__head">
        <div>
          <h2>HSN codes</h2>
          <p>
            {platformCount} on the platform list · {sellerCount} added by sellers. Sellers pick from this list in
            Default GST.
          </p>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--outline" onClick={() => { setBulkOpen(true); setBulkResult(null); }}>
            <Icon name="upload" size={16} /> Bulk add
          </button>
          <button type="button" className="btn btn--primary" onClick={() => openEditor('new')}>
            <Icon name="plus" size={16} /> Add HSN
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input className="input" placeholder="Search code, description or seller" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search HSN codes" />
        </div>
        <div className="filters">
          {[['all', 'All'], ['platform', 'Platform list'], ['seller', 'Added by sellers']].map(([key, label]) => (
            <button key={key} type="button" className={`chip ${filter === key ? 'chip--active' : ''}`} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        {loading ? (
          <Spinner label="Loading HSN codes…" />
        ) : filtered.length === 0 ? (
          <EmptyState icon="percent" title="No HSN codes yet" text="Add the HSN codes sellers can choose from, or paste a list with Bulk add." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>HSN code</th>
                  <th>Description</th>
                  <th className="table__num">GST</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td className="mono"><strong>{r.code}</strong></td>
                    <td>{r.description}</td>
                    <td className="table__num">{r.gst_rate}%</td>
                    <td>
                      {r.custom ? (
                        <>Seller<div className="tiny muted">{r.seller_name}</div></>
                      ) : (
                        'Platform'
                      )}
                    </td>
                    <td><Badge status={r.active ? 'active' : 'draft'} /></td>
                    <td>
                      <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                        {r.custom ? (
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => patch(r, { platform: true }, 'Added to the platform list.')}>
                            Add to platform list
                          </button>
                        ) : null}
                        <button type="button" className="btn btn--ghost btn--sm" onClick={() => patch(r, { active: !r.active }, r.active ? 'HSN code hidden from sellers.' : 'HSN code visible again.')}>
                          {r.active ? 'Hide' : 'Show'}
                        </button>
                        <button type="button" className="icon-btn" title="Edit" onClick={() => openEditor(r)}>
                          <Icon name="edit" size={17} />
                        </button>
                        <button type="button" className="icon-btn" title="Delete" onClick={() => remove(r)}>
                          <Icon name="trash" size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'Add HSN code' : 'Edit HSN code'}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="HSN code" htmlFor="hsn_code" required error={errors.code} hint="4, 6 or 8 digits">
            <input id="hsn_code" className="input" value={form.code} inputMode="numeric" maxLength={8} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, '') }))} placeholder="6109" />
          </Field>
          <Field label="GST rate" htmlFor="hsn_rate" required>
            <select id="hsn_rate" className="input" value={form.gst_rate} onChange={(e) => setForm((f) => ({ ...f, gst_rate: e.target.value }))}>
              {rateOptions(form.gst_rate).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="Description" htmlFor="hsn_description" required error={errors.description} className="field--full">
            <textarea id="hsn_description" className="input" rows={2} value={form.description} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="T-shirts, singlets and other vests, knitted or crocheted" />
          </Field>
        </div>
      </Modal>

      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk add HSN codes"
        subtitle="One per line: code, GST rate, description"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setBulkOpen(false)}>Close</button>
            <button type="button" className="btn btn--primary" onClick={bulkAdd} disabled={saving || !bulkText.trim()}>{saving ? 'Adding…' : 'Add codes'}</button>
          </>
        }
      >
        <textarea
          className="input"
          rows={9}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={'6109, 5, T-shirts, knitted or crocheted\n9403, 18, Other furniture and parts'}
          style={{ fontFamily: 'monospace' }}
        />
        {bulkResult?.errors?.length ? (
          <div className="alert alert--warn" style={{ marginTop: 10 }}>
            <Icon name="alert" size={17} />
            <div>
              <p>{bulkResult.created} added. These lines were skipped:</p>
              <ul style={{ margin: '4px 0 0 16px' }}>
                {bulkResult.errors.slice(0, 8).map((e) => (
                  <li key={`${e.line}-${e.message}`}>Line {e.line}: {e.message}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}