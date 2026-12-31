import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, assetUrl, formatDate, inr, titleCase } from '../api.js';
import { Badge, EmptyState, Icon, Spinner, useToast } from '../components/UI.jsx';

/** Product photo, or a box icon when there is none or it fails to load. */
function ProductThumb({ url }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  if (!url || failed) {
    return (
      <span className="thumb thumb--empty">
        <Icon name="box" size={18} />
      </span>
    );
  }
  return <img className="thumb" src={assetUrl(url)} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

// Dates as YYYY-MM-DD in the admin's own time zone.
const ymd = (d) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const PRESETS = [
  { key: 'today', label: 'Today', range: (t) => [t, t] },
  { key: 'yesterday', label: 'Yesterday', range: (t) => [addDays(t, -1), addDays(t, -1)] },
  { key: '7d', label: 'Last 7 days', range: (t) => [addDays(t, -6), t] },
  { key: '30d', label: 'Last 30 days', range: (t) => [addDays(t, -29), t] },
  { key: 'month', label: 'This month', range: (t) => [new Date(t.getFullYear(), t.getMonth(), 1), t] },
  {
    key: 'lastmonth',
    label: 'Last month',
    range: (t) => [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)],
  },
  { key: 'year', label: 'This year', range: (t) => [new Date(t.getFullYear(), 0, 1), t] },
];

const presetDates = (key) => {
  const p = PRESETS.find((x) => x.key === key) || PRESETS[2];
  const [a, b] = p.range(new Date());
  return { from: ymd(a), to: ymd(b) };
};

function KpiCard({ label, value, sub, icon }) {
  return (
    <div className="kpi">
      <div className="kpi__top">
        <span className="kpi__label">{label}</span>
        <Icon name={icon} size={20} className="kpi__icon" />
      </div>
      <div className="kpi__value">{value}</div>
      <div className="kpi__sub">{sub}</div>
    </div>
  );
}

