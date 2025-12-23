import { useState, useEffect } from 'react';
import { Camera, ChevronDown, ChevronUp, CheckCircle, Search, MapPin, LogOut, ArrowLeft, Send, X, ZoomIn, Plus, Wifi, WifiOff, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import imageCompression from 'browser-image-compression';
import api from '../api';
import { saveOfflineObservation, getPendingObservations, deleteOfflineObservation } from '../offlineDB';

export default function AuditorDashboard() {
  const navigate = useNavigate();
  
  // User & App State
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || '{}'));
  const [view, setView] = useState('TASKS');
  const [tasks, setTasks] = useState([]);
  const [activeAudit, setActiveAudit] = useState(null);
  const [checklist, setChecklist] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [zoomImage, setZoomImage] = useState(null);

  // --- OFFLINE STATE ---
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSync, setPendingSync] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  // 1. Listen for Network Changes
  useEffect(() => {
    const handleStatusChange = () => {
      setIsOnline(navigator.onLine);
      if (navigator.onLine) checkPendingSync(); // Auto-sync when back online
    };
    window.addEventListener('online', handleStatusChange);
    window.addEventListener('offline', handleStatusChange);
    
    // Check for pending items on load
    checkPendingSync();

    return () => {
      window.removeEventListener('online', handleStatusChange);
      window.removeEventListener('offline', handleStatusChange);
    };
  }, []);

  const checkPendingSync = async () => {
    const pending = await getPendingObservations();
    setPendingSync(pending.length);
  };

  // 2. Load Tasks
  useEffect(() => {
    if (isOnline) fetchTasks();
  }, [user.id, isOnline]);

  const fetchTasks = () => {
    if (user.id) {
      api.get(`/auditor/${user.id}/tasks`)
        .then(res => setTasks(res.data))
        .catch(err => console.error("Failed to load tasks", err));
    }
  };

  // Start Audit
  const handleStartAudit = async (audit) => {
    if (audit.status === 'Completed' || audit.status === 'Under Review') return alert("Audit is locked.");

    setLoading(true);
    try {
      const res = await api.get(`/audit/${audit.audit_id}/checklist`);
      setChecklist(res.data);
      setActiveAudit(audit);
      setView('INSPECTION');
    } catch (err) {
      alert("Failed to load checklist. Ensure you are online to start.");
    } finally {
      setLoading(false);
    }
  };

  // --- THE SYNC ENGINE (Uploads pending items) ---
  const runSync = async () => {
    if (isSyncing || pendingSync === 0) return;
    setIsSyncing(true);
    
    try {
      const pendingItems = await getPendingObservations();
      
      for (const item of pendingItems) {
        // Re-construct FormData
        const formData = new FormData();
        formData.append('audit_id', item.audit_id);
        formData.append('rule_id', item.rule_id);
        formData.append('visual_observation', item.visual_observation);
        formData.append('risk_category', item.risk_category);
        formData.append('compliance_status', item.compliance_status); // SYNC COMPLIANCE
        
        // Append Images (Files are stored as Blobs in IndexedDB)
        if (item.files && item.files.length > 0) {
          item.files.forEach(file => formData.append('site_images', file));
        }

        // Upload
        await api.post('/observation', formData, { headers: { 'Content-Type': 'multipart/form-data' }});
        
        // Delete from Local DB after success
        await deleteOfflineObservation(item.id);
      }
      
      alert("Sync Complete! All offline data uploaded.");
      setPendingSync(0);
      
      // Refresh current checklist if active
      if (activeAudit) {
        const res = await api.get(`/audit/${activeAudit.audit_id}/checklist`);
        setChecklist(res.data);
      }

    } catch (err) {
      console.error(err);
      alert("Sync failed. Check connection and try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  // --- SMART SUBMIT (Handles Online vs Offline) ---
  // Updated to accept 'compliance' parameter
  const handleObservationSubmit = async (ruleId, observation, risk, compliance, files) => {
    setUploadingId(ruleId);
    
    // 1. Compress Images (Always do this first)
    const processedFiles = [];
    if (files && files.length > 0) {
      for (const file of files) {
        const options = { maxSizeMB: 0.5, maxWidthOrHeight: 1280, useWebWorker: true };
        const compressed = await imageCompression(file, options);
        processedFiles.push(compressed);
      }
    }

    // 2. OFFLINE MODE
    if (!isOnline) {
      try {
        const offlineData = {
          audit_id: activeAudit.audit_id,
          rule_id: ruleId,
          visual_observation: observation,
          risk_category: risk,
          compliance_status: compliance, // SAVE OFFLINE
          files: processedFiles, // Store blob array
          timestamp: Date.now()
        };
        
        await saveOfflineObservation(offlineData);
        
        // Update UI locally to show "Saved (Offline)"
        setChecklist(prev => prev.map(item => {
          if (item.rule_id === ruleId) {
            return {
              ...item,
              status: 'offline-pending', // Special status color
              visual_observation: observation,
              risk_category: risk,
              compliance_status: compliance, // Update UI
              // Generate temp preview URLs for the gallery
              photos: [...(item.photos || []), ...processedFiles.map(f => URL.createObjectURL(f))] 
            };
          }
          return item;
        }));

        setPendingSync(prev => prev + 1);
      } catch (err) {
        alert("Offline save failed.");
      } finally {
        setUploadingId(null);
      }
      return;
    }

    // 3. ONLINE MODE (Standard Upload)
    try {
      const formData = new FormData();
      formData.append('audit_id', activeAudit.audit_id);
      formData.append('rule_id', ruleId);
      formData.append('visual_observation', observation);
      formData.append('risk_category', risk);
      formData.append('compliance_status', compliance); // SAVE ONLINE
      processedFiles.forEach(f => formData.append('site_images', f));

      const res = await api.post('/observation', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setChecklist(prev => prev.map(item => {
        if (item.rule_id === ruleId) {
          const updatedPhotos = item.photos || [];
          if (res.data.images) updatedPhotos.push(...res.data.images);
          return {
            ...item,
            status: 'completed',
            visual_observation: observation,
            risk_category: risk,
            compliance_status: compliance, // Update UI
            photos: updatedPhotos
          };
        }
        return item;
      }));

    } catch (err) {
      alert("Upload failed. Try again.");
    } finally {
      setUploadingId(null);
    }
  };

  // Finalize
  const handleFinalize = async () => {
    if (pendingSync > 0) return alert("You have offline items pending. Please sync first!");
    
    const pendingCount = checklist.filter(i => i.status !== 'completed').length;
    if (pendingCount > 0) { if(!window.confirm(`Submit with ${pendingCount} pending?`)) return; }
    try {
      setLoading(true);
      await api.post(`/audit/${activeAudit.audit_id}/complete`);
      alert("Submitted! 🚀");
      setView('TASKS');
      fetchTasks();
    } catch (err) { alert("Failed."); } 
    finally { setLoading(false); }
  };

  const completedCount = checklist.filter(i => i.status === 'completed').length;
  const progressPercent = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-gray-100 pb-24">
      
      {/* ZOOM MODAL */}
      {zoomImage && (
        <div className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-2" onClick={() => setZoomImage(null)}>
          <button className="absolute top-4 right-4 text-white bg-gray-800 p-2 rounded-full z-[101]"><X size={24} /></button>
          <img src={zoomImage} alt="Zoomed" className="max-w-full max-h-screen object-contain rounded" onClick={(e) => e.stopPropagation()} />
        </div>
      )}

      {/* HEADER */}
      <header className="bg-slate-900 text-white p-4 sticky top-0 z-50 shadow-md">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            {view === 'INSPECTION' && (
              <button onClick={() => setView('TASKS')} className="p-1 hover:bg-slate-800 rounded"><ArrowLeft size={20} /></button>
            )}
            <div>
              <h1 className="font-bold text-lg">{view === 'TASKS' ? 'My Assignments' : activeAudit?.site_name}</h1>
              {view === 'INSPECTION' && <p className="text-xs text-blue-300 font-medium">{completedCount} / {checklist.length} Done ({progressPercent}%)</p>}
            </div>
          </div>
          
          {/* OFFLINE INDICATOR */}
          <div className="flex items-center gap-3">
            {isOnline ? (
               pendingSync > 0 ? (
                 <button onClick={runSync} className="flex items-center gap-1 bg-yellow-500 text-black text-xs font-bold px-3 py-1.5 rounded-full animate-pulse shadow-lg border border-yellow-300">
                   <RefreshCw size={14} className={isSyncing ? "animate-spin" : ""} /> Sync ({pendingSync})
                 </button>
               ) : <span className="text-green-400 flex items-center gap-1 text-xs"><Wifi size={16}/> Online</span>
            ) : (
               <span className="text-red-400 flex items-center gap-1 text-xs font-bold bg-red-900/30 px-2 py-1 rounded"><WifiOff size={16}/> Offline</span>
            )}
            <button onClick={() => { sessionStorage.removeItem('user'); navigate('/'); }} className="text-slate-400 hover:text-white"><LogOut size={20} /></button>
          </div>
        </div>
        
        {view === 'INSPECTION' && (
          <div className="h-1 w-full bg-slate-800 mt-4 rounded-full overflow-hidden">
             <div className={`h-full transition-all duration-500 ${progressPercent === 100 ? 'bg-green-500' : 'bg-blue-500'}`} style={{ width: `${progressPercent}%` }}></div>
          </div>
        )}
      </header>

      {/* VIEW: TASKS */}
      {view === 'TASKS' && (
        <div className="p-4 space-y-4">
          {tasks.length === 0 ? <div className="text-center text-gray-400 mt-20">No pending audits.</div> : tasks.map(task => (
            <div key={task.audit_id} onClick={() => handleStartAudit(task)} className={`p-5 rounded-xl shadow-sm border border-gray-200 transition-transform ${task.status === 'Completed' || task.status === 'Under Review' ? 'bg-gray-50 opacity-75' : 'bg-white active:scale-95'}`}>
              <div className="flex justify-between items-start">
                <div><h3 className="font-bold text-gray-800 text-lg">{task.site_name}</h3><p className="text-sm text-gray-500 mt-1 flex items-center gap-1"><MapPin size={14} /> ID: #{task.audit_id}</p></div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold border uppercase ${task.status === 'Completed' ? 'bg-green-100 text-green-700' : task.status === 'Under Review' ? 'bg-orange-100 text-orange-700' : 'bg-yellow-100 text-yellow-700'}`}>{task.status}</span>
              </div>
              {task.status !== 'Completed' && task.status !== 'Under Review' && <div className="mt-4 flex items-center justify-between text-sm text-gray-600 border-t pt-3"><span>{task.total_rules} Items</span><span className="text-blue-600 font-bold">Start →</span></div>}
            </div>
          ))}
        </div>
      )}

      {/* VIEW: INSPECTION */}
      {view === 'INSPECTION' && (
        <div className="p-4">
          <div className="mb-4 relative">
            <Search className="absolute left-3 top-3.5 text-gray-400" size={18} />
            <input type="text" placeholder="Search..." className="w-full pl-10 p-3 rounded-lg border border-gray-300 shadow-sm outline-none" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
          </div>
          {loading && <div className="text-center py-10 text-gray-500">Loading...</div>}
          <div className="space-y-3 mb-20">
            {checklist.filter(item => (item.relevant_criteria || '').toLowerCase().includes(searchTerm.toLowerCase())).map(item => (
                <ChecklistItem key={item.rule_id} item={item} isUploading={uploadingId === item.rule_id} onSubmit={handleObservationSubmit} onZoom={(url) => setZoomImage(url)} />
            ))}
          </div>
          <div className="fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-gray-200 shadow-lg z-40">
            <div className="max-w-md mx-auto">
              <button onClick={handleFinalize} disabled={loading} className={`w-full font-bold py-4 rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all ${progressPercent === 100 ? 'bg-green-600 text-white' : 'bg-slate-900 text-white'}`}>
                {loading ? 'Submitting...' : <><Send size={20} /> {progressPercent === 100 ? 'Finalize Report' : `Submit (${checklist.length - completedCount} Pending)`}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// --- SUB-COMPONENT: CHECKLIST ITEM ---
function ChecklistItem({ item, onSubmit, isUploading, onZoom }) {
  const [isOpen, setIsOpen] = useState(false);
  const [risk, setRisk] = useState(item.risk_category || 'Desirable');
  const [compliance, setCompliance] = useState(item.compliance_status || null); // NEW STATE
  const [obs, setObs] = useState(item.visual_observation || '');
  const [existingPhotos, setExistingPhotos] = useState(item.photos || []); 
  const [newFiles, setNewFiles] = useState([]); 
  const [previews, setPreviews] = useState([]); 

  useEffect(() => {
    setRisk(item.risk_category || 'Desirable');
    setCompliance(item.compliance_status || null);
    setObs(item.visual_observation || '');
    setExistingPhotos(item.photos || []);
    setNewFiles([]);
    setPreviews([]);
  }, [item]);

  const handleSubmit = () => {
    // 1. Validation: Compliance Must be selected
    if (!compliance) return alert("Please specify Compliance (Yes/No).");
    
    // 2. Validation: If Non-Compliant, Obs + Photo required
    const hasPhotos = existingPhotos.length > 0 || newFiles.length > 0;
    if (compliance === 'No' && (!obs || !hasPhotos)) return alert("For Non-Compliance, observation and photo are required.");

    // 3. Submit
    onSubmit(item.rule_id, obs, risk, compliance, newFiles);
    setIsOpen(false); 
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    setNewFiles(prev => [...prev, ...files]);
    const newPreviews = files.map(file => URL.createObjectURL(file));
    setPreviews(prev => [...prev, ...newPreviews]);
  };

  const removeNewFile = (idx) => {
    setNewFiles(prev => prev.filter((_, i) => i !== idx));
    setPreviews(prev => prev.filter((_, i) => i !== idx));
  };

  const getImageUrl = (path) => {
    if (path.startsWith('blob:')) return path; // Offline blob
    return `${api.defaults.baseURL.replace('/api', '')}/${path}`; // Server path
  };

  const showBigButton = existingPhotos.length === 0 && newFiles.length === 0;

  // Visual feedback for offline items
  const isOfflinePending = item.status === 'offline-pending';

  return (
    <div className={`bg-white rounded-lg shadow-sm border transition-all ${
      item.status === 'completed' ? 'border-green-500 ring-1 ring-green-100' : 
      isOfflinePending ? 'border-yellow-500 ring-1 ring-yellow-100' : 'border-gray-200'
    }`}>
      <div onClick={() => setIsOpen(!isOpen)} className="p-4 flex items-center justify-between cursor-pointer select-none">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
            item.status === 'completed' ? 'bg-green-500 text-white' : 
            isOfflinePending ? 'bg-yellow-500 text-white' : 'bg-gray-200 text-gray-600'
          }`}>
            {item.status === 'completed' ? <CheckCircle size={16} /> : isOfflinePending ? <WifiOff size={14}/> : item.s_no}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-gray-900 truncate">{item.relevant_criteria}</p>
            <div className="flex gap-2 text-xs items-center mt-1">
                <span className="text-gray-500">{item.domain}</span>
                {compliance && (
                    <span className={`font-bold px-1.5 py-0.5 rounded ${compliance === 'Yes' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {compliance === 'Yes' ? 'COMPLIANT' : 'NON-COMPLIANT'}
                    </span>
                )}
            </div>
          </div>
        </div>
        {isOpen ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
      </div>

      {isOpen && (
        <div className="px-4 pb-4 pt-0">
          <div className="bg-blue-50 p-3 rounded text-xs text-blue-800 mb-4 border border-blue-100"><strong>Ref: {item.applicable_standards}</strong><br/>{item.relevant_criteria}</div>
          <div className="space-y-4">
            
            {/* 1. COMPLIANCE BUTTONS */}
            <div>
                <label className="text-xs font-bold text-gray-500 uppercase">Is Compliant?</label>
                <div className="flex gap-3 mt-1">
                    <button 
                        onClick={() => setCompliance('Yes')}
                        className={`flex-1 py-3 rounded-md border font-bold transition ${
                            compliance === 'Yes' 
                            ? 'bg-green-600 text-white border-green-700 shadow-inner' 
                            : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                        }`}
                    >
                        YES
                    </button>
                    <button 
                        onClick={() => setCompliance('No')}
                        className={`flex-1 py-3 rounded-md border font-bold transition ${
                            compliance === 'No' 
                            ? 'bg-red-600 text-white border-red-700 shadow-inner' 
                            : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
                        }`}
                    >
                        NO
                    </button>
                </div>
            </div>

            {/* 2. RISK LEVEL (Disabled if Compliant) */}
            <div className={`transition-opacity duration-300 ${compliance === 'Yes' ? 'opacity-40 pointer-events-none grayscale' : ''}`}>
              <label className="text-xs font-bold text-gray-500 uppercase">Risk Level</label>
              <div className="flex gap-2 mt-1 flex-wrap">
                {['Desirable', 'Non-Critical', 'Critical', 'Ultra-Critical'].map(r => (
                  <button key={r} onClick={() => setRisk(r)} className={`flex-1 py-2.5 px-2 text-[10px] sm:text-xs rounded-md border font-bold transition whitespace-nowrap ${
                    risk === r ? (
                      r === 'Ultra-Critical' ? 'bg-purple-700 text-white border-purple-800' :
                      r === 'Critical' ? 'bg-red-600 text-white border-red-700' : 
                      r === 'Non-Critical' ? 'bg-yellow-500 text-white border-yellow-600' : 
                      'bg-green-600 text-white border-green-700'
                    ) : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}>
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-gray-500 uppercase">Observation</label>
              <textarea className="w-full border border-gray-300 rounded-lg p-3 text-sm outline-none mt-1" rows={3} placeholder="Describe..." value={obs} onChange={e => setObs(e.target.value)} />
            </div>
            
            <div>
              <label className="text-xs font-bold text-gray-500 uppercase">Evidence</label>
              {showBigButton ? (
                <div className="mt-2">
                  <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" id={`big-cam-${item.rule_id}`} />
                  <label htmlFor={`big-cam-${item.rule_id}`} className="flex flex-col items-center justify-center gap-2 w-full py-6 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:bg-gray-50 cursor-pointer transition active:scale-95">
                    <Camera size={28} />
                    <span className="text-sm font-medium">Take Evidence Photo</span>
                  </label>
                </div>
              ) : (
                <div className="flex gap-2 overflow-x-auto py-2 mt-1 scrollbar-hide">
                  {existingPhotos.map((url, idx) => (
                    <div key={`srv-${idx}`} className="relative w-24 h-24 flex-shrink-0 group cursor-pointer" onClick={() => onZoom(getImageUrl(url))}>
                      <img src={getImageUrl(url)} className="w-full h-full object-cover rounded border border-gray-300" />
                      <div className="absolute top-0 right-0 bg-green-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-bl shadow-sm z-10">SAVED</div>
                    </div>
                  ))}
                  {previews.map((url, idx) => (
                    <div key={`loc-${idx}`} className="relative w-24 h-24 flex-shrink-0 group cursor-pointer" onClick={() => onZoom(url)}>
                      <img src={url} className="w-full h-full object-cover rounded border border-blue-400 ring-2 ring-blue-100" />
                      <div className="absolute top-0 right-0 bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-bl shadow-sm z-10">NEW</div>
                      <button onClick={(e) => { e.stopPropagation(); removeNewFile(idx); }} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow-md hover:bg-red-600 z-20"><X size={12} /></button>
                    </div>
                  ))}
                  <div className="w-24 h-24 flex-shrink-0">
                    <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" id={`add-cam-${item.rule_id}`} />
                    <label htmlFor={`add-cam-${item.rule_id}`} className="flex flex-col items-center justify-center w-full h-full rounded border-2 border-dashed border-gray-300 text-gray-400 hover:bg-gray-50 hover:border-blue-400 hover:text-blue-500 cursor-pointer transition active:scale-95"><Plus size={24} /><span className="text-[10px] font-bold mt-1">Add</span></label>
                  </div>
                </div>
              )}
            </div>
            <button onClick={handleSubmit} disabled={isUploading} className={`w-full font-bold py-3.5 rounded-lg shadow-md transition ${isOfflinePending ? 'bg-yellow-500 hover:bg-yellow-600 text-black' : 'bg-slate-900 hover:bg-slate-800 text-white'} disabled:opacity-50`}>
              {isUploading ? 'Saving...' : isOfflinePending ? 'Update Offline' : 'Save All Changes'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
