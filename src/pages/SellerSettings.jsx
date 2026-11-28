import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { formatDate, openDocument } from '../api.js';
import { Icon, useToast } from '../components/UI.jsx';

function mask(value) {
  if (!value) return '—';
  const str = String(value);
  if (str.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(str.length - 4, 4))}${str.slice(-4)}`;
}

export default function SellerSettings() {
  const { user, profile, profileComplete } = useAuth();
  const toast = useToast();

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>Settings</h2>
          <p>Your store profile, fulfilment preference and payout account.</p>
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
            products, orders and payouts.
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
                <div className="detail-list__row"><dt>Business name</dt><dd>{profile?.business_name || '—'}</dd></div>
                <div className="detail-list__row"><dt>Business type</dt><dd>{profile?.business_type || '—'}</dd></div>
                <div className="detail-list__row"><dt>PAN</dt><dd className="mono">{profile?.pan || '—'}</dd></div>
                <div className="detail-list__row">
                  <dt>PAN card</dt>
                  <dd>
                    {profile?.has_pan_document ? (
                      <button type="button" className="link-btn" onClick={() => openDocument('/seller/documents/pan').catch((e) => toast.error(e.message))}>
                        View {profile.pan_document_name || 'document'}
                      </button>
                    ) : (
                      <span className="muted">Not uploaded</span>
                    )}
                  </dd>
                </div>
                <div className="detail-list__row"><dt>GSTIN</dt><dd className="mono">{profile?.gstin || 'Not registered'}</dd></div>
                {profile?.gstin ? (
                  <div className="detail-list__row">
                    <dt>GST certificate</dt>
                    <dd>
                      {profile?.has_gst_document ? (
                        <button type="button" className="link-btn" onClick={() => openDocument('/seller/documents/gst').catch((e) => toast.error(e.message))}>
                          View {profile.gst_document_name || 'document'}
                        </button>
                      ) : (
                        <span className="muted">Not uploaded</span>
                      )}
                    </dd>
                  </div>
                ) : null}
                <div className="detail-list__row">
                  <dt>Registered address</dt>
                  <dd style={{ maxWidth: '58%' }}>
                    {[profile?.business_address, profile?.business_city, profile?.business_state, profile?.business_pincode]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </dd>
                </div>
                <div className="detail-list__row"><dt>Seller contact</dt><dd>{profile?.seller_name || '—'} · {profile?.seller_phone || '—'}</dd></div>
              </dl>
            </div>
          </div>

          <div className="card">
            <div className="card__head">
              <h3>Shipping &amp; pickup</h3>
            </div>
            <div className="card__body">
              <dl className="detail-list">
                <div className="detail-list__row">
                  <dt>Fulfilment</dt>
                  <dd>{profile?.shipping_mode === 'mechitrakar' ? 'MeChitrakar picks up & ships' : 'Seller ships (default)'}</dd>
                </div>
                <div className="detail-list__row">
                  <dt>Pickup contact</dt>
                  <dd>{profile?.pickup_contact_name || profile?.seller_name || '—'} · {profile?.pickup_phone || '—'}</dd>
                </div>
                <div className="detail-list__row">
                  <dt>Pickup address</dt>
                  <dd style={{ maxWidth: '58%' }}>
                    {[profile?.pickup_address, profile?.pickup_city, profile?.pickup_state, profile?.pickup_pincode]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </dd>
                </div>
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
                <div className="detail-list__row"><dt>Name</dt><dd>{user?.name}</dd></div>
                <div className="detail-list__row"><dt>Email</dt><dd>{user?.email}</dd></div>
                <div className="detail-list__row"><dt>Role</dt><dd>Seller</dd></div>
                <div className="detail-list__row"><dt>Member since</dt><dd>{formatDate(user?.created_at)}</dd></div>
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
                <div className="detail-list__row"><dt>Account holder</dt><dd>{profile?.bank_account_name || '—'}</dd></div>
                <div className="detail-list__row"><dt>Account number</dt><dd className="mono">{mask(profile?.bank_account_number)}</dd></div>
                <div className="detail-list__row"><dt>IFSC</dt><dd className="mono">{profile?.bank_ifsc || '—'}</dd></div>
                <div className="detail-list__row"><dt>Bank</dt><dd>{profile?.bank_name || '—'}</dd></div>
                <div className="detail-list__row"><dt>UPI</dt><dd>{profile?.bank_upi || '—'}</dd></div>
                <div className="detail-list__row">
                  <dt>Packing kit</dt>
                  <dd>{profile?.packing_kit_requested ? 'Requested' : 'Not claimed'}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}