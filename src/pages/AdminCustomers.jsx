import { useCallback, useEffect, useState } from 'react';
import { api, formatDate, inr } from '../api.js';
import { EmptyState, Icon, Modal, Spinner, useToast } from '../components/UI.jsx';

const INDIAN_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh',
  'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal',
];
const COUNTRIES = [
  'India', 'Nepal', 'Bhutan', 'Bangladesh', 'Sri Lanka', 'United Arab Emirates', 'Saudi Arabia', 'Qatar',
  'Singapore', 'Malaysia', 'United Kingdom', 'United States', 'Canada', 'Australia', 'New Zealand', 'Germany',
];
const PER_PAGE = [10, 25, 50, 100];
const EMPTY_ADDRESS = { line1: '', line2: '', country: 'India', state: '', city: '', pincode: '' };

// Two lines: street, then city/state/PIN (country only when not India).
const addressLines = (a = {}) =>
  [
    [a.line1, a.line2].filter(Boolean).join(', '),
    [[a.city, a.state].filter(Boolean).join(', '), a.pincode, a.country && a.country !== 'India' ? a.country : '']
      .filter(Boolean)
      .join(' '),
  ].filter(Boolean);

function Float({ label, required, children, className = '' }) {
  return (
    <label className={`float-field ${className}`}>
      <span className="float-field__label">
        {label}
        {required ? ' *' : ''}
      </span>
      {children}
    </label>
  );
}

