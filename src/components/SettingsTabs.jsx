import { useLocation, useNavigate } from 'react-router-dom';

// Tabs shown at the top of Marketplace settings, Product types and HSN codes.
const TABS = [
  { to: '/admin/settings', label: 'General' },
  { to: '/admin/product-types', label: 'Product types' },
  { to: '/admin/hsn', label: 'HSN codes' },
];

export default function SettingsTabs() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <div className="tabs" role="tablist" aria-label="Marketplace settings">
      {TABS.map((t) => (
        <button
          key={t.to}
          type="button"
          role="tab"
          aria-selected={location.pathname === t.to}
          className={`tabs__tab ${location.pathname === t.to ? 'tabs__tab--active' : ''}`}
          onClick={() => navigate(t.to)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}