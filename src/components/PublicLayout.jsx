import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { Icon } from './UI.jsx';
import { POLICIES, SITE, whatsappLink } from '../lib/site.js';
import logo from '../public/logo_tm.png';

/** Header + footer for the public pages: landing, policies and order tracking. */
export default function PublicLayout({ children, minimalNav = false }) {
  const { user } = useAuth();
  const { pathname, hash } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);

  const home = user ? (user.role === 'admin' ? '/admin/sellers' : '/dashboard') : null;

  return (
    <div className="public">
      <header className="public-top">
        <div className="public-top__inner">
          <Link className="public-brand" to="/">
            <img src={logo} alt="" width={34} height={34} />
            <span>
              MeChitrakar
              <small>Seller marketplace</small>
            </span>
          </Link>

          {!minimalNav ? (
            <nav className={`public-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main">
              <Link to="/#how-it-works">How it works</Link>
              <Link to="/#fees">Fees</Link>
              <Link to="/#faq">FAQ</Link>
              <NavLink to="/track">Track order</NavLink>
              <div className="public-nav__actions">
                {home ? (
                  <Link className="btn btn--primary btn--sm" to={home}>
                    Open dashboard
                  </Link>
                ) : (
                  <>
                    <Link className="btn btn--ghost btn--sm" to="/login">
                      Seller login
                    </Link>
                    <Link className="btn btn--primary btn--sm" to="/register">
                      Start selling
                    </Link>
                  </>
                )}
              </div>
            </nav>
          ) : null}

          {!minimalNav ? (
            <button
              type="button"
              className="public-menu-btn"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <Icon name={menuOpen ? 'close' : 'menu'} size={22} />
            </button>
          ) : null}
        </div>
      </header>

      <main className="public-main">{children}</main>

      <footer className="public-foot">
        <div className="public-foot__inner">
          <div className="public-foot__brand">
            <Link className="public-brand public-brand--light" to="/">
              <img src={logo} alt="" width={34} height={34} />
              <span>MeChitrakar</span>
            </Link>
            <p>
              A marketplace for India’s makers and regional brands. Sell on {SITE.storeLabel} with your own store page,
              courier tracking and payouts to your bank.
            </p>
            <div className="public-foot__contact">
              <a href={whatsappLink('Hi MeChitrakar, I have a question about selling on the marketplace.')} target="_blank" rel="noreferrer">
                <Icon name="phone" size={15} /> WhatsApp +91 {SITE.whatsapp}
              </a>
              {SITE.supportEmail ? (
                <a href={`mailto:${SITE.supportEmail}`}>
                  <Icon name="mail" size={15} /> {SITE.supportEmail}
                </a>
              ) : null}
            </div>
          </div>

          <div className="public-foot__col">
            <h4>For sellers</h4>
            <Link to="/register">Start selling</Link>
            <Link to="/login">Seller login</Link>
            <Link to="/#how-it-works">How it works</Link>
            <Link to="/policies/fees-and-payouts">Fees &amp; payouts</Link>
            <Link to="/policies/seller-terms">Seller terms</Link>
            <Link to="/policies/prohibited-products">Prohibited products</Link>
          </div>

          <div className="public-foot__col">
            <h4>For customers</h4>
            <a href={SITE.storeUrl} target="_blank" rel="noreferrer">
              Shop on {SITE.storeLabel}
            </a>
            <Link to="/track">Track your order</Link>
            <Link to="/policies/shipping">Shipping policy</Link>
            <Link to="/policies/returns">Returns &amp; refunds</Link>
          </div>

          <div className="public-foot__col">
            <h4>Company</h4>
            <Link to="/policies/privacy">Privacy policy</Link>
            <Link to="/policies/contact">Contact &amp; grievances</Link>
            <Link to="/#faq">FAQ</Link>
          </div>
        </div>

        <div className="public-foot__bottom">
          <span>
            © {new Date().getFullYear()} {SITE.legalName}. All rights reserved.
          </span>
          <span className="public-foot__policies">
            {POLICIES.slice(0, 6).map((p) => (
              <Link key={p.slug} to={`/policies/${p.slug}`}>
                {p.title}
              </Link>
            ))}
          </span>
        </div>
      </footer>
    </div>
  );
}