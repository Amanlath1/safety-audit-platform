import { useState, useEffect } from 'react';
import { Camera, ChevronDown, ChevronUp, CheckCircle, Search, MapPin, LogOut, ArrowLeft, Send, X, Wifi, WifiOff, RefreshCw, Image as ImageIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import imageCompression from 'browser-image-compression';
import api from '../api';
import { saveOfflineObservation, getPendingObservations, deleteOfflineObservation } from '../offlineDB';

export default function AuditorDashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || '{}'));
  const [view, setView] = useState('TASKS');
  const [tasks, setTasks] = useState([]);
  const [activeAudit, setActiveAudit] = useState(null);
  const [checklist, setChecklist] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [zoomImage, setZoomImage] = useState(null);

  // Offline State
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSync, setPendingSync] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    const handleStatusChange = () => {
      setIsOnline(navigator.onLine);
      if (navigator.onLine) checkPendingSync();
    };
    window.addEventListener('online', handleStatusChange);
    window.addEventListener('offline', handleStatusChange);
    checkPendingSync();
    return () => window.removeEventListener('online', handleStatusChange);
  }, []);

  const checkPendingSync = async () => {
    const pending = await getPendingObservations();
    setPendingSync(pending.length);
  };

  useEffect(() => { if (isOnline) fetchTasks(); }, [user.id, isOnline]);

  const fetchTasks = () => {
    if (user.id) {
      api.get(`/auditor/${user.id}/tasks`).then(res => setTasks(res.data));
    }
  };

  const handleStartAudit = async (audit) => {
    if (audit.status === 'Completed' || audit.status === 'Under Review') return alert("Audit is locked.");
    setLoading(true);
    try {
      const res = await api.get(`/audit/${audit.audit_id}/checklist`);
      setChecklist(res.data);
      setActiveAudit(audit);
      setView('INSPECTION');
    } catch (err) { alert("Failed to load checklist."); } 
    finally { setLoading(false); }
  };

  // --- SYNC ENGINE ---
  const runSync = async () => {
    if (isSyncing || pendingSync === 0) return;
    setIsSyncing(true);
    try {
      const pendingItems = await getPendingObservations();
      for (const item of pendingItems) {
        const formData = new FormData();
        formData.append('audit_id', item.audit_id);
        formData.append('rule_id', item.rule_id);
        formData.append('visual_observation', item.visual_observation);
        formData.append('risk_category', item.risk_category);
        formData.append('compliance_status', item.compliance_status);
        if (item.files && item.files.length > 0) {
          item.files.forEach(file => formData.append('site_images', file));
        }
        await api.post('/observation', formData, { headers: { 'Content-Type': 'multipart/form-data' }});
        await deleteOfflineObservation(item.id);
      }
      alert("Sync Complete!");
      setPendingSync(0);
      if (activeAudit) {
        const res = await api.get(`/audit/${activeAudit.audit_id}/checklist`);
        setChecklist(res.data);
      }
    } catch (err) { alert("Sync failed."); } 
    finally { setIsSyncing(false); }
  };

  // --- SUBMIT HANDLER ---
  const handleObservationSubmit = async (ruleId, observation, risk, compliance, files) => {
    setUploadingId(ruleId);
    
    // Compress
    const processedFiles = [];
    if (files && files.length > 0) {
      for (const file of files) {
        const compressed = await imageCompression(file, { maxSizeMB: 0.5, maxWidthOrHeight: 1280, useWebWorker: true });
        processedFiles.push(compressed);
      }
    }

    // 1. OFFLINE MODE
    if (!isOnline) {
      try {
        const offlineData = {
          audit_id: activeAudit.audit_id,
          rule_id: ruleId,
          visual_observation: observation,
          risk_category: risk,
          compliance_status: compliance,
          files: processedFiles,
          timestamp: Date.now()
        };
        await saveOfflineObservation(offlineData);
        
        setChecklist(prev => prev.map(item => {
          if (item.rule_id === ruleId) {
            const serverPhotos = (item.photos || []).filter(p => !p.startsWith('blob:'));
            const newBlobUrls = processedFiles.map(f => URL.createObjectURL(f));
            return {
              ...item,
              status: 'offline-pending',
              visual_observation: observation,
              risk_category: risk,
              compliance_status: compliance,
              photos: [...serverPhotos, ...newBlobUrls]
            };
          }
          return item;
        }));
        setPendingSync(prev => prev + 1);
      } catch (err) { alert("Offline save failed."); } 
      finally { setUploadingId(null); }
      return;
    }

    // 2. ONLINE MODE
    try {
      const formData = new FormData();
      formData.append('audit_id', activeAudit.audit_id);
      formData.append('rule_id', ruleId);
      formData.append('visual_observation', observation);
      formData.append('risk_category', risk);
      formData.append('compliance_status', compliance);
      processedFiles.forEach(f => formData.append('site_images', f));

      const res = await api.post('/observation', formData, { headers: { 'Content-Type': 'multipart/form-data' }});

      setChecklist(prev => prev.map(item => {
        if (item.rule_id === ruleId) {
          const existing = (item.photos || []).filter(p => !p.startsWith('blob:'));
          const newlySaved = res.data.images || [];
          return {
            ...item,
            status: 'completed',
            visual_observation: observation,
            risk_category: risk,
            compliance_status: compliance,
            photos: [...existing, ...newlySaved]
          };
        }
        return item;
      }));
    } catch (err) { alert("Upload failed."); } 
    finally { setUploadingId(null); }
  };

  // --- DELETE PHOTO HANDLER ---
  const handleDeletePhoto = async (ruleId, photoUrl, isBlob) => {
    if (!window.confirm("Delete this photo?")) return;

    if (isBlob) {
      // Offline/Local delete
      setChecklist(prev => prev.map(item => {
        if (item.rule_id === ruleId) {
          return { ...item, photos: item.photos.filter(p => p !== photoUrl) };
        }
        return item;
      }));
    } else {
      // Online/Server delete
      try {
        await api.delete('/observation/photo', { data: { photo_url: photoUrl, obs_id: activeAudit.audit_id } });
        setChecklist(prev => prev.map(item => {
          if (item.rule_id === ruleId) {
            return { ...item, photos: item.photos.filter(p => p !== photoUrl) };
          }
          return item;
        }));
      } catch (err) {
        alert("Could not delete from server."); 
      }
    }
  };

  // --- UPDATED FINALIZE HANDLER (BLOCKS INCOMPLETE) ---
  const handleFinalize = async () => {
      // 1. Block if offline items exist
      if (pendingSync > 0) return alert("Please sync offline items first!");

      // 2. Block if any checklist item is not completed
      const pendingCount = checklist.filter(i => i.status !== 'completed').length;
      if (pendingCount > 0) {
          return alert(`Cannot finalize! You have ${pendingCount} pending observations. Please complete all items before submitting.`);
      }

      // 3. Confirm submission
      if(!window.confirm("Are you sure you want to submit this audit? This cannot be undone.")) return;
      
      try {
        await api.post(`/audit/${activeAudit.audit_id}/complete`);
        alert("Submitted Successfully!");
        setView('TASKS');
        fetchTasks();
      } catch (e) { alert("Error submitting audit."); }
  };

  const completedCount = checklist.filter(i => i.status === 'completed').length;
  const progressPercent = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-gray-100 pb-24">
      {zoomImage && (
        <div className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-2" onClick={() => setZoomImage(null)}>
          <button className="absolute top-4 right-4 text-white bg-gray-800 p-2 rounded-full z-[101]"><X size={24} /></button>
          <img src={zoomImage} alt="Zoomed" className="max-w-full max-h-screen object-contain rounded" />
        </div>
      )}

      {/* HEADER */}
      <header className="bg-slate-900 text-white p-4 sticky top-0 z-50 shadow-md">
        <div className="flex justify-between items-center">
            <div className="flex items-center gap-3">
                {view === 'INSPECTION' && <button onClick={() => setView('TASKS')}><ArrowLeft/></button>}
                <h1 className="font-bold">{view === 'TASKS' ? 'My Audits' : activeAudit?.site_name}</h1>
            </div>
            
            <div className="flex items-center gap-4">
                {isOnline ? (
                    pendingSync > 0 ? (
                        <button onClick={runSync} className="text-yellow-400 font-bold flex items-center gap-1">
                             <RefreshCw size={14} className={isSyncing ? "animate-spin" : ""} /> Sync ({pendingSync})
                        </button>
                    ) : (
                        <div className="flex items-center gap-1 text-green-400 text-xs">
                             <Wifi size={16}/> <span className="hidden sm:inline">Online</span>
                        </div>
                    )
                ) : (
                    <div className="flex items-center gap-1 text-red-400 text-xs">
                         <WifiOff size={16}/> <span className="hidden sm:inline">Offline</span>
                    </div>
                )}
                
                <button 
                  onClick={() => { sessionStorage.removeItem('user'); navigate('/'); }} 
                  className="text-slate-400 hover:text-white transition-colors"
                  title="Logout"
                >
                  <LogOut size={20} />
                </button>
            </div>
        </div>
      </header>

      {/* VIEWS */}
      {view === 'TASKS' && (
        <div className="p-4 space-y-4">
          {tasks.map(task => (
             <div key={task.audit_id} onClick={() => handleStartAudit(task)} className="p-4 bg-white rounded shadow border">
                <h3 className="font-bold">{task.site_name}</h3>
                <span className="text-xs bg-gray-100 px-2 py-1 rounded">{task.status}</span>
             </div>
          ))}
        </div>
      )}

      {view === 'INSPECTION' && (
        <div className="p-4 mb-20 space-y-3">
            {checklist.filter(i => i.relevant_criteria.toLowerCase().includes(searchTerm.toLowerCase())).map(item => (
                <ChecklistItem 
                    key={item.rule_id} 
                    item={item} 
                    isUploading={uploadingId === item.rule_id} 
                    onSubmit={handleObservationSubmit} 
                    onDeletePhoto={handleDeletePhoto}
                    onZoom={setZoomImage} 
                />
            ))}
            <div className="fixed bottom-0 left-0 w-full p-4 bg-white border-t">
                {/* Button is disabled visually if incomplete, but handleFinalize also blocks logic */}
                <button 
                    onClick={handleFinalize} 
                    className={`w-full py-3 rounded font-bold transition-colors ${
                        completedCount === checklist.length 
                        ? 'bg-slate-900 text-white hover:bg-slate-800' 
                        : 'bg-gray-400 text-gray-100 cursor-not-allowed'
                    }`}
                >
                    {completedCount === checklist.length ? 'Finalize Audit' : `Complete All Items (${checklist.length - completedCount} Left)`}
                </button>
            </div>
        </div>
      )}
    </div>
  );
}

