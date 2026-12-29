import { useState } from 'react';
import { Link } from 'react-router-dom';
import PublicLayout from '../components/PublicLayout.jsx';
import { Icon } from '../components/UI.jsx';
import { useAuth } from '../auth.jsx';
import { SITE, rupees, useMarketplaceInfo, whatsappLink } from '../lib/site.js';

const BENEFITS = [
  {
    icon: 'store',
    title: 'Your own store page',
    text: 'Every approved seller gets a store page on mechitrakar.com with your logo, banner and story. Every product you add appears there by itself.',
  },
  {
    icon: 'truck',
    title: 'Ship with your courier',
    text: 'Use Shiprocket, Delhivery, India Post or your own courier. Customers track every parcel on our tracking page.',
  },
  {
    icon: 'wallet',
    title: 'Payouts to your bank',
    text: 'Clear statements for every order. Your payout is released to your bank or UPI after the return period ends.',
  },
  {
    icon: 'package',
    title: 'Free packing kit',
    text: 'New sellers get a free kit of branded packing material, so your very first parcel looks professional.',
  },
  {
    icon: 'globe',
    title: 'In your language',
    text: 'Use the seller dashboard in English, Marathi, Hindi, Gujarati, Kannada, Tamil, Telugu, Bengali and more.',
  },
  {
    icon: 'shield',
    title: 'No joining fee',
    text: 'Creating your account and listing products is free. You pay a small platform fee only when you sell.',
  },
];

const STEPS = [
  { title: 'Create your account', text: 'Sign up with your email and confirm it with a one-time code.' },
  {
    title: 'Complete your profile',
    text: 'Add your business details, PAN, pickup address, courier and bank account. GSTIN is optional.',
  },
  {
    title: 'Add your products',
    text: 'Upload photos, a short video, price and stock. Our team reviews each product before it goes live.',
  },
  {
    title: 'Ship and get paid',
    text: 'Pack orders with your free kit, add the tracking number and receive your payout after the return period.',
  },
];

function Faq({ info }) {
  const [open, setOpen] = useState(0);
  const items = [
    {
      q: 'What does it cost to sell on MeChitrakar?',
      a: `Joining and listing are free. When an order is delivered, a platform fee of ${info.platform_fee_percent}% of the product value is deducted from your payout. There are no other hidden charges.`,
    },
    {
      q: 'Do I need a GST number?',
      a: 'GSTIN is optional in your seller profile. If you add it, the GST on your sales is included in your payout so you can file it. Please check with your tax adviser whether your business needs GST registration.',
    },
    {
      q: 'When do I get paid?',
      a: `Your payout for an order is released ${info.return_period_days} days after delivery (the customer’s return period) plus ${info.payout_extra_working_days} working days, to the bank account or UPI ID in your profile.`,
    },
    {
      q: 'Who ships the orders?',
      a: 'You do, from your pickup address, using the courier you choose in your profile. Add the tracking number to the order and the customer is updated automatically.',
    },
    {
      q: 'How long does approval take?',
      a: 'Once your profile is complete you can add products straight away. Our team reviews each product before it goes live on mechitrakar.com, and emails you if anything needs changing.',
    },
    {
      q: 'Can I see my sales and orders?',
      a: 'Yes. Your dashboard shows orders, packing slips and invoices, payouts and your products, on mobile and desktop.',
    },
  ];
  return (
    <div className="landing-faq">
      {items.map((it, i) => (
        <div key={it.q} className={`landing-faq__item ${open === i ? 'is-open' : ''}`}>
          <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            <span>{it.q}</span>
            <Icon name="chevronDown" size={18} />
          </button>
          {open === i ? <p>{it.a}</p> : null}
        </div>
      ))}
    </div>
  );
}