function AddressFields({ value, onChange, disabled, prefix }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const india = (value.country || 'India') === 'India';
  return (
    <div className="cust-grid">
      <Float label="Address line 1" required>
        <input id={`${prefix}_line1`} className="input" value={value.line1} onChange={set('line1')} disabled={disabled} />
      </Float>
      <Float label="Address line 2">
        <input className="input" value={value.line2} onChange={set('line2')} disabled={disabled} />
      </Float>
      <Float label="Country" required>
        <select className="input" value={value.country || 'India'} onChange={set('country')} disabled={disabled}>
          {(COUNTRIES.includes(value.country) || !value.country ? COUNTRIES : [value.country, ...COUNTRIES]).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </Float>
      <Float label="State" required>
        {india ? (
          <select className="input" value={value.state} onChange={set('state')} disabled={disabled}>
            <option value="">Choose…</option>
            {(INDIAN_STATES.includes(value.state) || !value.state ? INDIAN_STATES : [value.state, ...INDIAN_STATES]).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        ) : (
          <input className="input" value={value.state} onChange={set('state')} disabled={disabled} />
        )}
      </Float>
      <Float label="City" required>
        <input className="input" value={value.city} onChange={set('city')} disabled={disabled} />
      </Float>
      <Float label="Zip code / PIN code" required>
        <input className="input" inputMode="numeric" value={value.pincode} onChange={set('pincode')} disabled={disabled} />
      </Float>
    </div>
  );
}

export default function AdminCustomers() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [data, setData] = useState({ customers: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // form state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(null);

  // Search after the admin stops typing.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({ page: String(page), per_page: String(perPage), ...(query ? { search: query } : {}) });
      setData(await api(`/admin/customers?${q}`));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, perPage, query, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (c) => {
    setError('');
    setEditing({
      ...c,
      tags: (c.tags || []).join(', '),
      shipping_address: { ...EMPTY_ADDRESS, ...c.shipping_address },
      billing_address: { ...EMPTY_ADDRESS, ...(c.billing_same_as_shipping ? c.shipping_address : c.billing_address) },
    });
  };
  const setField = (key) => (e) => setEditing((f) => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const body = {
        ...editing,
        billing_address: editing.billing_same_as_shipping ? undefined : editing.billing_address,
      };
      await api(`/admin/customers/${editing.id}`, { method: 'PUT', body });
      toast.success(`${editing.name} updated.`);
      setEditing(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    try {
      await api(`/admin/customers/${deleting.id}`, { method: 'DELETE' });
      toast.success(`${deleting.name} deleted.`);
      setDeleting(null);
      if (data.customers.length === 1 && page > 1) setPage(page - 1);
      else load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const first = data.total ? (page - 1) * perPage + 1 : 0;
  const last = Math.min(page * perPage, data.total);

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Customers</h2>
          <p>{data.total} customer{data.total === 1 ? '' : 's'} · added automatically from their orders</p>
        </div>
        <div className="page__actions">
          <button type="button" className="btn btn--ghost" onClick={load} disabled={loading} title="Refresh">
            <Icon name="refresh" size={16} /> Refresh
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <Icon name="search" size={17} />
          <input
            className="input"
            placeholder="Search name, email, phone or tag"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search customers"
          />
        </div>
      </div>

      <div className="card">
        {loading && !data.customers.length ? (
          <Spinner label="Loading customers…" />
        ) : data.customers.length === 0 ? (
          <EmptyState
            icon="users"
            title={query ? 'No customers match' : 'No customers yet'}
            text={query ? 'Try another search.' : 'Customers appear here after their first order.'}
          />
        ) : (
          <div className="table-wrap">
            <table className="table customers-table">
              <thead>
                <tr>
                  <th>Customer name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Shipping address</th>
                  <th className="table__num">Orders</th>
                  <th className="table__num">Total orders value</th>
                  <th className="table__center">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.customers.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                      {c.company_name ? <div className="tiny muted">{c.company_name}</div> : null}
                      {c.tags?.length ? (
                        <div className="tag-row">
                          {c.tags.map((t) => <span key={t} className="tag">{t}</span>)}
                        </div>
                      ) : null}
                    </td>
                    <td className="small">{c.email || '—'}</td>
                    <td className="small nowrap">{c.phone || '—'}</td>
                    <td className="small cust-address">
                      {addressLines(c.shipping_address).map((l, i) => <div key={i}>{l}</div>)}
                    </td>
                    <td className="table__num">{c.orders}</td>
                    <td className="table__num">{inr(c.amount_spent)}</td>
                    <td>
                      <div className="seller-actions__icons" style={{ justifyContent: 'center' }}>
                        <button type="button" className="icon-btn icon-btn--accent" title="Edit" aria-label={`Edit ${c.name}`} onClick={() => openEdit(c)}>
                          <Icon name="edit" size={17} />
                        </button>
                        <button type="button" className="icon-btn icon-btn--danger" title="Delete" aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}>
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

        {data.total ? (
          <div className="pager">
            <div className="pager__info">
              Showing {first} to {last} of {data.total}
              <select
                className="input pager__size"
                value={perPage}
                onChange={(e) => {
                  setPerPage(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Customers per page"
              >
                {PER_PAGE.map((n) => <option key={n} value={n}>{n} per page</option>)}
              </select>
            </div>
            <div className="pager__buttons">
              <button type="button" className="btn btn--ghost btn--sm" disabled={page <= 1} onClick={() => setPage(1)} aria-label="First page">
                <Icon name="chevronsLeft" size={15} />
              </button>
              <button type="button" className="btn btn--ghost btn--sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span className="pager__page">{page} / {data.pages}</span>
              <button type="button" className="btn btn--ghost btn--sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
                Next
              </button>
              <button type="button" className="btn btn--ghost btn--sm" disabled={page >= data.pages} onClick={() => setPage(data.pages)} aria-label="Last page">
                <Icon name="chevronsRight" size={15} />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <Modal
        open={Boolean(editing)}
        onClose={() => !saving && setEditing(null)}
        title="Edit customer"
        size="xl"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" onClick={save} disabled={saving}>
              {saving ? 'Updating…' : 'Update'}
            </button>
          </>
        }
      >
        {editing ? (
          <div className="stack cust-edit">
            <section className="cust-section">
              <h4>Customer info</h4>
              <div className="cust-grid cust-grid--3">
                <Float label="Customer name" required>
                  <input className="input" value={editing.name} onChange={setField('name')} />
                </Float>
                <Float label="Phone number" required>
                  <input className="input" type="tel" value={editing.phone || ''} onChange={setField('phone')} />
                </Float>
                <Float label="Email id" required>
                  <input className="input" type="email" value={editing.email || ''} onChange={setField('email')} />
                </Float>
                <Float label="Company name (optional)">
                  <input className="input" value={editing.company_name || ''} onChange={setField('company_name')} />
                </Float>
                <Float label="Tax number / GSTIN (optional)">
                  <input className="input" value={editing.tax_number || ''} onChange={setField('tax_number')} />
                </Float>
                <Float label="Tags (comma separated)">
                  <input className="input" value={editing.tags} onChange={setField('tags')} placeholder="e.g. wholesale, repeat" />
                </Float>
              </div>
            </section>

            <div className="cust-two">
              <section className="cust-section">
                <div className="cust-section__head">
                  <h4>Billing address</h4>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={editing.billing_same_as_shipping}
                      onChange={(e) => setEditing((f) => ({ ...f, billing_same_as_shipping: e.target.checked }))}
                    />
                    <span>Same as shipping address</span>
                  </label>
                </div>
                <AddressFields
                  prefix="billing"
                  value={editing.billing_same_as_shipping ? editing.shipping_address : editing.billing_address}
                  onChange={(v) => setEditing((f) => ({ ...f, billing_address: v }))}
                  disabled={editing.billing_same_as_shipping}
                />
              </section>
              <section className="cust-section">
                <div className="cust-section__head">
                  <h4>Shipping address</h4>
                </div>
                <AddressFields
                  prefix="shipping"
                  value={editing.shipping_address}
                  onChange={(v) => setEditing((f) => ({ ...f, shipping_address: v }))}
                />
              </section>
            </div>

            <section className="cust-section">
              <h4>Account</h4>
              <div className="cust-stats">
                <div><span>Amount spent</span><strong>{inr(editing.amount_spent)}</strong></div>
                <div><span>Orders</span><strong>{editing.orders}</strong></div>
                <div><span>Customer since</span><strong>{formatDate(editing.created_at)}</strong></div>
              </div>
              <Float label="Internal notes" className="cust-notes">
                <textarea className="input" rows={3} value={editing.notes || ''} onChange={setField('notes')} placeholder="Only admins see this." />
              </Float>
            </section>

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
        title="Delete this customer?"
        subtitle={deleting ? `${deleting.name} · ${deleting.email || deleting.phone || ''}` : ''}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger" onClick={confirmDelete}>
              Delete customer
            </button>
          </>
        }
      >
        <p className="small">
          Their orders are kept with the name and address they were shipped to. If they order again, a new customer
          record is created.
        </p>
      </Modal>
    </div>
  );
}