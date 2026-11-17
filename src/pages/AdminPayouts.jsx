import { useEffect, useState } from 'react';
import { api, formatDate, inr } from '../api.js';
import { Badge, EmptyState, Field, Icon, Modal, Spinner, StatCard, useToast } from '../components/UI.jsx';

export default function AdminPayouts() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [target, setTarget] = useState(null);
  const [reference, setReference] = useState('');
  const [paying, setPaying] = useState(false);

  const load = () => {
    setLoading(true);
    api('/admin/payouts')
      .then(setData)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pay = async () => {
    if (!target) return;
    setPaying(true);
    try {
      await api(`/admin/payouts/${target.id}/pay`, {
        method: 'PATCH',
        body: { reference: reference || `UTR${Date.now().toString().slice(-8)}` },
      });
      toast.success(`Payout of ${inr(target.amount)} marked paid.`);
      setTarget(null);
      setReference('');
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPaying(false);
    }
  };

  const summary = data?.summary || {};
  const payouts = data?.payouts || [];

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Seller payouts</h2>
          <p>Release earnings once orders are delivered. Only the platform fee is retained.</p>
        </div>
      </div>

      <div className="grid-stats">
        <StatCard label="Awaiting release" value={inr(summary.available)} hint="Delivered, not paid" icon="wallet" tone="warn" />
        <StatCard label="In processing" value={inr(summary.processing)} hint="Batch in flight" icon="truck" tone="info" />
        <StatCard label="Paid to sellers" value={inr(summary.paid)} hint="Settled lifetime" icon="checkCircle" tone="ok" />
        <StatCard label="Entries" value={payouts.length} hint="One per delivered order line" icon="orders" />
      </div>

      <div className="card">
        <div className="card__head">
          <div>
            <h3>Payout ledger</h3>
            <p>Mark a payout paid once the bank transfer is done.</p>
          </div>
        </div>
        {loading ? (
          <Spinner label="Loading payouts…" />
        ) : payouts.length === 0 ? (
          <EmptyState icon="wallet" title="No payouts yet" text="Delivered orders create payout entries automatically." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Seller</th>
                  <th>Order</th>
                  <th>Product</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="table__num">Amount</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.seller_name}</strong>
                      <div className="tiny muted">{p.seller_email}</div>
                    </td>
                    <td>{p.order_number}</td>
                    <td>
                      {p.title}
                      <div className="tiny muted">SKU {p.sku} · qty {p.quantity}</div>
                    </td>
                    <td>
                      <Badge status={p.status} />
                      {p.reference ? <div className="tiny muted mono">{p.reference}</div> : null}
                    </td>
                    <td className="muted small">{formatDate(p.created_at)}</td>
                    <td className="table__num"><strong>{inr(p.amount)}</strong></td>
                    <td>
                      {p.status === 'available' ? (
                        <button type="button" className="btn btn--primary btn--sm" onClick={() => setTarget(p)}>
                          Mark paid
                        </button>
                      ) : (
                        <span className="fulfil-note">{p.status === 'paid' ? `Paid ${formatDate(p.paid_at)}` : '—'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Release payout"
        subtitle="Confirm the bank transfer reference so the seller can reconcile it."
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setTarget(null)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={pay} disabled={paying}>
              {paying ? 'Saving…' : `Mark ${inr(target?.amount || 0)} paid`}
            </button>
          </>
        }
      >
        <div className="stack">
          <p className="small muted">
            {target?.seller_name} · {target?.order_number} · {target?.title}
          </p>
          <Field label="Bank reference / UTR" htmlFor="reference" tooltip="The UTR or reference number from your bank transfer. Visible to the seller.">
            <input
              id="reference"
              className="input"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={`UTR${Date.now().toString().slice(-8)}`}
            />
          </Field>
          <div className="alert alert--info">
            <Icon name="info" size={16} />
            <p>This marks the ledger entry as paid. Make the actual bank transfer before confirming.</p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
