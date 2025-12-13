import { useState, useEffect } from 'react';
import { FileText, Users, Search, RefreshCw, Activity, UserCheck, ChevronLeft, ChevronRight, CheckSquare } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

const ITEMS_PER_PAGE = 6;

export default function AdminDashboard() {
  const navigate = useNavigate();
  
  const [auditors, setAuditors] = useState([]);
  const [qes, setQes] = useState([]); 
  const [activeAudits, setActiveAudits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Forms
  const [formData, setFormData] = useState({ site_name: '', assigned_auditor_ids: [], csv_file: null });
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'Auditor' });
  const [showAddUser, setShowAddUser] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });

  useEffect(() => { fetchData(); }, []);
  useEffect(() => { setCurrentPage(1); }, [searchTerm]);

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      api.get('/auditors'), 
      api.get('/qes'), 
      api.get('/admin/audits')
    ]).then(([auditorsRes, qesRes, auditsRes]) => {
        setAuditors(auditorsRes.data);
        setQes(qesRes.data);
        setActiveAudits(auditsRes.data);
        setLoading(false);
      })
      .catch(err => {
        console.error("Data load failed", err);
        setLoading(false);
      });
  };

  // --- ACTIONS ---

  // NEW: Helper to handle Checkbox toggling
  const toggleAuditor = (userId) => {
    const idStr = String(userId); // Ensure we work with strings
    setFormData(prev => {
      const currentIds = prev.assigned_auditor_ids;
      if (currentIds.includes(idStr)) {
        // Remove if already exists
        return { ...prev, assigned_auditor_ids: currentIds.filter(id => id !== idStr) };
      } else {
        // Add if not exists
        return { ...prev, assigned_auditor_ids: [...currentIds, idStr] };
      }
    });
  };

  const handleDispatch = async (e) => {
    e.preventDefault();
    if (formData.assigned_auditor_ids.length === 0) {
      alert("Please select at least one auditor.");
      return;
    }

    setStatus({ type: 'loading', message: 'Dispatching...' });
    
    const data = new FormData();
    data.append('site_name', formData.site_name);
    data.append('assigned_auditor_ids', JSON.stringify(formData.assigned_auditor_ids));
    data.append('csv_file', formData.csv_file);
    
    try {
      await api.post('/audits', data, { headers: { 'Content-Type': 'multipart/form-data' }});
      setStatus({ type: 'success', message: 'Audit Dispatched!' });
      setFormData({ site_name: '', assigned_auditor_ids: [], csv_file: null }); // Reset
      fetchData();
    } catch (err) { setStatus({ type: 'error', message: 'Dispatch failed.' }); }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    try {
      await api.post('/users', newUser); 
      setStatus({ type: 'success', message: `${newUser.role} Added` });
      setNewUser({ username: '', password: '', role: 'Auditor' });
      setShowAddUser(false);
      fetchData();
    } catch (err) { setStatus({ type: 'error', message: 'Failed to add user.' }); }
  };

  const handleAssignQE = async (auditId, qeId) => {
    if (!qeId) return;
    try {
      await api.put(`/audit/${auditId}/assign-qe`, { qe_id: qeId });
      setStatus({ type: 'success', message: 'QE Assigned' });
      fetchData();
    } catch (err) { alert("Failed to assign QE"); }
  };

  // Filter & Pagination
  const filteredAudits = activeAudits.filter(audit => 
    audit.site_name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    audit.audit_id.toString().includes(searchTerm) ||
    (audit.status || '').toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  const paginatedAudits = filteredAudits.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
  const totalPages = Math.ceil(filteredAudits.length / ITEMS_PER_PAGE);

  return (
    <div className="h-screen bg-gray-100 flex flex-col overflow-hidden">
      
      {/* Navbar */}
      <nav className="bg-slate-900 text-white shadow-md z-50 flex-shrink-0">
        <div className="max-w-full px-6">
          <div className="flex justify-between h-16 items-center">
            <span className="font-bold text-lg">Admin<span className="text-blue-400">Console</span></span>
            <div className="flex items-center gap-4">
              {status.message && <span className="text-xs px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 animate-pulse">{status.message}</span>}
              <button onClick={() => { sessionStorage.removeItem('user'); navigate('/'); }} className="text-sm bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded">Logout</button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-1 p-6 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full">
          
          {/* LEFT: Controls */}
          <div className="lg:col-span-4 flex flex-col gap-6 h-full overflow-hidden">
            
            {/* Dispatch Audit */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex-shrink-0">
              <div className="bg-gray-50 px-5 py-3 border-b border-gray-100"><h2 className="font-bold text-gray-800 flex items-center gap-2 text-sm uppercase"><FileText className="text-blue-600" size={16} /> New Audit</h2></div>
              <div className="p-5">
                <form onSubmit={handleDispatch} className="space-y-3">
                  <input required type="text" className="w-full border rounded-lg p-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Site Name" value={formData.site_name} onChange={e => setFormData({...formData, site_name: e.target.value})} />
                  
                  {/* --- UPDATED: CHECKBOX LIST --- */}
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-400 uppercase flex items-center gap-1"><CheckSquare size={12}/> Assign Auditors</label>
                    <div className="border rounded-lg p-2 max-h-32 overflow-y-auto bg-gray-50/50 space-y-1 custom-scrollbar">
                      {auditors.length === 0 ? <p className="text-xs text-gray-400 italic p-1">No auditors found.</p> : auditors.map(u => (
                        <label key={u.user_id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-white hover:shadow-sm rounded cursor-pointer transition">
                          <input 
                            type="checkbox" 
                            className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 border-gray-300"
                            checked={formData.assigned_auditor_ids.includes(String(u.user_id))}
                            onChange={() => toggleAuditor(u.user_id)}
                          />
                          <span className="text-sm text-gray-700">{u.username}</span>
                        </label>
                      ))}
                    </div>
                    <p className="text-[10px] text-gray-400 text-right">Selected: {formData.assigned_auditor_ids.length}</p>
                  </div>

                  <input required type="file" accept=".csv" onChange={e => setFormData({...formData, csv_file: e.target.files[0]})} className="w-full text-xs text-gray-500 border rounded p-1 file:mr-4 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" />
                  
                  <button type="submit" className="w-full bg-blue-600 text-white font-bold py-2 rounded-lg text-sm shadow hover:bg-blue-700 transition">Dispatch Audit</button>
                </form>
              </div>
            </div>

            {/* Manage Users (Auditor & QE) */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col flex-1 overflow-hidden">
              <div className="bg-gray-50 px-5 py-3 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
                <h2 className="font-bold text-gray-800 flex items-center gap-2 text-sm uppercase"><Users className="text-indigo-600" size={16} /> Users</h2>
                <button onClick={() => setShowAddUser(!showAddUser)} className="text-xs bg-white border border-gray-200 text-gray-600 px-2 py-1 rounded hover:bg-gray-50">{showAddUser ? 'Close' : '+ Add'}</button>
              </div>
              
              <div className="p-0 flex-1 overflow-y-auto custom-scrollbar">
                {showAddUser && (
                  <form onSubmit={handleAddUser} className="p-4 bg-indigo-50 border-b border-indigo-100 space-y-2">
                    <div className="flex gap-2">
                      <input type="text" required placeholder="Username" className="w-full border rounded p-1.5 text-xs focus:ring-1 focus:ring-indigo-500 outline-none" value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})} />
                      <select className="border rounded p-1.5 text-xs bg-white focus:ring-1 focus:ring-indigo-500 outline-none" value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value})}>
                        <option value="Auditor">Auditor</option>
                        <option value="QE">QE</option>
                      </select>
                    </div>
                    <input type="text" required placeholder="Password" className="w-full border rounded p-1.5 text-xs focus:ring-1 focus:ring-indigo-500 outline-none" value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} />
                    <button type="submit" className="w-full bg-indigo-600 text-white text-xs font-bold py-1.5 rounded hover:bg-indigo-700 transition">Create User</button>
                  </form>
                )}
                <div className="divide-y divide-gray-100">
                  {[...auditors, ...qes].map(u => (
                    <div key={u.user_id} className="flex justify-between items-center p-3 hover:bg-gray-50 transition">
                      <div className="flex items-center gap-3">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${u.role === 'QE' ? 'bg-purple-500' : 'bg-gray-400'}`}>
                          {u.role === 'QE' ? 'Q' : 'A'}
                        </div>
                        <span className="text-sm text-gray-700">{u.username}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Live Monitor */}
          <div className="lg:col-span-8 h-full">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full flex flex-col overflow-hidden">
              <div className="bg-gray-50 px-6 py-3 border-b border-gray-100 flex justify-between items-center flex-shrink-0">
                <h2 className="font-bold text-gray-800 flex items-center gap-2 text-sm uppercase"><Activity className="text-green-600" size={16} /> Operations</h2>
                <div className="flex items-center gap-2 relative">
                  <Search className="absolute left-2.5 top-2 text-gray-400" size={14} />
                  <input type="text" placeholder="Search..." className="pl-8 pr-3 py-1.5 border border-gray-300 rounded-md text-sm outline-none w-48 focus:border-blue-400 transition" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                  <button onClick={fetchData} className="p-1.5 text-gray-400 hover:text-blue-600 transition"><RefreshCw size={16} /></button>
                </div>
              </div>

              <div className="flex-1 overflow-auto custom-scrollbar">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-white shadow-sm z-10">
                    <tr className="border-b bg-gray-50/50 text-xs font-bold text-gray-500 uppercase">
                      <th className="px-6 py-3">Site</th>
                      <th className="px-6 py-3">Auditors</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Assigned QE</th>
                      <th className="px-6 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {paginatedAudits.map(audit => (
                      <tr key={audit.audit_id} className="hover:bg-blue-50/30 transition">
                        <td className="px-6 py-3 text-sm font-medium text-gray-900">{audit.site_name}</td>
                        <td className="px-6 py-3 text-xs text-gray-600 max-w-[150px] truncate" title={audit.auditor_name}>{audit.auditor_name || <span className="text-red-300">Unassigned</span>}</td>
                        <td className="px-6 py-3"><span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase ${audit.status === 'Completed' ? 'bg-green-50 text-green-700' : audit.status === 'Under Review' ? 'bg-orange-50 text-orange-700' : 'bg-blue-50 text-blue-700'}`}>{audit.status}</span></td>
                        <td className="px-6 py-3">
                          {audit.qe_name ? (
                            <div className="flex items-center gap-1 text-xs text-purple-700 font-medium"><UserCheck size={12} /> {audit.qe_name}</div>
                          ) : (
                            audit.status === 'Under Review' ? (
                              <select className="text-xs border border-orange-300 bg-orange-50 rounded p-1 outline-none text-orange-700 font-bold cursor-pointer hover:bg-orange-100" onChange={(e) => handleAssignQE(audit.audit_id, e.target.value)} defaultValue=""><option value="" disabled>Assign QE ▼</option>{qes.map(qe => <option key={qe.user_id} value={qe.user_id}>{qe.username}</option>)}</select>
                            ) : <span className="text-xs text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-6 py-3 text-right">
                          <button onClick={() => navigate(`/admin/audit/${audit.audit_id}`)} className="text-xs bg-white border border-gray-200 text-gray-600 px-3 py-1 rounded hover:bg-blue-50 hover:text-blue-600 shadow-sm transition">View</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex justify-between items-center text-xs text-gray-500 flex-shrink-0">
                <span>Page {currentPage} of {totalPages || 1}</span>
                <div className="flex gap-1">
                  <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1 rounded border bg-white disabled:opacity-50 hover:bg-gray-50"><ChevronLeft size={14} /></button>
                  <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1 rounded border bg-white disabled:opacity-50 hover:bg-gray-50"><ChevronRight size={14} /></button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
