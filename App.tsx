

import React, { useState, useEffect, useRef } from 'react';
import { generateLineAudio, stitchAudioBuffers, safeDecodeBlob, generateVoicePreview, generateScriptWithAI, analyzeScriptForVisuals } from './services/geminiService';
import { storageService } from './services/storageService';
import { ScriptEditor } from './components/ScriptEditor';
import { Timeline } from './components/Timeline';
import { Player } from './components/Player';
import { Dashboard } from './components/Dashboard';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { StatusBar } from './components/StatusBar';
import { LoginScreen } from './components/LoginScreen';
import { StockLibrary } from './components/StockLibrary';
import { ProjectState, SubtitleStyle, ScriptLine, Speaker, Language, ProjectMetadata, Theme, BRollItem, GlobalSettings, LogEntry, MotionConfig, TransitionType, EffectType, StockItem } from './types';
import { MOCK_SCRIPT, TRANSLATIONS, STOCK_MUSIC, BROLL_COLORS, MOTION_TYPES, EFFECT_TYPES, STOCK_ASSETS, getRandomColor } from './constants';
import { Icon } from './components/Icon';

const DEFAULT_SPEAKERS: Speaker[] = [
  { id: 'def_spk_1', name: 'Narrator', color: '#F87171', voiceType: 'preset', voice: { voiceName: 'Fenrir', gender: 'Male' } },
  { id: 'def_spk_2', name: 'Alice', color: '#60A5FA', voiceType: 'preset', voice: { voiceName: 'Kore', gender: 'Female' } },
  { id: 'def_spk_3', name: 'Bob', color: '#34D399', voiceType: 'preset', voice: { voiceName: 'Puck', gender: 'Male' } }
];

const DEFAULT_PROJECT: ProjectState = {
  id: '',
  title: 'Untitled Project',
  lastModified: 0,
  previewText: '',
  script: MOCK_SCRIPT,
  speakers: DEFAULT_SPEAKERS,
  parsedLines: [],
  bRoll: [],
  audioBuffer: null,
  duration: 0,
  subtitleStyle: SubtitleStyle.FixedBottom,
  aspectRatio: '9:16',
  voiceVolume: 1.0,
  musicVolume: 0.3,
  musicFadeIn: 0,
  musicFadeOut: 0,
  audioDucking: false,
  isLooping: false,
  selectedItemIds: []
};

const DEFAULT_SETTINGS: GlobalSettings = { engine: 'gemini' };

// ... (keep audioBufferToWav helper unchanged)
function audioBufferToWav(buffer: AudioBuffer): Blob {
    const numOfChan = buffer.numberOfChannels;
    const length = buffer.length * numOfChan * 2 + 44;
    const bufferOut = new ArrayBuffer(length);
    const view = new DataView(bufferOut);
    const channels = [];
    let i;
    let sample;
    let offset = 0;
    let pos = 0;
    function setUint16(data: number) { view.setUint16(pos, data, true); pos += 2; }
    function setUint32(data: number) { view.setUint32(pos, data, true); pos += 4; }

    setUint32(0x46464952); 
    setUint32(length - 8); 
    setUint32(0x45564157); 
    setUint32(0x20746d66); 
    setUint32(16); 
    setUint16(1); 
    setUint16(numOfChan);
    setUint32(buffer.sampleRate);
    setUint32(buffer.sampleRate * 2 * numOfChan);
    setUint16(numOfChan * 2);
    setUint16(16);
    setUint32(0x61746164); 
    setUint32(length - pos - 4);

    for(i = 0; i < buffer.numberOfChannels; i++) channels.push(buffer.getChannelData(i));
    while(pos < buffer.length) {
        for(i = 0; i < numOfChan; i++) {
            sample = Math.max(-1, Math.min(1, channels[i][pos]));
            sample = (0.5 + sample < 0 ? sample * 32768 : sample * 32767)|0;
            view.setInt16(44 + offset, sample, true);
            offset += 2;
        }
        pos++;
    }
    return new Blob([bufferOut], { type: "audio/wav" });
}

// ... (keep generateSRT helper unchanged)
function generateSRT(lines: ScriptLine[]): string {
    let srt = '';
    const formatTime = (seconds: number) => {
        const date = new Date(0);
        date.setSeconds(seconds);
        const ms = Math.floor((seconds % 1) * 1000);
        return date.toISOString().substr(11, 8) + ',' + ms.toString().padStart(3, '0');
    };
    lines.forEach((line, index) => {
        if (line.startTime !== undefined && line.duration !== undefined) {
            srt += `${index + 1}\n`;
            srt += `${formatTime(line.startTime)} --> ${formatTime(line.startTime + line.duration)}\n`;
            srt += `${line.text}\n\n`;
        }
    });
    return srt;
}

// ... (keep reconstructScriptFromLines helper unchanged)
const reconstructScriptFromLines = (lines: ScriptLine[], speakers: Speaker[]): string => {
    return lines.map(line => {
        const speaker = speakers.find(s => s.id === line.speakerId);
        return `${speaker ? speaker.name : 'Unknown'}: ${line.text}`;
    }).join('\n');
};

interface NavButtonProps {
    icon: any;
    active: boolean;
    onClick: () => void;
    label: string;
    theme: Theme;
    disabled?: boolean;
}

