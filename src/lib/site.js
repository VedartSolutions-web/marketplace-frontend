import { useEffect, useState } from 'react';
import { api } from '../api.js';

/**
 * Business details shown on the landing page, footer and policy pages.
 * Set them in frontend/.env (VITE_...) and rebuild. Empty values are left
 * out of the pages rather than shown as blanks.
 */
const env = import.meta.env;
const clean = (v) => String(v || '').trim();

export const SITE = {
  brand: 'MeChitrakar',
  storeUrl: clean(env.VITE_STORE_URL) || 'https://www.mechitrakar.com',
  storeLabel: 'mechitrakar.com',
  // Registered business name for the policies, e.g. "Vedart Solutions" or your proprietorship name.
  legalName: clean(env.VITE_LEGAL_NAME) || 'MeChitrakar',
  legalAddress: clean(env.VITE_LEGAL_ADDRESS),
  supportEmail: clean(env.VITE_SUPPORT_EMAIL),
  whatsapp: clean(env.VITE_SUPPORT_WHATSAPP) || '9607672672',
  // Grievance Officer (Consumer Protection (E-Commerce) Rules, 2020).
  grievanceName: clean(env.VITE_GRIEVANCE_NAME),
  grievanceEmail: clean(env.VITE_GRIEVANCE_EMAIL) || clean(env.VITE_SUPPORT_EMAIL),
  jurisdiction: clean(env.VITE_JURISDICTION_CITY) || 'Pune, Maharashtra',
  policiesUpdated: clean(env.VITE_POLICIES_UPDATED) || '29 December 2026',
};

export const whatsappLink = (text = '') =>
  `https://wa.me/91${SITE.whatsapp.replace(/\D/g, '').slice(-10)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;

export const POLICIES = [
  { slug: 'seller-terms', title: 'Seller terms of use' },
  { slug: 'fees-and-payouts', title: 'Fees & payouts' },
  { slug: 'shipping', title: 'Shipping policy' },
  { slug: 'returns', title: 'Returns & refunds' },
  { slug: 'prohibited-products', title: 'Prohibited products' },
  { slug: 'privacy', title: 'Privacy policy' },
  { slug: 'contact', title: 'Contact & grievances' },
];

const DEFAULTS = {
  platform_fee_percent: 5,
  shipping_fee: 79,
  free_shipping_above: 999,
  return_period_days: 7,
  payout_extra_working_days: 2,
  packing_kit_items: ['Branded packing tape', 'Shipping mailers', 'Thank-you cards'],
};

let cached = null;

/** Live fees and periods from Marketplace settings (defaults until loaded). */
export function useMarketplaceInfo() {
  const [info, setInfo] = useState(cached || DEFAULTS);
  useEffect(() => {
    if (cached) return undefined;
    let alive = true;
    api('/public/marketplace')
      .then((d) => {
        cached = { ...DEFAULTS, ...d };
        if (alive) setInfo(cached);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return info;
}

export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;