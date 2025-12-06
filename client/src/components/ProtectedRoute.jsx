import { Navigate } from 'react-router-dom';

export default function ProtectedRoute({ children, roleRequired }) {
  // 1. Check if user data exists in LocalStorage
  const userString = localStorage.getItem('user');
  const user = userString ? JSON.parse(userString) : null;

  // 2. Scenario: Not Logged In
  if (!user) {
    // Kick them out to Login Page
    return <Navigate to="/" replace />;
  }

  // 3. Scenario: Logged In, but WRONG Role
  // (e.g., An Auditor trying to access /admin)
  if (roleRequired && user.role !== roleRequired) {
    // Kick them to their own dashboard or login
    if (user.role === 'Admin') return <Navigate to="/admin" replace />;
    if (user.role === 'Auditor') return <Navigate to="/auditor" replace />;
    return <Navigate to="/" replace />;
  }

  // 4. Scenario: Safe! Render the page.
  return children;
}
