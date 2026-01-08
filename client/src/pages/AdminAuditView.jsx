import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Download, X, Maximize2, CheckCircle, XCircle, AlertTriangle, Bot } from 'lucide-react';
import api from '../api';

export default function AdminAuditView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [audit, setAudit] = useState(null);
  const [checklist, setChecklist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [zoomImage, setZoomImage] = useState(null);

  // Load Data
  const loadData = () => {
    setLoading(true);
    api.get(`/admin/audit/${id}`)
      .then(res => {
        setAudit(res.data.audit);
        setChecklist(res.data.checklist);
        setLoading(false);
      })
      .catch(err => alert("Failed to load data"));
  };

  useEffect(() => { loadData(); }, [id]);

  // Download Report
  const handleDownload = () => {
    window.location.href = `${api.defaults.baseURL.replace('/api', '')}/api/report/${id}`;
  };

  const getImageUrl = (path) => path ? `${api.defaults.baseURL.replace('/api', '')}/${path}` : null;

  // Approval Handlers
  const handleApprove = async () => {
    if (!window.confirm("Approve this audit?")) return;
    await api.post(`/audit/${id}/approve`);
    loadData();
  };

  const handleReject = async () => {
    if (!window.confirm("Reject this audit?")) return;
    await api.post(`/audit/${id}/reject`);
    loadData();
  };

  if (loading) return <div className="p-10 text-center text-gray-500">Loading Report Data...</div>;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      
      {/* Zoom Modal */}
      {zoomImage && (
        <div className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4 cursor-pointer" onClick={() => setZoomImage(null)}>
          <button className="absolute top-5 right-5 text-white bg-gray-800 p-2 rounded-full hover:bg-gray-700"><X size={32} /></button>
          <img src={zoomImage} alt="Full Size" className="max-w-full max-h-[90vh] object-contain rounded shadow-2xl" />
        </div>
      )}

      {/* HEADER */}
      <div className="max-w-7xl mx-auto mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate('/admin')} className="p-2 hover:bg-gray-200 rounded-full transition"><ArrowLeft /></button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-900">{audit.site_name}</h1>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border uppercase tracking-wide ${
                audit.status === 'Completed' ? 'bg-green-100 text-green-700 border-green-200' :
                audit.status === 'Under Review' ? 'bg-orange-100 text-orange-700 border-orange-200' :
                'bg-blue-100 text-blue-700 border-blue-200'
              }`}>
                {audit.status}
              </span>
            </div>
            <p className="text-sm text-gray-500 mt-1">Audit ID: #{audit.audit_id}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {audit.status === 'Under Review' && (
            <>
              <button onClick={handleReject} className="bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 font-bold py-2 px-4 rounded-lg flex items-center gap-2 transition"><XCircle size={18} /> Reject</button>
              <button onClick={handleApprove} className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg flex items-center gap-2 shadow-md transition"><CheckCircle size={18} /> Approve & Publish</button>
            </>
          )}
          {audit.status !== 'Pending' && (
            <button onClick={handleDownload} className="bg-white text-gray-700 border border-gray-300 hover:bg-gray-50 font-bold py-2 px-4 rounded-lg flex items-center gap-2 shadow-sm transition"><Download size={18} /> Word Report</button>
          )}
        </div>
      </div>

      {/* TABLE */}
      <div className="max-w-full mx-auto bg-white rounded-xl shadow-lg overflow-hidden border border-gray-200">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-xs font-bold text-gray-500 uppercase">
                <th className="px-6 py-4 w-12">No</th>
		<th className="px-6 py-4 w-1/5">Area / Domain</th>
                <th className="px-6 py-4 w-1/5">Criteria</th>
                <th className="px-6 py-4 w-24">Compliance</th> {/* NEW COLUMN */}
                <th className="px-6 py-4 w-32">Risk</th>
                <th className="px-6 py-4 w-1/5">Auditor Obs</th>
                <th className="px-6 py-4 w-1/4 bg-blue-50/50">
                  <div className="flex items-center gap-1 text-blue-700"><Bot size={14}/> AI Assessment</div>
                </th>
                <th className="px-6 py-4 w-1/3">Evidence Gallery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {checklist.map((item, index) => {
                const ai = item.ai_analysis_json || {};
                
                return (
                  <tr key={index} className="hover:bg-blue-50/20 transition">
                    <td className="px-6 py-4 text-sm font-bold text-gray-400">{item.s_no}</td>
                    
		    <td className="px-6 py-4">
		      <div className="font-bold text-gray-700">{item.areas}</div> {/* NEW DATA */}
                      <div className="text-xs text-gray-500 mt-1">{item.domain}</div>
                    </td>
                   
                    <td className="px-6 py-4">
                      <div className="font-medium text-gray-900 text-sm">{item.relevant_criteria}</div>
                      <div className="text-xs text-blue-600 mt-1">{item.applicable_standards}</div>
                    </td>

                    {/* NEW: COMPLIANCE STATUS */}
                    <td className="px-6 py-4">
                       <span className={`px-2 py-1 rounded text-[10px] font-bold border uppercase tracking-wide ${
                        item.compliance_status === 'Yes' ? 'bg-green-100 text-green-700 border-green-200' :
                        item.compliance_status === 'No' ? 'bg-red-100 text-red-700 border-red-200' :
                        'bg-gray-100 text-gray-400 border-gray-200'
                      }`}>
                        {item.compliance_status === 'Yes' ? 'COMPLIANT' : item.compliance_status === 'No' ? 'NON-COMPLIANT' : '-'}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      {/* --- RISK BADGE --- */}
                      <span className={`px-2 py-1 rounded text-xs font-bold border ${
                        item.risk_category === 'Ultra-Critical' ? 'bg-purple-100 text-purple-700 border-purple-200' :
                        item.risk_category === 'Critical' ? 'bg-red-50 text-red-700 border-red-200' :
                        item.risk_category === 'Non-Critical' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                        item.risk_category === 'Desirable' ? 'bg-green-50 text-green-700 border-green-200' :
                        'bg-gray-100 text-gray-500 border-gray-200'
                      }`}>
                        {item.risk_category || 'Pending'}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-sm text-gray-700">
                      {item.visual_observation || <span className="text-gray-400 italic">-</span>}
                    </td>

                    <td className="px-6 py-4 text-sm bg-blue-50/30">
                      {ai.ai_observation ? (
                        <div className="space-y-2">
                          <div className={`text-xs font-bold px-2 py-0.5 w-fit rounded border ${
                            ai.risk_validation?.includes("Agreed") ? 'bg-green-100 text-green-700 border-green-200' : 'bg-red-100 text-red-700 border-red-200'
                          }`}>
                            {ai.risk_validation || "Analysis Done"}
                          </div>
                          <p className="text-xs text-gray-600 leading-snug">{ai.ai_observation}</p>
                          {ai.remedial_action && (
                            <p className="text-[10px] text-blue-600 font-medium">💡 Fix: {ai.remedial_action}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400 flex items-center gap-1"><Bot size={12}/> Processing...</span>
                      )}
                    </td>

                    {/* --- EVIDENCE GALLERY --- */}
                    <td className="px-6 py-4">
                      {item.photos && item.photos.length > 0 ? (
                        <div className="flex flex-wrap gap-4"> 
                          {item.photos.map((photoPath, idx) => (
                            <div 
                              key={idx} 
                              className="relative flex-shrink-0 w-64 h-64 cursor-pointer rounded-xl border border-gray-200 group shadow-md bg-gray-100"
                              onClick={() => setZoomImage(getImageUrl(photoPath))}
                            >
                              <img 
                                src={getImageUrl(photoPath)} 
                                className="h-full w-full object-cover rounded-xl" 
                                alt={`Ev ${idx+1}`} 
                              />
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition rounded-xl flex items-center justify-center">
                                <Maximize2 className="text-white opacity-0 group-hover:opacity-100 drop-shadow-md scale-150" size={32} />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : <span className="text-gray-300 text-xs">No Photo</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
