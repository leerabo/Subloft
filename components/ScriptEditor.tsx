
import React, { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { Speaker, ScriptLine, Language, Theme, GlobalSettings } from '../types';
import { AVAILABLE_VOICES, TRANSLATIONS, VOICE_STYLES, CLONE_SAMPLE_TEXT } from '../constants';
import { Icon } from './Icon';

interface Props {
  initialScript: string;
  speakers: Speaker[];
  parsedLines: ScriptLine[];
  onUpdate: (script: string, speakers: Speaker[], lines: ScriptLine[]) => void;
  onGenerateSingleLine: (lineId: string) => void;
  onPlayLine: (lineId: string) => void;
  onPreviewVoice: (voiceName: string) => Promise<AudioBuffer | null>;
  onLineSelect: (lineId: string) => void;
  activeLineId?: string | null;
  lang: Language;
  theme: Theme;
  isGenerating: boolean;
  globalSettings?: GlobalSettings;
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
    isGenerating,
    globalSettings
}) => {
  const t = TRANSLATIONS[lang].script;
  const [text, setText] = useState(initialScript);
  const [managedSpeakers, setManagedSpeakers] = useState<Speaker[]>(initialSpeakers);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cursorTarget = useRef<number | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lineMapRef = useRef<Map<number, { id: string }[]>>(new Map());
  
  const [previewState, setPreviewState] = useState<{ voice: string, status: 'loading' | 'playing' } | null>(null);
  const previewCache = useRef<Map<string, AudioBuffer>>(new Map());
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);

  // Recording State
  const [recordingSpeakerId, setRecordingSpeakerId] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Focus management for the visual editor
  const [editingLineId, setEditingLineId] = useState<string | null>(null);

  // Layout Resizing State
  const containerRef = useRef<HTMLDivElement>(null);
  const [leftPanelWidth, setLeftPanelWidth] = useState(40); // Percentage
  const [rightPanelWidth, setRightPanelWidth] = useState(25); // Percentage
  const [isResizing, setIsResizing] = useState<'left' | 'right' | null>(null);

  const containerClass = theme === 'light' ? 'bg-white border-gray-200 text-gray-900' : 'bg-gray-850 border-gray-750 text-white';
  const textareaClass = theme === 'light' ? 'text-gray-900 placeholder-gray-400' : 'text-gray-200 placeholder-gray-600';
  const subContainerClass = theme === 'light' ? 'bg-gray-50 border-gray-200 hover:bg-gray-100' : 'bg-black/20 border-gray-800 hover:bg-gray-800/50';
  const activeClass = theme === 'light' ? 'ring-2 ring-brand-500 bg-brand-50' : 'ring-2 ring-brand-500 bg-brand-900/20';

  const charCount = text.length;
  const totalDuration = parsedLines.some(l => l.audioId) 
      ? parsedLines.reduce((acc, l) => acc + (l.duration || 0), 0)
      : charCount * 0.2;

  // Cursor Fix
  useLayoutEffect(() => {
      if (cursorTarget.current !== null && textareaRef.current) {
          textareaRef.current.setSelectionRange(cursorTarget.current, cursorTarget.current);
          textareaRef.current.focus();
          cursorTarget.current = null;
      }
  }, [text]);

  // Initial Sync
  useEffect(() => {
    if (parsedLines.length === 0 && initialScript.length > 0) {
        parseScript(initialScript, initialSpeakers);
    }
  }, []);

  // External State Sync & Auto-Parse (e.g. from Magic Write)
  useEffect(() => {
    const scriptChanged = initialScript !== text;
    const speakersChanged = JSON.stringify(initialSpeakers) !== JSON.stringify(managedSpeakers);

    if (scriptChanged || speakersChanged) {
        const newText = initialScript;
        const newSpeakers = initialSpeakers;
        
        setText(newText);
        setManagedSpeakers(newSpeakers);
        
        // Force parse immediately to populate Smart Split
        // This ensures Magic Write output is visualized instantly
        if (scriptChanged) {
            parseScript(newText, newSpeakers);
        }
    }
  }, [initialScript, initialSpeakers]);

  // Real-time Parsing (Debounced) - Only runs if user edits the RAW textarea manually
  useEffect(() => {
      const timeout = setTimeout(() => {
          if (!isGenerating && document.activeElement === textareaRef.current) {
              parseScript(text, managedSpeakers);
          }
      }, 500);
      return () => clearTimeout(timeout);
  }, [text, managedSpeakers, isGenerating]);

  // Scroll active line with delay
  useEffect(() => {
      if (activeLineId && listRef.current && !editingLineId) {
          const timer = setTimeout(() => {
            const el = document.getElementById(`preview-line-${activeLineId}`);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          }, 100);
          return () => clearTimeout(timer);
      }
  }, [activeLineId, editingLineId]);

  // Resizing Logic
  const startResizingLeft = useCallback(() => setIsResizing('left'), []);
  const startResizingRight = useCallback(() => setIsResizing('right'), []);
  const stopResizing = useCallback(() => setIsResizing(null), []);

  const resize = useCallback((e: MouseEvent) => {
      if (!isResizing || !containerRef.current) return;
      
      const containerRect = containerRef.current.getBoundingClientRect();
      const containerWidth = containerRect.width;
      
      if (isResizing === 'left') {
          const newLeftWidth = ((e.clientX - containerRect.left) / containerWidth) * 100;
          // Constraints: Min 20%, Max (100 - Right - 20)%
          const maxLeft = 100 - rightPanelWidth - 15;
          if (newLeftWidth > 15 && newLeftWidth < maxLeft) {
              setLeftPanelWidth(newLeftWidth);
          }
      } else if (isResizing === 'right') {
          const newRightWidth = ((containerRect.right - e.clientX) / containerWidth) * 100;
          // Constraints: Min 15%, Max (100 - Left - 20)%
          const maxRight = 100 - leftPanelWidth - 15;
          if (newRightWidth > 15 && newRightWidth < maxRight) {
              setRightPanelWidth(newRightWidth);
          }
      }
  }, [isResizing, leftPanelWidth, rightPanelWidth]);

  useEffect(() => {
      if (isResizing) {
          window.addEventListener('mousemove', resize);
          window.addEventListener('mouseup', stopResizing);
      }
      return () => {
          window.removeEventListener('mousemove', resize);
          window.removeEventListener('mouseup', stopResizing);
      };
  }, [isResizing, resize, stopResizing]);


  // Helper to patch the map without full re-parse
  const patchLineMapForSplit = (originalId: string, newIds: string[]) => {
      const map = lineMapRef.current;
      for (const [lineIdx, segments] of map.entries()) {
          const segIdx = segments.findIndex(s => s.id === originalId);
          if (segIdx !== -1) {
              const newSegments = newIds.map(id => ({ id }));
              const updated = [...segments];
              updated.splice(segIdx, 1, ...newSegments);
              map.set(lineIdx, updated);
              return;
          }
      }
  };

  const patchLineMapForMerge = (keptId: string, removedId: string) => {
      const map = lineMapRef.current;
      for (const [lineIdx, segments] of map.entries()) {
          const removedIdx = segments.findIndex(s => s.id === removedId);
          if (removedIdx !== -1) {
              const updated = [...segments];
              updated.splice(removedIdx, 1, { id: keptId });
              map.set(lineIdx, updated);
          }
      }
  };

  const handleLineUpdate = (id: string, updates: Partial<ScriptLine>) => {
      // If we are updating text, we reset audioId. If changing style/speed, we should probably reset audioId too to force regen.
      const shouldResetAudio = 'text' in updates || 'style' in updates || 'speed' in updates;
      
      const updatedLines = parsedLines.map(l => 
          l.id === id 
          ? { ...l, ...updates, ...(shouldResetAudio ? { audioId: undefined } : {}) } 
          : l
      );
      onUpdate(text, managedSpeakers, updatedLines);
  };

  const handleVisualLineKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>, line: ScriptLine) => {
      const index = parsedLines.findIndex(l => l.id === line.id);
      if (index === -1) return;

      // Handle Enter (Split)
      if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          const cursor = e.currentTarget.selectionStart;
          const textBefore = line.text.substring(0, cursor).trim();
          const textAfter = line.text.substring(cursor).trim();

          if (!textAfter && textBefore) return; // Don't split if at end

          const line1 = { ...line, text: textBefore || "...", audioId: undefined };
          const line2 = { 
              id: `line_${Date.now()}_split`, 
              speakerId: line.speakerId, 
              text: textAfter, 
              audioId: undefined,
              isGenerating: false,
              style: line.style, // Inherit style
              speed: line.speed  // Inherit speed
          };

          const newLines = [...parsedLines];
          if (textBefore) {
              newLines.splice(index, 1, line1, line2);
              patchLineMapForSplit(line.id, [line1.id, line2.id]);
          } else {
              newLines.splice(index, 1, line2);
              patchLineMapForSplit(line.id, [line2.id]);
          }

          onUpdate(text, managedSpeakers, newLines);
          
          setTimeout(() => {
              const el = document.getElementById(`editor-area-${line2.id}`);
              if (el) (el as HTMLTextAreaElement).focus();
          }, 50);
      }

      // Handle Backspace (Merge)
      if (e.key === 'Backspace' && !e.shiftKey) {
          const cursor = e.currentTarget.selectionStart;
          const selectionLength = e.currentTarget.selectionEnd - cursor;

          // Only merge if cursor is at 0 and no text is selected
          if (cursor === 0 && selectionLength === 0 && index > 0) {
              e.preventDefault();
              const prevLine = parsedLines[index - 1];
              const cursorPositionForFocus = prevLine.text.length;
              const mergedText = prevLine.text + line.text;
              const mergedPrevLine = { ...prevLine, text: mergedText, audioId: undefined };

              const newLines = [...parsedLines];
              newLines.splice(index - 1, 2, mergedPrevLine);

              patchLineMapForMerge(mergedPrevLine.id, line.id);
              onUpdate(text, managedSpeakers, newLines);

              setTimeout(() => {
                  const el = document.getElementById(`editor-area-${mergedPrevLine.id}`) as HTMLTextAreaElement;
                  if (el) {
                      el.focus();
                      el.setSelectionRange(cursorPositionForFocus, cursorPositionForFocus);
                  }
              }, 50);
          }
      }
  };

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
              if (buffer.length > 12) { 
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
    const tempLineMap = new Map<number, { id: string }[]>();
    
    currentSpeakers.forEach(s => tempSpeakersMap.set(s.name, s));
    let currentSpeaker: Speaker | null = currentSpeakers.length > 0 ? currentSpeakers[0] : null;

    rawLines.forEach((rawLine, idx) => {
      const trimmedLine = rawLine.trim();
      if (!trimmedLine) {
          tempLineMap.set(idx, []);
          return;
      }

      let splitIndex = -1;
      const idxEn = trimmedLine.indexOf(':');
      const idxCn = trimmedLine.indexOf('：');
      const idxUni = trimmedLine.indexOf('\uff1a');
      const foundIndices = [idxEn, idxCn, idxUni].filter(i => i !== -1);
      if (foundIndices.length > 0) splitIndex = Math.min(...foundIndices);

      let contentToProcess = trimmedLine; 
      if (splitIndex > 0) {
          const potentialName = trimmedLine.substring(0, splitIndex).trim();
          if (tempSpeakersMap.has(potentialName)) {
              currentSpeaker = tempSpeakersMap.get(potentialName)!;
              contentToProcess = trimmedLine.substring(splitIndex + 1).trim();
          } else {
              contentToProcess = trimmedLine;
          }
      }

      const generatedIds: { id: string }[] = [];
      if (currentSpeaker && contentToProcess) {
        const splitChunks = splitTextSmartly(contentToProcess);
        splitChunks.forEach((chunk, chunkIdx) => {
            const existingLine = parsedLines.find(l => 
                l.speakerId === currentSpeaker!.id && 
                l.text === chunk && 
                l.audioId !== undefined
            );
            
            const newId = existingLine ? existingLine.id : `line_${idx}_${chunkIdx}_${Date.now()}`;
            parsedLinesResult.push({
                id: newId,
                speakerId: currentSpeaker!.id,
                text: chunk,
                audioId: existingLine ? existingLine.audioId : undefined,
                isGenerating: existingLine ? existingLine.isGenerating : false,
                startTime: existingLine ? existingLine.startTime : undefined,
                duration: existingLine ? existingLine.duration : undefined,
                waveform: existingLine ? existingLine.waveform : undefined,
                style: existingLine ? existingLine.style : undefined, // Preserve style if exists
                speed: existingLine ? existingLine.speed : undefined // Preserve speed if exists
            });
            generatedIds.push({ id: newId });
        });
      }
      tempLineMap.set(idx, generatedIds);
    });

    lineMapRef.current = tempLineMap;
    onUpdate(currentText, currentSpeakers, parsedLinesResult);
  };

  const handleCursorMove = () => {
      if (!textareaRef.current) return;
      const cursor = textareaRef.current.selectionStart;
      
      const textBeforeCursor = text.substring(0, cursor);
      const lineIndex = (textBeforeCursor.match(/\n/g) || []).length;
      
      const segments = lineMapRef.current.get(lineIndex);
      
      if (segments && segments.length > 0) {
          const lastNewlinePos = textBeforeCursor.lastIndexOf('\n');
          const cursorCol = cursor - (lastNewlinePos + 1);
          const nextNewlinePos = text.indexOf('\n', cursor);
          const lineEnd = nextNewlinePos === -1 ? text.length : nextNewlinePos;
          const lineLength = lineEnd - (lastNewlinePos + 1);
          const ratio = lineLength > 0 ? cursorCol / lineLength : 0;
          const segmentIndex = Math.min(Math.floor(ratio * segments.length), segments.length - 1);
          const targetId = segments[segmentIndex].id;
          
          if (targetId && targetId !== activeLineId) {
              onLineSelect(targetId);
          }
      }
  };

  const handleAddSpeaker = () => {
    const newSpeaker: Speaker = { id: `spk_${Date.now()}`, name: `Speaker ${managedSpeakers.length + 1}`, color: COLORS[managedSpeakers.length % COLORS.length], voiceType: 'preset', voice: { voiceName: 'Puck', gender: 'Male' } };
    const updated = [...managedSpeakers, newSpeaker];
    setManagedSpeakers(updated);
    parseScript(text, updated);
  };

  const handleUpdateSpeaker = (id: string, updates: Partial<Speaker>) => {
    const updated = managedSpeakers.map(s => s.id === id ? { ...s, ...updates } : s);
    setManagedSpeakers(updated);
    if (updates.name) {
        const oldSpeaker = managedSpeakers.find(s => s.id === id);
        if (oldSpeaker) {
            const regex = new RegExp(`^${oldSpeaker.name}:`, 'gm');
            const newText = text.replace(regex, `${updates.name}:`);
            setText(newText);
            parseScript(newText, updated);
            return;
        }
    }
    parseScript(text, updated);
  };

  const handleDeleteSpeaker = (id: string) => {
      const updated = managedSpeakers.filter(s => s.id !== id);
      setManagedSpeakers(updated);
      parseScript(text, updated);
  };

  const handleSpeakerFileUpload = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
          const result = evt.target?.result as string;
          handleUpdateSpeaker(id, {
              customVoice: { source: 'upload', data: result, mimeType: file.type, name: file.name },
              voiceType: 'custom'
          });
      };
      reader.readAsDataURL(file);
  };

  const startRecording = async (speakerId: string) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Microphone not supported in this browser.");
        return;
    }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mediaRecorder = new MediaRecorder(stream);
        mediaRecorderRef.current = mediaRecorder;
        audioChunksRef.current = [];

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                audioChunksRef.current.push(event.data);
            }
        };

        mediaRecorder.onstop = () => {
            const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
            const reader = new FileReader();
            reader.onloadend = () => {
                const base64data = reader.result as string;
                handleUpdateSpeaker(speakerId, {
                    customVoice: { 
                        source: 'record', 
                        data: base64data, 
                        mimeType: 'audio/webm',
                        name: `Recording_${new Date().toLocaleTimeString()}`
                    },
                    voiceType: 'custom'
                });
            };
            reader.readAsDataURL(audioBlob);
            stream.getTracks().forEach(track => track.stop());
        };

        mediaRecorder.start();
        setRecordingSpeakerId(speakerId);
    } catch (err) {
        console.error("Error accessing microphone:", err);
        alert("Could not access microphone.");
    }
  };

  const stopRecording = () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
          setRecordingSpeakerId(null);
      }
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

  if (isFullScreen) {
      // Full screen mode only shows the text editor
      return (
        <div className={`fixed inset-0 z-[200] flex flex-col p-4 bg-gray-950 text-white animate-in fade-in`}>
             <div className="flex justify-end mb-4">
                 <button onClick={() => setIsFullScreen(false)} className="p-2 rounded hover:bg-gray-800 transition-colors">
                     <Icon name="Minimize" className="w-5 h-5"/>
                 </button>
             </div>
             <div className="flex-1 max-w-4xl mx-auto w-full flex flex-col">
                <div className="flex overflow-x-auto gap-2 mb-4 pb-2 border-b border-gray-800">
                    {managedSpeakers.map(s => (
                        <button key={s.id} onClick={() => insertSpeakerTag(s.name)} className="px-3 py-1 text-xs rounded border border-gray-700 bg-gray-800 hover:bg-gray-700 transition-colors" style={{ borderLeftColor: s.color, borderLeftWidth: 3 }}>{s.name}</button>
                    ))}
                </div>
                <textarea 
                    ref={textareaRef} 
                    className="flex-1 w-full bg-transparent resize-none focus:outline-none font-mono leading-loose text-lg custom-scrollbar" 
                    value={text} 
                    onChange={(e) => setText(e.target.value)} 
                    placeholder={t.placeholder}
                />
             </div>
        </div>
      );
  }

  return (
    <div ref={containerRef} className={`flex h-full overflow-hidden select-none ${isResizing ? 'cursor-col-resize' : ''}`}>
      
      {/* 1. LEFT PANEL: Script Input */}
      <div 
        className="flex flex-col min-w-[200px]" 
        style={{ width: `${leftPanelWidth}%` }}
      >
        <div className={`flex flex-col h-full rounded-xl border shadow-lg overflow-hidden ${containerClass}`}>
            <div className="flex justify-between items-center p-3 border-b border-gray-500/10 bg-black/5 shrink-0">
                <h3 className="text-sm font-semibold opacity-70 uppercase tracking-wider">{t.inputTitle}</h3>
                <button onClick={() => setIsFullScreen(true)} className="p-1.5 rounded hover:bg-black/10 transition-colors" title="Zen Mode">
                    <Icon name="Maximize" className="w-4 h-4 opacity-60"/>
                </button>
            </div>
            
            <div className={`flex flex-col flex-1 overflow-hidden p-4`}>
                <div className={`flex overflow-x-auto gap-2 mb-3 pb-2 border-b shrink-0 custom-scrollbar ${theme === 'light' ? 'border-gray-200' : 'border-gray-800'}`}>
                    <span className="text-xs opacity-50 flex items-center whitespace-nowrap sticky left-0 bg-inherit pr-2">{t.quickInsert}</span>
                    {managedSpeakers.length > 0 ? managedSpeakers.map(s => (
                        <button key={s.id} onClick={() => insertSpeakerTag(s.name)} disabled={isGenerating} className={`px-2 py-1 text-xs rounded border transition-colors flex items-center gap-1 whitespace-nowrap ${theme === 'light' ? 'bg-gray-100 border-gray-200 hover:bg-gray-200' : 'bg-gray-800 border-gray-700 hover:bg-gray-700'}`} style={{ borderLeftColor: s.color, borderLeftWidth: 3 }}>{s.name}</button>
                    )) : (<span className="text-xs opacity-30 italic whitespace-nowrap">{t.addSpeakerHint}</span>)}
                </div>
                <textarea 
                    ref={textareaRef} 
                    className={`flex-1 w-full bg-transparent resize-none focus:outline-none font-mono leading-relaxed custom-scrollbar ${textareaClass}`} 
                    value={text} 
                    onChange={(e) => setText(e.target.value)} 
                    onSelect={handleCursorMove} onClick={handleCursorMove} onKeyUp={handleCursorMove}
                    placeholder={t.placeholder} disabled={isGenerating}
                    style={{ fontSize: '14px' }} 
                />
                <div className="pt-2 border-t border-gray-500/10 flex justify-between text-[10px] opacity-50 font-mono">
                    <span>Chars: {charCount}</span>
                    <span>Est. Time: {totalDuration.toFixed(1)}s</span>
                </div>
            </div>
        </div>
      </div>

      {/* Resizer Handle 1 */}
      <div 
        className="w-4 flex items-center justify-center cursor-col-resize hover:bg-brand-500/20 group transition-colors -ml-2 z-10"
        onMouseDown={startResizingLeft}
      >
          <div className="w-[1px] h-8 bg-gray-500/30 group-hover:bg-brand-500"></div>
      </div>

      {/* 2. MIDDLE PANEL: Smart Split (Flex-1) */}
      <div className="flex-1 flex flex-col min-w-[250px] overflow-hidden -ml-2">
         <div className={`flex flex-col h-full rounded-xl border shadow-lg overflow-hidden ${containerClass}`}>
             <div className="p-3 border-b border-gray-500/10 bg-black/5 flex items-center justify-between shrink-0">
                 <div className="flex items-center gap-2"><h3 className="text-xs font-bold uppercase opacity-60 ml-1">{t.smartSplitTitle}</h3></div>
                 <span className="text-[10px] bg-brand-500/20 text-brand-500 px-2 py-0.5 rounded-full font-mono">{parsedLines.length} Segments</span>
             </div>
             <div className={`flex-1 overflow-y-auto p-0 custom-scrollbar`} ref={listRef}>
                 {parsedLines.length === 0 ? (
                     <div className="h-full flex flex-col items-center justify-center opacity-40 text-xs"><Icon name="FileText" className="w-8 h-8 mb-2 opacity-50" /><span>{t.visualizationHint}</span></div>
                 ) : (
                     <div className="divide-y divide-gray-800/50">
                         {parsedLines.map((line) => {
                             const speaker = managedSpeakers.find(s => s.id === line.speakerId);
                             const isActive = line.id === activeLineId;
                             return (
                                 <div id={`preview-line-${line.id}`} key={line.id} className={`flex items-start gap-3 p-3 group transition-all duration-300 ${isActive ? activeClass : subContainerClass}`} style={{ borderLeftWidth: '4px', borderLeftColor: speaker?.color || 'transparent' }}>
                                     <button onClick={() => onPlayLine(line.id)} disabled={!line.audioId} className={`w-6 h-6 mt-1 rounded-full flex items-center justify-center shrink-0 transition-all ${line.audioId ? (theme === 'light' ? 'bg-white border hover:bg-brand-50 text-brand-600' : 'bg-gray-800 hover:bg-gray-700 text-white') : 'opacity-20 cursor-not-allowed bg-gray-500/10'}`}><Icon name="Play" className="w-3 h-3 fill-current" /></button>
                                     <div className="flex-1 min-w-0 flex flex-col justify-center">
                                         <div className="flex items-center gap-2 mb-1 flex-wrap">
                                             <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">{speaker?.name}</span>
                                             
                                             {/* Per-Line Tone Selector */}
                                             {globalSettings?.engine === 'gemini' && (
                                                <div className="relative group/tone flex items-center gap-1">
                                                    <select 
                                                        className={`text-[9px] rounded px-1.5 py-0.5 border outline-none appearance-none cursor-pointer transition-colors ${
                                                            line.style 
                                                                ? 'bg-brand-500/10 text-brand-500 border-brand-500/30' 
                                                                : 'bg-transparent text-gray-500 border-transparent hover:border-gray-600 hover:bg-gray-500/10'
                                                        }`}
                                                        value={line.style || ''}
                                                        onChange={(e) => handleLineUpdate(line.id, { style: e.target.value })}
                                                        disabled={isGenerating}
                                                        title="Override tone for this line"
                                                    >
                                                        <option value="">{lang === 'zh' ? '默认语气' : 'Default Tone'}</option>
                                                        {VOICE_STYLES.filter(s => s.value !== '').map(s => (
                                                            <option key={s.value} value={s.value}>{lang === 'zh' ? s.labelZh : s.label}</option>
                                                        ))}
                                                    </select>
                                                    
                                                    {/* Per-Line Speed Selector */}
                                                    <select 
                                                        className={`text-[9px] rounded px-1.5 py-0.5 border outline-none appearance-none cursor-pointer transition-colors ${
                                                            line.speed 
                                                                ? 'bg-blue-500/10 text-blue-500 border-blue-500/30' 
                                                                : 'bg-transparent text-gray-500 border-transparent hover:border-gray-600 hover:bg-gray-500/10'
                                                        }`}
                                                        value={line.speed || ''}
                                                        onChange={(e) => handleLineUpdate(line.id, { speed: e.target.value ? parseFloat(e.target.value) : undefined })}
                                                        disabled={isGenerating}
                                                        title="Override speed for this line"
                                                    >
                                                        <option value="">{lang === 'zh' ? '默认语速' : 'Def Speed'}</option>
                                                        <option value="0.5">0.5x</option>
                                                        <option value="0.75">0.75x</option>
                                                        <option value="1.0">1.0x</option>
                                                        <option value="1.25">1.25x</option>
                                                        <option value="1.5">1.5x</option>
                                                    </select>
                                                </div>
                                             )}

                                             {!line.audioId && (<span className="text-[8px] bg-yellow-500/20 text-yellow-500 px-1 rounded-full">{t.pending}</span>)}
                                         </div>
                                         <textarea 
                                             id={`editor-area-${line.id}`}
                                             rows={Math.max(1, Math.ceil(line.text.length / 40))}
                                             className={`w-full bg-transparent resize-none outline-none border-b border-transparent focus:border-brand-500/50 transition-colors text-sm leading-snug font-medium ${theme === 'light' ? 'text-gray-800' : 'text-gray-200'} ${line.isGenerating ? 'opacity-50' : ''}`}
                                             value={line.text}
                                             onChange={(e) => handleLineUpdate(line.id, { text: e.target.value })}
                                             onKeyDown={(e) => handleVisualLineKeyDown(e, line)}
                                             onFocus={() => { setEditingLineId(line.id); onLineSelect(line.id); }}
                                             onBlur={() => setEditingLineId(null)}
                                             placeholder="Type..."
                                             disabled={isGenerating}
                                         />
                                     </div>
                                     <button onClick={() => onGenerateSingleLine(line.id)} disabled={isGenerating} className={`p-1.5 rounded-lg transition-all opacity-0 group-hover:opacity-100 ${line.isGenerating ? 'bg-transparent opacity-100' : (theme === 'light' ? 'hover:bg-gray-200 text-gray-500' : 'hover:bg-gray-700 text-gray-400')}`}>{line.isGenerating ? (<Icon name="Loader2" className="w-3.5 h-3.5 animate-spin text-brand-500" />) : (<Icon name="RefreshCw" className="w-3.5 h-3.5" />)}</button>
                                 </div>
                             );
                         })}
                     </div>
                 )}
             </div>
        </div>
      </div>

      {/* Resizer Handle 2 */}
      <div 
        className="w-4 flex items-center justify-center cursor-col-resize hover:bg-brand-500/20 group transition-colors -mr-2 z-10"
        onMouseDown={startResizingRight}
      >
          <div className="w-[1px] h-8 bg-gray-500/30 group-hover:bg-brand-500"></div>
      </div>

      {/* 3. RIGHT PANEL: Speakers */}
      <div 
        className="flex flex-col min-w-[200px]" 
        style={{ width: `${rightPanelWidth}%` }}
      >
          <div className={`flex flex-col h-full rounded-xl border shadow-lg overflow-hidden ml-2 ${containerClass} ${isGenerating ? 'opacity-50 pointer-events-none' : ''}`}>
            <div className="flex items-center justify-between p-3 border-b border-gray-500/10 bg-black/5 shrink-0">
                <h3 className="text-sm font-semibold opacity-70 uppercase tracking-wider">{t.castTitle}</h3>
                <button onClick={handleAddSpeaker} disabled={isGenerating} className={`p-1 rounded text-white transition-colors ${isGenerating ? 'bg-gray-600 cursor-not-allowed' : 'bg-brand-600 hover:bg-brand-500'}`}><Icon name="Plus" className="w-3.5 h-3.5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 p-3 custom-scrollbar">
              {managedSpeakers.map((speaker) => (
                <div key={speaker.id} className={`p-3 rounded-lg border group transition-all ${theme === 'light' ? 'bg-gray-50 border-gray-200' : 'bg-gray-900 border-gray-800'}`}>
                  <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 flex-1">
                          <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: speaker.color }}></div>
                          <input className={`bg-transparent text-sm font-bold focus:outline-none w-full border-b border-transparent focus:border-brand-500 ${theme === 'light' ? 'text-gray-900' : 'text-white'}`} value={speaker.name} onChange={(e) => handleUpdateSpeaker(speaker.id, { name: e.target.value })} disabled={isGenerating}/>
                      </div>
                      <button onClick={() => handleDeleteSpeaker(speaker.id)} disabled={isGenerating} className={`text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity ${isGenerating ? 'cursor-not-allowed' : ''}`}><Icon name="Trash2" className="w-3 h-3" /></button>
                  </div>
                  <div className="flex mb-2 text-[10px] rounded bg-black/5 p-0.5 border border-black/5">
                      <button onClick={() => handleUpdateSpeaker(speaker.id, { voiceType: 'preset' })} disabled={isGenerating} className={`flex-1 py-1 rounded ${speaker.voiceType === 'preset' ? 'bg-brand-500 text-white' : 'text-gray-500'}`}>{t.voiceTypes.preset}</button>
                      <button onClick={() => handleUpdateSpeaker(speaker.id, { voiceType: 'custom' })} disabled={isGenerating} className={`flex-1 py-1 rounded ${speaker.voiceType === 'custom' ? 'bg-brand-500 text-white' : 'text-gray-500'}`}>{t.voiceTypes.custom}</button>
                  </div>
                  <div className="space-y-2">
                      {speaker.voiceType === 'preset' ? (
                          <>
                            {globalSettings?.engine === 'custom' ? (
                                <input 
                                    type="text" 
                                    className={`w-full text-xs rounded border px-2 py-1.5 ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`}
                                    value={speaker.voice.voiceName}
                                    onChange={(e) => handleUpdateSpeaker(speaker.id, { voice: { ...speaker.voice, voiceName: e.target.value } })}
                                    placeholder="Enter Custom Voice ID"
                                />
                            ) : (
                                <div className="flex items-center gap-2">
                                    <select className={`w-full text-xs rounded border px-2 py-1.5 ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`} value={speaker.voice.voiceName} onChange={(e) => handleUpdateSpeaker(speaker.id, { voice: { ...speaker.voice, voiceName: e.target.value } })} disabled={isGenerating}>
                                        {AVAILABLE_VOICES.map(v => (<option key={v.name} value={v.name}>{v.name} ({v.gender})</option>))}
                                    </select>
                                    <button onClick={() => handlePreviewClick(speaker.voice.voiceName)} disabled={isGenerating} className={`p-1.5 rounded ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'} ${previewState?.voice === speaker.voice.voiceName ? 'text-brand-500' : ''}`}>
                                        {previewState?.voice === speaker.voice.voiceName && previewState?.status === 'loading' ? <Icon name="Loader2" className="w-3 h-3 animate-spin"/> : <Icon name="Play" className="w-3 h-3"/>}
                                    </button>
                                </div>
                            )}

                            {/* Speed & Style Controls */}
                            <div className="pt-2 border-t border-gray-500/10 space-y-2">
                                <div className="flex items-center gap-2">
                                    <label className="text-[10px] opacity-60 w-8">{t.settings.speed}</label>
                                    <select 
                                        className={`flex-1 text-[10px] rounded border px-1 py-1 ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`}
                                        value={speaker.speed || 1}
                                        onChange={(e) => handleUpdateSpeaker(speaker.id, { speed: parseFloat(e.target.value) })}
                                        disabled={isGenerating}
                                    >
                                        <option value="0.5">0.5x (Slowest)</option>
                                        <option value="0.75">0.75x (Slower)</option>
                                        <option value="1">1.0x (Normal)</option>
                                        <option value="1.25">1.25x (Faster)</option>
                                        <option value="1.5">1.5x (Fastest)</option>
                                    </select>
                                </div>
                                <div className="flex items-center gap-2">
                                    <label className="text-[10px] opacity-60 w-8">{t.settings.style}</label>
                                    <select 
                                        className={`flex-1 text-[10px] rounded border px-1 py-1 ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`}
                                        value={speaker.style || ''}
                                        onChange={(e) => handleUpdateSpeaker(speaker.id, { style: e.target.value })}
                                        disabled={isGenerating}
                                    >
                                        {VOICE_STYLES.map(style => (
                                            <option key={style.value} value={style.value}>
                                                {lang === 'zh' ? style.labelZh : style.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                          </>
                      ) : (
                          <div className={`p-2 rounded border text-xs ${theme === 'light' ? 'bg-white' : 'bg-black/20 border-gray-700'}`}>
                              <div className="flex justify-between items-center mb-2">
                                  <span className="opacity-60 truncate max-w-[120px] font-mono">
                                      {speaker.customVoice?.name || t.cloning.noSample}
                                  </span>
                                  <div className="flex gap-1">
                                      {recordingSpeakerId === speaker.id ? (
                                          <button 
                                              onClick={stopRecording}
                                              className="p-1.5 rounded-full bg-red-500 text-white animate-pulse"
                                              title={t.cloning.stop}
                                          >
                                              <Icon name="Square" className="w-3 h-3 fill-current"/>
                                          </button>
                                      ) : (
                                          <>
                                              <label className="cursor-pointer p-1.5 hover:text-brand-500 hover:bg-gray-500/10 rounded" title={t.cloning.upload}>
                                                  <Icon name="Upload" className="w-3 h-3"/>
                                                  <input type="file" accept="audio/*" className="hidden" onChange={(e) => handleSpeakerFileUpload(speaker.id, e)} disabled={isGenerating}/>
                                              </label>
                                              <button 
                                                  onClick={() => startRecording(speaker.id)}
                                                  className="p-1.5 hover:text-red-500 hover:bg-gray-500/10 rounded"
                                                  title={t.cloning.record}
                                                  disabled={isGenerating || !!recordingSpeakerId}
                                              >
                                                  <Icon name="Mic" className="w-3 h-3"/>
                                              </button>
                                          </>
                                      )}
                                  </div>
                              </div>
                              
                              {/* Recording Active UI */}
                              {recordingSpeakerId === speaker.id && (
                                  <div className="mb-2 p-2 bg-red-500/10 border border-red-500/20 rounded">
                                      <div className="flex items-center gap-2 mb-1 text-red-500 font-bold text-[10px] uppercase">
                                          <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
                                          {t.cloning.recording}
                                      </div>
                                      <p className="text-[10px] opacity-80 leading-relaxed italic">
                                          {t.cloning.readText} "{lang === 'zh' ? CLONE_SAMPLE_TEXT.zh : CLONE_SAMPLE_TEXT.en}"
                                      </p>
                                  </div>
                              )}

                              {speaker.customVoice?.data && !recordingSpeakerId && (
                                  <div className="flex items-center justify-between text-[10px] opacity-50 bg-black/10 rounded px-2 py-1">
                                      <span className="truncate max-w-[100px]">{speaker.customVoice.mimeType}</span>
                                      <span className="text-brand-500">Ready</span>
                                  </div>
                              )}
                          </div>
                      )}
                  </div>
                </div>
              ))}
            </div>
          </div>
      </div>
    </div>
  );
};