// --- UPDATED CHECKLIST ITEM (With Headings) ---
function ChecklistItem({ item, onSubmit, onDeletePhoto, isUploading, onZoom }) {
  const [isOpen, setIsOpen] = useState(false);
  const [risk, setRisk] = useState(item.risk_category || item.default_risk_category || 'Desirable');
  const [compliance, setCompliance] = useState(item.compliance_status || null);
  const [obs, setObs] = useState(item.visual_observation || '');
  const [newFiles, setNewFiles] = useState([]);
  const [previews, setPreviews] = useState([]);

  useEffect(() => {
    setRisk(item.risk_category || item.default_risk_category || 'Desirable');
    setCompliance(item.compliance_status || null);
    setObs(item.visual_observation || '');
    setNewFiles([]); 
    setPreviews([]);
  }, [item]);

  const handleSubmit = () => {
    const hasPhoto = (item.photos && item.photos.length > 0) || newFiles.length > 0;
    if (!obs || !compliance || !hasPhoto) return alert("Observation, Compliance, and Photo are mandatory.");
    onSubmit(item.rule_id, obs, risk, compliance, newFiles);
    setIsOpen(false);
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    setNewFiles(prev => [...prev, ...files]);
    setPreviews(prev => [...prev, ...files.map(f => URL.createObjectURL(f))]);
  };

  const removeNewFile = (idx) => {
    setNewFiles(prev => prev.filter((_, i) => i !== idx));
    setPreviews(prev => prev.filter((_, i) => i !== idx));
  };

  const getImageUrl = (path) => path.startsWith('blob:') ? path : `${api.defaults.baseURL.replace('/api', '')}/${path}`;

  return (
    <div className={`bg-white rounded shadow-sm border ${item.status === 'completed' ? 'border-green-500' : 'border-gray-200'}`}>
      <div onClick={() => setIsOpen(!isOpen)} className="p-4 flex justify-between items-start cursor-pointer">
        <div className="flex gap-3">
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${item.status==='completed'?'bg-green-500 text-white':'bg-gray-200'}`}>{item.s_no}</div>
            <div><p className="font-medium text-sm leading-snug">{item.relevant_criteria}</p></div>
        </div>
        {isOpen ? <ChevronUp size={20}/> : <ChevronDown size={20}/>}
      </div>

      {isOpen && (
        <div className="p-4 pt-0 space-y-4">
            <div className="bg-blue-50 p-2 text-sm text-blue-800 rounded"><strong>Standard:</strong> {item.applicable_standards}</div>
            
            {/* COMPLIANCE SECTION WITH HEADING */}
            <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Compliance Status</label>
                <div className="flex gap-2">
                    {['Yes','No'].map(c => <button key={c} onClick={()=>setCompliance(c)} className={`flex-1 py-2 border rounded ${compliance===c?'bg-slate-800 text-white':'bg-white'}`}>{c}</button>)}
                </div>
            </div>

            {/* RISK SECTION WITH HEADING */}
            <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Risk Level</label>
                <div className="grid grid-cols-2 gap-2">
                    {['Desirable','Non-Critical','Critical','Ultra-Critical'].map(r => <button key={r} onClick={()=>setRisk(r)} className={`py-1 text-xs border rounded ${risk===r?'bg-blue-600 text-white':'bg-white'}`}>{r}</button>)}
                </div>
            </div>

            <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Observation</label>
                <textarea value={obs} onChange={e=>setObs(e.target.value)} className="w-full border p-2 rounded" placeholder="Type observation here..." />
            </div>

            <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Evidence Photos</label>
                <div className="flex gap-2 overflow-x-auto py-2">
                    {/* EXISTING PHOTOS */}
                    {(item.photos || []).map((url, i) => (
                        <div key={url} className="relative flex-shrink-0 w-20 h-20">
                            <img src={getImageUrl(url)} onClick={() => onZoom(getImageUrl(url))} className="w-full h-full object-cover rounded border" />
                            <button onClick={(e) => { e.stopPropagation(); onDeletePhoto(item.rule_id, url, url.startsWith('blob:')); }} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1 shadow z-10"><X size={12}/></button>
                        </div>
                    ))}
                    
                    {/* NEW PREVIEWS */}
                    {previews.map((url, i) => (
                        <div key={i} className="relative flex-shrink-0 w-20 h-20">
                            <img src={url} className="w-full h-full object-cover rounded border border-blue-500" />
                            <button onClick={()=>removeNewFile(i)} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-1"><X size={12}/></button>
                        </div>
                    ))}

                    <label className="w-20 h-20 flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded cursor-pointer bg-gray-50 hover:bg-gray-100">
                        <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
                        <Camera className="text-gray-500" />
                        <span className="text-[9px] font-bold text-gray-500 mt-1">Camera</span>
                    </label>

                    <label className="w-20 h-20 flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded cursor-pointer bg-gray-50 hover:bg-gray-100">
                        <input type="file" accept="image/*" multiple onChange={handleFileChange} className="hidden" />
                        <ImageIcon className="text-gray-400" />
                        <span className="text-[9px] font-bold text-gray-400 mt-1">Gallery</span>
                    </label>
                </div>
            </div>

            <button onClick={handleSubmit} disabled={isUploading} className="w-full bg-slate-900 text-white py-3 rounded font-bold">
                {isUploading ? 'Saving...' : 'Save'}
            </button>
        </div>
      )}
    </div>
  );
}