export default function Landing() {
  const info = useMarketplaceInfo();
  const { user } = useAuth();
  const startTo = user ? (user.role === 'admin' ? '/admin/sellers' : '/dashboard') : '/register';
  const startLabel = user ? 'Open your dashboard' : 'Start selling, it’s free';

  // Worked example on a ₹1,000 sale.
  const sale = 1000;
  const fee = (sale * info.platform_fee_percent) / 100;
  const payout = sale - fee;

  return (
    <PublicLayout>
      <section className="hero2">
        <div className="hero2__inner">
          <div className="hero2__text">
            <span className="hero2__pill">
              <span className="hero2__pulse" /> Now inviting sellers across India
            </span>
            <h1>
              Your brand. Your store.
              <span className="hero2__accent">Customers across India.</span>
            </h1>
            <p>
              Sell on <strong>mechitrakar.com</strong> with your own store page. Ship with your courier and get paid
              straight to your bank. Made for makers, artisans and regional brands.
            </p>
            <div className="hero2__cta">
              <Link className="btn btn--primary btn--lg" to={startTo}>
                {startLabel} <Icon name="chevronRight" size={18} />
              </Link>
              <a
                className="btn hero2__wa btn--lg"
                href={whatsappLink('Hi MeChitrakar, I want to sell on the marketplace.')}
                target="_blank"
                rel="noreferrer"
              >
                <Icon name="phone" size={17} /> Talk to us on WhatsApp
              </a>
            </div>
            <div className="hero2__facts">
              <div>
                <b>₹0</b>
                <span>to join and list</span>
              </div>
              <div>
                <b>{info.platform_fee_percent}%</b>
                <span>fee only when you sell</span>
              </div>
              <div>
                <b>Free</b>
                <span>packing kit to start</span>
              </div>
            </div>
          </div>

          <div className="hero2__visual" aria-hidden="true">
            <div className="hero2__glow" />
            <div className="hero2__browser">
              <div className="hero2__bar">
                <span />
                <span />
                <span />
                <em>mechitrakar.com/collections/your-brand</em>
              </div>
              <div className="hero2__banner">
                <div className="hero2__logo">YB</div>
                <div>
                  <strong>Your Brand</strong>
                  <small>Handmade in Maharashtra</small>
                </div>
              </div>
              <div className="hero2__products">
                {['p1', 'p2', 'p3'].map((k, i) => (
                  <div key={k} className="hero2__product">
                    <div className={`hero2__thumb hero2__thumb--${i + 1}`} />
                    <i />
                    <i className="short" />
                  </div>
                ))}
              </div>
            </div>
            <div className="hero2__toast hero2__toast--order">
              <span className="hero2__toast-icon hero2__toast-icon--orange">
                <Icon name="package" size={17} />
              </span>
              <div>
                <strong>New order</strong>
                <small>Ready to pack and ship</small>
              </div>
            </div>
            <div className="hero2__toast hero2__toast--paid">
              <span className="hero2__toast-icon hero2__toast-icon--teal">
                <Icon name="wallet" size={17} />
              </span>
              <div>
                <strong>Payout {rupees(payout)}</strong>
                <small>Sent to your bank account</small>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="why">
        <div className="landing-head">
          <span className="landing-eyebrow">Why sell with us</span>
          <h2>Everything you need to sell online</h2>
          <p>Built for small businesses: simple to set up, clear about money, and in your language.</p>
        </div>
        <div className="landing-grid">
          {BENEFITS.map((b) => (
            <article key={b.title} className="landing-card">
              <span className="landing-card__icon">
                <Icon name={b.icon} size={20} />
              </span>
              <h3>{b.title}</h3>
              <p>{b.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section landing-section--tint" id="how-it-works">
        <div className="landing-head">
          <span className="landing-eyebrow">How it works</span>
          <h2>Start selling in four steps</h2>
        </div>
        <ol className="landing-steps">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="landing-steps__num">{i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
        <div className="landing-center">
          <Link className="btn btn--primary btn--lg" to={startTo}>
            {startLabel}
          </Link>
        </div>
      </section>

      <section className="landing-section" id="fees">
        <div className="landing-head">
          <span className="landing-eyebrow">Fees</span>
          <h2>Simple, clear pricing</h2>
          <p>One platform fee on what you sell. No listing fee, no monthly charge.</p>
        </div>
        <div className="landing-fees">
          <div className="landing-fees__plan">
            <div className="landing-fees__big">{info.platform_fee_percent}%</div>
            <p>platform fee on the product value of each delivered order</p>
            <ul>
              <li>
                <Icon name="check" size={16} /> Free account and free listings
              </li>
              <li>
                <Icon name="check" size={16} /> Your own store page on mechitrakar.com
              </li>
              <li>
                <Icon name="check" size={16} /> Free starter packing kit
              </li>
              <li>
                <Icon name="check" size={16} /> Payout {info.return_period_days} days + {info.payout_extra_working_days} working days after
                delivery
              </li>
            </ul>
          </div>
          <div className="landing-fees__example">
            <h3>Example: a {rupees(sale)} sale</h3>
            <dl>
              <div>
                <dt>Product value</dt>
                <dd>{rupees(sale)}</dd>
              </div>
              <div>
                <dt>Platform fee ({info.platform_fee_percent}%)</dt>
                <dd>− {rupees(fee)}</dd>
              </div>
              <div className="is-total">
                <dt>Your payout</dt>
                <dd>{rupees(payout)}</dd>
              </div>
            </dl>
            <p className="small muted">
              If you add your GSTIN, the GST on the sale is added to your payout too.{' '}
              <Link to="/policies/fees-and-payouts">Full fees &amp; payouts policy</Link>
            </p>
          </div>
        </div>
      </section>

      <section className="landing-section landing-section--tint" id="faq">
        <div className="landing-head">
          <span className="landing-eyebrow">FAQ</span>
          <h2>Questions sellers ask</h2>
        </div>
        <Faq info={info} />
      </section>

      <section className="landing-cta">
        <div>
          <h2>Ready to grow your business?</h2>
          <p>Create your seller account in a few minutes. It’s free.</p>
        </div>
        <div className="landing-cta__buttons">
          <Link className="btn btn--light btn--lg" to={startTo}>
            {startLabel}
          </Link>
          <a className="landing-cta__link" href={SITE.storeUrl} target="_blank" rel="noreferrer">
            Visit {SITE.storeLabel} <Icon name="external" size={14} />
          </a>
        </div>
      </section>
    </PublicLayout>
  );
}