import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Save, Edit3, X, Bot, CheckCircle } from 'lucide-react';
import api from '../api';

export default function QEAuditView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [audit, setAudit] = useState(null);
  const [checklist, setChecklist] = useState([]);

  useEffect(() => { loadData(); }, [id]);

  const loadData = () => {
    api.get(`/admin/audit/${id}`).then(res => {
      setAudit(res.data.audit);
      setChecklist(res.data.checklist);
    });
  };

  const handleSave = async (obsId, data) => {
    try {
      await api.put(`/observation/${obsId}/ai`, data);
      loadData(); // Refresh parent data to show updated read-only view
    } catch (err) {
      alert("Failed to save edit.");
    }
  };

  if (!audit) return <div className="p-10 text-center">Loading...</div>;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-6 flex items-center gap-4">
        <button onClick={() => navigate('/qe')} className="p-2 hover:bg-gray-200 rounded-full"><ArrowLeft /></button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">QC Review: {audit.site_name}</h1>
          <p className="text-sm text-gray-500">Edit the AI analysis below to correct errors.</p>
        </div>
      </div>

      {/* Table */}
      <div className="max-w-7xl mx-auto bg-white rounded-xl shadow-lg overflow-hidden border border-gray-200">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase">
            <tr>
              <th className="px-6 py-4 w-12">No</th>
              <th className="px-6 py-4 w-1/4">Criteria</th>
              <th className="px-6 py-4 w-1/4">Auditor Findings</th>
              <th className="px-6 py-4 w-1/3 bg-indigo-50/50 text-indigo-700">AI / QE Assessment</th>
              <th className="px-6 py-4 w-24">Evidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {checklist.map((item) => (
              <QEObservationRow 
                key={item.rule_id} 
                item={item} 
                onSave={handleSave} 
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- SUB-COMPONENT: ROW ISOLATION ---
// Moving state here fixes the "One changes all" bug
function QEObservationRow({ item, onSave }) {
  const [isEditing, setIsEditing] = useState(false);
  const ai = item.ai_analysis_json || {};
  
  // Local State for this specific row only
  const [editForm, setEditForm] = useState({
    ai_observation: ai.ai_observation || '',
    risk_validation: ai.risk_validation || 'Agreed',
    remedial_action: ai.remedial_action || ''
  });

  // Reset form when data changes (e.g. after save)
  useEffect(() => {
    setEditForm({
      ai_observation: ai.ai_observation || '',
      risk_validation: ai.risk_validation || 'Agreed',
      remedial_action: ai.remedial_action || ''
    });
  }, [item]);

  const handleSaveClick = async () => {
    await onSave(item.obs_id, editForm);
    setIsEditing(false);
  };

  const getImageUrl = (path) => path ? `${api.defaults.baseURL.replace('/api', '')}/${path}` : null;

  return (
    <tr className={isEditing ? "bg-indigo-50 transition duration-300" : "hover:bg-gray-50 transition duration-300"}>
      <td className="px-6 py-4 text-sm text-gray-400 font-bold">{item.s_no}</td>
      <td className="px-6 py-4 text-sm font-medium">
        {item.relevant_criteria}
        <div className="text-xs text-gray-400 mt-1">{item.domain}</div>
      </td>
      
      {/* Auditor Column */}
      <td className="px-6 py-4 text-sm">
        <span className={`px-2 py-0.5 rounded text-xs font-bold border uppercase ${
          item.risk_category === 'Critical' ? 'bg-red-50 text-red-700 border-red-200' : 
          item.risk_category === 'Non-Critical' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 
          'bg-green-50 text-green-700 border-green-200'
        }`}>
          {item.risk_category || 'Pending'}
        </span>
        <div className="text-gray-500 mt-2 text-xs">{item.visual_observation || '-'}</div>
      </td>

      {/* --- EDITABLE AI COLUMN --- */}
      <td className="px-6 py-4 text-sm relative group">
        {isEditing ? (
          <div className="space-y-3 bg-white p-4 rounded-lg shadow-md border border-indigo-200 animate-in fade-in zoom-in-95">
            {/* Validation Dropdown */}
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Validation</label>
              <select 
                className="w-full border border-gray-300 rounded p-1.5 text-xs bg-gray-50 focus:ring-2 focus:ring-indigo-500 outline-none"
                value={editForm.risk_validation}
                onChange={e => setEditForm({...editForm, risk_validation: e.target.value})}
              >
                <option value="Agreed">Agreed</option>
                <option value="Disagreed (Suggested: Critical)">Disagreed (Critical)</option>
                <option value="Disagreed (Suggested: Non-Critical)">Disagreed (Non-Critical)</option>
                <option value="Disagreed (Suggested: Desirable)">Disagreed (Desirable)</option>
              </select>
            </div>

            {/* Observation Text */}
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Technical Obs</label>
              <textarea 
                className="w-full border border-gray-300 rounded p-2 text-xs h-20 focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                value={editForm.ai_observation}
                onChange={e => setEditForm({...editForm, ai_observation: e.target.value})}
              />
            </div>

            {/* Remedial Action */}
            <div>
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">Remedial Action</label>
              <textarea 
                className="w-full border border-gray-300 rounded p-2 text-xs h-16 focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                value={editForm.remedial_action}
                onChange={e => setEditForm({...editForm, remedial_action: e.target.value})}
              />
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button onClick={() => setIsEditing(false)} className="text-xs text-gray-500 hover:text-gray-800 px-3 py-1 font-medium transition">Cancel</button>
              <button onClick={handleSaveClick} className="bg-indigo-600 text-white text-xs font-bold px-4 py-1.5 rounded hover:bg-indigo-700 flex items-center gap-1 shadow-sm transition transform active:scale-95">
                <Save size={14}/> Save
              </button>
            </div>
          </div>
        ) : (
          // DISPLAY MODE
          <div className="pr-8 relative">
            <div className={`text-xs font-bold px-2 py-0.5 w-fit rounded border mb-2 uppercase tracking-wide ${
              (ai.risk_validation || '').includes("Agreed") ? 'bg-green-100 text-green-700 border-green-200' : 'bg-red-100 text-red-700 border-red-200'
            }`}>
              {ai.risk_validation || "Processing..."}
            </div>
            <p className="text-gray-700 text-xs leading-relaxed mb-2">{ai.ai_observation}</p>
            {ai.remedial_action && <div className="text-indigo-600 text-xs font-medium bg-indigo-50 p-2 rounded border border-indigo-100">💡 {ai.remedial_action}</div>}
            
            {/* Edit Button (Visible on Hover) */}
            <button 
              onClick={() => setIsEditing(true)}
              className="absolute -top-2 right-0 text-gray-300 hover:text-indigo-600 p-2 rounded-full hover:bg-indigo-50 transition opacity-0 group-hover:opacity-100"
              title="Edit Assessment"
            >
              <Edit3 size={16} />
            </button>
          </div>
        )}
      </td>

      {/* Evidence */}
      <td className="px-6 py-4">
        {item.photos && item.photos.length > 0 ? (
          <div className="flex -space-x-2 overflow-hidden py-1">
            {item.photos.slice(0, 3).map((photo, i) => (
              <img key={i} src={getImageUrl(photo)} className="w-10 h-10 object-cover rounded-full border-2 border-white ring-1 ring-gray-200" alt="Evidence" />
            ))}
            {item.photos.length > 3 && (
              <div className="w-10 h-10 rounded-full bg-gray-100 border-2 border-white flex items-center justify-center text-[10px] text-gray-500 font-bold">
                +{item.photos.length - 3}
              </div>
            )}
          </div>
        ) : <span className="text-gray-300 text-xs italic">No Photo</span>}
      </td>
    </tr>
  );
}