const NavButton: React.FC<NavButtonProps> = ({ icon, active, onClick, label, theme, disabled }) => (
    <button 
      onClick={onClick}
      disabled={disabled}
      className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 group relative ${
        disabled ? 'opacity-30 cursor-not-allowed bg-transparent' : active ? 'bg-brand-600 text-white shadow-lg shadow-brand-500/20' : (theme === 'light' ? 'text-gray-400 hover:bg-gray-100 hover:text-gray-600' : 'text-gray-500 hover:bg-gray-800 hover:text-gray-300')
      }`}
      title={disabled ? "Locked" : label}
    >
      <Icon name={icon} className="w-5 h-5" />
    </button>
);

type ExportResolution = '720p' | '1080p' | '2k';

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<string | null>(localStorage.getItem('voxweaver_current_user'));
  const [view, setView] = useState<'dashboard' | 'editor'>('dashboard');
  const [lang, setLang] = useState<Language>('en');
  const [theme, setTheme] = useState<Theme>('dark');
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>(DEFAULT_SETTINGS);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  
  const t = TRANSLATIONS[lang];

  const [projectsList, setProjectsList] = useState<ProjectMetadata[]>([]);
  const [project, setProject] = useState<ProjectState>(DEFAULT_PROJECT);
  
  const [history, setHistory] = useState<ProjectState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [activeTab, setActiveTab] = useState<'script' | 'design' | 'export'>('script');
  const [activeLeftTab, setActiveLeftTab] = useState<'properties' | 'library'>('properties');
  const [isGenerating, setIsGenerating] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [exportType, setExportType] = useState<'video' | 'audio' | 'srt'>('video');
  const [exportRes, setExportRes] = useState<ExportResolution>('1080p');
  const [exportFormat, setExportFormat] = useState<'webm' | 'mp4'>('mp4');
  const [exportQuality, setExportQuality] = useState<'high' | 'medium' | 'low'>('high');

  const [exportStatus, setExportStatus] = useState<'idle' | 'exporting' | 'complete'>('idle');
  const [exportProgress, setExportProgress] = useState(0);

  const audioContextRef = useRef<AudioContext | null>(null);
  const voiceSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const musicSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const musicBufferRef = useRef<AudioBuffer | null>(null);
  
  const startTimeRef = useRef<number>(0);
  const startOffsetRef = useRef<number>(0); 
  const animationFrameRef = useRef<number>(0);
  
  const [editingText, setEditingText] = useState('');
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);

  // Magic Write UI
  const [isMagicWriteOpen, setIsMagicWriteOpen] = useState(false);
  const [magicPrompt, setMagicPrompt] = useState('');
  const [magicLoading, setMagicLoading] = useState(false);

  const bgClass = theme === 'light' ? 'bg-gray-50 text-gray-900' : (theme === 'midnight' ? 'bg-black text-white' : 'bg-gray-950 text-white');
  const navClass = theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-800';
  const headerClass = theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-800';
  const panelClass = theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-800';
  const inputClass = theme === 'light' ? 'bg-white border-gray-300 text-gray-900' : 'bg-gray-800 border-gray-700 text-white';

  const addLog = (message: string, type: 'info'|'success'|'error'|'warning' = 'info') => {
      setLogs(prev => [...prev, { id: Date.now().toString(), message, type, timestamp: Date.now() }]);
  };

  useEffect(() => {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    audioContextRef.current = new Ctx();
    storageService.init().catch(console.error);
    return () => { audioContextRef.current?.close(); };
  }, []);

  // ... (Settings, Projects, Login logic same as before)
  useEffect(() => { const savedSettings = localStorage.getItem('voxweaver_settings'); if (savedSettings) { try { setGlobalSettings(JSON.parse(savedSettings)); } catch(e) {} } }, []);
  const updateGlobalSettings = (newSettings: GlobalSettings) => { setGlobalSettings(newSettings); localStorage.setItem('voxweaver_settings', JSON.stringify(newSettings)); };
  useEffect(() => { if (currentUser) { const savedProjects = localStorage.getItem(`voxweaver_projects_${currentUser}`); if (savedProjects) setProjectsList(JSON.parse(savedProjects)); else setProjectsList([]); localStorage.setItem('voxweaver_current_user', currentUser); } else { setProjectsList([]); localStorage.removeItem('voxweaver_current_user'); } }, [currentUser]);
  useEffect(() => { if (currentUser) localStorage.setItem(`voxweaver_projects_${currentUser}`, JSON.stringify(projectsList)); }, [projectsList, currentUser]);
  useEffect(() => { if (view === 'editor' && project.id && currentUser) { setProjectsList(prev => prev.map(p => p.id === project.id ? { ...p, title: project.title, lastModified: Date.now(), previewText: project.script.substring(0, 50) } : p)); const { audioBuffer, ...savableProject } = project; localStorage.setItem(`voxweaver_project_${currentUser}_${project.id}`, JSON.stringify(savableProject)); } }, [project, view, currentUser]);

  useEffect(() => {
      const firstId = project.selectedItemIds[0];
      const selectedVoiceLine = project.parsedLines.find(l => l.id === firstId);
      if (selectedVoiceLine) setEditingText(selectedVoiceLine.text);
  }, [project.selectedItemIds, project.parsedLines]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        if (view !== 'editor') return;
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
        if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
        if (e.code === 'Delete' || e.code === 'Backspace') { handleDeleteItem(); }
        if (e.code === 'ArrowLeft') { handleSeek(Math.max(0, currentTime - 5)); }
        if (e.code === 'ArrowRight') { handleSeek(Math.min(project.duration, currentTime + 5)); }
        if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); handleUndo(); }
        if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); handleRedo(); }
        if (e.key === 's' && !e.ctrlKey && !e.metaKey) { handleSplitItem(); } // Razor Tool Shortcut
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [view, currentTime, isPlaying, project.selectedItemIds, historyIndex, project.bRoll]);

  const handleLogin = (username: string) => setCurrentUser(username);
  const handleLogout = () => { if (isPlaying) stopPlayback(); setCurrentUser(null); setView('dashboard'); setProject(DEFAULT_PROJECT); };
  
  const addToHistory = (newState: ProjectState) => {
      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push(newState);
      if (newHistory.length > 20) newHistory.shift(); 
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);
  };

  const handleUpdateProject = (updater: (prev: ProjectState) => ProjectState) => {
      setProject(prev => { const newState = updater(prev); addToHistory(newState); return newState; });
  };

  const handleUpdateProjectTransient = (updater: (prev: ProjectState) => ProjectState) => {
      setProject(prev => updater(prev));
  };
  
  const handleUndo = () => { if (historyIndex > 0) { const prevIndex = historyIndex - 1; setProject(history[prevIndex]); setHistoryIndex(prevIndex); addLog('Undo', 'info'); } };
  const handleRedo = () => { if (historyIndex < history.length - 1) { const nextIndex = historyIndex + 1; setProject(history[nextIndex]); setHistoryIndex(nextIndex); addLog('Redo', 'info'); } };

  // ... (Create/Open/Delete/Import/Export functions same as before)
  const handleCreateProject = () => { const newId = `proj_${Date.now()}`; const newProject: ProjectState = { ...DEFAULT_PROJECT, id: newId, title: t.dashboard.untitled, lastModified: Date.now() }; setProject(newProject); setHistory([newProject]); setHistoryIndex(0); setProjectsList([...projectsList, { id: newId, title: newProject.title, lastModified: newProject.lastModified, previewText: '' }]); setView('editor'); setActiveTab('script'); addLog('Created new project', 'success'); };
  const handleOpenProject = async (id: string) => { if (!currentUser) return; addLog('Loading project...', 'info'); const savedData = localStorage.getItem(`voxweaver_project_${currentUser}_${id}`); if (savedData) { try { const loadedProject = JSON.parse(savedData); const fullProject = { ...DEFAULT_PROJECT, ...loadedProject, audioBuffer: null }; if (fullProject.parsedLines.some((l: ScriptLine) => l.audioId) && audioContextRef.current) { const { masterBuffer, updatedLines } = await stitchAudioBuffers(audioContextRef.current, fullProject.parsedLines); fullProject.audioBuffer = masterBuffer; fullProject.parsedLines = updatedLines; fullProject.duration = masterBuffer.duration; } setProject(fullProject); setHistory([fullProject]); setHistoryIndex(0); setView('editor'); setActiveTab('script'); if (fullProject.backgroundMusic) loadMusicBuffer(fullProject.backgroundMusic); addLog('Project loaded', 'success'); } catch (e) { addLog(t.alerts.loadFailed, 'error'); } } };
  const handleDeleteProject = (id: string) => setDeleteConfirmationId(id);
  const confirmDeleteProject = () => { if (!deleteConfirmationId) return; const id = deleteConfirmationId; setProjectsList(prev => prev.filter(p => p.id !== id)); if (currentUser) localStorage.removeItem(`voxweaver_project_${currentUser}_${id}`); if (project.id === id) setProject(DEFAULT_PROJECT); setDeleteConfirmationId(null); addLog('Project deleted', 'warning'); };
  const handleExportProject = (id: string) => { if (!currentUser) return; const savedData = localStorage.getItem(`voxweaver_project_${currentUser}_${id}`); if (savedData) { const blob = new Blob([savedData], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `subloft_backup_${id}.json`; a.click(); URL.revokeObjectURL(url); addLog('Project exported', 'success'); } };
  const handleImportProject = (e: React.ChangeEvent<HTMLInputElement>) => { if (!e.target.files?.[0] || !currentUser) return; const file = e.target.files[0]; const reader = new FileReader(); reader.onload = (evt) => { try { const json = JSON.parse(evt.target?.result as string); if (!json.id || !json.title) throw new Error("Invalid project"); const newId = `proj_${Date.now()}_imp`; const importedProject = { ...DEFAULT_PROJECT, ...json, id: newId, parsedLines: json.parsedLines.map((l: ScriptLine) => ({ ...l, audioId: undefined, generatedAudio: undefined })) }; localStorage.setItem(`voxweaver_project_${currentUser}_${newId}`, JSON.stringify(importedProject)); setProjectsList(prev => [...prev, { id: newId, title: importedProject.title, lastModified: Date.now(), previewText: importedProject.script.substring(0, 50) }]); addLog('Project imported successfully', 'success'); } catch (err) { addLog("Failed to import project", 'error'); } }; reader.readAsText(file); e.target.value = ''; };
  const handleBackToDashboard = () => { if (isPlaying) stopPlayback(); setView('dashboard'); };
  const loadMusicBuffer = async (url: string) => { if (!audioContextRef.current) return; if (url.startsWith('blob:') || url.startsWith('data:')) { try { const response = await fetch(url); const arrayBuffer = await response.arrayBuffer(); musicBufferRef.current = await audioContextRef.current.decodeAudioData(arrayBuffer); return; } catch(e) {} } try { const response = await fetch(url); if (!response.ok) throw new Error("Network error"); const arrayBuffer = await response.arrayBuffer(); musicBufferRef.current = await audioContextRef.current.decodeAudioData(arrayBuffer); } catch (e) { musicBufferRef.current = null; addLog(t.alerts.noMusic, 'error'); } };
  const handleSetMusic = (url: string) => { handleUpdateProject(prev => ({ ...prev, backgroundMusic: url })); if (url) loadMusicBuffer(url); else musicBufferRef.current = null; };
  const handleCustomMusicUpload = (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (file) handleSetMusic(URL.createObjectURL(file)); };

  // ... (handleBRollImageUpload, handleDrop etc)
  const handleBRollImageUpload = (e: React.ChangeEvent<HTMLInputElement>, itemId: string) => { const file = e.target.files?.[0]; if (!file) return; const objectUrl = URL.createObjectURL(file); const isVideo = file.type.startsWith('video/'); if (isVideo) { const tempVideo = document.createElement('video'); tempVideo.preload = 'metadata'; tempVideo.onloadedmetadata = () => { const duration = tempVideo.duration; const updated = project.bRoll.map(b => b.id === itemId ? { ...b, src: objectUrl, type: 'video' as const, duration: duration } : b); handleUpdateProject(prev => ({ ...prev, bRoll: updated })); tempVideo.remove(); }; tempVideo.src = objectUrl; } else { const updated = project.bRoll.map(b => b.id === itemId ? { ...b, src: objectUrl, type: 'image' as const } : b); handleUpdateProject(prev => ({ ...prev, bRoll: updated })); } };
  const handleDrop = (e: React.DragEvent) => { e.preventDefault(); if (!project.id || view !== 'editor') return; const stockJson = e.dataTransfer.getData('application/json'); if (stockJson) { try { const stockItem: StockItem = JSON.parse(stockJson); const newItem: BRollItem = { id: `br_${Date.now()}`, startTime: currentTime, duration: stockItem.duration || 3, type: stockItem.type, label: stockItem.label, color: BROLL_COLORS[project.bRoll.length % BROLL_COLORS.length], src: stockItem.url, opacity: 1, fadeIn: 0, fadeOut: 0, x: 0, y: 0, scale: 1, rotation: 0, trackIndex: (project.bRoll.length > 0 ? Math.max(...project.bRoll.map(b => b.trackIndex || 0)) : -1) + 1 }; handleUpdateProject(p => ({ ...p, bRoll: [...p.bRoll, newItem], selectedItemIds: [newItem.id] })); addLog(`Added ${stockItem.label}`, 'success'); return; } catch (e) {} } const file = e.dataTransfer.files[0]; if (!file) return; const objectUrl = URL.createObjectURL(file); if (file.type.startsWith('audio/')) { handleSetMusic(objectUrl); handleUpdateProject(p => ({ ...p, selectedItemIds: ['music'] })); addLog('Music added', 'success'); } else if (file.type.startsWith('image/') || file.type.startsWith('video/')) { const isVideo = file.type.startsWith('video/'); const startTime = currentTime; const duration = 3; const maxTrack = project.bRoll.length > 0 ? Math.max(...project.bRoll.map(b => b.trackIndex || 0)) : -1; const trackIndex = maxTrack + 1; const newItem: BRollItem = { id: `br_${Date.now()}`, startTime, duration, type: isVideo ? 'video' : 'image', label: file.name, color: BROLL_COLORS[project.bRoll.length % BROLL_COLORS.length], src: objectUrl, opacity: 1, fadeIn: 0, fadeOut: 0, x: 0, y: 0, scale: 1, rotation: 0, trackIndex }; if (isVideo) { const tempVideo = document.createElement('video'); tempVideo.preload = 'metadata'; tempVideo.onloadedmetadata = () => { newItem.duration = tempVideo.duration; handleUpdateProject(p => ({ ...p, bRoll: [...p.bRoll, newItem], selectedItemIds: [newItem.id] })); }; tempVideo.src = objectUrl; } else { handleUpdateProject(p => ({ ...p, bRoll: [...p.bRoll, newItem], selectedItemIds: [newItem.id] })); } addLog(isVideo ? 'Video added' : 'Image added', 'success'); } };
  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); };

  // Advanced Timeline: Handle Select with Shift
  const handleSelect = (id: string | null, isMultiSelect: boolean = false) => {
      handleUpdateProject(prev => {
          if (!id) return { ...prev, selectedItemIds: [] };
          if (id === 'music') return { ...prev, selectedItemIds: ['music'] };

          if (isMultiSelect) {
              const exists = prev.selectedItemIds.includes(id);
              if (exists) return { ...prev, selectedItemIds: prev.selectedItemIds.filter(i => i !== id) };
              return { ...prev, selectedItemIds: [...prev.selectedItemIds, id] };
          }
          return { ...prev, selectedItemIds: [id] };
      });
  };

  const handleDeleteItem = () => {
      if (project.selectedItemIds.length === 0) return;
      
      const ids = project.selectedItemIds;
      if (ids.includes('music')) {
           handleUpdateProject(prev => ({ ...prev, backgroundMusic: undefined, selectedItemIds: [] }));
           musicBufferRef.current = null;
           addLog('Music removed', 'info');
      } else {
           handleUpdateProject(prev => ({ 
               ...prev, 
               bRoll: prev.bRoll.filter(b => !ids.includes(b.id)), 
               selectedItemIds: [] 
           }));
           addLog(`${ids.length} Item(s) deleted`, 'info');
      }
  };

  // Razor Tool: Split Item
  const handleSplitItem = () => {
      const targetIds = project.selectedItemIds.filter(id => id !== 'music');
      if (targetIds.length === 0) return;

      const itemsToSplit = project.bRoll.filter(b => targetIds.includes(b.id));
      const newItems: BRollItem[] = [];
      const idsToRemove: string[] = [];

      itemsToSplit.forEach(item => {
          if (currentTime > item.startTime && currentTime < item.startTime + item.duration) {
              const splitPoint = currentTime - item.startTime;
              const remaining = item.duration - splitPoint;

              // Left Part (Update existing)
              item.duration = splitPoint;

              // Right Part (Create new)
              const newItem: BRollItem = {
                  ...item,
                  id: `br_split_${Date.now()}_${Math.random()}`,
                  startTime: currentTime,
                  duration: remaining,
                  label: `${item.label} (Split)`,
                  // Support Video Splitting logic
                  mediaStartOffset: (item.mediaStartOffset || 0) + splitPoint
              };
              newItems.push(newItem);
          }
      });

      if (newItems.length > 0) {
          handleUpdateProject(prev => ({
              ...prev,
              bRoll: [...prev.bRoll, ...newItems],
              selectedItemIds: newItems.map(i => i.id) // Select the right parts
          }));
          addLog('Split complete', 'success');
      }
  };

  // Magic Write Functions
  const handleMagicWrite = async () => {
      if (!magicPrompt.trim()) return;
      setMagicLoading(true);
      try {
          // Destructure result from AI service (returns { script, characters })
          const aiResponse = await generateScriptWithAI(magicPrompt, globalSettings);
          
          // Handle both legacy string returns (just in case) and new object returns
          const scriptContent = typeof aiResponse === 'string' ? aiResponse : aiResponse.script || '';
          
          // === NEW: Regex Parser for Robust Character Detection ===
          // Even if the JSON metadata is incomplete, we scan the text for lines starting with "Name:" or "Name："
          const regex = /^([^:：]+)[:：]/gm;
          const detectedSet = new Set<string>();
          
          // 1. Add characters from JSON metadata
          if (Array.isArray(aiResponse.characters)) {
              aiResponse.characters.forEach((c: string) => detectedSet.add(c.trim()));
          }

          // 2. Add characters found in text via Regex
          let match;
          while ((match = regex.exec(scriptContent)) !== null) {
              if (match[1]) detectedSet.add(match[1].trim());
          }

          const detectedCharacters = Array.from(detectedSet);

          // Create a NEW speaker list. 
          // If a character exists in the current project, keep their settings.
          // Otherwise create a new default speaker.
          const newSpeakers: Speaker[] = [];
          
          detectedCharacters.forEach((charName, index) => {
              const existingSpeaker = project.speakers.find(s => s.name.toLowerCase() === charName.toLowerCase());
              if (existingSpeaker) {
                  newSpeakers.push(existingSpeaker);
              } else {
                  newSpeakers.push({
                      id: `spk_${Date.now()}_${index}`,
                      name: charName,
                      color: getRandomColor(),
                      voiceType: 'preset',
                      voice: { voiceName: index % 2 === 0 ? 'Fenrir' : 'Kore', gender: index % 2 === 0 ? 'Male' : 'Female' } 
                  });
              }
          });

          // Ensure at least one speaker exists if AI failed to detect any (fallback)
          if (newSpeakers.length === 0) {
              newSpeakers.push(project.speakers[0] || DEFAULT_SPEAKERS[0]);
          }

          // Update Project with NEW Script and REPLACED Speakers
          handleUpdateProject(prev => ({ 
              ...prev, 
              script: scriptContent, 
              parsedLines: [], // Clear old lines to force re-parse
              speakers: newSpeakers // Replace existing list to remove unused characters
          }));
          
          setIsMagicWriteOpen(false);
          setMagicPrompt('');
          addLog('Magic script generated & cast updated!', 'success');
      } catch (e) {
          console.error(e);
          addLog('Failed to generate script', 'error');
      } finally {
          setMagicLoading(false);
      }
  };

  // Improved Fuzzy Matching Auto-Match
  const handleAutoMatch = async () => {
      setIsGenerating(true);
      addLog('Analyzing script for visuals...', 'info');
      
      // Flatten all available assets for easier searching
      const allAssets = [
          ...STOCK_ASSETS.images.map(i => ({...i, type: 'image' as const})),
          ...STOCK_ASSETS.videos.map(i => ({...i, type: 'video' as const}))
      ];

      try {
          const fullScript = reconstructScriptFromLines(project.parsedLines, project.speakers);
          const visualCues = await analyzeScriptForVisuals(fullScript, globalSettings);
          
          let updatedLines = [...project.parsedLines];
          let newBRoll: BRollItem[] = [];
          let matchesFound = 0;
          
          visualCues.forEach((cue, idx) => {
              // 1. Update Subtitle Highlighting (Keywords)
              if (updatedLines[idx]) {
                  updatedLines[idx] = { ...updatedLines[idx], keywords: cue.keywords };
              }

              // 2. Fuzzy Visual Matching Logic (Now uses TAGS)
              const queryTerms = cue.searchQuery.toLowerCase().split(/\s+/).filter(t => t.length > 2);
              
              let bestMatch = null;
              let bestScore = 0;

              allAssets.forEach(asset => {
                  let score = 0;
                  // Match against TAGS if available (higher priority)
                  if (asset.tags) {
                      const tagsString = asset.tags.join(' ').toLowerCase();
                      queryTerms.forEach(term => {
                          if (tagsString.includes(term)) score += 3;
                      });
                  }
                  
                  // Match against LABEL (fallback)
                  const labelString = asset.label.toLowerCase();
                  queryTerms.forEach(term => {
                      if (labelString.includes(term)) score += 1;
                  });
                  
                  // Bonus for type preference
                  if (asset.type === 'video') score += 1;

                  if (score > bestScore) {
                      bestScore = score;
                      bestMatch = asset;
                  }
              });

              // 3. Fallback: If no good match, Pick ONE Deterministically
              if (!bestMatch) {
                  bestMatch = allAssets[idx % allAssets.length]; 
              } else {
                  matchesFound++;
              }
              
              if (bestMatch) {
                 const line = updatedLines[idx];
                 const isVideo = bestMatch.type === 'video';
                 newBRoll.push({
                     id: `auto_${Date.now()}_${idx}`,
                     startTime: line.startTime || 0,
                     duration: line.duration || 3,
                     type: isVideo ? 'video' : 'image',
                     label: bestMatch.label,
                     src: bestMatch.url,
                     color: BROLL_COLORS[idx % BROLL_COLORS.length],
                     opacity: 1, fadeIn: 0.5, fadeOut: 0.5,
                     x: 0, y: 0, scale: 1, rotation: 0,
                     trackIndex: 1,
                     motion: { effect: 'ken_burns' } // Add default motion for polish
                 });
              }
          });

          handleUpdateProject(prev => ({ 
              ...prev, 
              parsedLines: updatedLines, 
              bRoll: [...prev.bRoll, ...newBRoll],
              subtitleStyle: SubtitleStyle.Viral // Switch to Viral for auto-generated look
          }));
          
          addLog(`Auto-Match Complete! (${matchesFound} exact matches)`, 'success');
      } catch(e) {
          console.error(e);
          addLog('Auto-Match Failed. Check Console.', 'error');
      } finally {
          setIsGenerating(false);
      }
  };


  const handleScriptUpdate = (script: string, speakers: Speaker[], lines: ScriptLine[]) => { handleUpdateProject(prev => ({ ...prev, script, speakers, parsedLines: lines })); };
  // ... (processAudioGeneration, handleStopGeneration, handleGenerateAll, handleGenerateSingleLine, handleSplitVoiceLine same as before)
  const processAudioGeneration = async (linesToProcess: ScriptLine[]) => { if (!audioContextRef.current) return; abortControllerRef.current = new AbortController(); const signal = abortControllerRef.current.signal; setIsGenerating(true); addLog(`Starting generation for ${linesToProcess.length} lines...`, 'info'); try { let updatedLines = [...project.parsedLines]; let completedCount = 0; for (const line of linesToProcess) { if (signal.aborted) { addLog('Generation stopped by user.', 'warning'); break; } updatedLines = updatedLines.map(l => l.id === line.id ? { ...l, isGenerating: true } : l); handleUpdateProject(prev => ({ ...prev, parsedLines: updatedLines })); completedCount++; addLog(`Generating ${completedCount}/${linesToProcess.length}: ${line.text.substring(0, 20)}...`, 'info'); const speaker = project.speakers.find(s => s.id === line.speakerId); if (speaker) { const audioBlob = await generateLineAudio(line, speaker, globalSettings); if (signal.aborted) break; if (audioBlob) { const audioId = await storageService.saveAudioBlob(audioBlob); updatedLines = updatedLines.map(l => l.id === line.id ? { ...l, audioId, isGenerating: false } : l); } else { updatedLines = updatedLines.map(l => l.id === line.id ? { ...l, isGenerating: false } : l); addLog(`Failed line: ${line.text.substring(0,15)}...`, 'warning'); } } } const { masterBuffer, updatedLines: finalLines } = await stitchAudioBuffers(audioContextRef.current, updatedLines); handleUpdateProject(prev => ({ ...prev, parsedLines: finalLines, audioBuffer: masterBuffer, duration: masterBuffer.duration })); if (!signal.aborted) { if (activeTab === 'script' && masterBuffer.duration > 0) setActiveTab('design'); addLog('Generation complete!', 'success'); } } catch (e) { addLog(t.alerts.genFailed, 'error'); } finally { setIsGenerating(false); abortControllerRef.current = null; } };
  const handleStopGeneration = () => { if (abortControllerRef.current) { abortControllerRef.current.abort(); } };
  const handleGenerateAll = () => { const pendingLines = project.parsedLines.filter(l => !l.audioId); processAudioGeneration(pendingLines.length === 0 ? [] : pendingLines); }; 
  const handleGenerateSingleLine = (lineId: string) => { const line = project.parsedLines.find(l => l.id === lineId); if (line) processAudioGeneration([line]); };
  const handleSplitVoiceLine = () => { const firstId = project.selectedItemIds[0]; if (!firstId) return; const index = project.parsedLines.findIndex(l => l.id === firstId); if (index === -1) return; const originalLine = project.parsedLines[index]; const segments = editingText.split('\n').map(s => s.trim()).filter(s => s.length > 0); if (segments.length <= 1) return; const newLines: ScriptLine[] = segments.map((text, i) => ({ id: `line_${Date.now()}_${i}`, speakerId: originalLine.speakerId, text, audioId: undefined, isGenerating: false, startTime: 0, duration: 1 })); const updatedLines = [...project.parsedLines]; updatedLines.splice(index, 1, ...newLines); const newScript = reconstructScriptFromLines(updatedLines, project.speakers); handleUpdateProject(prev => ({ ...prev, parsedLines: updatedLines, script: newScript, selectedItemIds: [] })); setEditingText(''); addLog('Line split', 'info'); };

  const handlePlayLine = async (lineId: string) => { if (!audioContextRef.current) return; const line = project.parsedLines.find(l => l.id === lineId); if (line && line.audioId) { if (isPlaying) stopPlayback(); try { const blob = await storageService.getAudioBlob(line.audioId); if (blob) { const buffer = await safeDecodeBlob(audioContextRef.current, blob); const source = audioContextRef.current.createBufferSource(); source.buffer = buffer; source.connect(audioContextRef.current.destination); source.start(); } } catch (e) { console.error("Play error", e); } } };
  const handlePlayVoicePreview = async (voiceName: string) => { try { return await generateVoicePreview(t.previewText, voiceName, globalSettings); } catch (e) { return null; } };
  // ... (playback controls same)
  const stopPlayback = () => { if (voiceSourceRef.current) { try { voiceSourceRef.current.stop(); } catch(e){} voiceSourceRef.current = null; } if (musicSourceRef.current) { try { musicSourceRef.current.stop(); } catch(e){} musicSourceRef.current = null; } cancelAnimationFrame(animationFrameRef.current); setIsPlaying(false); };
  const applyAudioDucking = (gainNode: GainNode, startOffset: number) => { if (!project.audioDucking) { gainNode.gain.setValueAtTime(project.musicVolume, 0); return; } const ctx = audioContextRef.current!; const baseVol = project.musicVolume; const duckedVol = baseVol * 0.2; gainNode.gain.setValueAtTime(baseVol, 0); project.parsedLines.forEach(line => { if (line.startTime !== undefined && line.duration !== undefined) { const absStart = line.startTime - startOffset; const absEnd = line.startTime + line.duration - startOffset; if (absEnd > 0) { const startTime = Math.max(0, absStart); const endTime = Math.max(0, absEnd); gainNode.gain.linearRampToValueAtTime(baseVol, ctx.currentTime + Math.max(0, startTime - 0.3)); gainNode.gain.linearRampToValueAtTime(duckedVol, ctx.currentTime + startTime); gainNode.gain.linearRampToValueAtTime(duckedVol, ctx.currentTime + endTime); gainNode.gain.linearRampToValueAtTime(baseVol, ctx.currentTime + endTime + 0.3); } } }); };
  const startPlayback = () => { if (!audioContextRef.current) return; if (audioContextRef.current.state === 'suspended') audioContextRef.current.resume(); let offset = currentTime; if (offset >= project.duration - 0.1) offset = 0; if (project.audioBuffer) { const source = audioContextRef.current.createBufferSource(); source.buffer = project.audioBuffer; const gain = audioContextRef.current.createGain(); gain.gain.value = project.voiceVolume; source.connect(gain).connect(audioContextRef.current.destination); source.start(0, offset); voiceSourceRef.current = source; } if (musicBufferRef.current && project.backgroundMusic) { const source = audioContextRef.current.createBufferSource(); source.buffer = musicBufferRef.current; source.loop = true; const gain = audioContextRef.current.createGain(); const currTime = audioContextRef.current.currentTime; gain.gain.setValueAtTime(0, currTime); gain.gain.linearRampToValueAtTime(project.musicVolume, currTime + Math.max(0.1, project.musicFadeIn || 0)); if (project.audioDucking) applyAudioDucking(gain, offset); source.connect(gain).connect(audioContextRef.current.destination); const musicOffset = musicBufferRef.current.duration > 0 ? offset % musicBufferRef.current.duration : 0; source.start(0, musicOffset); musicSourceRef.current = source; } startOffsetRef.current = offset; startTimeRef.current = audioContextRef.current.currentTime; setIsPlaying(true); const loop = () => { if (!audioContextRef.current) return; const elapsed = audioContextRef.current.currentTime - startTimeRef.current; const actualTime = startOffsetRef.current + elapsed; if (actualTime >= project.duration) { if (project.isLooping) { stopPlayback(); setCurrentTime(0); setTimeout(startPlayback, 10); } else { stopPlayback(); setCurrentTime(0); } return; } setCurrentTime(actualTime); animationFrameRef.current = requestAnimationFrame(loop); }; loop(); };
  const togglePlay = () => { if (isPlaying) { stopPlayback(); if (audioContextRef.current) startOffsetRef.current = audioContextRef.current.currentTime - startTimeRef.current + startOffsetRef.current; } else { startPlayback(); } };
  const toggleLoop = () => { handleUpdateProject(prev => ({ ...prev, isLooping: !prev.isLooping })); };
  const handleSeek = (time: number) => { const wasPlaying = isPlaying; if (wasPlaying) stopPlayback(); setCurrentTime(time); startOffsetRef.current = time; if (wasPlaying) setTimeout(startPlayback, 10); };
  const handleExport = async () => { if (exportType === 'video' && (!project.audioBuffer || !canvasRef.current)) { addLog(t.alerts.resourcesNotReady, 'error'); return; } setExportStatus('exporting'); setExportProgress(0); try { if (exportType === 'srt') { downloadBlob(new Blob([generateSRT(project.parsedLines)], { type: 'text/plain' }), 'srt'); setExportStatus('complete'); return; } if (exportType === 'audio') { if (project.audioBuffer) downloadBlob(audioBufferToWav(project.audioBuffer), 'wav'); setExportStatus('complete'); return; } if (exportType === 'video' && canvasRef.current && project.audioBuffer && audioContextRef.current) { if (audioContextRef.current.state === 'suspended') { await audioContextRef.current.resume(); } let mimeType = 'video/webm;codecs=vp9'; if (exportFormat === 'mp4') { if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2')) { mimeType = 'video/mp4;codecs=avc1,mp4a.40.2'; } else if (MediaRecorder.isTypeSupported('video/mp4')) { mimeType = 'video/mp4'; } else { addLog("Browser doesn't fully support MP4 export, falling back to WebM", 'warning'); } } await new Promise(r => setTimeout(r, 100)); let videoBitsPerSecond = 8000000; let audioBitsPerSecond = 128000; if (exportRes === '720p') videoBitsPerSecond = 5000000; if (exportRes === '1080p') videoBitsPerSecond = 12000000; if (exportRes === '2k') videoBitsPerSecond = 25000000; if (exportQuality === 'medium') videoBitsPerSecond = Math.floor(videoBitsPerSecond * 0.6); if (exportQuality === 'low') videoBitsPerSecond = Math.floor(videoBitsPerSecond * 0.3); const canvasStream = canvasRef.current.captureStream(30); const dest = audioContextRef.current.createMediaStreamDestination(); const vSource = audioContextRef.current.createBufferSource(); vSource.buffer = project.audioBuffer; const vGain = audioContextRef.current.createGain(); vGain.gain.value = project.voiceVolume; vSource.connect(vGain).connect(dest); if (musicBufferRef.current) { const mSource = audioContextRef.current.createBufferSource(); mSource.buffer = musicBufferRef.current; mSource.loop = true; const mGain = audioContextRef.current.createGain(); mGain.gain.setValueAtTime(0, 0); mGain.gain.linearRampToValueAtTime(project.musicVolume, Math.max(0.1, project.musicFadeIn || 0)); if (project.audioDucking) applyAudioDucking(mGain, 0); mGain.gain.setValueAtTime(project.musicVolume, project.duration - Math.max(0.1, project.musicFadeOut || 0)); mGain.gain.linearRampToValueAtTime(0, project.duration); mSource.connect(mGain).connect(dest); mSource.start(0); setTimeout(() => mSource.stop(), (project.duration + 1) * 1000); } const recorder = new MediaRecorder(new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType, videoBitsPerSecond, audioBitsPerSecond }); const chunks: BlobPart[] = []; recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); }; recorder.onstop = () => { const ext = mimeType.includes('mp4') ? 'mp4' : 'webm'; downloadBlob(new Blob(chunks, { type: mimeType }), ext); setExportStatus('complete'); if (isPlaying) stopPlayback(); setCurrentTime(0); addLog('Export complete', 'success'); }; recorder.start(); vSource.start(0); setIsPlaying(true); const startTime = audioContextRef.current.currentTime; const duration = project.audioBuffer.duration; const renderLoop = () => { if (!audioContextRef.current) return; const elapsed = audioContextRef.current.currentTime - startTime; setCurrentTime(elapsed); setExportProgress(Math.min(99, Math.floor((elapsed / duration) * 100))); if (elapsed < duration + 0.5) requestAnimationFrame(renderLoop); else { recorder.stop(); vSource.stop(); setIsPlaying(false); setExportProgress(100); } }; renderLoop(); } } catch (err) { addLog(t.export.status.failed, 'error'); setExportStatus('idle'); setIsPlaying(false); } };
  const downloadBlob = (blob: Blob, ext: string) => { const element = document.createElement("a"); element.href = URL.createObjectURL(blob); element.download = `${project.title.replace(/\s+/g, '_')}_${exportRes}.${ext}`; document.body.appendChild(element); element.click(); document.body.removeChild(element); };

  const selectedItem = project.bRoll.find(b => project.selectedItemIds.includes(b.id)); // Primary selection
  const selectedVoiceLine = project.parsedLines.find(l => project.selectedItemIds.includes(l.id));
  const isMusicSelected = project.selectedItemIds.includes('music');
  const canNavigate = project.parsedLines.some(l => !!l.audioId);
  const { w: playerW, h: playerH } = (() => { const isPortrait = project.aspectRatio === '9:16'; if (activeTab !== 'export') return isPortrait ? { w: 360, h: 640 } : { w: 640, h: 360 }; switch (exportRes) { case '720p': return isPortrait ? { w: 720, h: 1280 } : { w: 1280, h: 720 }; case '2k': return isPortrait ? { w: 1440, h: 2560 } : { w: 2560, h: 1440 }; default: return isPortrait ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 }; } })();

  if (!currentUser) return <><LoginScreen onLogin={handleLogin} theme={theme} lang={lang} /><div className="absolute top-6 right-8"><button onClick={() => setIsSettingsOpen(true)} className={`p-2 rounded-full border ${theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-800'}`}><Icon name="Settings" className="w-5 h-5" /></button></div><SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} settings={globalSettings} onUpdateSettings={updateGlobalSettings} /></>;
  if (view === 'dashboard') return <div className={`flex h-screen w-full ${bgClass}`}><StatusBar logs={logs} onClear={() => setLogs([])} /><div className="flex-1 flex flex-col"><div className="p-4 border-b border-gray-800 flex justify-between items-center gap-4 bg-gray-900/50"><div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-800 border border-gray-700"><span className="text-xs font-mono text-gray-300">{t.dashboard.workspace}: {currentUser}</span></div><div className="flex items-center gap-4"><button onClick={() => setIsSettingsOpen(true)}><Icon name="Settings" className="w-5 h-5" /></button><button onClick={handleLogout} className="text-xs text-red-400">{t.dashboard.logout}</button></div></div><Dashboard projects={projectsList} onCreate={handleCreateProject} onOpen={handleOpenProject} onDelete={handleDeleteProject} onImport={handleImportProject} onExport={handleExportProject} onShowShortcuts={() => setIsShortcutsOpen(true)} lang={lang} /></div>{deleteConfirmationId && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80"><div className={`p-6 rounded-2xl border ${theme === 'light' ? 'bg-white' : 'bg-gray-900 border-gray-800'}`}><h3 className="font-bold mb-2">{t.alerts.deleteProject}</h3><div className="flex gap-3 justify-end"><button onClick={() => setDeleteConfirmationId(null)} className="px-4 py-2 rounded hover:bg-gray-800">{t.alerts.cancel}</button><button onClick={confirmDeleteProject} className="px-4 py-2 rounded bg-red-600 text-white">{t.dashboard.delete}</button></div></div></div>}<SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} settings={globalSettings} onUpdateSettings={updateGlobalSettings} /><ShortcutsModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} theme={theme} lang={lang} /></div>;

  return (
    <div className={`flex h-screen w-full font-sans transition-colors duration-300 ${bgClass}`} onDrop={handleDrop} onDragOver={handleDragOver}>
      <StatusBar logs={logs} onClear={() => setLogs([])} />
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} settings={globalSettings} onUpdateSettings={updateGlobalSettings} />
      <ShortcutsModal isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} theme={theme} lang={lang} />
      <div className={`w-16 border-r flex flex-col items-center py-6 gap-6 z-20 ${navClass}`}><div onClick={handleBackToDashboard} className="w-10 h-10 bg-brand-600 rounded-xl flex items-center justify-center mb-4 cursor-pointer"><Icon name="Waves" className="text-white w-6 h-6" /></div><NavButton icon="FileText" active={activeTab === 'script'} onClick={() => setActiveTab('script')} label={t.nav.script} theme={theme} disabled={isGenerating} /><NavButton icon="LayoutTemplate" active={activeTab === 'design'} onClick={() => setActiveTab('design')} label={t.nav.editor} theme={theme} disabled={isGenerating || !canNavigate} /><NavButton icon="Download" active={activeTab === 'export'} onClick={() => setActiveTab('export')} label={t.nav.export} theme={theme} disabled={isGenerating || !canNavigate} /></div>
      <div className="flex-1 flex flex-col min-w-0">
         <header className={`h-14 border-b flex items-center justify-between px-6 ${headerClass}`}><div className="flex items-center gap-4"><button onClick={handleBackToDashboard} className={`flex items-center gap-1 text-xs font-bold uppercase ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}><Icon name="ChevronLeft" className="w-4 h-4" /> {t.header.back}</button><input value={project.title} onChange={e => handleUpdateProject(prev => ({...prev, title: e.target.value}))} className={`bg-transparent border-none focus:outline-none font-medium w-64 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`} placeholder={t.header.projectName} /></div><div className="flex items-center gap-3">
             <button onClick={() => setIsMagicWriteOpen(!isMagicWriteOpen)} className="p-2 rounded-lg bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30 border border-indigo-600/30" title="Magic Write"><Icon name="Wand2" className="w-4 h-4"/></button>
             <button onClick={handleAutoMatch} disabled={isGenerating} className="p-2 rounded-lg bg-pink-600/20 text-pink-400 hover:bg-pink-600/30 border border-pink-600/30" title="Auto Match Visuals"><Icon name="Video" className="w-4 h-4"/></button>
             {isGenerating && <button onClick={handleStopGeneration} className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm bg-red-600 hover:bg-red-500 text-white"><Icon name="Square" className="w-3 h-3"/> {t.script.cloning.stop}</button>}
             <button onClick={handleGenerateAll} disabled={isGenerating} className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${isGenerating ? 'bg-gray-700 cursor-not-allowed text-gray-400' : 'bg-brand-600 text-white'}`}>{isGenerating ? <Icon name="Loader2" className="animate-spin w-4 h-4"/> : <Icon name="Sparkles" className="w-4 h-4"/>} {project.parsedLines.some(l => !l.audioId) ? t.header.generate : t.header.regenerate}</button><button onClick={() => setIsSettingsOpen(true)} className="p-2 rounded-lg border"><Icon name="Settings" className="w-4 h-4"/></button></div></header>
         {isMagicWriteOpen && (
             <div className="absolute top-16 right-4 z-50 w-96 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl p-4 animate-in slide-in-from-top-2">
                 <h3 className="text-sm font-bold mb-2 flex items-center gap-2 text-indigo-400"><Icon name="Wand2" className="w-4 h-4"/> Magic Script Writer</h3>
                 <textarea value={magicPrompt} onChange={(e) => setMagicPrompt(e.target.value)} placeholder="E.g. Write a 30s commercial for a new coffee brand..." className="w-full h-32 bg-gray-950 border border-gray-800 rounded-lg p-3 text-sm mb-3 focus:border-indigo-500 outline-none"/>
                 <div className="flex justify-end gap-2">
                     <button onClick={() => setIsMagicWriteOpen(false)} className="px-3 py-1.5 text-xs rounded hover:bg-gray-800">Cancel</button>
                     <button onClick={handleMagicWrite} disabled={magicLoading || !magicPrompt} className="px-4 py-1.5 text-xs rounded bg-indigo-600 text-white font-bold hover:bg-indigo-500 disabled:opacity-50">{magicLoading ? <Icon name="Loader2" className="w-3 h-3 animate-spin"/> : 'Generate'}</button>
                 </div>
             </div>
         )}
         <div className="flex-1 overflow-hidden relative">
            <div className={`h-full w-full absolute top-0 left-0 bg-transparent transition-opacity ${activeTab === 'script' ? 'opacity-100 z-10' : 'opacity-0 -z-10 pointer-events-none'}`}>
                <div className="h-full w-full flex">
                    {/* Integrated Sidebar for Script View if needed, but script editor has its own columns */}
                    <div className="flex-1 p-2">
                        <ScriptEditor 
                            initialScript={project.script} 
                            speakers={project.speakers} 
                            parsedLines={project.parsedLines} 
                            onUpdate={handleScriptUpdate} 
                            onGenerateSingleLine={handleGenerateSingleLine} 
                            onPlayLine={handlePlayLine} 
                            onPreviewVoice={handlePlayVoicePreview}
                            onLineSelect={(id) => handleUpdateProject(p => ({...p, selectedItemIds: [id]}))} 
                            activeLineId={project.selectedItemIds[0]}
                            lang={lang} 
                            theme={theme} 
                            isGenerating={isGenerating} 
                            globalSettings={globalSettings}
                        />
                    </div>
                </div>
            </div>
            
            <div className={`h-full w-full absolute top-0 left-0 flex flex-col transition-opacity ${activeTab === 'design' ? 'opacity-100 z-10' : 'opacity-0 -z-10 pointer-events-none'}`}>
                 <div className={`flex-1 flex min-h-0 ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-950'}`}>
                        {/* Editor Sidebar */}
                        <div className={`w-80 border-r flex flex-col ${panelClass}`}>
                            <div className="flex border-b border-gray-700/50">
                                <button onClick={() => setActiveLeftTab('properties')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider ${activeLeftTab === 'properties' ? 'text-brand-500 border-b-2 border-brand-500' : 'text-gray-500'}`}>Properties</button>
                                <button onClick={() => setActiveLeftTab('library')} className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider ${activeLeftTab === 'library' ? 'text-brand-500 border-b-2 border-brand-500' : 'text-gray-500'}`}>Library</button>
                            </div>
                            
                            <div className="flex-1 overflow-y-auto">
                                {activeLeftTab === 'library' ? (
                                    <StockLibrary onDragStart={(item) => { /* Handled via native drag */ }} theme={theme} />
                                ) : (
                                    /* Properties Panel */
                                    selectedItem ? (
                                        <div className="p-4 space-y-4">
                                            <div className="flex items-center justify-between"><h3 className="text-xs font-bold opacity-60 uppercase">{t.editor.properties}</h3><button onClick={() => handleUpdateProject(prev => ({...prev, selectedItemIds: []}))}><Icon name="X" className="w-4 h-4 opacity-60"/></button></div>
                                            <div className="space-y-2"><label className="text-xs opacity-60">{t.editor.props.label}</label><input className={`w-full rounded px-2 py-1 text-sm border ${inputClass}`} value={selectedItem.label} onChange={(e) => { const updated = project.bRoll.map(b => b.id === selectedItem.id ? { ...b, label: e.target.value } : b); handleUpdateProject(prev => ({ ...prev, bRoll: updated })); }} /></div>
                                            
                                            {/* Motion & Effects Section */}
                                            <div className="space-y-3 pt-4 border-t border-gray-800">
                                                <h4 className="text-[10px] font-bold uppercase opacity-50 flex items-center gap-2"><Icon name="Move" className="w-3 h-3"/> Motion & Effects</h4>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div>
                                                        <label className="text-[9px] opacity-60">Intro</label>
                                                        <select value={selectedItem.motion?.intro?.type || 'none'} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, motion: { ...b.motion, intro: { type: e.target.value as TransitionType, duration: 0.5 } } } : b)}))} className={`w-full text-[10px] rounded px-1 py-1 border ${inputClass}`}>
                                                            {MOTION_TYPES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                                                        </select>
                                                    </div>
                                                    <div>
                                                        <label className="text-[9px] opacity-60">Outro</label>
                                                        <select value={selectedItem.motion?.outro?.type || 'none'} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, motion: { ...b.motion, outro: { type: e.target.value as TransitionType, duration: 0.5 } } } : b)}))} className={`w-full text-[10px] rounded px-1 py-1 border ${inputClass}`}>
                                                            {MOTION_TYPES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                                                        </select>
                                                    </div>
                                                </div>
                                                <div>
                                                    <label className="text-[9px] opacity-60">Continuous Effect</label>
                                                    <select value={selectedItem.motion?.effect || 'none'} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, motion: { ...b.motion, effect: e.target.value as EffectType } } : b)}))} className={`w-full text-[10px] rounded px-1 py-1 border ${inputClass}`}>
                                                        {EFFECT_TYPES.map(ef => <option key={ef.value} value={ef.value}>{ef.label}</option>)}
                                                    </select>
                                                </div>
                                            </div>

                                            {selectedItem.type === 'text' ? (
                                                <>
                                                    <div className="space-y-2 pt-2 border-t border-gray-800"><label className="text-xs opacity-60">{t.editor.props.textContent}</label><textarea className={`w-full rounded px-2 py-1 text-sm border ${inputClass}`} value={selectedItem.textContent} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, textContent: e.target.value } : b)}))} /></div>
                                                    <div className="space-y-2"><label className="text-xs opacity-60">{t.editor.props.fontSize}</label><input type="range" min="0.01" max="0.2" step="0.005" value={selectedItem.fontSize || 0.05} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, fontSize: parseFloat(e.target.value) } : b)}))} className="w-full accent-brand-600"/></div>
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div><label className="text-[10px] opacity-60">{t.editor.props.fontColor}</label><input type="color" value={selectedItem.fontColor || '#ffffff'} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, fontColor: e.target.value } : b)}))} className="w-full h-8 rounded cursor-pointer"/></div>
                                                        <div><label className="text-[10px] opacity-60">{t.editor.props.bgColor}</label><input type="color" value={selectedItem.backgroundColor || '#000000'} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, backgroundColor: e.target.value } : b)}))} className="w-full h-8 rounded cursor-pointer"/></div>
                                                    </div>
                                                    <div className="space-y-2"><label className="text-xs opacity-60">{t.editor.props.bgOpacity}</label><input type="range" min="0" max="1" step="0.1" value={selectedItem.backgroundOpacity ?? 0.5} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, backgroundOpacity: parseFloat(e.target.value) } : b)}))} className="w-full accent-brand-600"/></div>
                                                </>
                                            ) : (
                                                <div className="space-y-2 pt-2 border-t border-gray-800"><label className="text-xs opacity-60">{t.editor.props.source}</label><label className={`flex items-center justify-center gap-2 w-full py-2 rounded border cursor-pointer hover:bg-opacity-50 transition ${inputClass}`}><Icon name="Upload" className="w-3 h-3"/><span className="text-xs font-medium">{t.editor.uploadImage}</span><input type="file" accept="image/*,video/*" className="hidden" onChange={(e) => handleBRollImageUpload(e, selectedItem.id)} /></label></div>
                                            )}
                                            <div className="space-y-2 pt-2 border-t border-gray-800"><label className="text-xs font-bold opacity-60 uppercase">{t.editor.props.transform}</label><div className="flex gap-2"><label className="text-[10px] w-8">X</label><input type="range" min="-0.5" max="0.5" step="0.01" value={selectedItem.x || 0} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, x: parseFloat(e.target.value) } : b)}))} className="flex-1 accent-brand-600"/></div><div className="flex gap-2"><label className="text-[10px] w-8">Y</label><input type="range" min="-0.5" max="0.5" step="0.01" value={selectedItem.y || 0} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, y: parseFloat(e.target.value) } : b)}))} className="flex-1 accent-brand-600"/></div><div className="flex gap-2"><label className="text-[10px] w-8">Scale</label><input type="range" min="0.1" max="3" step="0.1" value={selectedItem.scale ?? 1} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, scale: parseFloat(e.target.value) } : b)}))} className="flex-1 accent-brand-600"/></div><div className="flex gap-2"><label className="text-[10px] w-8">Rot</label><input type="range" min="-180" max="180" step="5" value={selectedItem.rotation ?? 0} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, rotation: parseFloat(e.target.value) } : b)}))} className="flex-1 accent-brand-600"/></div></div>
                                            <div className="space-y-2 pt-2 border-t border-gray-800"><label className="text-xs opacity-60">{t.editor.props.opacity} ({(selectedItem.opacity ?? 1).toFixed(1)})</label><input type="range" min="0" max="1" step="0.1" value={selectedItem.opacity ?? 1} onChange={(e) => handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, opacity: parseFloat(e.target.value) } : b)}))} className="w-full accent-brand-600"/></div>
                                            <button onClick={() => { const remaining = project.duration - selectedItem.startTime; handleUpdateProject(p => ({...p, bRoll: p.bRoll.map(b => b.id === selectedItem.id ? { ...b, duration: Math.max(0.5, remaining) } : b)})) }} className="w-full mt-2 py-2 bg-gray-800 hover:bg-gray-700 text-xs rounded border border-gray-700 transition flex items-center justify-center gap-2" title={t.editor.extendDuration}><Icon name="ArrowRight" className="w-3 h-3"/> {t.editor.extendDuration}</button>
                                        </div>
                                    ) : selectedVoiceLine ? (<div className="p-4 space-y-4"><div className="flex items-center justify-between"><h3 className="text-xs font-bold opacity-60 uppercase">{t.editor.properties}</h3><button onClick={() => handleUpdateProject(prev => ({...prev, selectedItemIds: []}))}><Icon name="X" className="w-4 h-4 opacity-60"/></button></div><div className="space-y-2"><label className="text-xs opacity-60">{t.editor.props.text}</label><textarea className={`w-full h-32 rounded p-2 text-sm border resize-none ${inputClass}`} value={editingText} onChange={(e) => setEditingText(e.target.value)} /><div className="flex gap-2"><button onClick={handleSplitVoiceLine} className="flex-1 bg-brand-600 text-white text-xs py-1.5 rounded">{t.editor.splitLine}</button><button onClick={() => handleGenerateSingleLine(selectedVoiceLine.id)} className="flex-1 border border-brand-600 text-brand-600 text-xs py-1.5 rounded">{t.editor.regenerate}</button></div></div></div>) : isMusicSelected ? (<div className="p-4 space-y-4"><div className="flex items-center justify-between"><h3 className="text-xs font-bold opacity-60 uppercase">{t.editor.props.bgTrack}</h3><button onClick={() => handleDeleteItem()} className="text-red-500"><Icon name="Trash2" className="w-4 h-4"/></button></div><div className="space-y-2"><label className="text-xs opacity-60">{t.editor.props.musicVol}</label><input type="range" min="0" max="1" step="0.05" value={project.musicVolume} onChange={(e) => handleUpdateProject(prev => ({ ...prev, musicVolume: parseFloat(e.target.value) }))} className="w-full accent-green-500"/></div><label className="flex items-center gap-2 cursor-pointer p-2 rounded border border-gray-800 bg-gray-900/50"><input type="checkbox" checked={project.audioDucking || false} onChange={(e) => handleUpdateProject(prev => ({ ...prev, audioDucking: e.target.checked }))} className="rounded accent-brand-500 w-4 h-4"/><span className="text-xs font-medium">{t.editor.props.ducking}</span></label><div className="pt-2"><label className={`flex items-center justify-center gap-2 w-full py-2 rounded border cursor-pointer ${inputClass}`}><Icon name="Upload" className="w-3 h-3"/><span className="text-xs font-medium">{t.editor.uploadMusic}</span><input type="file" accept="audio/*" className="hidden" onChange={handleCustomMusicUpload} /></label></div><div className="grid grid-cols-2 gap-2 mt-2">{STOCK_MUSIC.map(m => (<button key={m.name} onClick={() => handleSetMusic(m.url)} className={`p-2 text-xs rounded border transition-colors text-center truncate ${theme === 'light' ? 'border-gray-300 hover:bg-gray-100' : 'border-gray-700 hover:bg-gray-800'}`}>{m.name}</button>))}</div></div>) : (<div className="p-4 space-y-6 opacity-60"><div className="flex flex-col items-center justify-center text-center py-8"><Icon name="MousePointer2" className="w-8 h-8 mb-2 opacity-50"/><p className="text-sm">{t.editor.selectItem}</p></div><div className="space-y-2 pt-4 border-t border-gray-700/50"><label className="text-xs font-bold uppercase tracking-wider">{t.editor.style}</label><div className="grid grid-cols-2 gap-2">{Object.values(SubtitleStyle).map(s => (<button key={s} onClick={() => handleUpdateProject(prev => ({ ...prev, subtitleStyle: s }))} className={`text-[10px] px-2 py-1.5 rounded border transition-all ${project.subtitleStyle === s ? 'bg-brand-600 border-brand-600 text-white' : (theme === 'light' ? 'bg-gray-200 border-gray-300 text-gray-700' : 'bg-black/20 border-gray-800')}`}>{TRANSLATIONS[lang].subtitleStyles[s] || s}</button>))}</div></div><div className="space-y-2"><label className="text-xs font-bold uppercase tracking-wider">{t.editor.canvas}</label><div className={`flex p-1 rounded-lg ${theme === 'light' ? 'bg-gray-200' : 'bg-gray-800'}`}><button onClick={() => handleUpdateProject(p => ({...p, aspectRatio: '9:16'}))} className={`flex-1 py-1 text-xs rounded ${project.aspectRatio === '9:16' ? 'bg-brand-600 text-white' : 'text-gray-500'}`}>9:16</button><button onClick={() => handleUpdateProject(p => ({...p, aspectRatio: '16:9'}))} className={`flex-1 py-1 text-xs rounded ${project.aspectRatio === '16:9' ? 'bg-brand-600 text-white' : 'text-gray-500'}`}>16:9</button></div></div></div>)
                                )}
                            </div>
                        </div>

                        {/* Player & Timeline */}
                        <div className="flex-1 flex flex-col min-w-0 bg-black/50 relative">
                            <div className="flex-1 p-6 flex items-center justify-center overflow-hidden">
                              <Player 
                                ref={canvasRef} 
                                project={project} 
                                currentTime={currentTime} 
                                isPlaying={isPlaying} 
                                onTogglePlay={togglePlay} 
                                onSeek={handleSeek} 
                                width={playerW} 
                                height={playerH} 
                                lang={lang} 
                                onToggleLoop={toggleLoop} 
                                onUpdateBRoll={(updated) => handleUpdateProjectTransient(p => ({ ...p, bRoll: p.bRoll.map(b => b.id === updated.id ? updated : b) }))} 
                                onUpdateBRollCommit={(updated) => handleUpdateProject(p => ({ ...p, bRoll: p.bRoll.map(b => b.id === updated.id ? updated : b) }))}
                                onSelect={(id) => handleUpdateProjectTransient(p => ({...p, selectedItemIds: id ? [id] : []}))} 
                              />
                            </div>
                            <div className="h-72 border-t border-gray-800 shrink-0">
                                <Timeline 
                                    duration={Math.max(project.duration, 10)} 
                                    currentTime={currentTime} 
                                    onSeek={handleSeek} 
                                    lines={project.parsedLines} 
                                    bRoll={project.bRoll} 
                                    speakers={project.speakers} 
                                    isPlaying={isPlaying} 
                                    selectedItemIds={project.selectedItemIds} 
                                    onLineUpdate={(lines) => handleUpdateProject(p => ({...p, parsedLines: lines}))} 
                                    onBRollUpdate={(bRoll) => handleUpdateProject(p => ({...p, bRoll}))} 
                                    onLineUpdateTransient={(lines) => handleUpdateProjectTransient(p => ({...p, parsedLines: lines}))} 
                                    onBRollUpdateTransient={(bRoll) => handleUpdateProjectTransient(p => ({...p, bRoll}))} 
                                    onSelect={handleSelect} 
                                    onDelete={handleDeleteItem} 
                                    onUndo={handleUndo} 
                                    onRedo={handleRedo} 
                                    canUndo={historyIndex > 0} 
                                    canRedo={historyIndex < history.length - 1} 
                                    hasMusic={!!project.backgroundMusic} 
                                    theme={theme} 
                                    lang={lang}
                                    onSplit={handleSplitItem} // Split Callback
                                />
                            </div>
                        </div>
                 </div>
            </div>
            <div className={`h-full w-full absolute top-0 left-0 transition-opacity ${activeTab === 'export' ? 'opacity-100 z-10' : 'opacity-0 -z-10 pointer-events-none'}`}>
                {/* Export View (Same as before) */}
                <div className="h-full flex flex-col items-center justify-center p-8"><div className={`max-w-2xl w-full p-8 rounded-2xl border shadow-2xl flex flex-col gap-8 ${theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-800'}`}><div className="text-center"><h2 className={`text-2xl font-bold mb-2 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`}>{t.export.ready}</h2><p className="text-gray-500">{t.export.readySub}</p></div><div className="grid grid-cols-3 gap-4"><button onClick={() => setExportType('video')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 ${exportType === 'video' ? 'border-brand-500 text-brand-500 bg-brand-500/5' : (theme === 'light' ? 'border-gray-200 text-gray-600 hover:border-gray-300' : 'border-gray-700 text-gray-400 hover:border-gray-600')}`}><Icon name="Video" className="w-6 h-6"/><span className="font-semibold">{t.export.video}</span></button><button onClick={() => setExportType('audio')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 ${exportType === 'audio' ? 'border-brand-500 text-brand-500 bg-brand-500/5' : (theme === 'light' ? 'border-gray-200 text-gray-600 hover:border-gray-300' : 'border-gray-700 text-gray-400 hover:border-gray-600')}`}><Icon name="Music" className="w-6 h-6"/><span className="font-semibold">{t.export.audio}</span></button><button onClick={() => setExportType('srt')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 ${exportType === 'srt' ? 'border-brand-500 text-brand-500 bg-brand-500/5' : (theme === 'light' ? 'border-gray-200 text-gray-600 hover:border-gray-300' : 'border-gray-700 text-gray-400 hover:border-gray-600')}`}><Icon name="FileText" className="w-6 h-6"/><span className="font-semibold">SRT</span></button></div>
                {exportType === 'video' && (<div className={`w-full space-y-4 p-4 rounded-xl border ${theme === 'light' ? 'bg-gray-50 border-gray-200' : 'bg-gray-800/50 border-gray-700'}`}><div className="space-y-2"><label className="text-xs font-bold uppercase opacity-50">Resolution</label><div className="flex gap-2">{(['720p', '1080p', '2k'] as ExportResolution[]).map(r => (<button key={r} onClick={() => setExportRes(r)} className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${exportRes === r ? 'bg-brand-600 text-white border-brand-600' : (theme === 'light' ? 'bg-white border-gray-300 text-gray-700' : 'bg-gray-700 border-transparent text-gray-300')}`}>{r}</button>))}</div></div><div className="space-y-2"><label className="text-xs font-bold uppercase opacity-50">{t.export.format}</label><div className="flex gap-2"><button onClick={() => setExportFormat('mp4')} className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${exportFormat === 'mp4' ? 'bg-brand-600 text-white border-brand-600' : (theme === 'light' ? 'bg-white border-gray-300 text-gray-700' : 'bg-gray-700 border-transparent text-gray-300')}`}>MP4</button><button onClick={() => setExportFormat('webm')} className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${exportFormat === 'webm' ? 'bg-brand-600 text-white border-brand-600' : (theme === 'light' ? 'bg-white border-gray-300 text-gray-700' : 'bg-gray-700 border-transparent text-gray-300')}`}>WebM</button></div></div><div className="space-y-2"><label className="text-xs font-bold uppercase opacity-50">{t.export.quality}</label><div className="flex gap-2"><button onClick={() => setExportQuality('high')} className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${exportQuality === 'high' ? 'bg-brand-600 text-white border-brand-600' : (theme === 'light' ? 'bg-white border-gray-300 text-gray-700' : 'bg-gray-700 border-transparent text-gray-300')}`}>{t.export.high}</button><button onClick={() => setExportQuality('medium')} className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${exportQuality === 'medium' ? 'bg-brand-600 text-white border-brand-600' : (theme === 'light' ? 'bg-white border-gray-300 text-gray-700' : 'bg-gray-700 border-transparent text-gray-300')}`}>{t.export.medium}</button><button onClick={() => setExportQuality('low')} className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${exportQuality === 'low' ? 'bg-brand-600 text-white border-brand-600' : (theme === 'light' ? 'bg-white border-gray-300 text-gray-700' : 'bg-gray-700 border-transparent text-gray-300')}`}>{t.export.low}</button></div></div></div>)}
                <div className="border-t pt-6 border-gray-500/20">{exportStatus === 'exporting' ? (<div className="space-y-3"><div className="flex justify-between text-sm"><span>{t.export.status.rendering}</span><span>{exportProgress}%</span></div><div className="h-2 rounded-full bg-gray-500/20 overflow-hidden"><div className="h-full bg-brand-500 transition-all duration-300" style={{ width: `${exportProgress}%` }}></div></div></div>) : (<button onClick={handleExport} className="w-full py-4 rounded-xl bg-brand-600 text-white font-bold text-lg hover:bg-brand-500 shadow-lg shadow-brand-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]">{t.export.download}</button>)}</div></div></div>
            </div>
         </div>
      </div>
    </div>
  );
};
export default App;