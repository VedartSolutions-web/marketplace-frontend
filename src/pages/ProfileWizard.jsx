import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, ApiError } from '../api.js';
import { Field, Icon, Modal, Spinner, Stepper, useToast } from '../components/UI.jsx';
import DocumentUpload from '../components/DocumentUpload.jsx';

const STEPS = [
  { key: 'business', label: 'Business info' },
  { key: 'seller', label: 'Contact person info' },
  { key: 'shipping', label: 'Shipping partner' },
  { key: 'bank', label: 'Bank details' },
];

// The 4th letter of a PAN shows who holds it; it must suit the business type.
const PAN_HOLDER = {
  Proprietorship: { letters: ['P'], name: 'an individual (4th letter P)' },
  Partnership: { letters: ['F'], name: 'a firm (4th letter F)' },
  LLP: { letters: ['F'], name: 'a firm or LLP (4th letter F)' },
  'Private Limited': { letters: ['C'], name: 'a company (4th letter C)' },
  'Public Limited': { letters: ['C'], name: 'a company (4th letter C)' },
};

// Filled from the seller's mechitrakar.com customer account, if they have one.
const PREFILL_FIELDS = [
  'seller_name', 'seller_phone', 'business_name', 'business_address', 'business_city', 'business_state', 'business_pincode',
];

const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const BUSINESS_TYPES = ['Proprietorship', 'Partnership', 'LLP', 'Private Limited', 'Public Limited'];

const ALL_FIELDS = [
  'business_name', 'business_type', 'gstin', 'pan', 'business_address', 'business_city',
  'business_state', 'business_pincode', 'seller_name', 'seller_phone', 'seller_alt_phone',
  'seller_designation', 'shipping_mode', 'pickup_contact_name', 'pickup_address', 'pickup_city',
  'pickup_state', 'pickup_pincode', 'pickup_phone', 'bank_account_name', 'bank_account_number',
  'bank_ifsc', 'bank_name', 'bank_address', 'bank_upi',
  'shipping_partner', 'shipping_partner_name', 'shipping_api_email', 'shipping_api_secret',
];

const STEP_FIELDS = {
  business: ['business_name', 'business_type', 'gstin', 'pan', 'business_address', 'business_city', 'business_state', 'business_pincode'],
  seller: ['seller_name', 'seller_phone', 'seller_alt_phone', 'seller_designation'],
  shipping: [
    'shipping_partner', 'shipping_partner_name', 'shipping_api_email', 'shipping_api_secret',
  ],
  bank: ['bank_account_name', 'bank_account_number', 'bank_ifsc', 'bank_name', 'bank_address', 'bank_upi'],
};

const REQUIRED = {
  business: ['business_name', 'business_type', 'pan', 'business_address', 'business_city', 'business_state', 'business_pincode'],
  seller: ['seller_name', 'seller_phone'],
  shipping: ['shipping_partner'],
  bank: ['bank_account_name', 'bank_account_number', 'bank_ifsc'],
};

const LABELS = {
  business_name: 'business name',
  business_type: 'business type',
  gstin: 'GSTIN',
  pan: 'PAN',
  business_address: 'registered address',
  business_city: 'city',
  business_state: 'state',
  business_pincode: 'PIN code',
  seller_name: 'seller name',
  seller_phone: 'phone number',
  pickup_address: 'pickup address',
  pickup_city: 'pickup city',
  pickup_state: 'pickup state',
  pickup_pincode: 'pickup PIN code',
  pickup_phone: 'pickup phone',
  shipping_partner: 'shipping partner',
  bank_account_name: 'account holder name',
  bank_account_number: 'account number',
  bank_ifsc: 'IFSC code',
};

// Which PAN to ask for depends on the business type.
const COMPANY_NOTE =
  "Enter the company / firm PAN of your business (not a partner's or director's personal PAN) and upload a clear copy of that PAN card. The name on the card should match your registered business name.";

const PAN_INFO = {
  Proprietorship: {
    who: 'the individual PAN of the proprietor',
    expected: 'P',
    note: 'Enter the individual PAN of the proprietor and upload a clear copy of that PAN card. The name on the card should be the owner\'s name.',
  },
  Partnership: { who: 'the PAN of the partnership firm', expected: 'F', note: COMPANY_NOTE },
  LLP: { who: 'the PAN of the LLP', expected: 'F', note: COMPANY_NOTE },
  'Private Limited': { who: 'the PAN of the company', expected: 'C', note: COMPANY_NOTE },
  'Public Limited': { who: 'the PAN of the company', expected: 'C', note: COMPANY_NOTE }
};
const PAN_DEFAULT = {
  who: '',
  expected: null,
  note: 'Choose your business type above to see which PAN to enter: the individual PAN for a Proprietorship, or the company / firm PAN for a Partnership, LLP or Limited company.',
};

