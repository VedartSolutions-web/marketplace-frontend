import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import LanguageSwitcher from './LanguageSwitcher.jsx';
import { useAuth } from '../auth.jsx';
import { Icon, Modal, Spinner } from './UI.jsx';
import logo from '../public/logo_tm.png'

const SELLER_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/products', label: 'Products', icon: 'box' },
  { to: '/orders', label: 'Orders', icon: 'orders' },
  { to: '/payouts', label: 'Payouts', icon: 'wallet' },
  { to: '/settings', label: 'Profile', icon: 'user' },
];

const ADMIN_NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/admin/products', label: 'Seller products', icon: 'box' },
  { to: '/admin/orders', label: 'All orders', icon: 'orders' },
  { to: '/admin/sellers', label: 'Sellers', icon: 'store' },
  { to: '/admin/customers', label: 'Customers', icon: 'users' },
  { to: '/admin/banners', label: 'Banners', icon: 'image' },
  { to: '/admin/packing-kits', label: 'Packing kits', icon: 'package' },
  { to: '/admin/payouts', label: 'Payouts', icon: 'wallet' },
  // Product types and HSN codes are tabs inside Marketplace settings.
  { to: '/admin/settings', label: 'Marketplace settings', icon: 'settings', also: ['/admin/product-types', '/admin/hsn'] },
];

const GATED_PREFIXES = ['/products', '/orders', '/payouts'];

const TITLES = {
  '/dashboard': ['Dashboard', 'Everything happening in your store today.'],
  '/profile': ['Seller profile', 'Four quick steps to start selling.'],
  '/products': ['Products', 'Your catalogue, pricing and stock.'],
  '/products/new': ['Add product', 'List a new product in a few steps.'],
  '/products/bulk': ['Bulk upload', 'Import products from a Marketplace CSV.'],
  '/orders': ['Orders', 'Every order that includes your products.'],
  '/payouts': ['Payouts', 'What you have earned and what is on the way.'],
  '/settings': ['Profile', 'Your business, shipping, payout and banner details.'],
  '/admin/products': ['Seller products', 'Review every seller listing and publish it to Marketplace.'],
  '/admin/orders': ['All orders', 'Marketplace-wide order control.'],
  '/admin/sellers': ['Sellers', 'Onboarding and performance of every seller.'],
  '/admin/customers': ['Customers', 'Everyone who has ordered, with their orders and addresses.'],
  '/admin/hsn': ['Marketplace settings', 'HSN codes sellers choose from for their products.'],
  '/admin/product-types': ['Marketplace settings', 'Product types with their HSN code and GST rate.'],
  '/admin/banners': ['Banners', 'Review seller banners before they show on mechitrakar.com.'],
  '/admin/packing-kits': ['Packing kits', 'Ship free starter kits and approve refills for sellers.'],
  '/admin/payouts': ['Seller payouts', 'Release earnings to sellers.'],
  '/admin/shopify': ['Marketplace', 'Connect your store and sync products and orders.'],
  '/admin/settings': ['Marketplace settings', 'Fees, shipping, returns, product types and HSN codes.'],
};

function pageMeta(pathname) {
  if (TITLES[pathname]) return TITLES[pathname];
  if (pathname.startsWith('/products/')) return TITLES['/products'];
  return ['Seller Central', ''];
}

