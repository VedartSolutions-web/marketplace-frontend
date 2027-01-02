import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { formatDate, formatDateTime, openDocument } from '../api.js';
import { Icon, useToast } from '../components/UI.jsx';
import SellerBanners from '../components/SellerBanners.jsx';
import SellerStorePage from '../components/SellerStorePage.jsx';
import PackingKitCard from '../components/PackingKitCard.jsx';

function mask(value) {
  if (!value) return '—';
  const str = String(value);
  if (str.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(str.length - 4, 4))}${str.slice(-4)}`;
}

const join = (...parts) => parts.filter(Boolean).join(', ') || '—';

const PARTNERS = {
  shiprocket: 'Shiprocket',
  delhivery: 'Delhivery',
  bluedart: 'Blue Dart',
  dtdc: 'DTDC',
  xpressbees: 'Xpressbees',
  ecom: 'Ecom Express',
  shadowfax: 'Shadowfax',
  ekart: 'Ekart',
  indiapost: 'India Post',
  amazon: 'Amazon Shipping',
  fedex: 'FedEx',
  dhl: 'DHL',
};

function Row({ label, children, mono, wide }) {
  return (
    <div className="detail-list__row">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined} style={wide ? { maxWidth: '62%' } : undefined}>
        {children ?? '—'}
      </dd>
    </div>
  );
}

export default function SellerSettings() {
  const { user, profile: p, profileComplete } = useAuth();
  const toast = useToast();
  const doc = (kind) => openDocument(`/seller/documents/${kind}`).catch((e) => toast.error(e.message));

  const partner = p?.shipping_partner
    ? p.shipping_partner === 'other'
      ? p.shipping_partner_name || 'Other'
      : PARTNERS[p.shipping_partner] || p.shipping_partner_name || p.shipping_partner
    : null;
  const tracking = !p?.shipping_partner
    ? null
    : p.shipping_api_verified_at
      ? `Connected · checked ${formatDate(p.shipping_api_verified_at)}`
      : p.shipping_api_error
        ? `Not working: ${p.shipping_api_error}`
        : p.shipping_api_email || p.has_shipping_api_secret
          ? 'Saved, not checked yet'
          : 'Tracking link only';

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Profile</h2>
          <p>Everything about your store: business, contact, shipping, payouts, store page and banners.</p>
        </div>
        <div className="page__actions">
          <Link className="btn btn--primary" to="/profile">
            <Icon name="edit" size={16} /> Edit seller profile
          </Link>
        </div>
      </div>

      {!profileComplete ? (
        <div className="alert alert--warn" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={17} />
          <p>
            Your seller profile is incomplete. <Link to="/profile" style={{ fontWeight: 600 }}>Finish it</Link> to unlock
            products, orders, payouts and banners.
          </p>
        </div>
      ) : null}

      <div className="dash-grid">
        <div className="dash-col">
          <div className="card">
            <div className="card__head">
              <h3>Business information</h3>
              <span className={`badge ${profileComplete ? 'badge--complete' : 'badge--pending'}`}>
                {profileComplete ? 'Verified' : 'Pending'}
              </span>
            </div>
            <div className="card__body">
              <dl className="detail-list">
                <Row label="Business name">{p?.business_name || '—'}</Row>
                <Row label="Business type">{p?.business_type || '—'}</Row>
                <Row label="PAN" mono>{p?.pan || '—'}</Row>
                <Row label="PAN card">
                  {p?.has_pan_document ? (
                    <button type="button" className="link-btn" onClick={() => doc('pan')}>
                      View {p.pan_document_name || 'document'}
                    </button>
                  ) : (
                    <span className="muted">Not uploaded</span>
                  )}
                </Row>
                <Row label="GSTIN" mono>{p?.gstin || 'Not registered'}</Row>
                {p?.gstin && p?.gst_verification ? (
                  <Row label="GST check">
                    {p.gst_verification.active ? 'Verified' : p.gst_verification.status || 'Not active'}
                    {p.gst_verification.legal_name ? ` · ${p.gst_verification.legal_name}` : ''}
                  </Row>
                ) : null}
                <Row label="GST certificate">
                  {!p?.gstin ? (
                    <span className="muted">Not needed</span>
                  ) : p?.has_gst_document ? (
                    <button type="button" className="link-btn" onClick={() => doc('gst')}>
                      View {p.gst_document_name || 'document'}
                    </button>
                  ) : (
                    <span className="muted">Not uploaded</span>
                  )}
                </Row>
                <Row label="GST in payouts">
                  {p?.gstin ? 'Included (you file the GST)' : 'Kept by MeChitrakar (no GSTIN)'}
                </Row>
                <Row label="Registered address" wide>
                  {join(p?.business_address, p?.business_city, p?.business_state, p?.business_pincode)}
                </Row>
                <Row label="Profile completed">{p?.completed_at ? formatDate(p.completed_at) : 'Not yet'}</Row>
              </dl>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <h3>Seller contact</h3>
            </div>
            <div className="card__body">
              <dl className="detail-list">
                <Row label="Contact person">{p?.seller_name || '—'}</Row>
                <Row label="Designation">{p?.seller_designation || '—'}</Row>
                <Row label="Phone">{p?.seller_phone || '—'}</Row>
                <Row label="Alternate phone">{p?.seller_alt_phone || '—'}</Row>
                <Row label="Email">{user?.email || '—'}</Row>
              </dl>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <h3>Shipping</h3>
            </div>
            <div className="card__body">
              <dl className="detail-list">
                <Row label="Fulfilment">You pack and ship your orders</Row>
                <Row label="Shipping partner">{partner || 'Not set'}</Row>
                {p?.shipping_partner ? <Row label="Order tracking">{tracking}</Row> : null}
                {p?.shipping_api_email ? <Row label="Partner login">{p.shipping_api_email}</Row> : null}
                <Row label="Ships from" wide>
                  {join(p?.business_address, p?.business_city, p?.business_state, p?.business_pincode)}
                </Row>
                <Row label="Packing kit">
                  {p?.packing_kit_requested
                    ? `Requested${p.packing_kit_requested_at ? ` on ${formatDate(p.packing_kit_requested_at)}` : ''}`
                    : 'Not claimed'}
                </Row>
              </dl>
            </div>
          </div>
        </div>

        <div className="dash-col">
          <div className="card">
            <div className="card__head">
              <h3>Account</h3>
            </div>
            <div className="card__body">
              <dl className="detail-list">
                <Row label="Name">{user?.name}</Row>
                <Row label="Email">{user?.email}</Row>
                <Row label="Role">Seller</Row>
                <Row label="Member since">{user?.created_at ? formatDate(user.created_at) : '—'}</Row>
                <Row label="Last profile update">{p?.updated_at ? formatDateTime(p.updated_at) : '—'}</Row>
              </dl>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <h3>Payout account</h3>
              <Icon name="lock" size={15} />
            </div>
            <div className="card__body">
              <dl className="detail-list">
                <Row label="Account holder">{p?.bank_account_name || '—'}</Row>
                <Row label="Account number" mono>{mask(p?.bank_account_number)}</Row>
                <Row label="IFSC" mono>{p?.bank_ifsc || '—'}</Row>
                <Row label="Bank">{p?.bank_name || '—'}</Row>
                <Row label="Branch" wide>{p?.bank_address || '—'}</Row>
                <Row label="UPI">{p?.bank_upi || '—'}</Row>
              </dl>
              <p className="tiny muted" style={{ marginTop: 10 }}>
                Payouts are released after the return period + 2 working days from delivery.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <SellerStorePage />
      </div>

      {profileComplete ? (
        <div style={{ marginTop: 18 }}>
          <PackingKitCard />
        </div>
      ) : null}

      {profileComplete ? (
        <div style={{ marginTop: 18 }}>
          <SellerBanners />
        </div>
      ) : null}
    </div>
  );
}