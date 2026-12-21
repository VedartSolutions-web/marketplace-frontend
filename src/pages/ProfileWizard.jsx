import { Fragment, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { api, ApiError } from '../api.js';
import { Field, Icon, Modal, Spinner, Stepper, useToast } from '../components/UI.jsx';
import DocumentUpload from '../components/DocumentUpload.jsx';
import { rateLabel, rateOptions } from '../lib/gst.js';

const STEPS = [
  { key: 'business', label: 'Business info' },
  { key: 'seller', label: 'Contact person info' },
  { key: 'shipping', label: 'Shipping & pickup' },
  { key: 'bank', label: 'Bank details' },
  { key: 'gst', label: 'Default GST' },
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
    'shipping_mode', 'pickup_contact_name', 'pickup_address', 'pickup_city', 'pickup_state', 'pickup_pincode', 'pickup_phone',
    'shipping_partner', 'shipping_partner_name', 'shipping_api_email', 'shipping_api_secret',
  ],
  bank: ['bank_account_name', 'bank_account_number', 'bank_ifsc', 'bank_name', 'bank_address', 'bank_upi'],
  gst: [],
};

const REQUIRED = {
  business: ['business_name', 'business_type', 'pan', 'business_address', 'business_city', 'business_state', 'business_pincode'],
  seller: ['seller_name', 'seller_phone'],
  shipping: ['pickup_address', 'pickup_city', 'pickup_state', 'pickup_pincode', 'pickup_phone', 'shipping_partner'],
  bank: ['bank_account_name', 'bank_account_number', 'bank_ifsc'],
  gst: [],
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
  f.gst_defaults = {};
  f.hsn_defaults = {};
  f.product_type_ids = [];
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
    if (form.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.pan.toUpperCase())) {
      errors.pan = 'PAN must be 10 characters, e.g. ABCDE1234F.';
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
  if (stepKey === 'seller' || stepKey === 'shipping') {
    const phoneKey = stepKey === 'seller' ? 'seller_phone' : 'pickup_phone';
    if (form[phoneKey] && !/^(\+?91)?[6-9][0-9]{9}$/.test(form[phoneKey].replace(/[\s-]/g, ''))) {
      errors[phoneKey] = 'Enter a valid 10 digit Indian mobile number.';
    }
    if (stepKey === 'shipping' && form.pickup_pincode && !/^[1-9][0-9]{5}$/.test(form.pickup_pincode)) {
      errors.pickup_pincode = 'Enter a valid 6 digit PIN code.';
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
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [completionOpen, setCompletionOpen] = useState(false);
  const [kitClaiming, setKitClaiming] = useState(false);
  const [kitClaimed, setKitClaimed] = useState(false);
  const [sameAsBusiness, setSameAsBusiness] = useState(false);
  // IFSC check: 'idle' | 'checking' | 'verified' | 'error'. `verified` is the code that was checked.
  const [ifsc, setIfsc] = useState({ status: 'idle', message: '', verified: '' });
  const [hsnList, setHsnList] = useState([]);
  const [hsnModal, setHsnModal] = useState({ open: false, categoryId: null });
  const [hsnForm, setHsnForm] = useState({ code: '', gst_rate: '18', description: '' });
  const [hsnErrors, setHsnErrors] = useState({});
  const [hsnSaving, setHsnSaving] = useState(false);
  const [partners, setPartners] = useState([]);
  const [productTypes, setProductTypes] = useState([]);
  const [courierTesting, setCourierTesting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api('/seller/profile'),
      api('/categories'),
      api('/hsn'),
      api('/seller/shipping-partners'),
      api('/product-types').catch(() => ({ product_types: [] })),
    ])
      .then(([profileData, categoryData, hsnData, partnerData, typeData]) => {
        if (cancelled) return;
        setPartners(partnerData.partners || []);
        setProductTypes(typeData.product_types || []);
        const p = profileData.profile;
        setProfile(p);
        setCategories(categoryData.categories);
        setKitClaimed(Boolean(p.packing_kit_requested));
        const next = emptyForm();
        for (const key of ALL_FIELDS) {
          if (p[key] !== null && p[key] !== undefined) next[key] = String(p[key]);
        }
        next.shipping_mode = p.shipping_mode || 'seller';
        const defaults = {};
        for (const c of categoryData.categories) {
          const stored = p.gst_defaults?.[String(c.id)];
          defaults[String(c.id)] = stored !== undefined && stored !== null ? Number(stored) : Number(c.gst_rate);
        }
        next.gst_defaults = defaults;
        // Keep a seller's saved HSN selectable even if it was later removed from the list.
        const list = [...hsnData.hsn];
        const hsnDefaults = {};
        for (const c of categoryData.categories) {
          const saved = p.hsn_defaults?.[String(c.id)];
          if (!saved) continue;
          if (!list.some((h) => h.id === saved.id)) {
            list.push({ id: saved.id, code: saved.code, description: saved.description, gst_rate: Number(saved.rate), custom: true });
          }
          hsnDefaults[String(c.id)] = saved.id;
        }
        next.hsn_defaults = hsnDefaults;
        next.product_type_ids = Array.isArray(p.product_type_ids) ? p.product_type_ids.map(Number) : [];
        setHsnList(list);
        setForm(next);
        if (p.bank_ifsc && p.bank_address) {
          setIfsc({ status: 'verified', message: p.bank_name || '', verified: String(p.bank_ifsc).toUpperCase() });
        }
        setSameAsBusiness(
          Boolean(p.pickup_address) && p.pickup_address === p.business_address && p.pickup_city === p.business_city,
        );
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

  // Picking an HSN also sets the category's default GST rate from that HSN.
  const chooseHsn = (categoryId, value) => {
    if (value === '__other') {
      setHsnForm({ code: '', gst_rate: '18', description: '' });
      setHsnErrors({});
      setHsnModal({ open: true, categoryId });
      return;
    }
    setForm((f) => {
      const hsnDefaults = { ...f.hsn_defaults };
      if (!value) {
        delete hsnDefaults[String(categoryId)];
        return { ...f, hsn_defaults: hsnDefaults };
      }
      const hsn = hsnList.find((h) => String(h.id) === String(value));
      hsnDefaults[String(categoryId)] = hsn.id;
      return {
        ...f,
        hsn_defaults: hsnDefaults,
        gst_defaults: { ...f.gst_defaults, [String(categoryId)]: hsn.gst_rate },
      };
    });
  };

  // "Other": the seller adds an HSN that is not in the list, then it is selected.
  const saveCustomHsn = async () => {
    const errs = {};
    if (!/^\d{4}(\d{2}|\d{4})?$/.test(hsnForm.code)) errs.code = 'HSN code must be 4, 6 or 8 digits, e.g. 6109.';
    if (hsnForm.description.trim().length < 3) errs.description = 'Add a short description of the goods.';
    if (Object.keys(errs).length) {
      setHsnErrors(errs);
      return;
    }
    setHsnSaving(true);
    try {
      const data = await api('/hsn', {
        method: 'POST',
        body: { code: hsnForm.code, gst_rate: Number(hsnForm.gst_rate), description: hsnForm.description },
      });
      setHsnList((list) => [...list, data.hsn]);
      setForm((f) => ({
        ...f,
        hsn_defaults: { ...f.hsn_defaults, [String(hsnModal.categoryId)]: data.hsn.id },
        gst_defaults: { ...f.gst_defaults, [String(hsnModal.categoryId)]: data.hsn.gst_rate },
      }));
      setHsnModal({ open: false, categoryId: null });
      toast.success(`HSN ${data.hsn.code} added and selected.`);
    } catch (err) {
      setHsnErrors({ code: err.message });
    } finally {
      setHsnSaving(false);
    }
  };

  // Product types the seller sells: picked per category, shown first when adding products.
  const toggleType = (typeId) =>
    setForm((f) => ({
      ...f,
      product_type_ids: f.product_type_ids.includes(typeId)
        ? f.product_type_ids.filter((x) => x !== typeId)
        : [...f.product_type_ids, typeId],
    }));
  const setCategoryTypes = (categoryId, on) =>
    setForm((f) => {
      const ids = productTypes.filter((t) => t.category_id === categoryId).map((t) => t.id);
      const rest = f.product_type_ids.filter((x) => !ids.includes(x));
      return { ...f, product_type_ids: on ? [...rest, ...ids] : rest };
    });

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

  const applyBusinessToPickup = () => {

    setForm((f) => ({
      ...f,
      pickup_contact_name: f.seller_name,
      pickup_address: f.business_address,
      pickup_city: f.business_city,
      pickup_state: f.business_state,
      pickup_pincode: f.business_pincode,
      pickup_phone: f.seller_phone,
    }));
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
      if (currentKey === 'gst') {
        payload.gst_defaults = form.gst_defaults;
        payload.hsn_defaults = form.hsn_defaults;
        payload.product_type_ids = form.product_type_ids;
      }
    }

    const data = await api('/seller/profile', { method: 'PUT', body: payload });
    // The courier secret is stored encrypted on the server; don't keep it here.
    setForm((f) => ({ ...f, shipping_api_secret: '' }));
    setProfile(data.profile);
    updateProfileState(data.profile);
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
      if (currentKey === 'gst' || step === STEPS.length - 1) {
        if (profile?.status === 'complete' || data.profile?.status === 'complete') {
          setCompletionOpen(true);
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.details?.labels) {
        toast.error(`Please complete: ${err.details.labels.join(', ')}.`);
      } else {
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
              ? 'Keep your business, pickup and payout details up to date.'
              : 'Five short steps so we can verify your business and pay you on time.'}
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
                  error={errors.gstin}
                  hint="Optional. Add it only if you are GST registered — you will then upload your GST certificate."
                  tooltip="15 character GST identification number. Invoices carry this number, so it must match your GST registration."
                >
                  <input id="gstin" className="input" value={form.gstin} onChange={set('gstin')} placeholder="27ABCDE1234F1Z5" maxLength={15} style={{ textTransform: 'uppercase' }} />
                </Field>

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
                <Field label="Mobile number" htmlFor="seller_phone" required error={errors.seller_phone} tooltip="Order alerts and pickup coordination use this number. Keep it reachable on working days.">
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
                <div className="field">
                  <div className="field__label-row">
                    <label>Who ships your orders?</label>
                    <span className="tip">
                      <button type="button" className="tip__btn" aria-label="About fulfilment options">
                        <Icon name="info" size={15} />
                      </button>
                      <span className="tip__bubble">
                        Seller shipping means you pack and dispatch. MeChitrakar shipping means we collect from your
                        pickup address, pack and deliver — a shipping charge is added to the customer&apos;s order.
                      </span>
                    </span>
                  </div>
                  <div className="radio-grid">
                    <label className={`radio-card ${form.shipping_mode === 'seller' ? 'radio-card--active' : ''}`}>
                      <input type="radio" name="shipping_mode" value="seller" checked={form.shipping_mode === 'seller'} onChange={set('shipping_mode')} />
                      <span>
                        <strong>
                          Seller shipping <span className="radio-card__badge">Default</span>
                        </strong>
                        <span className="radio-card__hint">You dispatch. No shipping charge to the buyer from us.</span>
                      </span>
                    </label>
                    <label className={`radio-card ${form.shipping_mode === 'mechitrakar' ? 'radio-card--active' : ''}`}>
                      <input type="radio" name="shipping_mode" value="mechitrakar" checked={form.shipping_mode === 'mechitrakar'} onChange={set('shipping_mode')} disabled />
                      <span>
                        <strong>MeChitrakar shipping</strong>
                        {/* <span className="radio-card__hint">We pick up and ship. Shipping charges apply on orders.</span> */}
                        <span className="radio-card__hint">Comming Soon</span>
                      </span>
                    </label>
                  </div>
                </div>

                <p className="section-title">Shipping partner</p>
                <div className="form-grid">
                  <Field
                    label="Courier / shipping partner"
                    htmlFor="shipping_partner"
                    required
                    error={errors.shipping_partner}
                    tooltip="The courier or shipping platform you book your shipments with. Customers track their orders through it on the MeChitrakar Track Order page."
                  >
                    <select id="shipping_partner" className="input" value={form.shipping_partner} onChange={choosePartner}>
                      <option value="">Select shipping partner</option>
                      {partners.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.label}{p.live_tracking ? ' — live tracking' : ''}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {form.shipping_partner === 'other' ? (
                    <Field label="Courier name" htmlFor="shipping_partner_name" required error={errors.shipping_partner_name}>
                      <input id="shipping_partner_name" className="input" value={form.shipping_partner_name} onChange={set('shipping_partner_name')} placeholder="e.g. Shree Maruti Courier" maxLength={80} />
                    </Field>
                  ) : null}

                  {selectedPartner && !selectedPartner.live_tracking ? (
                    <div className="field field--full">
                      <div className="alert alert--info">
                        <Icon name="info" size={17} />
                        <p>
                          When you mark an order as shipped, enter its AWB / tracking number. Customers will see it on the
                          Track Order page with a link to {selectedPartner.key === 'other' ? 'your courier' : selectedPartner.label}&apos;s
                          tracking site.
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {selectedPartner?.live_tracking ? (
                    <>
                      <div className="field field--full">
                        <div className="alert alert--info">
                          <Icon name="truck" size={17} />
                          <p>
                            Optional, but recommended: connect your {selectedPartner.label} account so customers see live
                            tracking updates for every shipment.{' '}
                            {selectedPartner.key === 'shiprocket'
                              ? 'In Shiprocket go to Settings → API → Configure → Create an API User, and enter that user here (not your normal Shiprocket login).'
                              : 'Use the API token from your Delhivery account (ask your Delhivery account manager if you cannot find it).'}
                          </p>
                        </div>
                      </div>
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
                    </>
                  ) : null}
                </div>

                <div className="row-between">
                  <p className="section-title">Pickup address</p>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={sameAsBusiness}
                      onChange={(e) => {
                        setSameAsBusiness(e.target.checked);
                        if (e.target.checked) applyBusinessToPickup();
                      }}
                    />
                    <span>Same as registered business address</span>
                  </label>
                </div>

                <div className="form-grid">
                  <Field label="Pickup contact name" htmlFor="pickup_contact_name" tooltip="The person at the pickup location our courier should ask for.">
                    <input id="pickup_contact_name" className="input" value={form.pickup_contact_name} onChange={set('pickup_contact_name')} placeholder="Ravi Sharma" />
                  </Field>
                  <Field label="Pickup phone" htmlFor="pickup_phone" required error={errors.pickup_phone} tooltip="Couriers call this number when they arrive for pickup.">
                    <input id="pickup_phone" className="input" value={form.pickup_phone} onChange={set('pickup_phone')} placeholder="9822011234" inputMode="tel" maxLength={13} />
                  </Field>
                  <Field label="Pickup address" htmlFor="pickup_address" required error={errors.pickup_address} tooltip="Where stock physically lives. Couriers collect from here, so include a landmark." className="field--full">
                    <textarea id="pickup_address" className="input" value={form.pickup_address} onChange={set('pickup_address')} placeholder="Shop 4, Bhosari Industrial Estate" />
                  </Field>
                  <Field label="City" htmlFor="pickup_city" required error={errors.pickup_city}>
                    <input id="pickup_city" className="input" value={form.pickup_city} onChange={set('pickup_city')} placeholder="Pune" />
                  </Field>
                  <Field label="State" htmlFor="pickup_state" required error={errors.pickup_state}>
                    <select id="pickup_state" className="input" value={form.pickup_state} onChange={set('pickup_state')}>
                      <option value="">Select state</option>
                      {STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </Field>
                  <Field label="PIN code" htmlFor="pickup_pincode" required error={errors.pickup_pincode}>
                    <input id="pickup_pincode" className="input" value={form.pickup_pincode} onChange={set('pickup_pincode')} placeholder="411026" maxLength={6} inputMode="numeric" />
                  </Field>
                </div>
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

            {currentKey === 'gst' ? (
              <div className="stack">
                <div className="alert alert--info">
                  <Icon name="percent" size={17} />
                  <p>
                    Tick the product types you sell in each category. Every type has its own HSN code and GST rate, so
                    when you add a product and pick its type, both are filled in for you. For products that fit no
                    type, choose a default HSN code and rate per category below (pick &quot;Other&quot; to add an HSN
                    that is not listed).
                  </p>
                </div>
                <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Category GST rate</th>
                        <th style={{ minWidth: 260 }}>Default HSN code</th>
                        <th style={{ width: 150 }}>Your default rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((c) => {
                        const hsnId = form.hsn_defaults[String(c.id)];
                        const hsn = hsnList.find((h) => h.id === hsnId);
                        const types = productTypes.filter((t) => t.category_id === c.id);
                        const chosen = types.filter((t) => form.product_type_ids.includes(t.id)).length;
                        return (
                          <Fragment key={c.id}>
                          {types.length ? (
                            <tr className="type-row">
                              <td colSpan={4}>
                                <div className="type-row__head">
                                  <strong>{c.name}</strong>
                                  <span className="muted small">
                                    {chosen ? `${chosen} of ${types.length} selected` : 'What do you sell here?'}
                                  </span>
                                  <button
                                    type="button"
                                    className="link-btn"
                                    onClick={() => setCategoryTypes(c.id, chosen < types.length)}
                                  >
                                    {chosen < types.length ? 'Select all' : 'Clear'}
                                  </button>
                                </div>
                                <div className="type-chips" role="group" aria-label={`Product types in ${c.name}`}>
                                  {types.map((t) => {
                                    const on = form.product_type_ids.includes(t.id);
                                    return (
                                      <button
                                        key={t.id}
                                        type="button"
                                        className={`type-chip ${on ? 'type-chip--on' : ''}`}
                                        aria-pressed={on}
                                        onClick={() => toggleType(t.id)}
                                        title={t.note || undefined}
                                      >
                                        <span className="type-chip__check">{on ? <Icon name="check" size={12} /> : null}</span>
                                        <span>
                                          <span className="type-chip__name">{t.name}</span>
                                          <span className="type-chip__meta">
                                            HSN {t.hsn_code} · {rateLabel(t)}
                                          </span>
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          ) : null}
                          <tr>
                            <td>
                              {types.length ? <span className="muted small">Other {c.name} products</span> : <strong>{c.name}</strong>}
                            </td>
                            <td className="muted">{c.gst_rate}%</td>
                            <td>
                              <select
                                className="input"
                                value={hsnId ?? ''}
                                onChange={(e) => chooseHsn(c.id, e.target.value)}
                                aria-label={`HSN code for ${c.name}`}
                              >
                                <option value="">Select HSN code…</option>
                                {hsnList.map((h) => (
                                  <option key={h.id} value={h.id}>
                                    {h.code} — {h.description.length > 60 ? `${h.description.slice(0, 60)}…` : h.description} ({h.gst_rate}%)
                                    {h.custom ? ' · yours' : ''}
                                  </option>
                                ))}
                                <option value="__other">Other — add HSN manually…</option>
                              </select>
                              {hsn ? <div className="tiny muted" style={{ marginTop: 4 }}>{hsn.description}</div> : null}
                            </td>
                            <td>
                              {hsn ? (
                                <>
                                  <strong>{hsn.gst_rate}%</strong>
                                  <div className="tiny muted">from HSN {hsn.code}</div>
                                </>
                              ) : (
                                <select
                                  className="input"
                                  value={form.gst_defaults[String(c.id)] ?? c.gst_rate}
                                  onChange={(e) =>
                                    setForm((f) => ({
                                      ...f,
                                      gst_defaults: { ...f.gst_defaults, [String(c.id)]: Number(e.target.value) },
                                    }))
                                  }
                                  aria-label={`Default GST for ${c.name}`}
                                >
                                  {rateOptions(form.gst_defaults[String(c.id)] ?? c.gst_rate).map((o) => (
                                    <option key={o.value} value={o.value}>{o.label}</option>
                                  ))}
                                </select>
                              )}
                            </td>
                          </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="form-note">
                  Rates follow GST 2.0 (from 22 Sep 2025). If your CA advises a different HSN for a product, choose
                  &quot;Other&quot; as its type when adding it and set the rate there.
                </p>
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
        open={hsnModal.open}
        onClose={() => setHsnModal({ open: false, categoryId: null })}
        title="Add an HSN code"
        subtitle="Use this when your HSN is not in the list. Only you will see it."
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setHsnModal({ open: false, categoryId: null })}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={saveCustomHsn} disabled={hsnSaving}>
              {hsnSaving ? 'Saving…' : 'Save and select'}
            </button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="HSN code" htmlFor="new_hsn_code" required error={hsnErrors.code} hint="4, 6 or 8 digits, e.g. 6109">
            <input id="new_hsn_code" className="input" value={hsnForm.code} inputMode="numeric" maxLength={8} placeholder="6109" onChange={(e) => setHsnForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, '') }))} />
          </Field>
          <Field label="GST rate" htmlFor="new_hsn_rate" required tooltip="The GST rate that applies to this HSN code.">
            <select id="new_hsn_rate" className="input" value={hsnForm.gst_rate} onChange={(e) => setHsnForm((f) => ({ ...f, gst_rate: e.target.value }))}>
              {rateOptions(hsnForm.gst_rate).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="HSN description" htmlFor="new_hsn_description" required error={hsnErrors.description} className="field--full">
            <textarea id="new_hsn_description" className="input" rows={2} maxLength={200} value={hsnForm.description} placeholder="e.g. T-shirts, knitted or crocheted" onChange={(e) => setHsnForm((f) => ({ ...f, description: e.target.value }))} />
          </Field>
        </div>
      </Modal>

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
              <Icon name="checkCircle" size={17} /> Packing kit requested — we will ship it to your pickup address.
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
  shipping: 'Choose how orders leave your store and where couriers should collect them.',
  bank: 'Where should we send your earnings?',
  gst: 'Set sensible defaults so product pricing stays compliant.',
};