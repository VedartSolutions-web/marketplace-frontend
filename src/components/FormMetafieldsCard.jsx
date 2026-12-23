import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';
import { Icon, Spinner, useToast } from './UI.jsx';

/**
 * Admin settings: which Shopify metafields sellers see in the product form.
 * "All" shows every editable product metafield; "Only selected" shows the
 * ticked ones (none ticked = the Metafields step shows nothing to fill in).
 */
export default function FormMetafieldsCard() {
  const toast = useToast();
  const [state, setState] = useState({ loading: true, configured: true, error: '', definitions: [] });
  const [mode, setMode] = useState('all'); // 'all' | 'selected'
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api('/admin/shopify/metafield-definitions')
      .then((data) => {
        if (cancelled) return;
        setState({ loading: false, configured: data.configured, error: data.error || '', definitions: data.definitions || [] });
        if (Array.isArray(data.selected)) {
          setMode('selected');
          setSelected(data.selected);
        }
      })
      .catch((err) => !cancelled && setState({ loading: false, configured: true, error: err.message, definitions: [] }));
    return () => {
      cancelled = true;
    };
  }, []);

  const list = useMemo(() => {
    const term = search.trim().toLowerCase();
    return state.definitions.filter(
      (d) => !term || `${d.name} ${d.key} ${d.description || ''}`.toLowerCase().includes(term),
    );
  }, [state.definitions, search]);

  const toggle = (key) =>
    setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key]));

  const save = async () => {
    setSaving(true);
    try {
      await api('/admin/shopify/settings', {
        method: 'PUT',
        body: { form_metafields: mode === 'all' ? null : selected },
      });
      toast.success(
        mode === 'all'
          ? 'Sellers now see every metafield in the product form.'
          : `Sellers now see ${selected.length} selected metafield${selected.length === 1 ? '' : 's'}.`,
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card">
      <div className="card__head">
        <div>
          <h3>Product form metafields</h3>
          <p>Choose which Marketplace metafields sellers fill in on the Metafields step when they add a product.</p>
        </div>
      </div>
      <div className="card__body stack">
        {state.loading ? (
          <Spinner label="Loading metafields from Marketplace…" />
        ) : !state.configured ? (
          <div className="alert alert--info">
            <Icon name="info" size={17} />
            <p>Connect Marketplace first: the metafield list comes from your store.</p>
          </div>
        ) : (
          <>
            {state.error ? (
              <div className="alert alert--warn">
                <Icon name="alert" size={17} />
                <p>Could not load metafields from Marketplace: {state.error}</p>
              </div>
            ) : null}
            <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
              <label className="check-row">
                <input type="radio" name="mf_mode" checked={mode === 'all'} onChange={() => setMode('all')} />
                <span>Show all metafields ({state.definitions.length})</span>
              </label>
              <label className="check-row">
                <input type="radio" name="mf_mode" checked={mode === 'selected'} onChange={() => setMode('selected')} />
                <span>Show only the ones I select</span>
              </label>
            </div>

            {mode === 'selected' ? (
              <>
                <div className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
                  <div className="search" style={{ flex: '1 1 260px' }}>
                    <Icon name="search" size={17} />
                    <input className="input" placeholder="Search metafields" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search metafields" />
                  </div>
                  <span className="small muted">{selected.length} selected</span>
                  <button type="button" className="link-btn" onClick={() => setSelected(state.definitions.map((d) => d.key))}>
                    Select all
                  </button>
                  <button type="button" className="link-btn" onClick={() => setSelected([])}>
                    Clear
                  </button>
                </div>
                <div className="mf-pick">
                  {list.length ? (
                    list.map((d) => (
                      <label key={d.key} className={`mf-pick__row ${selected.includes(d.key) ? 'is-on' : ''}`}>
                        <input type="checkbox" checked={selected.includes(d.key)} onChange={() => toggle(d.key)} />
                        <span>
                          <strong>{d.name}</strong>
                          <span className="tiny muted mono"> {d.key}</span>
                          {d.description ? <span className="tiny muted" style={{ display: 'block' }}>{d.description}</span> : null}
                          {d.editable === false ? <span className="tiny muted" style={{ display: 'block' }}>Shown read-only (type not editable in the form)</span> : null}
                        </span>
                      </label>
                    ))
                  ) : (
                    <p className="small muted">No metafields match.</p>
                  )}
                </div>
                {!selected.length ? (
                  <p className="tiny muted">With nothing selected, the Metafields step has nothing for sellers to fill in.</p>
                ) : null}
              </>
            ) : null}

            <div className="row-between">
              <span />
              <button type="button" className="btn btn--primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}