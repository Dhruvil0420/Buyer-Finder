import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Login from './pages/Login.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import Search from './pages/Search.jsx';
import Leads from './pages/Leads.jsx';
import Upload from './pages/Upload.jsx';
import Compose from './pages/Compose.jsx';
import History from './pages/History.jsx';
import Reports from './pages/Reports.jsx';
import BuyersPage from './pages/BuyersPage.jsx';
import CampaignsPage from './pages/CampaignsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/search" element={<Search />} />
        <Route path="/leads" element={<Leads />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/compose" element={<Compose />} />
        <Route path="/history" element={<History />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/buyers" element={<BuyersPage />} />
        <Route path="/campaigns" element={<CampaignsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
