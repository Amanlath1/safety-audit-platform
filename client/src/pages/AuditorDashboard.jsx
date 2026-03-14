import { useState, useEffect } from 'react';
import { Camera, ChevronDown, ChevronUp, CheckCircle, Search, MapPin, LogOut, ArrowLeft, Send, X, Wifi, WifiOff, RefreshCw, Image as ImageIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
// ✅ ENABLED: Import compression library
import imageCompression from 'browser-image-compression';
import api from '../api';
import { initDB, saveOfflineObservation, getPendingObservations, deleteOfflineObservation } from '../offlineDB';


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
    return () => {
      window.removeEventListener('online', handleStatusChange);
      window.removeEventListener('offline', handleStatusChange);
    };
  }, []);

  const checkPendingSync = async () => {
    try {
      const pending = await getPendingObservations();
      setPendingSync(pending.length);
    } catch (e) {
      console.error('Could not read IndexedDB pending items:', e);
    }
  };

  useEffect(() => { if (isOnline) fetchTasks(); }, [user.id, isOnline]);

  const fetchTasks = () => {
    if (user.id) {
      api.get(`/auditor/${user.id}/tasks`).then(res => setTasks(res.data));
    }
  };

  const handleStartAudit = async (audit) => {
    if (audit.status === 'Completed' || audit.status === 'Under Review') return alert('Audit is locked.');
    setLoading(true);
    try {
      const res = await api.get(`/audit/${audit.audit_id}/checklist`);
      setChecklist(res.data);
      setActiveAudit(audit);
      setView('INSPECTION');
    } catch (err) { alert('Failed to load checklist.'); }
    finally { setLoading(false); }
  };

  // --- SYNC ENGINE ---
  const runSync = async () => {
    if (isSyncing || pendingSync === 0) return;
    setIsSyncing(true);
    let successCount = 0;
    let failCount = 0;
    try {
      const pendingItems = await getPendingObservations();
      for (const item of pendingItems) {
        try {
          const formData = new FormData();
          formData.append('audit_id', item.audit_id);
          formData.append('rule_id', item.rule_id);
          formData.append('visual_observation', item.visual_observation);
          formData.append('risk_category', item.risk_category);
          formData.append('compliance_status', item.compliance_status);
          if (item.files && item.files.length > 0) {
            // NOTE: Do NOT manually set Content-Type here.
            // The browser must set it automatically so it includes the multipart
            // boundary (e.g. multipart/form-data; boundary=----xyz).
            // Without the boundary, the server (multer) cannot parse the body.
            item.files.forEach(file => formData.append('site_images', file));
          }
          // ✅ No Content-Type header — let axios/browser set it with correct boundary
          await api.post('/observation', formData);
          await deleteOfflineObservation(item.id);
          successCount++;
        } catch (itemErr) {
          // Skip failed items so the rest of the queue still syncs
          const errDetail = itemErr?.response?.data?.error || itemErr?.response?.statusText || itemErr.message || 'Unknown error';
          console.error('Sync failed for item rule_id:', item.rule_id, errDetail);
          // Show visible error on mobile (no DevTools available)
          alert(`Item failed (rule ${item.rule_id}): ${errDetail}`);
          failCount++;
        }
      }
      if (failCount === 0) {
        alert(`Sync Complete! ${successCount} item(s) uploaded.`);
      } else {
        alert(`Partial sync: ${successCount} uploaded, ${failCount} failed. Tap Sync to retry.`);
      }
      setPendingSync(failCount);
      if (activeAudit) {
        const res = await api.get(`/audit/${activeAudit.audit_id}/checklist`);
        setChecklist(res.data);
      }
    } catch (err) {
      console.error('Sync engine error:', err.message);
      alert('Sync failed. Check your connection and try again.');
    }
    finally { setIsSyncing(false); }
  };

  // --- SUBMIT HANDLER (With Compression) ---
  const handleObservationSubmit = async (ruleId, observation, risk, compliance, files) => {
    setUploadingId(ruleId);

    // Step 1 — Compress images
    let processedFiles = files || [];
    if (files && files.length > 0) {
      const options = {
        maxSizeMB: 0.2,
        maxWidthOrHeight: 1280,
        useWebWorker: true,
        initialQuality: 0.6,
        fileType: 'image/jpeg'
      };
      try {
        processedFiles = await Promise.all(
          files.map(async (file) => {
            if (file.type && !file.type.startsWith('image/')) return file;
            try {
              const compressedBlob = await imageCompression(file, options);
              return new File([compressedBlob], file.name, { type: compressedBlob.type });
            } catch (e) {
              console.warn('Compression skipped for one file:', e);
              return file;
            }
          })
        );
      } catch (err) {
        console.error('Batch compression failed:', err);
      }
    }

    // Step 2 — Eagerly read ALL blobs into ArrayBuffers RIGHT NOW, while they are
    // guaranteed to be in memory. This prevents "offline save also failed" errors:
    // after a 30-second timeout mobile browsers may release Blob/File memory, so
    // any later call to file.arrayBuffer() (inside saveOfflineObservation) would
    // throw. Pre-reading here means we never touch Blob memory again after this point.
    let storableFiles = [];
    try {
      storableFiles = await Promise.all(
        processedFiles.map(async (file) => {
          const buffer = await file.arrayBuffer();
          return { name: file.name, type: file.type || 'image/jpeg', buffer };
        })
      );
    } catch (readErr) {
      console.error('Failed to read file buffers:', readErr);
      // storableFiles stays [] — observation text/data will still be saved
    }

    // Helper: rebuild File objects from the pre-read buffers for FormData
    const rebuildFiles = () =>
      storableFiles.map(({ name, type, buffer }) => new File([buffer], name, { type }));

    // Helper: write to IndexedDB using the already-read buffers directly (no second
    // arrayBuffer() call — bypasses saveOfflineObservation's conversion step)
    const saveOfflineDirect = async () => {
      const db = await initDB();
      await db.add('pending-observations', {
        audit_id: activeAudit.audit_id,
        rule_id: ruleId,
        visual_observation: observation,
        risk_category: risk,
        compliance_status: compliance,
        files: storableFiles,
        timestamp: Date.now()
      });
    };

    // Helper: update checklist UI to show offline-pending state
    const markOfflinePending = () => {
      const blobUrls = storableFiles.map(({ name, type, buffer }) =>
        URL.createObjectURL(new Blob([buffer], { type }))
      );
      setChecklist(prev => prev.map(item => {
        if (item.rule_id === ruleId) {
          const serverPhotos = (item.photos || []).filter(p => !p.startsWith('blob:'));
          return {
            ...item,
            status: 'offline-pending',
            visual_observation: observation,
            risk_category: risk,
            compliance_status: compliance,
            photos: [...serverPhotos, ...blobUrls]
          };
        }
        return item;
      }));
      setPendingSync(prev => prev + 1);
    };

    // Step 3 — OFFLINE MODE (navigator.onLine is false)
    if (!isOnline) {
      try {
        await saveOfflineDirect();
        markOfflinePending();
      } catch (err) {
        console.error('Offline save failed:', err);
        alert('Offline save failed. Please try again.');
      }
      setUploadingId(null);
      return;
    }

    // Step 4 — ONLINE MODE
    try {
      const formData = new FormData();
      formData.append('audit_id', activeAudit.audit_id);
      formData.append('rule_id', ruleId);
      formData.append('visual_observation', observation);
      formData.append('risk_category', risk);
      formData.append('compliance_status', compliance);
      rebuildFiles().forEach(f => formData.append('site_images', f));

      const res = await api.post('/observation', formData);

      setChecklist(prev => prev.map(item => {
        if (item.rule_id === ruleId) {
          const existing = (item.photos || []).filter(p => !p.startsWith('blob:'));
          return {
            ...item,
            status: 'completed',
            visual_observation: observation,
            risk_category: risk,
            compliance_status: compliance,
            photos: [...existing, ...(res.data.images || [])]
          };
        }
        return item;
      }));
    } catch (err) {
      if (!err.response) {
        // Network error / timeout — buffers already read, save offline safely
        try {
          await saveOfflineDirect();
          markOfflinePending();
          alert('Weak signal detected. Observation saved offline \u2014 tap Sync when connected.');
        } catch (offlineErr) {
          console.error('Offline fallback failed:', offlineErr);
          alert('Save failed. Please check device storage and try again.');
        }
      } else {
        const serverMsg = err?.response?.data?.error || err.message || 'Unknown server error';
        console.error('Upload error:', serverMsg);
        alert(`Upload failed: ${serverMsg}`);
      }
    }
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

  // --- FINALIZE HANDLER ---
  const handleFinalize = async () => {
    if (pendingSync > 0) return alert("Please sync offline items first!");

    const pendingCount = checklist.filter(i => i.status !== 'completed').length;
    if (pendingCount > 0) {
      return alert(`Cannot finalize! You have ${pendingCount} pending observations.`);
    }

    if (!window.confirm("Are you sure you want to submit this audit? This cannot be undone.")) return;

    try {
      await api.post(`/audit/${activeAudit.audit_id}/complete`);
      alert("Submitted Successfully!");
      setView('TASKS');
      fetchTasks();
    } catch (e) { alert("Error submitting audit."); }
  };

  const completedCount = checklist.filter(i => i.status === 'completed').length;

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
            {view === 'INSPECTION' && <button onClick={() => setView('TASKS')}><ArrowLeft /></button>}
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
                  <Wifi size={16} /> <span className="hidden sm:inline">Online</span>
                </div>
              )
            ) : (
              <div className="flex items-center gap-1 text-red-400 text-xs">
                <WifiOff size={16} /> <span className="hidden sm:inline">Offline</span>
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
          {usingCachedChecklist && (
            <div className="bg-yellow-50 border border-yellow-300 text-yellow-800 text-xs px-3 py-2 rounded flex items-center gap-2">
              <WifiOff size={14} />
              <span>Loaded from cache (offline). Observations will be saved offline and synced when connected.</span>
            </div>
          )}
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
            <button
              onClick={handleFinalize}
              className={`w-full py-3 rounded font-bold transition-colors ${completedCount === checklist.length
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

// --- CHECKLIST ITEM (Unchanged Logic, just needs to pass data) ---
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
    const isNA = compliance === 'NA';
    const hasPhoto = (item.photos && item.photos.length > 0) || newFiles.length > 0;

    // VALIDATION
    if (!isNA) {
      if (!obs || !compliance || !hasPhoto) return alert("Observation, Compliance, and Photo are mandatory.");
    } else {
      if (!compliance) return alert("Compliance Status is mandatory.");
    }

    const finalObs = (isNA && !obs) ? "Not Applicable" : obs;

    onSubmit(item.rule_id, finalObs, risk, compliance, newFiles);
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

  const getComplianceStyle = (c) => {
    if (compliance !== c) return 'bg-white text-gray-600 hover:bg-gray-50';
    if (c === 'Yes') return 'bg-green-600 text-white border-green-600 shadow-md';
    if (c === 'No') return 'bg-red-600 text-white border-red-600 shadow-md';
    if (c === 'NA') return 'bg-gray-600 text-white border-gray-600 shadow-md';
  };

  return (
    <div className={`bg-white rounded shadow-sm border ${item.status === 'completed' ? 'border-green-500' : 'border-gray-200'}`}>

      {/* Header */}
      <div onClick={() => setIsOpen(!isOpen)} className="p-4 flex justify-between items-start cursor-pointer hover:bg-gray-50 transition">
        <div className="flex gap-3">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${item.status === 'completed' ? 'bg-green-500 text-white' : 'bg-gray-200 text-gray-600'}`}>
            {item.s_no}
          </div>
          <div>
            <p className="font-medium text-sm leading-snug text-gray-900">{item.relevant_criteria}</p>
            {item.status === 'completed' && <span className="text-[10px] text-green-600 font-bold uppercase tracking-wider">Completed</span>}
          </div>
        </div>
        {isOpen ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
      </div>

      {/* Expanded Form */}
      {isOpen && (
        <div className="p-4 pt-0 space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">

          {/* Info */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="bg-blue-50 p-2 text-xs text-blue-800 rounded border border-blue-100 flex-1">
              <strong>Standard:</strong> {item.applicable_standards}
            </div>
            <div className="bg-purple-50 p-2 text-xs text-purple-800 rounded border border-purple-100 flex-1">
              <strong>Area:</strong> {item.areas || "General"}
            </div>
          </div>

          {/* Compliance */}
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 tracking-wider">Compliance Status</label>
            <div className="flex gap-2">
              {['Yes', 'No', 'NA'].map(c => (
                <button
                  key={c}
                  onClick={() => setCompliance(c)}
                  className={`flex-1 py-2.5 text-sm font-semibold border rounded-lg transition-all active:scale-95 ${getComplianceStyle(c)}`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Risk */}
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 tracking-wider">Risk Level</label>
            <div className="grid grid-cols-2 gap-2">
              {['Desirable', 'Non-Critical', 'Critical', 'Ultra-Critical'].map(r => (
                <button
                  key={r}
                  onClick={() => setRisk(r)}
                  className={`py-2 text-xs font-medium border rounded transition-all ${risk === r
                    ? 'bg-slate-800 text-white border-slate-800 shadow-md'
                    : 'bg-white text-gray-500 hover:bg-gray-50'
                    }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Observation */}
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 tracking-wider">Observation {compliance === 'NA' ? '(Optional)' : ''}</label>
            <textarea
              value={obs}
              onChange={e => setObs(e.target.value)}
              className="w-full border border-gray-300 p-3 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              rows="3"
              placeholder={compliance === 'NA' ? "Optional for NA" : "Describe the issue found..."}
            />
          </div>

          {/* Photos */}
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 tracking-wider">Evidence Photos {compliance === 'NA' ? '(Optional)' : ''}</label>
            <div className="flex gap-2 overflow-x-auto py-2 px-1">
              {/* Existing */}
              {(item.photos || []).map((url, i) => (
                <div key={url} className="relative flex-shrink-0 w-20 h-20 group">
                  <img
                    src={getImageUrl(url)}
                    onClick={() => onZoom(getImageUrl(url))}
                    className="w-full h-full object-cover rounded-lg border border-gray-200 shadow-sm"
                    alt="evidence"
                  />
                  <button
                    onClick={(e) => { e.stopPropagation(); onDeletePhoto(item.rule_id, url, url.startsWith('blob:')); }}
                    className="absolute -top-2 -right-2 bg-white text-red-500 rounded-full p-1 shadow-md border border-gray-100"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}

              {/* New Previews */}
              {previews.map((url, i) => (
                <div key={i} className="relative flex-shrink-0 w-20 h-20">
                  <img src={url} className="w-full h-full object-cover rounded-lg border-2 border-blue-500 shadow-sm" alt="new" />
                  <button
                    onClick={() => removeNewFile(i)}
                    className="absolute -top-2 -right-2 bg-white text-red-500 rounded-full p-1 shadow-md border border-gray-100"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}

              {/* Camera */}
              <label className="flex-shrink-0 w-20 h-20 flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-lg cursor-pointer bg-gray-50 hover:bg-blue-50 hover:border-blue-300 transition-colors">
                <input type="file" accept="image/*" capture="environment" onChange={handleFileChange} className="hidden" />
                <Camera className="text-gray-400 mb-1" size={20} />
                <span className="text-[9px] font-bold text-gray-500 uppercase">Camera</span>
              </label>

              {/* Gallery */}
              <label className="flex-shrink-0 w-20 h-20 flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-lg cursor-pointer bg-gray-50 hover:bg-blue-50 hover:border-blue-300 transition-colors">
                <input type="file" accept="image/*" multiple onChange={handleFileChange} className="hidden" />
                <ImageIcon className="text-gray-400 mb-1" size={20} />
                <span className="text-[9px] font-bold text-gray-500 uppercase">Gallery</span>
              </label>
            </div>
          </div>

          {/* Save Button */}
          <button
            onClick={handleSubmit}
            disabled={isUploading}
            className={`w-full py-3 rounded-lg font-bold text-sm shadow-md transition-transform active:scale-95 flex items-center justify-center gap-2 ${isUploading ? 'bg-gray-400 cursor-wait' : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
          >
            {isUploading ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle size={16} />}
            {isUploading ? 'Saving...' : 'Save Observation'}
          </button>
        </div>
      )}
    </div>
  );
}
