import { useEffect } from 'react';
import { Link, NavLink, Navigate, useParams } from 'react-router-dom';
import PublicLayout from '../components/PublicLayout.jsx';
import { POLICIES, SITE, useMarketplaceInfo } from '../lib/site.js';
import { POLICY_CONTENT } from '../components/Policies.jsx';

/** /policies/:slug — seller terms, fees, shipping, returns, prohibited products, privacy, contact. */
export default function Policy() {
  const { slug } = useParams();
  const info = useMarketplaceInfo();
  const policy = POLICY_CONTENT[slug];

  useEffect(() => {
    if (policy) document.title = `${policy.title} · MeChitrakar`;
    return () => {
      document.title = 'MeChitrakar Marketplace';
    };
  }, [policy]);

  if (!policy) return <Navigate to="/policies/seller-terms" replace />;

  return (
    <PublicLayout>
      <div className="policy">
        <aside className="policy__nav" aria-label="Policies">
          <p className="policy__nav-title">Policies</p>
          {POLICIES.map((p) => (
            <NavLink key={p.slug} to={`/policies/${p.slug}`}>
              {p.title}
            </NavLink>
          ))}
        </aside>

        <article className="policy__body">
          <p className="policy__crumbs">
            <Link to="/">Home</Link> / Policies
          </p>
          <h1>{policy.title}</h1>
          <p className="policy__meta">Last updated {SITE.policiesUpdated}</p>
          <p className="policy__intro">{policy.intro}</p>
          {policy.body(info)}
        </article>
      </div>
    </PublicLayout>
  );
}