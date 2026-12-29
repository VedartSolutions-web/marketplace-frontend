import { Icon } from './UI.jsx';
import logo from '../public/logo_tm.png';
import '../auth-responsive.css';

export default function AuthShell({ children }) {
  return (
    <div className="auth">
      <section className="auth__brand">
        <div className="auth__logo">
          <a href="https://seller.mechitrakar.com" rel="noopener noreferrer">
          <span className="brand-mark">
            <img
              src={logo}
              alt="Mechitrakar"
              width={40}
              height={40}
            />
          </span>
          </a>
          MeChitrakar
        </div>

        <div className="auth__story">
          <h1>
            Sell industrial-grade gear to buyers across <em>India</em>.
          </h1>
          <p>
            Manage your catalogue, orders and payouts in one place. One flat platform fee — nothing else.
          </p>
          <ul className="auth__points">
            <li>
              <Icon name="checkCircle" size={17} /> Low platform fee, no hidden deductions
            </li>
            <li>
              <Icon name="checkCircle" size={17} /> Sell with your own shipping or let MeChitrakar fulfil
            </li>
            <li>
              <Icon name="checkCircle" size={17} /> Free onboarding packing kit for new sellers
            </li>
            <li>
              <Icon name="checkCircle" size={17} /> Payouts straight to your bank account
            </li>
          </ul>
        </div>

        <p className="auth__meta">© {new Date().getFullYear()} MeChitrakar · shop.mechitrakar.com</p>
      </section>

      <section className="auth__panel">{children}</section>
    </div>
  );
}