export default function Layout() {
  const { user, loading, profileComplete, isAdmin, logout, impersonatedBy, backToAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [navOpen, setNavOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.body.classList.toggle('no-scroll', navOpen);
    return () => document.body.classList.remove('no-scroll');
  }, [navOpen]);

  if (loading) {
    return (
      <div className="boot">
        <Spinner label="Loading your workspace…" />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  const nav = isAdmin ? ADMIN_NAV : SELLER_NAV;
  const [title, subtitle] = pageMeta(location.pathname);
  const needsProfile = !isAdmin && !profileComplete;

  const go = (to) => {
    if (needsProfile && GATED_PREFIXES.some((p) => to.startsWith(p))) {
      setNavOpen(false);
      setGateOpen(true);
      return;
    }
    setNavOpen(false);
    navigate(to);
  };

  const initials = (user.name || user.email)
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="app-shell">
      {navOpen ? <button type="button" className="nav-backdrop" onClick={() => setNavOpen(false)} aria-label="Close menu" /> : null}

      <aside className={`sidebar ${navOpen ? 'sidebar--open' : ''}`}>
        <div className="sidebar__brand">
          <span className="brand-mark">
            <img
              src={logo}
              alt="Mechitrakar"
              width={40}
              height={40}
            />
          </span>
          <div>
            <strong className="notranslate" translate="no">MeChitrakar</strong>
            <span>{isAdmin ? 'Marketplace admin' : 'Seller Central'}</span>
          </div>
          <button type="button" className="icon-btn sidebar__close" onClick={() => setNavOpen(false)} aria-label="Close menu">
            <Icon name="close" size={20} />
          </button>
        </div>

        <nav className="nav" aria-label="Main navigation">
          <span className="nav__section">Workspace</span>
          {nav.map((item) => (
            <button
              key={item.to}
              type="button"
              className={`nav__item ${location.pathname === item.to || item.also?.includes(location.pathname) ? 'nav__item--active' : ''}`}
              onClick={() => go(item.to)}
              aria-current={location.pathname === item.to || item.also?.includes(location.pathname) ? 'page' : undefined}
            >
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
              {needsProfile && GATED_PREFIXES.some((p) => item.to.startsWith(p)) ? (
                <Icon name="lock" size={14} className="nav__lock" />
              ) : null}
            </button>
          ))}
        </nav>

        {needsProfile ? (
          <div className="sidebar__note">
            <Icon name="alert" size={16} />
            <p>Complete your profile to unlock products, orders and payouts.</p>
            <button type="button" className="btn btn--primary btn--sm btn--block" onClick={() => navigate('/profile')}>
              Complete profile
            </button>
          </div>
        ) : null}

        <div className="sidebar__foot">
          <div className="user-chip">
            <span className="avatar">{initials}</span>
            <div className="user-chip__text">
              <strong>{user.name}</strong>
              <span>{isAdmin ? 'Administrator' : 'Seller'}</span>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn--invert"
              title="Sign out"
              aria-label="Sign out"
              onClick={() => {
                if (impersonatedBy) return backToAdmin();
                logout();
                navigate('/login');
              }}
            >
              <Icon name="logout" size={18} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button type="button" className="icon-btn topbar__menu" onClick={() => setNavOpen(true)} aria-label="Open menu">
            <Icon name="menu" size={22} />
          </button>
          <div className="topbar__title">
            <h1>{title}</h1>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <div className="topbar__right">
            {impersonatedBy ? (
              <button type="button" className="btn btn--primary btn--sm back-admin" onClick={backToAdmin}>
                <Icon name="back" size={15} />
                <span>Back to admin</span>
              </button>
            ) : null}
            <LanguageSwitcher />
            <span className="topbar__shop notranslate">mechitrakar.com</span>
            <span className="avatar avatar--sm">{initials}</span>
          </div>
        </header>

        {impersonatedBy ? (
          <div className="impersonate-bar" role="status">
            <Icon name="user" size={15} />
            <span>
              You are viewing <strong>{user.name}</strong>’s seller panel as {impersonatedBy.name}. Bank details are
              locked in this session.
            </span>
          </div>
        ) : null}
        <main className="page">
          <Outlet />
        </main>
      </div>

      <Modal
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        size="sm"
        title="Complete your profile first"
        subtitle="Products, orders and payouts unlock as soon as your seller profile is complete."
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setGateOpen(false)}>
              Maybe later
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setGateOpen(false);
                navigate('/profile');
              }}
            >
              Complete profile
              <Icon name="arrowRight" size={16} />
            </button>
          </>
        }
      >
        <div className="gate">
          <span className="gate__icon">
            <Icon name="shield" size={26} />
          </span>
          <ul className="gate__list">
            <li>
              <Icon name="checkCircle" size={16} /> Business &amp; seller information
            </li>
            <li>
              <Icon name="checkCircle" size={16} /> Shipping and pickup preferences
            </li>
            <li>
              <Icon name="checkCircle" size={16} /> Bank details for payouts
            </li>
            <li>
              <Icon name="checkCircle" size={16} /> Category wise default GST rates
            </li>
          </ul>
        </div>
      </Modal>
    </div>
  );
}