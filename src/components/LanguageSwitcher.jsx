import { useEffect, useRef, useState } from 'react';
import { Icon } from './UI.jsx';
import { getLanguage, setLanguage } from '../lib/i18n.js';

/*
 * Language switcher for the whole panel. The choice is saved in this browser
 * and the page reloads once; lib/i18n.js then translates all visible text.
 * Text marked class="notranslate" (brand name, codes) is left as it is.
 */
export const LANGUAGES = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', label: 'Marathi', native: 'मराठी' },
  { code: 'gu', label: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'kn', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'te', label: 'Telugu', native: 'తెలుగు' },
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'ml', label: 'Malayalam', native: 'മലയാളം' },
  { code: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'or', label: 'Odia', native: 'ଓଡ଼ିଆ' },
];

// The earlier version used Google's widget and a "googtrans" cookie: clear it.
if (typeof document !== 'undefined' && document.cookie.includes('googtrans=')) {
  const gone = 'googtrans=;path=/;expires=Thu, 01 Jan 1970 00:00:00 GMT';
  document.cookie = gone;
  const host = window.location.hostname;
  if (host.includes('.')) document.cookie = `${gone};domain=.${host.split('.').slice(-2).join('.')}`;
}

export default function LanguageSwitcher() {
  const [lang] = useState(() => (LANGUAGES.some((l) => l.code === getLanguage()) ? getLanguage() : 'en'));
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const choose = (code) => {
    setOpen(false);
    if (code === lang) return;
    setLanguage(code);
    window.location.reload();
  };

  const current = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0];
  return (
    <div className="lang notranslate" ref={ref} translate="no">
      <button
        type="button"
        className="lang__btn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Language: ${current.label}`}
        title="Change language"
      >
        <Icon name="globe" size={17} />
        <span className="lang__current">{current.native}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {open ? (
        <ul className="lang__menu" role="listbox" aria-label="Language">
          {LANGUAGES.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                role="option"
                aria-selected={l.code === lang}
                className={`lang__item ${l.code === lang ? 'lang__item--active' : ''}`}
                onClick={() => choose(l.code)}
              >
                <span>{l.native}</span>
                <span className="lang__en">{l.label}</span>
                {l.code === lang ? <Icon name="check" size={15} /> : null}
              </button>
            </li>
          ))}
          <li className="lang__note">Translated automatically. Some words may not be exact.</li>
        </ul>
      ) : null}
    </div>
  );
}