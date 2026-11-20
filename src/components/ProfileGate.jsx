import { Link } from 'react-router-dom';
import { Icon } from './UI.jsx';

export default function ProfileGate({ message = 'Complete your seller profile to unlock this section.' }) {
  return (
    <div className="card gate-card">
      <span className="gate-card__icon">
        <Icon name="lock" size={24} />
      </span>
      <h2>One more step before you can sell</h2>
      <p>{message}</p>
      <div className="gate-card__actions">
        <Link className="btn btn--primary" to="/profile">
          Complete your profile
          <Icon name="chevronRight" size={16} />
        </Link>
        <Link className="btn btn--ghost" to="/dashboard">
          Back to dashboard
        </Link>
      </div>
      <p className="gate-card__fine">Takes about 3 minutes. Keep your GSTIN, PAN and bank details handy.</p>
    </div>
  );
}
