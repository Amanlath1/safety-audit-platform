import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Login from './pages/Login';
import AdminDashboard from './pages/AdminDashboard';
import AdminAuditView from './pages/AdminAuditView';
import AuditorDashboard from './pages/AuditorDashboard';
// NEW IMPORTS
import QEDashboard from './pages/QEDashboard';
import QEAuditView from './pages/QEAuditView';
import ProtectedRoute from './components/ProtectedRoute';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />

        {/* ADMIN ROUTES */}
        <Route path="/admin" element={<ProtectedRoute roleRequired="Admin"><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/audit/:id" element={<ProtectedRoute roleRequired="Admin"><AdminAuditView /></ProtectedRoute>} />

        {/* AUDITOR ROUTE */}
        <Route path="/auditor" element={<ProtectedRoute roleRequired="Auditor"><AuditorDashboard /></ProtectedRoute>} />

        {/* QE ROUTES (NEW) */}
        <Route path="/qe" element={<ProtectedRoute roleRequired="QE"><QEDashboard /></ProtectedRoute>} />
        <Route path="/qe/audit/:id" element={<ProtectedRoute roleRequired="QE"><QEAuditView /></ProtectedRoute>} />

      </Routes>
    </BrowserRouter>
  );
}

export default App;
