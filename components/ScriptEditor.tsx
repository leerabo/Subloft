
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { Speaker, ScriptLine, Language, Theme } from '../types';
import { AVAILABLE_VOICES, TRANSLATIONS } from '../constants';
import { Icon } from './Icon';

interface Props {
  initialScript: string;
  speakers: Speaker[];
  parsedLines: ScriptLine[];
  onUpdate: (script: string, speakers: Speaker[], lines: ScriptLine[]) => void;
  onGenerateSingleLine: (lineId: string) => void;
  onPlayLine: (lineId: string) => void;
  onPreviewVoice: (voiceName: string) => Promise<AudioBuffer | null>;
  onLineSelect: (lineId: string) => void; // NEW: Callback when cursor moves
  activeLineId?: string | null; // NEW: Which line is currently active
  lang: Language;
  theme: Theme;
  isGenerating: boolean;
}

const COLORS = ['#F87171', '#60A5FA', '#34D399', '#A78BFA', '#FBBF24', '#EC4899', '#F59E0B'];

export const ScriptEditor: React.FC<Props> = ({ 
    initialScript, 
    speakers: initialSpeakers, 
    parsedLines, 
    onUpdate, 
    onGenerateSingleLine,
    onPlayLine,
    onPreviewVoice,
    onLineSelect,
    activeLineId,
    lang, 
    theme,
    isGenerating
}) => {
  const t = TRANSLATIONS[lang].script;
  const [text, setText] = useState(initialScript);
  const [managedSpeakers, setManagedSpeakers] = useState<Speaker[]>(initialSpeakers);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cursorTarget = useRef<number | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  
  const [previewState, setPreviewState] = useState<{ voice: string, status: 'loading' | 'playing' } | null>(null);
  const previewCache = useRef<Map<string, AudioBuffer>>(new Map());
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const containerClass = theme === 'light' ? 'bg-white border-gray-200 text-gray-900' : 'bg-gray-850 border-gray-750 text-white';
  const textareaClass = theme === 'light' ? 'text-gray-900 placeholder-gray-400' : 'text-gray-200 placeholder-gray-600';
  const subContainerClass = theme === 'light' ? 'bg-gray-50 border-gray-200 hover:bg-gray-100' : 'bg-black/20 border-gray-800 hover:bg-gray-800/50';
  const activeClass = theme === 'light' ? 'ring-2 ring-brand-500 bg-brand-50' : 'ring-2 ring-brand-500 bg-brand-900/20';

  const charCount = text.length;
  const totalDuration = parsedLines.some(l => l.audioId) 
      ? parsedLines.reduce((acc, l) => acc + (l.duration || 0), 0)
      : charCount * 0.2;

  // Cursor Fix: Restore position immediately after DOM paint
  useLayoutEffect(() => {
      if (cursorTarget.current !== null && textareaRef.current) {
          textareaRef.current.setSelectionRange(cursorTarget.current, cursorTarget.current);
          textareaRef.current.focus();
          cursorTarget.current = null;
      }
  }, [text]);

  // Sync Props
  useEffect(() => {
    if (parsedLines.length === 0 && initialScript.length > 0) {
        parseScript(initialScript, initialSpeakers);
    }
  }, []);

  useEffect(() => {
    if (initialScript !== text) setText(initialScript);
    if (initialSpeakers.length !== managedSpeakers.length) setManagedSpeakers(initialSpeakers);
  }, [initialScript, initialSpeakers]);

  // Scroll active line into view
  useEffect(() => {
      if (activeLineId && listRef.current) {
          const el = document.getElementById(`preview-line-${activeLineId}`);
          if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
      }
  }, [activeLineId]);

  // --- Smart Splitter ---
  const splitTextSmartly = (inputText: string): string[] => {
      const segments: string[] = [];
      let buffer = "";
      
      for (let i = 0; i < inputText.length; i++) {
          const char = inputText[i];
          buffer += char;

          if (char === '\n') {
              if (buffer.trim()) segments.push(buffer.trim());
              buffer = "";
              continue;
          }
          if (/[.?!。？！]/.test(char)) {
              if (buffer.trim()) segments.push(buffer.trim());
              buffer = "";
              continue;
          }
          if (/[,，;；]/.test(char)) {
              if (buffer.length > 15) {
                  if (buffer.trim()) segments.push(buffer.trim());
                  buffer = "";
              }
          }
      }
      if (buffer.trim()) segments.push(buffer.trim());
      return segments;
  };

  const parseScript = (currentText: string, currentSpeakers: Speaker[]) => {
    const rawLines = currentText.split('\n');
    const parsedLinesResult: ScriptLine[] = [];
    const tempSpeakersMap = new Map<string, Speaker>();
    currentSpeakers.forEach(s => tempSpeakersMap.set(s.name, s));
    let speakerIndex = currentSpeakers.length;
    let currentSpeaker: Speaker | null = null; 

    rawLines.forEach((rawLine, idx) => {
      const trimmedLine = rawLine.trim();
      if (!trimmedLine) return; 
      
      const match = trimmedLine.match(/^([^:]+):(.+)$/);
      let contentToProcess = '';

      if (match) {
        const name = match[1].trim();
        contentToProcess = match[2].trim();
        
        if (!tempSpeakersMap.has(name)) {
          let gender: 'Male' | 'Female' = 'Male';
          let defaultVoice = 'Puck';
          if (name.toLowerCase() === 'narrator') { gender = 'Male'; defaultVoice = 'Fenrir'; } 
          else if (['Alice', 'Kore', 'Jane'].includes(name)) { gender = 'Female'; defaultVoice = 'Kore'; }
          
          const newSpeaker: Speaker = {
            id: `spk_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            name, 
            color: COLORS[speakerIndex % COLORS.length], 
            voiceType: 'preset', 
            voice: { voiceName: defaultVoice, gender }
          };
          tempSpeakersMap.set(name, newSpeaker);
          speakerIndex++;
        }
        currentSpeaker = tempSpeakersMap.get(name)!;
      } else if (currentSpeaker) {
        contentToProcess = trimmedLine;
      } else { 
        return; 
      }

      if (currentSpeaker && contentToProcess) {
        const splitChunks = splitTextSmartly(contentToProcess);
        splitChunks.forEach((chunk, chunkIdx) => {
            const existingLine = parsedLines.find(l => l.speakerId === currentSpeaker!.id && l.text === chunk && l.audioId !== undefined);
            parsedLinesResult.push({
                id: existingLine ? existingLine.id : `line_${idx}_${chunkIdx}_${Date.now()}`,
                speakerId: currentSpeaker!.id,
                text: chunk,
                audioId: existingLine ? existingLine.audioId : undefined,
                isGenerating: existingLine ? existingLine.isGenerating : false,
                startTime: existingLine ? existingLine.startTime : undefined,
                duration: existingLine ? existingLine.duration : undefined,
                waveform: existingLine ? existingLine.waveform : undefined
            });
        });
      }
    });
    
    const finalSpeakers = Array.from(tempSpeakersMap.values());
    onUpdate(currentText, finalSpeakers, parsedLinesResult);
    setManagedSpeakers(finalSpeakers);
  };

  // --- Detect Active Line from Cursor ---
  const handleCursorMove = () => {
      if (!textareaRef.current) return;
      const cursor = textareaRef.current.selectionStart;
      const fullText = textareaRef.current.value;
      
      // Rough logic: iterate parsed lines, match text content to find where cursor falls
      // This is complex because parsedLines are split. 
      // Simplified approach: Map back parsed lines to the full text is hard due to cleaning.
      // Fallback: Determine active Speaker Block first, then approximation.
      // For MVP: Let's iterate through parsedLines and keep a running approximate length index.
      
      let runningIndex = 0;
      let foundId: string | null = null;
      
      // Note: This assumes parsedLines order matches text order roughly. 
      // Since we parse strictly top-down, this usually holds.
      for (const line of parsedLines) {
          // +1 for possible space/newline estimate
          const len = line.text.length;
          // Check if cursor is within this segment's window
          // We add a buffer because splitting removes chars
          if (cursor >= runningIndex && cursor <= runningIndex + len + 20) {
              foundId = line.id;
              // Don't break immediately, keep looking for tighter match or just use first hit
              if (cursor <= runningIndex + len) break; 
          }
          runningIndex += len;
      }
      
      if (foundId && foundId !== activeLineId) {
          onLineSelect(foundId);
      }
  };

  const handleAddSpeaker = () => {
    const newSpeaker: Speaker = {
        id: `spk_${Date.now()}`, name: `Speaker ${managedSpeakers.length + 1}`, color: COLORS[managedSpeakers.length % COLORS.length], voiceType: 'preset', voice: { voiceName: 'Puck', gender: 'Male' }
    };
    const updated = [...managedSpeakers, newSpeaker];
    setManagedSpeakers(updated);
    parseScript(text, updated);
  };

  const handleUpdateSpeaker = (id: string, updates: Partial<Speaker>) => {
    const updated = managedSpeakers.map(s => s.id === id ? { ...s, ...updates } : s);
    setManagedSpeakers(updated);
    parseScript(text, updated);
  };

  const handleDeleteSpeaker = (id: string) => {
      const updated = managedSpeakers.filter(s => s.id !== id);
      setManagedSpeakers(updated);
      parseScript(text, updated);
  };

  const insertSpeakerTag = (name: string) => {
      if (!textareaRef.current) return;
      const start = textareaRef.current.selectionStart;
      const end = textareaRef.current.selectionEnd;
      const tag = `${name}: `;
      const newText = text.substring(0, start) + tag + text.substring(end);
      setText(newText);
      cursorTarget.current = start + tag.length;
  };

  const handleSpeakerFileUpload = (speakerId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.[0]) return;
    const file = e.target.files[0];
    const reader = new FileReader();
    reader.onload = (evt) => { if (evt.target?.result) handleUpdateSpeaker(speakerId, { voiceType: 'custom', customVoice: { source: 'upload', name: file.name, mimeType: file.type, data: evt.target.result as string } }); };
    reader.readAsDataURL(file);
  };
  
  const handlePreviewClick = async (voiceName: string) => {
      if (previewState?.status === 'playing' && previewState.voice === voiceName) { if (previewSourceRef.current) try { previewSourceRef.current.stop(); } catch(e){} setPreviewState(null); return; }
      setPreviewState({ voice: voiceName, status: 'loading' });
      let buffer = previewCache.current.get(voiceName);
      if (!buffer) { buffer = await onPreviewVoice(voiceName) || null; if (buffer) previewCache.current.set(voiceName, buffer); }
      if (buffer) {
          setPreviewState({ voice: voiceName, status: 'playing' });
          const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(ctx.destination);
          source.onended = () => { setPreviewState(null); ctx.close(); };
          source.start();
          previewSourceRef.current = source;
      } else { setPreviewState(null); }
  };

  // --- Zen Mode Logic ---
  const fullScreenClass = isFullScreen 
      ? 'fixed inset-0 z-[200] w-screen h-screen m-0 rounded-none bg-gray-950' 
      : `flex-1 p-4 rounded-xl border shadow-lg ${containerClass}`;

  return (
    <div className="flex h-full gap-6">
      {/* Editor Column */}
      <div className="flex-1 flex flex-col gap-4 min-h-0 relative">
        
        {/* Text Input Container */}
        <div className={`flex flex-col min-h-0 transition-all ${fullScreenClass}`}>
            <div className="flex justify-between items-center mb-2 shrink-0 p-2">
                <h3 className={`text-sm font-semibold opacity-70 uppercase tracking-wider ${isFullScreen ? 'hidden' : ''}`}>{t.inputTitle}</h3>
                <button 
                    onClick={() => setIsFullScreen(!isFullScreen)} 
                    className="p-2 rounded hover:bg-gray-700/50 ml-auto text-gray-400 hover:text-white transition-colors" 
                    title={isFullScreen ? "Exit Zen Mode" : "Zen Mode"}
                >
                    <Icon name={isFullScreen ? "Minimize" : "Maximize"} className="w-5 h-5"/>
                </button>
            </div>
            
            <div className={`flex flex-wrap gap-2 mb-3 pb-3 border-b shrink-0 ${isFullScreen ? 'justify-center px-8' : ''} ${theme === 'light' ? 'border-gray-200' : 'border-gray-800'}`}>
                <span className="text-xs opacity-50 flex items-center">{t.quickInsert}</span>
                {managedSpeakers.length > 0 ? managedSpeakers.map(s => (
                    <button key={s.id} onClick={() => insertSpeakerTag(s.name)} disabled={isGenerating} className={`px-2 py-1 text-xs rounded border transition-colors flex items-center gap-1 ${theme === 'light' ? 'bg-gray-100 border-gray-200 hover:bg-gray-200' : 'bg-gray-800 border-gray-700 hover:bg-gray-700'}`} style={{ borderLeftColor: s.color, borderLeftWidth: 3 }}>{s.name}</button>
                )) : (<span className="text-xs opacity-30 italic">{t.addSpeakerHint}</span>)}
            </div>
            
            <textarea 
                ref={textareaRef} 
                className={`flex-1 w-full bg-transparent resize-none focus:outline-none font-mono leading-relaxed custom-scrollbar ${textareaClass}`} 
                value={text} 
                onChange={(e) => setText(e.target.value)} 
                onBlur={() => parseScript(text, managedSpeakers)} 
                onSelect={handleCursorMove}
                onClick={handleCursorMove}
                onKeyUp={handleCursorMove}
                placeholder={t.placeholder} 
                disabled={isGenerating}
                style={{ 
                    fontSize: isFullScreen ? '20px' : '14px', 
                    lineHeight: isFullScreen ? '1.8' : '1.6', 
                    maxWidth: isFullScreen ? '800px' : '100%', 
                    margin: isFullScreen ? '0 auto' : '0',
                    padding: isFullScreen ? '0 2rem' : '0'
                }} 
            />
            
            <div className={`pt-2 border-t border-gray-500/10 flex justify-between text-[10px] opacity-50 font-mono ${isFullScreen ? 'max-w-4xl mx-auto w-full px-8' : ''}`}>
                <span>Chars: {charCount}</span>
                <span>Est. Time: {totalDuration.toFixed(1)}s</span>
            </div>
        </div>

        {/* Preview List (Hidden in Zen Mode) */}
        <div className={`flex-[1.2] flex flex-col rounded-xl border shadow-lg overflow-hidden min-h-0 ${containerClass} ${isFullScreen ? 'hidden' : ''}`}>
             <div className="p-2 border-b border-gray-800 bg-gray-900/50 flex items-center justify-between shrink-0"><h3 className="text-xs font-bold uppercase opacity-60 ml-2">{t.smartSplitTitle}</h3><span className="text-[10px] opacity-40">{t.smartSplitSub}</span></div>
             <div className={`flex-1 overflow-y-auto p-0 custom-scrollbar`} ref={listRef}>
                 {parsedLines.length === 0 ? (
                     <div className="h-full flex flex-col items-center justify-center opacity-40 text-xs"><Icon name="FileText" className="w-8 h-8 mb-2 opacity-50" /><span>{t.visualizationHint}</span></div>
                 ) : (
                     <div className="divide-y divide-gray-800/50">
                         {parsedLines.map((line) => {
                             const speaker = managedSpeakers.find(s => s.id === line.speakerId);
                             const isActive = line.id === activeLineId;
                             return (
                                 <div id={`preview-line-${line.id}`} key={line.id} className={`flex items-center gap-3 p-3 group transition-all duration-300 ${isActive ? activeClass : subContainerClass}`} style={{ borderLeftWidth: '4px', borderLeftColor: speaker?.color || 'transparent' }}>
                                     <button onClick={() => onPlayLine(line.id)} disabled={!line.audioId} className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${line.audioId ? (theme === 'light' ? 'bg-white border hover:bg-brand-50 text-brand-600' : 'bg-gray-800 hover:bg-gray-700 text-white') : 'opacity-20 cursor-not-allowed bg-gray-500/10'}`}><Icon name="Play" className="w-3.5 h-3.5 fill-current" /></button>
                                     <div className="flex-1 min-w-0 flex flex-col justify-center">
                                         <div className="flex items-center gap-2 mb-0.5">
                                             <span className="text-xs font-bold uppercase tracking-wide opacity-80">{speaker?.name}</span>
                                             {!line.audioId && (<span className="text-[9px] bg-yellow-500/20 text-yellow-500 px-1.5 rounded-full">{t.pending}</span>)}
                                         </div>
                                         <p className={`text-sm leading-snug font-medium ${theme === 'light' ? 'text-gray-800' : 'text-gray-200'}`}>{line.text}</p>
                                     </div>
                                     <button onClick={() => onGenerateSingleLine(line.id)} disabled={isGenerating} className={`p-2 rounded-lg transition-all opacity-0 group-hover:opacity-100 ${line.isGenerating ? 'bg-transparent opacity-100' : (theme === 'light' ? 'hover:bg-gray-200 text-gray-500' : 'hover:bg-gray-700 text-gray-400')}`}>{line.isGenerating ? (<Icon name="Loader2" className="w-4 h-4 animate-spin text-brand-500" />) : (<Icon name="RefreshCw" className="w-4 h-4" />)}</button>
                                 </div>
                             );
                         })}
                     </div>
                 )}
             </div>
        </div>
      </div>

      {/* Speakers Panel (Hidden in Zen Mode) */}
      <div className={`w-80 p-4 rounded-xl border shadow-lg flex flex-col overflow-hidden ${containerClass} ${isFullScreen ? 'hidden' : ''} ${isGenerating ? 'opacity-50 pointer-events-none' : ''}`}>
        <div className="flex items-center justify-between mb-4 shrink-0"><h3 className="text-sm font-semibold opacity-70 uppercase tracking-wider">{t.castTitle}</h3><button onClick={handleAddSpeaker} disabled={isGenerating} className={`p-1.5 rounded text-white transition-colors ${isGenerating ? 'bg-gray-600 cursor-not-allowed' : 'bg-brand-600 hover:bg-brand-500'}`}><Icon name="Plus" className="w-4 h-4" /></button></div>
        <div className="flex-1 overflow-y-auto space-y-4 pr-1 custom-scrollbar">
          {managedSpeakers.map((speaker) => (
            <div key={speaker.id} className={`p-3 rounded-lg border group transition-all ${theme === 'light' ? 'bg-gray-50 border-gray-200' : 'bg-gray-900 border-gray-800'}`}>
              <div className="flex items-center justify-between mb-3"><div className="flex items-center gap-2 flex-1"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: speaker.color }}></div><input className={`bg-transparent text-sm font-bold focus:outline-none w-full border-b border-transparent focus:border-brand-500 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`} value={speaker.name} onChange={(e) => handleUpdateSpeaker(speaker.id, { name: e.target.value })} disabled={isGenerating}/></div><button onClick={() => handleDeleteSpeaker(speaker.id)} disabled={isGenerating} className={`text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity ${isGenerating ? 'cursor-not-allowed' : ''}`}><Icon name="Trash2" className="w-3 h-3" /></button></div>
              <div className="flex mb-3 text-[10px] rounded bg-black/5 p-0.5 border border-black/5"><button onClick={() => handleUpdateSpeaker(speaker.id, { voiceType: 'preset' })} disabled={isGenerating} className={`flex-1 py-1 rounded ${speaker.voiceType === 'preset' ? 'bg-brand-500 text-white' : 'text-gray-500'}`}>{t.voiceTypes.preset}</button><button onClick={() => handleUpdateSpeaker(speaker.id, { voiceType: 'custom' })} disabled={isGenerating} className={`flex-1 py-1 rounded ${speaker.voiceType === 'custom' ? 'bg-brand-500 text-white' : 'text-gray-500'}`}>{t.voiceTypes.custom}</button></div>
              <div className="space-y-2">{speaker.voiceType === 'preset' ? (<div className="flex items-center gap-2"><select className={`w-full text-xs rounded border px-2 py-1.5 ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`} value={speaker.voice.voiceName} onChange={(e) => handleUpdateSpeaker(speaker.id, { voice: { ...speaker.voice, voiceName: e.target.value } })} disabled={isGenerating}>{AVAILABLE_VOICES.map(v => (<option key={v.name} value={v.name}>{v.name} ({v.gender})</option>))}</select><button onClick={() => handlePreviewClick(speaker.voice.voiceName)} disabled={isGenerating} className={`p-1.5 rounded ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'} ${previewState?.voice === speaker.voice.voiceName ? 'text-brand-500' : ''}`}>{previewState?.voice === speaker.voice.voiceName && previewState?.status === 'loading' ? <Icon name="Loader2" className="w-3 h-3 animate-spin"/> : <Icon name="Play" className="w-3 h-3"/>}</button></div>) : (<div className={`p-2 rounded border text-xs ${theme === 'light' ? 'bg-white' : 'bg-black/20 border-gray-700'}`}><div className="flex justify-between items-center"><span className="opacity-60">{speaker.customVoice?.name || t.cloning.noSample}</span><label className="cursor-pointer"><Icon name="Upload" className="w-3 h-3"/><input type="file" className="hidden" onChange={(e) => handleSpeakerFileUpload(speaker.id, e)} disabled={isGenerating}/></label></div></div>)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
    