const emptyForm = () => {
  const f = {};
  for (const key of ALL_FIELDS) f[key] = '';
  f.shipping_mode = 'seller';
  return f;
};

function validateStep(stepKey, form, profile) {
  const errors = {};
  for (const key of REQUIRED[stepKey]) {
    if (!String(form[key] || '').trim()) errors[key] = `Enter your ${LABELS[key] || key}.`;
  }
  if (stepKey === 'business') {
    if (form.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(form.gstin.toUpperCase())) {
      errors.gstin = 'GSTIN must be 15 characters, e.g. 27ABCDE1234F1Z5.';
    }
    const pan = form.pan.trim().toUpperCase();
    if (pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
      errors.pan = 'PAN must be 10 characters: 5 letters, 4 numbers, 1 letter, e.g. ABCDE1234F.';
    } else if (pan && PAN_HOLDER[form.business_type] && !PAN_HOLDER[form.business_type].letters.includes(pan[3])) {
      errors.pan = `For a ${form.business_type}, use the PAN of ${PAN_HOLDER[form.business_type].name}. This PAN's 4th letter is ${pan[3]}.`;
    }
    if (!errors.pan && !errors.gstin && pan && form.gstin && form.gstin.toUpperCase().slice(2, 12) !== pan) {
      errors.gstin = 'Your GSTIN must contain your PAN (characters 3 to 12). Check both numbers.';
    }
    if (form.business_pincode && !/^[1-9][0-9]{5}$/.test(form.business_pincode)) {
      errors.business_pincode = 'Enter a valid 6 digit PIN code.';
    }
    // PAN card is compulsory; the GST certificate only when a GSTIN is entered.
    if (!profile?.has_pan_document) errors.pan_document = 'Upload a copy of your PAN card.';
    if (form.gstin.trim() && !profile?.has_gst_document) {
      errors.gst_document = 'You entered a GSTIN, so upload your GST certificate too.';
    }
  }
  if (stepKey === 'seller') {
    if (form.seller_phone && !/^(\+?91)?[6-9][0-9]{9}$/.test(form.seller_phone.replace(/[\s-]/g, ''))) {
      errors.seller_phone = 'Enter a valid 10 digit Indian mobile number.';
    }
  }
  if (stepKey === 'shipping') {
    if (!form.shipping_partner) errors.shipping_partner = 'Choose the courier you ship with.';
    if (form.shipping_partner === 'other' && !form.shipping_partner_name.trim()) {
      errors.shipping_partner_name = 'Enter the name of your courier.';
    }
    if (form.shipping_partner === 'shiprocket') {
      const email = form.shipping_api_email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) {
        errors.shipping_api_email = 'Enter a valid email address.';
      }
      if (form.shipping_api_secret && !email) {
        errors.shipping_api_email = 'Enter the API user email that goes with this password.';
      }
    }
  }
  if (stepKey === 'bank' && form.bank_ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(form.bank_ifsc.toUpperCase())) {
    errors.bank_ifsc = 'IFSC must be 11 characters, e.g. HDFC0001234.';
  }
  return errors;
}

