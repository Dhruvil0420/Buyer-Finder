import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Search,
  Target,
  Upload,
  Mail,
  Clock,
  BarChart3,
  Users,
  Send,
  Settings,
  Compass,
  X,
} from 'lucide-react';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/leads', label: 'Leads', icon: Target },
  { to: '/upload', label: 'Upload CSV', icon: Upload },
  { to: '/compose', label: 'Compose', icon: Mail },
  { to: '/history', label: 'History', icon: Clock },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/buyers', label: 'Buyers', icon: Users },
  { to: '/campaigns', label: 'Campaigns', icon: Send },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Compass size={20} />
          </div>
          <div>
            <span className="brand-title">BuyerFinder</span>
            <span className="brand-subtitle">Outreach Suite</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                `nav-link ${isActive ? 'nav-link-active' : ''}`
              }
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="workspace-pill">
            <span className="workspace-dot" />
            <span>Workspace ready</span>
          </div>
        </div>
      </aside>
    </>
  );
}
