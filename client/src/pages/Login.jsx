import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, User, ShieldCheck } from 'lucide-react';
import api from '../api';

export default function Login() {
  // 1. Define ALL state variables here
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false); // <--- This was likely missing!
  const navigate = useNavigate();

  // 2. The Login Logic
  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true); // Now this will work

    try {
      const res = await api.post('/login', { username, password });
      
      if (res.data.success) {
        // Create the user object with the current timestamp for auto-logout
        const sessionUser = {
          ...res.data.user,
          lastActivity: Date.now() 
        };

        // Save to localStorage (Survives Refresh)
        localStorage.setItem('user', JSON.stringify(sessionUser));
        
        // Small delay for the loading effect
        // Small delay for the loading effect
        setTimeout(() => {
           const role = res.data.user.role;
           
           if (role === 'Admin') {
             navigate('/admin');
           } else if (role === 'QE') {
             navigate('/qe'); // <--- NEW: Send QE to their own dashboard
           } else {
             navigate('/auditor'); // Default for Auditors
           }
        }, 500);
      }
    } catch (err) {
      console.error(err);
      setError('Invalid credentials. Please contact IT.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        
        {/* Header Section */}
        <div className="bg-blue-600 p-8 text-center">
          <div className="mx-auto bg-white/20 w-16 h-16 rounded-full flex items-center justify-center mb-4 backdrop-blur-sm">
            <ShieldCheck className="text-white h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold text-white">Safety Audit Portal</h1>
          <p className="text-blue-100 text-sm mt-1">Enterprise Compliance System</p>
        </div>

        {/* Form Section */}
        <div className="p-8">
          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 text-red-700 p-4 mb-6 text-sm rounded-r">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Username</label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  className="pl-10 w-full border border-gray-200 rounded-lg p-3 text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                  placeholder="Enter your ID"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-5 w-5 text-gray-400" />
                <input
                  type="password"
                  className="pl-10 w-full border border-gray-200 rounded-lg p-3 text-gray-700 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 rounded-lg transition duration-200 shadow-lg ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              {loading ? 'Authenticating...' : 'Secure Login'}
            </button>
          </form>
        </div>
        
        {/* Footer */}
        <div className="bg-gray-50 p-4 text-center border-t border-gray-100">
          <p className="text-xs text-gray-400">© 2025 Safety Corp. Authorized Access Only.</p>
        </div>
      </div>
    </div>
  );
}