export default function AdminDashboard() {
  const toast = useToast();
  const [preset, setPreset] = useState('7d');
  const [range, setRange] = useState(() => presetDates('7d'));
  const [seller, setSeller] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const q = new URLSearchParams({ from: range.from, to: range.to, ...(seller ? { seller } : {}) });
    api(`/admin/dashboard?${q}`)
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [range.from, range.to, seller, toast]);

  const pickPreset = (key) => {
    setPreset(key);
    if (key !== 'custom') setRange(presetDates(key));
  };
  const setDate = (key) => (e) => {
    const value = e.target.value;
    if (!value) return;
    setPreset('custom');
    setRange((r) => {
      const next = { ...r, [key]: value };
      // Keep "from" on or before "to".
      if (next.from > next.to) return key === 'from' ? { from: value, to: value } : { from: value, to: value };
      return next;
    });
  };

  const a = data?.analytics;
  const c = a?.cards || {};
  const recent = data?.recent_orders || [];
  const sellers = data?.sellers || [];
  const sellerName = useMemo(() => sellers.find((s) => String(s.id) === String(seller))?.name, [sellers, seller]);

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Marketplace overview</h2>
          <p>
            {sellerName ? `${sellerName} · ` : ''}
            {formatDate(range.from)} to {formatDate(range.to)}
          </p>
        </div>
        <div className="page__actions">
          <Link className="btn btn--outline" to="/admin/sellers">
            <Icon name="store" size={16} /> Sellers
          </Link>
          <Link className="btn btn--primary" to="/admin/orders">
            <Icon name="orders" size={16} /> Manage orders
          </Link>
        </div>
      </div>

      <div className="dash-filters">
        <div className="float-field dash-filters__date">
          <span className="float-field__label">Select date</span>
          <div className="date-range input">
            <Icon name="calendar" size={16} className="date-range__icon" />
            <input type="date" value={range.from} max={range.to} onChange={setDate('from')} aria-label="From date" />
            <span className="date-range__to">to</span>
            <input type="date" value={range.to} min={range.from} max={ymd(new Date())} onChange={setDate('to')} aria-label="To date" />
          </div>
        </div>
        <label className="float-field dash-filters__preset">
          <span className="float-field__label">Period</span>
          <select className="input" value={preset} onChange={(e) => pickPreset(e.target.value)} aria-label="Period">
            {PRESETS.map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
            <option value="custom">Custom dates</option>
          </select>
        </label>
        <label className="float-field dash-filters__seller">
          <span className="float-field__label">Seller</span>
          <select className="input" value={seller} onChange={(e) => setSeller(e.target.value)} aria-label="Seller">
            <option value="">All sellers</option>
            {sellers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        {loading && data ? <span className="small muted">Updating…</span> : null}
      </div>

      {!data ? (
        <div className="card">
          <Spinner label="Loading dashboard…" />
        </div>
      ) : (
        <>
          <div className="kpi-grid">
            <KpiCard label="Total sales" value={inr(c.total_sales)} sub={`${c.orders} order${c.orders === 1 ? '' : 's'}`} icon="barChart" />
            <KpiCard label="Sales per day" value={inr(c.sales_per_day)} sub={`${c.orders_per_day} orders/day`} icon="trendUp" />
            <KpiCard label="Returns" value={inr(c.returns)} sub={`${c.return_orders} order${c.return_orders === 1 ? '' : 's'}`} icon="returnBox" />
            <KpiCard label="Your earnings" value={inr(c.your_earnings)} sub="Platform commission" icon="moneyBag" />
            <KpiCard label="Seller earnings" value={inr(c.seller_earnings)} sub={`${c.items_sold} item${c.items_sold === 1 ? '' : 's'} sold`} icon="pie" />
            <KpiCard label="To pay" value={inr(c.to_pay)} sub={`${c.to_pay_count} payout${c.to_pay_count === 1 ? '' : 's'} due now`} icon="cash" />
          </div>

          <div className="dash-two">
            <div className="card">
              <div className="card__head">
                <div>
                  <h3>Top selling products</h3>
                  <p>By quantity sold in this period.</p>
                </div>
              </div>
              {a.top_products.length === 0 ? (
                <EmptyState icon="box" title="No sales in this period" text="Try a longer period or another seller." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Product photo</th>
                        <th>Product title</th>
                        <th>Seller name</th>
                        <th className="table__num">Quantity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.top_products.map((p) => (
                        <tr key={`${p.product_id}-${p.seller_id}`}>
                          <td>
                            <ProductThumb url={p.image_url} />
                          </td>
                          <td>
                            <strong>{p.title}</strong>
                            {p.sku ? <div className="tiny muted">SKU {p.sku}</div> : null}
                          </td>
                          <td>{p.seller_name}</td>
                          <td className="table__num">
                            <strong>{p.quantity}</strong>
                            <div className="tiny muted">{inr(p.sales)}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card__head">
                <div>
                  <h3>Top sellers</h3>
                  <p>By sales in this period.</p>
                </div>
              </div>
              {a.top_sellers.length === 0 ? (
                <EmptyState icon="store" title="No sales in this period" text="Sellers appear here once they sell." />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Seller name</th>
                        <th className="table__num">Sales</th>
                        <th className="table__num">Earnings</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.top_sellers.map((s) => (
                        <tr key={s.seller_id}>
                          <td>
                            <button type="button" className="link-btn" onClick={() => setSeller(String(s.seller_id))}>
                              {s.name}
                            </button>
                          </td>
                          <td className="table__num">{inr(s.sales)}</td>
                          <td className="table__num">{inr(s.earnings)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <div className="card" style={{ marginTop: 18 }}>
            <div className="card__head">
              <div>
                <h3>Recent orders</h3>
                <p>Latest activity across the marketplace.</p>
              </div>
              <Link className="btn btn--ghost btn--sm" to="/admin/orders">
                View all <Icon name="chevronRight" size={14} />
              </Link>
            </div>
            {recent.length === 0 ? (
              <EmptyState icon="orders" title="No orders yet" text="Orders will appear here once customers check out on mechitrakar.com." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Seller</th>
                      <th>Fulfilment</th>
                      <th>Status</th>
                      <th className="table__num">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.order_number}</strong>
                          <div className="tiny muted">{o.customer_name} · {formatDate(o.placed_at)}</div>
                        </td>
                        <td>{o.seller_name || '—'}</td>
                        <td>{o.fulfillment_by === 'mechitrakar' ? 'MeChitrakar' : 'Seller'}</td>
                        <td><Badge status={o.status}>{titleCase(o.status)}</Badge></td>
                        <td className="table__num">{inr(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}