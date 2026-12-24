import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar.jsx';

const PAGE_TITLES = {
  '/': 'Dashboard',
  '/search': 'Buyer Discovery',
  '/leads': 'Leads',
  '/upload': 'Upload CSV',
  '/compose': 'Compose Email',
  '/history': 'Email History',
  '/reports': 'Reports',
  '/buyers': 'Buyers',
  '/campaigns': 'Campaigns',
  '/settings': 'Settings',
};

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { pathname } = useLocation();
  const pageTitle = PAGE_TITLES[pathname] || 'Buyer Outreach';

  return (
    <div className="app-shell">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <h1 className="topbar-title">{pageTitle}</h1>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