export default function ProfileWizard() {
  const { user, profile: authProfile, updateProfileState, refresh } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(authProfile);
  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [completionOpen, setCompletionOpen] = useState(false);
  const [kitClaiming, setKitClaiming] = useState(false);
  const [kitClaimed, setKitClaimed] = useState(false);
  // Fields filled from the seller's mechitrakar.com customer account.
  const [prefilled, setPrefilled] = useState([]);
  // IFSC check: 'idle' | 'checking' | 'verified' | 'error'. `verified` is the code that was checked.
  const [ifsc, setIfsc] = useState({ status: 'idle', message: '', verified: '' });
  // GSTIN check on the GST portal: 'idle' | 'checking' | 'verified' | 'error'.
  // `result` holds the registered name, status and address of `result.gstin`.
  const [gst, setGst] = useState({ status: 'idle', message: '', result: null });
  const [partners, setPartners] = useState([]);
  const [courierTesting, setCourierTesting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api('/seller/profile'), api('/seller/shipping-partners')])
      .then(([profileData, partnerData]) => {
        if (cancelled) return;
        setPartners(partnerData.partners || []);
        const p = profileData.profile;
        setProfile(p);
        setKitClaimed(Boolean(p.packing_kit_requested));
        const next = emptyForm();
        for (const key of ALL_FIELDS) {
          if (p[key] !== null && p[key] !== undefined) next[key] = String(p[key]);
        }
        next.shipping_mode = p.shipping_mode || 'seller';
        setForm(next);
        if (p.gst_verification) setGst({ status: 'verified', message: '', result: p.gst_verification });
        if (p.bank_ifsc && p.bank_address) {
          setIfsc({ status: 'verified', message: p.bank_name || '', verified: String(p.bank_ifsc).toUpperCase() });
        }
        // New seller who already shops on mechitrakar.com: fill the empty
        // contact and address fields from that account. Nothing is saved
        // until they press Save.
        if (p.status !== 'complete') {
          api('/seller/shopify-prefill')
            .then((d) => {
              if (cancelled || !d?.found) return;
              const filled = [];
              setForm((f) => {
                const updated = { ...f };
                for (const key of PREFILL_FIELDS) {
                  const value = String(d[key] || '').trim();
                  if (!value || String(f[key] || '').trim()) continue;
                  if (key === 'business_state' && !STATES.includes(value)) continue;
                  updated[key] = value;
                  filled.push(key);
                }
                return updated;
              });
              setPrefilled(filled);
            })
            .catch(() => {});
        }
      })
      .catch((err) => toast.error(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const isComplete = profile?.status === 'complete';
  const currentKey = STEPS[step].key;
  const progress = useMemo(() => Math.round(((step + 1) / STEPS.length) * 100), [step]);

  const set = (key) => (e) => {
    const value = e.target ? e.target.value : e;
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const changeIfsc = (e) => {
    const value = e.target.value.toUpperCase();
    setForm((f) => ({ ...f, bank_ifsc: value, ...(value !== ifsc.verified ? { bank_address: '' } : {}) }));
    setErrors((prev) => ({ ...prev, bank_ifsc: undefined }));
    if (ifsc.status !== 'idle' && value !== ifsc.verified) setIfsc({ status: 'idle', message: '', verified: '' });
  };

  const changeGstin = (e) => {
    const value = e.target.value.toUpperCase();
    setForm((f) => ({ ...f, gstin: value }));
    setErrors((prev) => ({ ...prev, gstin: undefined }));
    if (gst.status !== 'idle' && value !== gst.result?.gstin) setGst({ status: 'idle', message: '', result: null });
  };

  // Checks the GSTIN on the GST portal and shows the registered name and address.
  const verifyGstin = async () => {
    const code = form.gstin.trim().toUpperCase();
    if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(code)) {
      setErrors((prev) => ({ ...prev, gstin: 'GSTIN must be 15 characters, e.g. 27ABCDE1234F1Z5.' }));
      return;
    }
    setGst({ status: 'checking', message: '', result: null });
    try {
      const data = await api('/seller/gst/verify', { method: 'POST', body: { gstin: code, pan: form.pan.trim().toUpperCase() } });
      if (!data.enabled) {
        setGst({ status: 'idle', message: '', result: null });
        return;
      }
      setGst({ status: data.active ? 'verified' : 'error', message: data.active ? '' : `This GSTIN is ${String(data.status || 'not active').toLowerCase()} on the GST portal.`, result: data });
    } catch (err) {
      setGst({ status: 'error', message: err.message, result: null });
    }
  };

  // Copies the registered trade name and address from the GST record into the form.
  const useGstDetails = () => {
    const r = gst.result;
    if (!r) return;
    const state = STATES.find((s) => s.toLowerCase() === String(r.state || '').trim().toLowerCase());
    const filled = {
      business_name: r.trade_name || r.legal_name || '',
      business_address: r.address || '',
      business_city: r.city || '',
      business_state: state || '',
      business_pincode: /^[1-9][0-9]{5}$/.test(String(r.pincode || '')) ? String(r.pincode) : '',
    };
    setForm((f) => {
      const updated = { ...f };
      for (const [key, value] of Object.entries(filled)) if (value) updated[key] = value;
      return updated;
    });
    setErrors((prev) => ({ ...prev, business_name: undefined, business_address: undefined, business_city: undefined, business_state: undefined, business_pincode: undefined }));
    toast.success('Business name and address filled from your GST registration.');
  };

  // Looks the IFSC up in the bank directory, then fills the bank name and address.
  const verifyIfsc = async () => {
    const code = form.bank_ifsc.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) {
      setErrors((prev) => ({ ...prev, bank_ifsc: 'IFSC must be 11 characters, e.g. HDFC0001234.' }));
      return;
    }
    setIfsc({ status: 'checking', message: '', verified: '' });
    try {
      const { ifsc: info } = await api(`/seller/ifsc/${code}`);
      setForm((f) => ({ ...f, bank_ifsc: code, bank_name: info.bank, bank_address: info.address }));
      setIfsc({
        status: 'verified',
        message: `${info.bank}${info.branch ? ` · ${info.branch} branch` : ''}`,
        verified: code,
      });
      setErrors((prev) => ({ ...prev, bank_ifsc: undefined, bank_name: undefined }));
    } catch (err) {
      setIfsc({ status: 'error', message: err.message, verified: '' });
    }
  };

  // Re-checks the saved courier credentials with the courier.
  const testCourier = async () => {
    setCourierTesting(true);
    try {
      const data = await api('/seller/shipping-partner/test', { method: 'POST' });
      setProfile(data.profile);
      updateProfileState(data.profile);
      toast.success(data.message || 'Connected.');
    } catch (err) {
      toast.error(err.message);
      api('/seller/profile').then((d) => setProfile(d.profile)).catch(() => {});
    } finally {
      setCourierTesting(false);
    }
  };

  const choosePartner = (e) => {
    const value = e.target.value;
    setForm((f) => ({
      ...f,
      shipping_partner: value,
      // Credentials belong to one courier: start empty when it changes.
      ...(value !== (profile?.shipping_partner || '')
        ? { shipping_api_email: '', shipping_api_secret: '' }
        : { shipping_api_email: profile?.shipping_api_email || '' }),
    }));
    setErrors((prev) => ({ ...prev, shipping_partner: undefined, shipping_api_email: undefined }));
  };

  const persist = async (complete) => {
    const payload = {};
    if (complete) {
      Object.assign(payload, {
        ...form,
        gstin: form.gstin.toUpperCase(),
        pan: form.pan ? form.pan.toUpperCase() : '',
        bank_ifsc: form.bank_ifsc.toUpperCase(),
      });
      payload.complete = true;
    } else {
      for (const key of STEP_FIELDS[currentKey]) payload[key] = form[key];
      if (currentKey === 'business') {
        payload.gstin = form.gstin.toUpperCase();
        payload.pan = form.pan ? form.pan.toUpperCase() : '';
      }
      if (currentKey === 'bank') payload.bank_ifsc = form.bank_ifsc.toUpperCase();
    }

    const data = await api('/seller/profile', { method: 'PUT', body: payload });
    // The courier secret is stored encrypted on the server; don't keep it here.
    setForm((f) => ({ ...f, shipping_api_secret: '' }));
    setProfile(data.profile);
    updateProfileState(data.profile);
    if (data.profile?.gst_verification) setGst({ status: 'verified', message: '', result: data.profile.gst_verification });
    return data;
  };

  const next = async () => {
    const stepErrors = validateStep(currentKey, form, profile);
    if (Object.keys(stepErrors).length) {
      setErrors(stepErrors);
      toast.error('Please fix the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      const data = await persist(false);
      if (data.justCompleted) {
        setCompletionOpen(true);
      } else if (step < STEPS.length - 1) {
        setStep((s) => s + 1);
        setErrors({});
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (step === STEPS.length - 1) {
        if (profile?.status === 'complete' || data.profile?.status === 'complete') {
          setCompletionOpen(true);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.details?.labels) {
        toast.error(`Please complete: ${err.details.labels.join(', ')}.`);
      } else {
        if (err instanceof ApiError && err.details?.field) setErrors((prev) => ({ ...prev, [err.details.field]: err.message }));
        toast.error(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const finish = async () => {
    setSaving(true);
    try {
      const data = await persist(true);
      setProfile(data.profile);
      updateProfileState(data.profile);
      setCompletionOpen(true);
      await refresh().catch(() => { });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const back = () => {
    setErrors({});
    if (step === 0) navigate(-1);
    else setStep((s) => s - 1);
  };

  const claimKit = async () => {
    setKitClaiming(true);
    try {
      const data = await api('/seller/packing-kit', { method: 'POST' });
      setKitClaimed(true);
      setProfile((p) => ({ ...p, packing_kit_requested: true }));
      updateProfileState(data.profile);
      toast.success('Packing kit requested. It ships within 3–5 working days.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setKitClaiming(false);
    }
  };

  if (loading) {
    return (
      <div className="card">
        <Spinner label="Loading your profile…" />
      </div>
    );
  }

  const isLast = step === STEPS.length - 1;
  const selectedPartner = partners.find((p) => p.key === form.shipping_partner) || null;
  // Saved credentials belong to the courier that is saved, not one just picked.
  const savedCourier =
    Boolean(profile?.has_shipping_api_secret) && profile?.shipping_partner === form.shipping_partner;

  const panInfo = PAN_INFO[form.business_type] || PAN_DEFAULT;

  return (
    <div className="page-fade">
      <div className="page__head">
        <div>
          <h2>{isComplete ? 'Seller profile' : 'Complete your seller profile'}</h2>
          <p>
            {isComplete
              ? 'Keep your business, shipping and payout details up to date.'
              : 'Four short steps so we can verify your business and pay you on time.'}
          </p>
        </div>
        {isComplete ? <span className="badge badge--complete">Profile complete</span> : null}
      </div>

      <div className="wizard">
        <div className="card">
          <div className="card__body" style={{ paddingBottom: 14 }}>
            <Stepper steps={STEPS} current={step} />
            <div className="progress">
              <div className="progress__bar" style={{ width: `${progress}%` }} />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="wizard__body">
            <h3 className="wizard__step-title">{STEPS[step].label}</h3>
            <p className="wizard__step-sub">{STEP_SUBTITLES[currentKey]}</p>

            {prefilled.length && (currentKey === 'business' || currentKey === 'seller') ? (
              <div className="alert alert--info" style={{ marginBottom: 16 }}>
                <Icon name="checkCircle" size={17} />
                <p>
                  We found your mechitrakar.com customer account and filled in your name, phone and address from it.
                  Please check them before saving.
                </p>
              </div>
            ) : null}

            {currentKey === 'business' ? (
              <div className="form-grid">
                <Field
                  label="Business name"
                  htmlFor="business_name"
                  required
                  error={errors.business_name}
                  tooltip="The name printed on your GST certificate. Buyers see this as your store name."
                  className=""
                >
                  <input id="business_name" className="input" value={form.business_name} onChange={set('business_name')} placeholder="Sharma Tools & Hardware" />
                </Field>

                <Field label="Business type" htmlFor="business_type" required error={errors.business_type} tooltip="Your legal entity type. Choose Proprietorship if you sell as an individual.">
                  <select id="business_type" className="input" value={form.business_type} onChange={set('business_type')}>
                    <option value="">Select business type</option>
                    {BUSINESS_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </Field>

                <Field
                  label="PAN"
                  htmlFor="pan"
                  required
                  error={errors.pan}
                  tooltip="10 character company or proprietor PAN. Used for KYC and payout verification."
                  hint={panInfo.note}
                >
                  <input id="pan" className="input" value={form.pan} onChange={set('pan')} placeholder="ABCDE1234F" maxLength={10} style={{ textTransform: 'uppercase' }} />
                </Field>

                <Field
                  label="GSTIN"
                  htmlFor="gstin"
                  error={errors.gstin || (gst.status === 'error' ? gst.message : undefined)}
                  hint={
                    gst.status === 'verified'
                      ? undefined
                      : profile?.gst_verification_enabled
                        ? 'Optional. Add it only if you are GST registered, then press Verify. You will also upload your GST certificate.'
                        : 'Optional. Add it only if you are GST registered — you will then upload your GST certificate.'
                  }
                  tooltip="15 character GST identification number. Invoices carry this number, so it must match your GST registration."
                >
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input id="gstin" className="input" value={form.gstin} onChange={changeGstin} placeholder="27ABCDE1234F1Z5" maxLength={15} style={{ textTransform: 'uppercase', flex: 1 }} />
                    {profile?.gst_verification_enabled ? (
                      <button
                        type="button"
                        className="btn btn--outline"
                        onClick={verifyGstin}
                        disabled={gst.status === 'checking' || gst.status === 'verified' || form.gstin.trim().length !== 15}
                      >
                        {gst.status === 'checking' ? 'Verifying…' : gst.status === 'verified' ? 'Verified' : 'Verify'}
                      </button>
                    ) : null}
                  </div>
                </Field>

                {gst.result && form.gstin.trim().toUpperCase() === gst.result.gstin ? (
                  <div className={`gst-card ${gst.result.active ? '' : 'gst-card--bad'}`}>
                    <div className="gst-card__head">
                      <Icon name={gst.result.active ? 'checkCircle' : 'alert'} size={16} />
                      <strong>{gst.result.active ? 'GSTIN verified on the GST portal' : 'GSTIN is not active'}</strong>
                      {gst.result.status ? <span className={`gst-card__status ${gst.result.active ? '' : 'is-bad'}`}>{gst.result.status}</span> : null}
                    </div>
                    <dl className="gst-card__grid">
                      <div><dt>Legal name</dt><dd>{gst.result.legal_name || '—'}</dd></div>
                      <div><dt>Trade name</dt><dd>{gst.result.trade_name || '—'}</dd></div>
                      <div className="gst-card__wide"><dt>Registered address</dt><dd>{gst.result.address || '—'}</dd></div>
                    </dl>
                    {gst.result.active && (gst.result.trade_name || gst.result.legal_name || gst.result.address) ? (
                      <button type="button" className="btn btn--ghost btn--sm" onClick={useGstDetails}>
                        Use this name and address
                      </button>
                    ) : null}
                  </div>
                ) : null}

                <DocumentUpload
                  kind="pan"
                  label="PAN card"
                  required
                  uploaded={profile?.has_pan_document}
                  fileName={profile?.pan_document_name}
                  uploadedAt={profile?.pan_document_uploaded_at}
                  error={errors.pan_document}
                  onUploaded={(p) => {
                    setProfile(p);
                    updateProfileState(p);
                    setErrors((prev) => ({ ...prev, pan_document: undefined }));
                  }}
                />


                {form.gstin.trim() ? (
                  <DocumentUpload
                    kind="gst"
                    label="GST certificate"
                    required
                    uploaded={profile?.has_gst_document}
                    fileName={profile?.gst_document_name}
                    uploadedAt={profile?.gst_document_uploaded_at}
                    error={errors.gst_document}
                    onUploaded={(p) => {
                      setProfile(p);
                      updateProfileState(p);
                      setErrors((prev) => ({ ...prev, gst_document: undefined }));
                    }}
                  />
                ) : null}

                <Field label="Registered address" htmlFor="business_address" required error={errors.business_address} tooltip="The address on your GST registration. Used on tax invoices." className="field--full">
                  <textarea id="business_address" className="input" value={form.business_address} onChange={set('business_address')} placeholder="Shop 4, Bhosari Industrial Estate" />
                </Field>

                <Field label="City" htmlFor="business_city" required error={errors.business_city}>
                  <input id="business_city" className="input" value={form.business_city} onChange={set('business_city')} placeholder="Pune" />
                </Field>

                <Field label="State" htmlFor="business_state" required error={errors.business_state} tooltip="Your state decides the place of supply and CGST/SGST split on invoices.">
                  <select id="business_state" className="input" value={form.business_state} onChange={set('business_state')}>
                    <option value="">Select state</option>
                    {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>

                <Field label="PIN code" htmlFor="business_pincode" required error={errors.business_pincode}>
                  <input id="business_pincode" className="input" value={form.business_pincode} onChange={set('business_pincode')} placeholder="411026" maxLength={6} inputMode="numeric" />
                </Field>
              </div>
            ) : null}

            {currentKey === 'seller' ? (
              <div className="form-grid">
                <Field label="Seller name" htmlFor="seller_name" required error={errors.seller_name} tooltip="The person buyers and our support team should contact about this store.">
                  <input id="seller_name" className="input" value={form.seller_name} onChange={set('seller_name')} placeholder="Ravi Sharma" />
                </Field>
                <Field label="Designation" htmlFor="seller_designation" tooltip="Your role in the business, e.g. Owner or Store manager.">
                  <input id="seller_designation" className="input" value={form.seller_designation} onChange={set('seller_designation')} placeholder="Owner" />
                </Field>
                <Field label="Mobile number" htmlFor="seller_phone" required error={errors.seller_phone} tooltip="Order alerts and courier pickups use this number. Keep it reachable on working days.">
                  <input id="seller_phone" className="input" value={form.seller_phone} onChange={set('seller_phone')} placeholder="9822011234" inputMode="tel" maxLength={13} />
                </Field>
                <Field label="Alternate number" htmlFor="seller_alt_phone" error={errors.seller_alt_phone} tooltip="Optional backup number for our logistics partner.">
                  <input id="seller_alt_phone" className="input" value={form.seller_alt_phone} onChange={set('seller_alt_phone')} placeholder="020 2712 3344" inputMode="tel" maxLength={13} />
                </Field>
                <div className="field field--full">
                  <div className="alert alert--info">
                    <Icon name="info" size={17} />
                    <p>Your login email is <strong>{user?.email}</strong>. Profile and payout notifications go to this address.</p>
                  </div>
                </div>
              </div>
            ) : null}

            {currentKey === 'shipping' ? (
              <div className="stack">
                <Field
                  label="Which courier do you use most?"
                  htmlFor="shipping_partner"
                  required
                  error={errors.shipping_partner}
                  hint="You can still use a different courier for any order: just pick it when you mark that order as shipped."
                >
                  <div className="courier-grid" role="radiogroup" aria-label="Courier">
                    {partners.map((p) => (
                      <label key={p.key} className={`courier-tile ${form.shipping_partner === p.key ? 'is-active' : ''}`}>
                        <input type="radio" name="shipping_partner" value={p.key} checked={form.shipping_partner === p.key} onChange={choosePartner} />
                        <span className="courier-tile__logo" aria-hidden="true">
                          {p.key === 'other' ? <Icon name="plus" size={16} /> : p.label.replace(/[^A-Za-z ]/g, '').split(' ').map((w) => w[0]).join('').slice(0, 2)}
                        </span>
                        <span className="courier-tile__name">{p.key === 'other' ? 'Other' : p.label}</span>
                        {p.auto_tracking && p.live_tracking ? <span className="courier-tile__tag">Live tracking</span> : null}
                      </label>
                    ))}
                  </div>
                </Field>

                {form.shipping_partner === 'other' ? (
                  <Field label="Courier name" htmlFor="shipping_partner_name" required error={errors.shipping_partner_name}>
                    <input id="shipping_partner_name" className="input" value={form.shipping_partner_name} onChange={set('shipping_partner_name')} placeholder="e.g. Shree Maruti Courier" maxLength={80} />
                  </Field>
                ) : null}

                <div className="ship-how">
                  <p className="ship-how__title">How shipping works</p>
                  <ol>
                    <li>
                      <span>1</span>
                      <div>
                        <strong>Book the parcel</strong>
                        <small>
                          Book with {selectedPartner && selectedPartner.key !== 'other' ? selectedPartner.label : 'your courier'} the way you
                          already do, from your business address{form.business_city ? ` in ${form.business_city}` : ''}.
                        </small>
                      </div>
                    </li>
                    <li>
                      <span>2</span>
                      <div>
                        <strong>Add the tracking number</strong>
                        <small>In Orders, set the order to “Shipped” and type the AWB / tracking number from the courier receipt.</small>
                      </div>
                    </li>
                    <li>
                      <span>3</span>
                      <div>
                        <strong>{selectedPartner?.auto_tracking ? 'We keep the customer updated' : 'Update the status'}</strong>
                        <small>
                          {selectedPartner?.auto_tracking
                            ? 'Customers see live courier updates, and the order is marked delivered automatically.'
                            : `When the courier delivers it, set the order to “Delivered”. Customers see each update, with the tracking number and a link to ${
                                selectedPartner && selectedPartner.key !== 'other' ? selectedPartner.label : 'the courier'
                              }'s tracking page.`}
                        </small>
                      </div>
                    </li>
                  </ol>
                  <p className="ship-how__note">
                    <Icon name="checkCircle" size={14} /> No courier login or password needed.
                  </p>
                </div>

                {selectedPartner && selectedPartner.live_tracking && !selectedPartner.auto_tracking && selectedPartner.credentials?.length ? (
                  <details className="ship-advanced" open={Boolean(savedCourier)}>
                    <summary>Optional: connect your {selectedPartner.label} account for live tracking</summary>
                    <p className="tiny muted">
                      Only if you are comfortable with it. {selectedPartner.key === 'shiprocket'
                        ? 'In Shiprocket open Settings → API → Configure, create an “API user”, and enter that user here. Do not use your normal Shiprocket login.'
                        : 'Ask your Delhivery account manager for your “API token” and paste it here.'}{' '}
                      It is stored encrypted and only used to read tracking updates.
                    </p>
                    <div className="form-grid">
                  {selectedPartner.credentials.includes('email') ? (
                    <Field label="API user email" htmlFor="shipping_api_email" error={errors.shipping_api_email} tooltip="The email of the API user you created in Shiprocket.">
                      <input id="shipping_api_email" className="input" type="email" autoComplete="off" value={form.shipping_api_email} onChange={set('shipping_api_email')} placeholder="api@yourbusiness.in" />
                    </Field>
                  ) : null}
                  <Field
                    label={selectedPartner.key === 'shiprocket' ? 'API user password' : 'API token'}
                    htmlFor="shipping_api_secret"
                    error={errors.shipping_api_secret}
                    tooltip="Stored encrypted and only used to fetch tracking updates. It is never shown again, even to you."
                  >
                    <input
                      id="shipping_api_secret"
                      className="input"
                      type="password"
                      autoComplete="new-password"
                      value={form.shipping_api_secret}
                      onChange={set('shipping_api_secret')}
                      placeholder={savedCourier ? 'Saved — leave blank to keep it' : selectedPartner.key === 'shiprocket' ? 'API user password' : 'Paste your API token'}
                    />
                  </Field>
                  {savedCourier ? (
                    <div className="field field--full">
                      <div className="row-between">
                        {profile?.shipping_api_verified_at ? (
                          <p className="tiny" style={{ color: 'var(--ok)', display: 'flex', gap: 5, alignItems: 'center' }}>
                            <Icon name="checkCircle" size={14} /> Connected — live tracking is on.
                          </p>
                        ) : (
                          <p className="tiny" style={{ color: 'var(--warn)', display: 'flex', gap: 5, alignItems: 'center' }}>
                            <Icon name="alert" size={14} /> {profile?.shipping_api_error || 'Not checked yet.'}
                          </p>
                        )}
                        <button type="button" className="btn btn--outline btn--sm" onClick={testCourier} disabled={courierTesting}>
                          {courierTesting ? 'Checking…' : 'Test connection'}
                        </button>
                      </div>
                    </div>
                  ) : null}
                    </div>
                  </details>
                ) : null}
              </div>
            ) : null}

            {currentKey === 'bank' ? (
              <div className="form-grid">
                <Field label="Account holder name" htmlFor="bank_account_name" required error={errors.bank_account_name} tooltip="Must match your business name or your own name exactly, otherwise the bank rejects the payout." className="field--full">
                  <input id="bank_account_name" className="input" value={form.bank_account_name} onChange={set('bank_account_name')} placeholder="Sharma Tools & Hardware" />
                </Field>
                <Field label="Account number" htmlFor="bank_account_number" required error={errors.bank_account_number} tooltip="Current account preferred. Check it twice — payouts cannot be reversed.">
                  <input id="bank_account_number" className="input" value={form.bank_account_number} onChange={set('bank_account_number')} placeholder="50100234567891" inputMode="numeric" />
                </Field>
                <Field
                  label="IFSC code"
                  htmlFor="bank_ifsc"
                  required
                  error={errors.bank_ifsc || (ifsc.status === 'error' ? ifsc.message : undefined)}
                  tooltip="11 character branch code printed on your cheque book, e.g. HDFC0001234. Press Verify to fetch your bank name and branch address."
                >
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input id="bank_ifsc" className="input" value={form.bank_ifsc} onChange={changeIfsc} placeholder="HDFC0001234" maxLength={11} style={{ textTransform: 'uppercase', flex: 1 }} />
                    <button
                      type="button"
                      className="btn btn--outline"
                      onClick={verifyIfsc}
                      disabled={ifsc.status === 'checking' || ifsc.status === 'verified' || form.bank_ifsc.trim().length !== 11}
                    >
                      {ifsc.status === 'checking' ? 'Verifying…' : ifsc.status === 'verified' ? 'Verified' : 'Verify'}
                    </button>
                  </div>
                  {ifsc.status === 'verified' ? (
                    <p className="tiny" style={{ color: 'var(--ok)', marginTop: 6, display: 'flex', gap: 5, alignItems: 'center' }}>
                      <Icon name="checkCircle" size={14} /> IFSC verified{ifsc.message ? ` — ${ifsc.message}` : ''}
                    </p>
                  ) : null}
                </Field>
                <Field label="Bank name" htmlFor="bank_name" tooltip="Filled in automatically when you verify the IFSC code. Helps our finance team trace a payout if you raise a query.">
                  <input id="bank_name" className="input" value={form.bank_name} onChange={set('bank_name')} placeholder="HDFC Bank" />
                </Field>
                <Field label="Bank address" htmlFor="bank_address" tooltip="Branch address as per the IFSC directory. It fills in when you verify the IFSC code." className="">
                  <textarea id="bank_address" className="input" value={form.bank_address} readOnly rows={1} placeholder="Verify the IFSC code to fetch your branch address" style={{ background: 'var(--surface-2)', minHeight: '0px' }} />
                </Field>

                <Field label="UPI ID (optional)" htmlFor="bank_upi" tooltip="Optional. If provided, small instant payouts may be sent here.">
                  <input id="bank_upi" className="input" value={form.bank_upi} onChange={set('bank_upi')} placeholder="store@okhdfcbank" />
                </Field>
                <div className="field field--full">
                  <div className="alert alert--info">
                    <Icon name="shield" size={17} />
                    <p>Only the platform fee is deducted from your sale. We never charge shipping on seller-fulfilled orders or any hidden handling fee.</p>
                  </div>
                </div>
              </div>
            ) : null}

          </div>

          <div className="wizard__foot">
            <button type="button" className="btn btn--ghost" onClick={back} disabled={saving}>
              {step === 0 ? 'Back to dashboard' : 'Back'}
            </button>
            <div className="row-between" style={{ gap: 10 }}>
              {!isLast ? (
                <button type="button" className="btn btn--primary" onClick={next} disabled={saving}>
                  {saving ? 'Saving…' : 'Save & continue'}
                  <Icon name="arrowRight" size={16} />
                </button>
              ) : (
                <button type="button" className="btn btn--primary" onClick={isComplete ? next : finish} disabled={saving}>
                  {saving ? 'Saving…' : isComplete ? 'Save changes' : 'Complete registration'}
                  <Icon name="check" size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={completionOpen}
        onClose={() => {
          setCompletionOpen(false);
          navigate('/dashboard');
        }}
        title={isComplete ? 'Your store is ready' : 'Registration complete'}
        subtitle="Your seller profile is verified. You can start listing products right away."
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setCompletionOpen(false);
                navigate('/dashboard');
              }}
            >
              Go to dashboard
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setCompletionOpen(false);
                navigate('/products/new');
              }}
            >
              Add your first product
              <Icon name="arrowRight" size={16} />
            </button>
          </>
        }
      >
        <div className="kit">
          <div className="kit__banner">
            <span className="kit__icon"><Icon name="package" size={24} /></span>
            <div>
              <strong>Free seller packing kit</strong>
              <p>A welcome gift on us — dispatched within 3–5 working days.</p>
            </div>
          </div>
          <ul className="kit__list">
            <li><Icon name="check" size={15} /> 2 rolls of branded MeChitrakar packing tape</li>
            <li><Icon name="check" size={15} /> Bubble wrap and 25 poly mailers</li>
            <li><Icon name="check" size={15} /> Thank-you cards to delight your first buyers</li>
          </ul>
          {kitClaimed ? (
            <div className="kit__done">
              <Icon name="checkCircle" size={17} /> Packing kit requested — we will ship it to your business address.
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}

const STEP_SUBTITLES = {
  business: 'Tell us who you are as a business. These details appear on your tax invoices.',
  seller: 'How our team and your buyers can reach you.',
  shipping: 'Pick your usual courier. You ship each order yourself and add its tracking number.',
  bank: 'Where should we send your earnings?',
};