import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, LogOut, RefreshCw, CheckCircle, Clock } from 'lucide-react';
import api from '../api';

export default function QEDashboard() {
  const navigate = useNavigate();
  const [audits, setAudits] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = () => {
    setLoading(true);
    api.get('/admin/audits') // Reusing admin endpoint as it gets all audits
      .then(res => {
        // QE cares mostly about "Under Review" audits
        setAudits(res.data); 
        setLoading(false);
      })
      .catch(err => setLoading(false));
  };

  const reviewQueue = audits.filter(a => a.status === 'Under Review');

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-indigo-900 text-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 h-16 flex justify-between items-center">
          <span className="font-bold text-lg flex items-center gap-2">
            <ClipboardCheck className="text-indigo-400" /> Quality Control
          </span>
          <button onClick={() => { sessionStorage.removeItem('user'); navigate('/'); }} className="text-sm bg-indigo-800 hover:bg-indigo-700 px-3 py-1.5 rounded">Logout</button>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold text-gray-800">Review Queue</h1>
          <button onClick={fetchData} className="p-2 text-gray-500 hover:text-indigo-600"><RefreshCw size={20} /></button>
        </div>

        <div className="bg-white rounded-xl shadow-md border border-gray-200 overflow-hidden">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase">
              <tr>
                <th className="px-6 py-4">Site Name</th>
                <th className="px-6 py-4">Auditor</th>
                <th className="px-6 py-4">Date</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {reviewQueue.length === 0 ? (
                <tr><td colSpan="5" className="text-center py-10 text-gray-400">No audits pending review. Great job!</td></tr>
              ) : reviewQueue.map(audit => (
                <tr key={audit.audit_id} className="hover:bg-indigo-50/30">
                  <td className="px-6 py-4 font-medium">{audit.site_name}</td>
                  <td className="px-6 py-4">{audit.auditor_name}</td>
                  <td className="px-6 py-4 text-gray-500 text-sm">{new Date(audit.created_at).toLocaleDateString()}</td>
                  <td className="px-6 py-4">
                    <span className="px-2 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-700 border border-orange-200 flex items-center gap-1 w-fit">
                      <Clock size={12}/> Needs Review
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button 
                      onClick={() => navigate(`/qe/audit/${audit.audit_id}`)}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2 rounded shadow transition"
                    >
                      Inspect & Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
