import { useEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { api, formatDate, inr } from '../api.js';
import ProfileGate from '../components/ProfileGate.jsx';
import { Badge, EmptyState, Icon, Spinner, StatCard, useToast } from '../components/UI.jsx';

export default function Payouts() {
  const { profileComplete, profile } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!profileComplete) return undefined;
    let cancelled = false;
    api('/seller/payouts')
      .then((res) => !cancelled && setData(res))
      .catch((err) => toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [profileComplete, toast]);

  if (!profileComplete) return <ProfileGate message="Payouts unlock once your bank and profile details are verified." />;

  if (loading) {
    return <div className="card"><Spinner label="Loading payouts…" /></div>;
  }

  const summary = data?.summary || {};
  const payouts = data?.payouts || [];

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Payouts</h2>
          <p>Earnings released after delivery, minus the platform fee only.</p>
        </div>
        <div className="page__actions">
          <span className="badge badge--complete">
            <Icon name="card" size={13} /> {profile?.bank_name || 'Bank'} ····{String(profile?.bank_account_number || '').slice(-4)}
          </span>
        </div>
      </div>

      <div className="grid-stats">
        <StatCard label="Available now" value={inr(summary.available)} hint="Delivered and ready" icon="wallet" tone="ok" />
        <StatCard label="In progress" value={inr(summary.in_progress)} hint="Awaiting delivery" icon="truck" tone="info" />
        <StatCard label="Paid to date" value={inr(summary.paid)} hint="Settled to your bank" icon="checkCircle" />
        <StatCard label="Platform fees" value={inr(summary.platform_fees)} hint="Only deduction applied" icon="percent" tone="warn" />
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card__body">
          <div className="alert alert--success">
            <Icon name="checkCircle" size={17} />
            <p>
              Mechitrakar charges a platform fee of <strong>{data?.platform_fee_percent ? `${data.platform_fee_percent}%` : 'the agreed rate'}</strong> on
              product value. There are no shipping, handling or payment-gateway deductions when you ship the order
              yourself.
            </p>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <h3>Payout ledger</h3>
            <p>Each delivered order line becomes one payout.</p>
          </div>
        </div>
        {payouts.length === 0 ? (
          <EmptyState
            icon="wallet"
            title="No payouts yet"
            text="Once an order is delivered, your earning appears here and is released in the next payout cycle."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Product</th>
                  <th>Created</th>
                  <th>Status</th>
                  <th>Reference</th>
                  <th className="table__num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.order_number}</strong></td>
                    <td>
                      {p.title}
                      <div className="tiny muted">SKU {p.sku} · qty {p.quantity}</div>
                    </td>
                    <td className="muted">{formatDate(p.created_at)}</td>
                    <td>
                      <Badge status={p.status} />
                      {p.paid_at ? <div className="tiny muted">{formatDate(p.paid_at)}</div> : null}
                    </td>
                    <td className="muted small">{p.reference || '—'}</td>
                    <td className="table__num"><strong>{inr(p.amount)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
