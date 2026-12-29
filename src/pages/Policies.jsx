import { Link } from 'react-router-dom';
import { SITE, rupees, whatsappLink } from '../lib/site.js';

/*
 * Policy pages. Numbers (fees, shipping, return days, payout timing) come from
 * Marketplace settings, and business details from lib/site.js, so the text
 * stays correct when either changes. Have a legal adviser review this text
 * before relying on it.
 */

const Contact = () => (
  <>
    WhatsApp{' '}
    <a href={whatsappLink()} target="_blank" rel="noreferrer">
      +91 {SITE.whatsapp}
    </a>
    {SITE.supportEmail ? (
      <>
        {' '}
        or email <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>
      </>
    ) : null}
  </>
);

export const POLICY_CONTENT = {
  'seller-terms': {
    title: 'Seller terms of use',
    intro: `These terms apply to every seller who lists products on the MeChitrakar marketplace and sells them through ${SITE.storeLabel}. By creating a seller account you agree to them.`,
    body: (info) => (
      <>
        <h2>1. Who can sell</h2>
        <ul>
          <li>You must be at least 18 years old and able to enter a binding contract under Indian law.</li>
          <li>You need a valid PAN, a pickup address in India and an Indian bank account or UPI ID in your own or your business’s name.</li>
          <li>
            GSTIN is optional in your profile. You are responsible for knowing whether your business must register for GST
            and for filing your own returns.
          </li>
          <li>The details and documents you give us must be true, current and yours. Keep them up to date in your profile.</li>
        </ul>

        <h2>2. Your account</h2>
        <ul>
          <li>Keep your password private. You are responsible for everything done through your account.</li>
          <li>Tell us straight away if you think someone else has used your account.</li>
          <li>
            Our team may sign in to your seller panel to help you or to review your account. While doing so they cannot change
            your bank or UPI details.
          </li>
        </ul>

        <h2>3. Listing products</h2>
        <ul>
          <li>Every product is reviewed by MeChitrakar before it is published, and after any change you make.</li>
          <li>
            Titles, photos, videos, prices, weights, stock and descriptions must be accurate. Photos must show the actual
            product.
          </li>
          <li>
            You may only list products you have the right to sell. You must not use other people’s images, brand names or
            designs without permission.
          </li>
          <li>
            We may edit listings for clarity, search or formatting, decline them, or remove them at any time, including for
            the reasons in our <Link to="/policies/prohibited-products">prohibited products list</Link>.
          </li>
          <li>
            You allow MeChitrakar to show your listings, logo, banner, store description and product media on{' '}
            {SITE.storeLabel}, its apps and its marketing, for as long as you sell with us.
          </li>
        </ul>

        <h2>4. Your store page</h2>
        <p>
          When your profile is approved, a store page (collection) with your business name is created on {SITE.storeLabel}.
          All your published products appear there. Your logo, approved banner and short description are shown on it.
        </p>

        <h2>5. Orders and shipping</h2>
        <ul>
          <li>Pack and dispatch every order promptly from your pickup address, using the courier selected in your profile.</li>
          <li>
            Add the courier name and tracking number to the order as soon as it ships. Customers see it on the{' '}
            <Link to="/track">order tracking page</Link>.
          </li>
          <li>Pack items safely so they arrive undamaged. Include the packing slip and invoice from your dashboard.</li>
          <li>If you cannot fulfil an order, cancel it in your dashboard straight away so the customer can be refunded.</li>
        </ul>

        <h2>6. Returns</h2>
        <p>
          Customers may return eligible items within {info.return_period_days} days of delivery under our{' '}
          <Link to="/policies/returns">returns &amp; refunds policy</Link>. You must accept returns that meet that policy.
          Refunds for items that were damaged, defective, wrong or missing because of the seller are recovered from the
          seller’s payout.
        </p>

        <h2>7. Fees and payouts</h2>
        <p>
          MeChitrakar charges a platform fee of {info.platform_fee_percent}% of the product value of each delivered order.
          Payouts are released {info.return_period_days} days after delivery plus {info.payout_extra_working_days} working
          days. Details are in the <Link to="/policies/fees-and-payouts">fees &amp; payouts policy</Link>.
        </p>

        <h2>8. Conduct</h2>
        <ul>
          <li>Do not contact customers to move a sale off {SITE.storeLabel}, or use their details for anything except their order.</li>
          <li>Do not post fake reviews, manipulate prices or list the same product many times.</li>
          <li>Follow all laws that apply to your products and business, including consumer, tax and labelling laws.</li>
        </ul>

        <h2>9. Suspension and closing your account</h2>
        <p>
          We may hold payouts, hide listings, suspend or remove a seller account if these terms or the law are broken, if
          there are repeated complaints, or to protect customers. You may stop selling at any time by contacting us; open
          orders must still be completed and refunds settled.
        </p>

        <h2>10. Liability</h2>
        <p>
          You are responsible for your products, their safety and their description. To the extent the law allows,
          MeChitrakar is not liable for indirect losses or loss of profit, and our total liability to a seller is limited
          to the platform fees paid by that seller in the three months before the claim.
        </p>

        <h2>11. Changes and governing law</h2>
        <p>
          We may update these terms; the date at the top shows the latest version, and continuing to sell means you accept
          it. These terms are governed by the laws of India, and the courts at {SITE.jurisdiction} have jurisdiction.
        </p>
      </>
    ),
  },

  'fees-and-payouts': {
    title: 'Fees & payouts',
    intro: 'What it costs to sell on MeChitrakar, and when and how you are paid.',
    body: (info) => {
      const sale = 1000;
      const fee = (sale * info.platform_fee_percent) / 100;
      return (
        <>
          <h2>Joining and listing</h2>
          <p>Creating a seller account and listing products is free. There is no monthly or listing fee.</p>

          <h2>Platform fee</h2>
          <p>
            A platform fee of <strong>{info.platform_fee_percent}%</strong> of the product value is charged on each order
            line that is delivered. The fee is deducted from your payout; you never pay it separately. Fees apply to new
            orders only: if the fee changes, orders already placed keep the fee they were placed with.
          </p>

          <h2>GST</h2>
          <ul>
            <li>If your profile has a GSTIN, the GST charged to the customer on your product is included in your payout.</li>
            <li>Without a GSTIN, your payout is the product value less the platform fee.</li>
          </ul>

          <h2>Example</h2>
          <table className="policy-table">
            <tbody>
              <tr>
                <td>Product value</td>
                <td>{rupees(sale)}</td>
              </tr>
              <tr>
                <td>Platform fee ({info.platform_fee_percent}%)</td>
                <td>− {rupees(fee)}</td>
              </tr>
              <tr>
                <th>Your payout (without GSTIN)</th>
                <th>{rupees(sale - fee)}</th>
              </tr>
            </tbody>
          </table>

          <h2>When you are paid</h2>
          <p>
            Each order line’s payout is released <strong>{info.return_period_days} days after delivery</strong> (the
            customer’s return period) <strong>plus {info.payout_extra_working_days} working days</strong>, to the bank
            account or UPI ID in your profile. Your dashboard shows each payout, its release date and its status.
          </p>
          <ul>
            <li>Cancelled or returned order lines are not paid out.</li>
            <li>Refunds for seller-caused problems (damaged, defective, wrong or missing items) are deducted from payouts.</li>
            <li>We may hold a payout while a complaint or dispute about that order is open.</li>
          </ul>

          <h2>Shipping charges</h2>
          <p>
            For orders shipped by MeChitrakar fulfilment, the customer pays {rupees(info.shipping_fee)} shipping, or nothing
            above {rupees(info.free_shipping_above)}. Sellers who ship with their own courier pay their own courier charges.
          </p>

          <h2>Packing kit</h2>
          <p>
            Approved sellers can claim one free starter packing kit ({info.packing_kit_items.join(', ')}). Refills can be
            requested from your profile and are sent free when approved.
          </p>
        </>
      );
    },
  },

  shipping: {
    title: 'Shipping policy',
    intro: `How orders placed on ${SITE.storeLabel} reach you.`,
    body: (info) => (
      <>
        <h2>Who ships your order</h2>
        <p>
          Physical products on {SITE.storeLabel} are sold and shipped by independent sellers on the MeChitrakar marketplace,
          from their own location in India. If your order has products from more than one seller, it arrives in separate
          parcels, each with its own tracking.
        </p>

        <h2>Shipping charges</h2>
        <p>
          The shipping charge is shown at checkout before you pay. For orders fulfilled by MeChitrakar, shipping is{' '}
          {rupees(info.shipping_fee)}, and free on orders above {rupees(info.free_shipping_above)}.
        </p>

        <h2>Dispatch and delivery</h2>
        <ul>
          <li>Sellers pack and dispatch orders after they are confirmed. You are emailed when your order is packed and shipped.</li>
          <li>
            Delivery time depends on your location and the courier. When the courier provides an expected delivery date, it
            is shown on the tracking page.
          </li>
          <li>We currently deliver to addresses in India only.</li>
        </ul>

        <h2>Tracking your order</h2>
        <p>
          Use the <Link to="/track">Track order page</Link> with your order number and the email or mobile number used at
          checkout. It shows each parcel’s courier, tracking number and progress.
        </p>

        <h2>Digital products</h2>
        <p>
          Digital products such as editable design files are delivered by download after payment and are not shipped.
        </p>

        <h2>Problems with delivery</h2>
        <p>
          If your parcel is late, shows as delivered but has not arrived, or arrives damaged, contact us within 48 hours of
          the delivery date with your order number: <Contact />.
        </p>
      </>
    ),
  },

  returns: {
    title: 'Returns & refunds',
    intro: `Our policy for physical products bought on ${SITE.storeLabel}.`,
    body: (info) => (
      <>
        <h2>Return period</h2>
        <p>
          You can ask to return an eligible item within <strong>{info.return_period_days} days of delivery</strong>.
        </p>

        <h2>Eligible returns</h2>
        <ul>
          <li>The item arrived damaged or broken.</li>
          <li>The item is defective or does not work.</li>
          <li>You received the wrong item, or an item is missing from your parcel.</li>
          <li>The item is materially different from its description or photos.</li>
        </ul>
        <p>
          Items must be unused, with their original packaging and tags. Please keep photos of the parcel and product; an
          unboxing video helps us resolve damage claims quickly.
        </p>

        <h2>Items that cannot be returned</h2>
        <ul>
          <li>Personalised or made-to-order items, unless they arrived damaged, defective or wrong.</li>
          <li>Perishable items, and items used, washed or altered after delivery.</li>
          <li>Digital products such as design files, once downloaded, unless the file is faulty.</li>
          <li>Items marked as non-returnable on the product page.</li>
        </ul>

        <h2>How to request a return</h2>
        <ol>
          <li>
            Contact us within {info.return_period_days} days of delivery: <Contact />.
          </li>
          <li>Share your order number, the item, the reason and photos.</li>
          <li>We confirm whether the return is approved and how to send the item back.</li>
        </ol>

        <h2>Refunds</h2>
        <ul>
          <li>
            Once the returned item is received and checked, or once a claim is approved without a return, we refund the item
            price to your original payment method.
          </li>
          <li>Shipping charges are refunded when the return is because of a seller error.</li>
          <li>Your bank or payment provider may take a few working days to show the refund.</li>
          <li>Cancelled orders that have not shipped are refunded in full.</li>
        </ul>
      </>
    ),
  },

  'prohibited-products': {
    title: 'Prohibited products',
    intro: 'Products that may not be listed on the MeChitrakar marketplace. Listings that break these rules are removed.',
    body: () => (
      <>
        <h2>Never allowed</h2>
        <ul>
          <li>Weapons, ammunition, explosives, fireworks and their parts.</li>
          <li>Drugs, narcotics, prescription medicines and drug paraphernalia.</li>
          <li>Alcohol, tobacco, e-cigarettes and related products.</li>
          <li>
            Products from protected wildlife, including ivory, animal skins, shells, coral and feathers protected under the
            Wild Life (Protection) Act, 1972.
          </li>
          <li>Counterfeit, replica or pirated goods, and anything that infringes a trademark, copyright or design.</li>
          <li>Adult or sexually explicit products and material.</li>
          <li>Hazardous materials, including flammable, corrosive or toxic substances.</li>
          <li>Live animals and plants restricted by law.</li>
          <li>Currency, coins, stamps sold as legal tender, and financial instruments.</li>
          <li>Stolen goods, and products whose sale is banned or restricted in India.</li>
          <li>
            Products or designs that disrespect any religion, community, national symbol or great personality, or that
            promote hatred or violence.
          </li>
        </ul>

        <h2>Allowed only with licences</h2>
        <ul>
          <li>Food products need a valid FSSAI licence or registration, shown on the label and in the listing.</li>
          <li>Cosmetics and products with specific labelling or safety rules must meet them in full.</li>
        </ul>
        <p>If you are unsure whether a product is allowed, ask us before listing it: <Contact />.</p>
      </>
    ),
  },

  privacy: {
    title: 'Privacy policy',
    intro: `How ${SITE.legalName} (“MeChitrakar”, “we”) collects and uses personal data on the MeChitrakar marketplace and order tracking pages.`,
    body: () => (
      <>
        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Sellers:</strong> name, email, phone, business details, PAN, GSTIN (if given), pickup address, bank or
            UPI details, documents you upload, courier account details, products and order history.
          </li>
          <li>
            <strong>Customers:</strong> the name, email, phone and delivery address on your order, so the seller can ship it
            and you can track it.
          </li>
          <li>
            <strong>Technical data:</strong> basic logs such as IP address and browser type, used for security and to fix
            problems.
          </li>
        </ul>

        <h2>How we use it</h2>
        <ul>
          <li>To run the marketplace: verify sellers, publish products, process orders, deliver parcels and pay sellers.</li>
          <li>To send service emails, such as order updates, payouts, approvals and sign-in codes.</li>
          <li>To prevent fraud, keep accounts secure and meet legal, tax and accounting duties.</li>
        </ul>

        <h2>Who we share it with</h2>
        <ul>
          <li>The seller who fulfils your order (your name, phone and delivery address only).</li>
          <li>Courier companies, to deliver and track parcels.</li>
          <li>Our service providers for the online store, hosting, email and payments, only as needed to provide them.</li>
          <li>Government authorities, when the law requires it.</li>
        </ul>
        <p>We do not sell personal data.</p>

        <h2>How we protect it</h2>
        <p>
          Seller documents are stored privately and are visible only to the seller and our admin team. Courier account
          passwords and keys are encrypted and never shown again after they are saved. Access to personal data is limited to
          people who need it to do their job.
        </p>

        <h2>How long we keep it</h2>
        <p>
          We keep data while your account is active and for as long as the law requires afterwards (for example, tax and
          accounting records). Order records are kept so we can handle returns, disputes and legal duties.
        </p>

        <h2>Cookies and browser storage</h2>
        <p>
          The seller panel stores your sign-in session and language choice in your browser. We do not use advertising
          cookies on these pages.
        </p>

        <h2>Your rights</h2>
        <p>
          Under the Digital Personal Data Protection Act, 2023, you can ask to see, correct or delete your personal data,
          withdraw consent, and raise a grievance. Write to us using the details on the{' '}
          <Link to="/policies/contact">contact &amp; grievances page</Link>. Some data may need to be kept to meet legal
          duties.
        </p>
      </>
    ),
  },

  contact: {
    title: 'Contact & grievances',
    intro: 'How to reach the MeChitrakar team.',
    body: () => (
      <>
        <h2>Customer and seller support</h2>
        <ul>
          <li>
            WhatsApp:{' '}
            <a href={whatsappLink()} target="_blank" rel="noreferrer">
              +91 {SITE.whatsapp}
            </a>
          </li>
          {SITE.supportEmail ? (
            <li>
              Email: <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>
            </li>
          ) : null}
          <li>
            Track an order: <Link to="/track">Track order page</Link>
          </li>
        </ul>
        <p>Please include your order number, or your registered email if you are a seller.</p>

        <h2>Grievance Officer</h2>
        <p>
          As required by the Consumer Protection (E-Commerce) Rules, 2020 and the Digital Personal Data Protection Act,
          2023, complaints can be sent to our Grievance Officer:
        </p>
        <ul>
          {SITE.grievanceName ? <li>Name: {SITE.grievanceName}</li> : null}
          {SITE.grievanceEmail ? (
            <li>
              Email: <a href={`mailto:${SITE.grievanceEmail}`}>{SITE.grievanceEmail}</a>
            </li>
          ) : null}
          <li>
            WhatsApp:{' '}
            <a href={whatsappLink('Grievance: ')} target="_blank" rel="noreferrer">
              +91 {SITE.whatsapp}
            </a>
          </li>
        </ul>
        <p>We acknowledge every complaint within 48 hours and aim to resolve it within one month.</p>

        <h2>Business details</h2>
        <ul>
          <li>{SITE.legalName}</li>
          {SITE.legalAddress ? <li>{SITE.legalAddress}</li> : null}
          <li>
            Online store:{' '}
            <a href={SITE.storeUrl} target="_blank" rel="noreferrer">
              {SITE.storeLabel}
            </a>
          </li>
        </ul>
      </>
    ),
  },
};