
import React, { useRef, useEffect, useState } from 'react';
import { ScriptLine, Speaker, BRollItem, Theme, Language } from '../types';
import { Icon } from './Icon';
import { BROLL_COLORS, TRANSLATIONS } from '../constants';

interface Props {
  duration: number;
  currentTime: number;
  onSeek: (time: number) => void;
  lines: ScriptLine[];
  bRoll: BRollItem[];
  speakers: Speaker[];
  isPlaying: boolean;
  selectedItemId?: string | null;
  onLineUpdate: (lines: ScriptLine[]) => void;
  onBRollUpdate: (items: BRollItem[]) => void;
  onLineUpdateTransient: (lines: ScriptLine[]) => void; // New prop for drag
  onBRollUpdateTransient: (items: BRollItem[]) => void; // New prop for drag
  onSelect: (id: string | null) => void;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  hasMusic: boolean;
  theme: Theme;
  lang: Language;
}

const TRACK_HEIGHT = 64;
const TRACK_GAP = 8;

export const Timeline: React.FC<Props> = ({ 
    duration, currentTime, onSeek, lines, bRoll, speakers, isPlaying,
    selectedItemId, onLineUpdate, onBRollUpdate, onLineUpdateTransient, onBRollUpdateTransient,
    onSelect, onDelete, onUndo, onRedo, canUndo, canRedo, hasMusic, theme, lang
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(50);
  
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragType, setDragType] = useState<'line' | 'broll' | 'broll-resize' | null>(null);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartY, setDragStartY] = useState(0);
  const [initialTime, setInitialTime] = useState(0);
  const [initialDuration, setInitialDuration] = useState(0);
  const [initialTrackIndex, setInitialTrackIndex] = useState(0);
  const [isSnapping, setIsSnapping] = useState(false);

  const t = TRANSLATIONS[lang].timeline;
  const bgClass = theme === 'light' ? 'bg-gray-100' : 'bg-gray-900';
  const trackBgClass = theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800/30 border-gray-800';
  const toolbarClass = theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-850 border-gray-750';
  const rulerClass = theme === 'light' ? 'border-gray-300 bg-gray-50/90' : 'border-gray-800 bg-gray-900/50';

  const maxOccupiedTrack = bRoll.length > 0 
      ? bRoll.reduce((max, item) => Math.max(max, item.trackIndex || 0), 0)
      : 0;
  const totalRenderTracks = maxOccupiedTrack + 1;

  const addBRollItem = (type: 'effect' | 'text' = 'effect') => {
      const maxEndTime = bRoll.length > 0 ? Math.max(...bRoll.map(b => b.startTime + b.duration)) : 0;
      const startTime = Math.max(currentTime, maxEndTime + 0.5);
      
      let trackIndex = 0;
      while (true) {
          const collision = bRoll.some(b => b.trackIndex === trackIndex && !(startTime >= b.startTime + b.duration || startTime + 3 <= b.startTime));
          if (!collision) break;
          trackIndex++;
      }

      const newItem: BRollItem = {
          id: `br_${Date.now()}`, startTime, duration: 3, type: type === 'text' ? 'text' : 'effect',
          label: type === 'text' ? 'Text Overlay' : `Effect ${bRoll.length + 1}`,
          color: BROLL_COLORS[bRoll.length % BROLL_COLORS.length], src: '', opacity: 1, fadeIn: 0, fadeOut: 0,
          x: 0, y: 0, scale: 1, rotation: 0, trackIndex,
          textContent: type === 'text' ? 'New Text' : undefined, fontSize: 0.05, fontColor: '#ffffff', backgroundColor: '#000000', backgroundOpacity: 0.5
      };
      onBRollUpdate([...bRoll, newItem]); // Commit immediately for Adds
      onSelect(newItem.id);
  };

  const handleMouseDownItem = (e: React.MouseEvent, id: string, type: 'line' | 'broll' | 'broll-resize', startTime: number, itemDuration: number = 0, trackIndex: number = 0) => {
      e.stopPropagation(); 
      setDraggingId(id); 
      setDragType(type); 
      setDragStartX(e.clientX); 
      setDragStartY(e.clientY);
      setInitialTime(startTime); 
      setInitialDuration(itemDuration); 
      setInitialTrackIndex(trackIndex); 
      onSelect(id);
  };

  const getSnapTime = (targetTime: number, threshold: number = 0.2): number => {
      const snapPoints = [0, currentTime];
      const allItems = dragType === 'line' ? lines : bRoll;
      allItems.forEach(item => {
          if (item.id !== draggingId) {
              snapPoints.push(item.startTime || 0);
              snapPoints.push((item.startTime || 0) + (item.duration || 0));
          }
      });
      let closest = targetTime;
      let minDist = threshold;
      let snapped = false;
      snapPoints.forEach(pt => { const dist = Math.abs(targetTime - pt); if (dist < minDist) { minDist = dist; closest = pt; snapped = true; } });
      setIsSnapping(snapped); 
      return closest;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
      if (!containerRef.current || !draggingId || !dragType) return;
      
      const deltaX = e.clientX - dragStartX;
      const deltaY = e.clientY - dragStartY;
      const deltaTime = deltaX / zoom;

      if (dragType === 'line') {
          const idx = lines.findIndex(l => l.id === draggingId); if (idx === -1) return;
          const item = lines[idx]; 
          const center = initialTime + deltaTime + (item.duration! / 2);
          let newIdx = idx;
          for (let i = 0; i < lines.length; i++) { 
              if (i === idx) continue; 
              const t = lines[i];
              const tc = (t.startTime||0) + (t.duration!/2); 
              if (idx < i && center > tc) newIdx = i; 
              else if (idx > i && center < tc) { newIdx = i; break; } 
          }
          if (newIdx !== idx) {
              let updated = [...lines]; 
              const [moved] = updated.splice(idx, 1); 
              updated.splice(newIdx, 0, moved);
              let offset = 0; 
              updated = updated.map(l => { const nl = {...l, startTime: offset}; offset += (l.duration||0); return nl; });
              
              // Use Transient update (no history)
              onLineUpdateTransient(updated);
          }

      } else if (dragType === 'broll') {
          let newTime = Math.max(0, initialTime + deltaTime);
          newTime = getSnapTime(newTime);

          const tracksMoved = Math.round(-deltaY / (TRACK_HEIGHT + TRACK_GAP));
          const potentialTrack = initialTrackIndex + tracksMoved;

          const otherItems = bRoll.filter(b => b.id !== draggingId);
          const maxOther = otherItems.length > 0 ? otherItems.reduce((max, b) => Math.max(max, b.trackIndex || 0), 0) : 0;
          const absoluteMax = maxOther + 1; 
          const newTrack = Math.max(0, Math.min(potentialTrack, absoluteMax));

          // Use Transient update (no history)
          onBRollUpdateTransient(bRoll.map(b => b.id === draggingId ? { ...b, startTime: newTime, trackIndex: newTrack } : b));

      } else if (dragType === 'broll-resize') {
          let newDur = Math.max(0.5, initialDuration + deltaTime);
          if (isSnapping) {
              const snapEnd = getSnapTime(initialTime + newDur);
              newDur = Math.max(0.5, snapEnd - initialTime);
          }
          // Use Transient update (no history)
          onBRollUpdateTransient(bRoll.map(b => b.id === draggingId ? { ...b, duration: newDur } : b));
      }
  };

  // Commit to history only on mouse up
  const handleMouseUp = () => { 
      if (draggingId) {
          // Trigger the final "committed" update which adds to history
          if (dragType === 'line') onLineUpdate(lines);
          if (dragType === 'broll' || dragType === 'broll-resize') onBRollUpdate(bRoll);
      }
      setDraggingId(null); setDragType(null); setIsSnapping(false); 
  };

  useEffect(() => { if (draggingId) { window.addEventListener('mouseup', handleMouseUp); return () => window.removeEventListener('mouseup', handleMouseUp); } }, [draggingId, lines, bRoll]);

  return (
      <div className={`flex flex-col h-full ${bgClass} select-none`} ref={containerRef} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}>
        <div className={`h-10 border-b flex items-center px-4 justify-between shrink-0 ${toolbarClass}`}>
             <div className="flex items-center gap-2">
                 <button onClick={onUndo} disabled={!canUndo} className="p-1.5 rounded hover:bg-black/10 disabled:opacity-30"><Icon name="Undo" className="w-4 h-4"/></button>
                 <button onClick={onRedo} disabled={!canRedo} className="p-1.5 rounded hover:bg-black/10 disabled:opacity-30"><Icon name="Redo" className="w-4 h-4"/></button>
                 <div className="w-[1px] h-4 bg-gray-500/30 mx-2"></div>
                 <button onClick={onDelete} disabled={!selectedItemId} className="p-1.5 rounded hover:bg-red-500/10 text-red-500 disabled:opacity-30"><Icon name="Trash2" className="w-4 h-4"/></button>
             </div>
             <div className="flex items-center gap-4">
                 <div className="flex items-center gap-2"><Icon name="Magnet" className={`w-3 h-3 ${isSnapping ? 'text-brand-500' : 'opacity-50'}`} /><span className="text-[10px] opacity-50 uppercase">{t.tools.snap}</span></div>
                 <div className="h-4 w-[1px] bg-gray-500/30"></div>
                 <div className="flex items-center gap-2"><Icon name="ZoomIn" className="w-3 h-3 opacity-50"/><input type="range" min="10" max="200" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-24 h-1 bg-gray-500 rounded-lg appearance-none cursor-pointer"/></div>
                 <div className="h-4 w-[1px] bg-gray-500/30"></div>
                 <button onClick={() => addBRollItem('effect')} className="flex items-center gap-1 text-xs font-bold bg-brand-600 hover:bg-brand-500 text-white px-2 py-1 rounded"><Icon name="Plus" className="w-3 h-3"/> {t.tools.broll}</button>
                 <button onClick={() => addBRollItem('text')} className="flex items-center gap-1 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white px-2 py-1 rounded"><Icon name="Type" className="w-3 h-3"/> {t.tools.text}</button>
             </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar relative" onMouseDown={(e) => e.target === e.currentTarget && onSelect(null)}>
             <div className="min-h-full relative" style={{ width: Math.max(containerRef.current?.clientWidth || 0, duration * zoom + 200) }}>
                 <div className={`h-6 border-b sticky top-0 z-20 flex items-end ${rulerClass}`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek((e.clientX - r.left)/zoom); }}>
                     {Array.from({ length: Math.ceil(duration + 5) }).map((_, i) => (
                         <div key={i} className="absolute bottom-0 border-l border-gray-500/30 text-[9px] pl-1 opacity-50 pointer-events-none" style={{ left: i * zoom, height: i % 5 === 0 ? '100%' : '50%' }}>
                             {i % 5 === 0 && <span>{new Date(i * 1000).toISOString().substr(14, 5)}</span>}
                         </div>
                     ))}
                 </div>
                 <div className="absolute top-0 bottom-0 w-[1px] bg-red-500 z-30 pointer-events-none" style={{ left: currentTime * zoom }}><div className="absolute -top-0 -left-1.5 w-3 h-3 bg-red-500 transform rotate-45"></div></div>
                 
                 <div className="p-2 space-y-1 pb-20">
                     {Array.from({ length: totalRenderTracks }).map((_, i) => {
                        const trackIdx = totalRenderTracks - 1 - i;
                        const label = trackIdx === 0 ? t.tracks.bg : `${t.tracks.brollLayer} ${trackIdx}`;
                        const isEmpty = !bRoll.some(b => b.trackIndex === trackIdx);

                        return (
                            <div 
                                key={`track-${trackIdx}`} 
                                className={`rounded border relative group transition-all duration-200 ${trackBgClass} ${isEmpty ? 'border-dashed opacity-50' : ''}`}
                                style={{ height: TRACK_HEIGHT, marginBottom: TRACK_GAP }}
                            >
                                <div className="absolute top-1 left-1 text-[9px] font-bold opacity-40 uppercase pointer-events-none select-none bg-black/10 px-1 rounded">
                                    {label}
                                </div>
                                {bRoll.filter(b => (b.trackIndex || 0) === trackIdx).map(item => (
                                    <div key={item.id} className={`absolute top-4 bottom-2 rounded-md border overflow-hidden cursor-pointer flex items-center justify-center text-xs font-medium text-white shadow-sm transition-all ${selectedItemId === item.id ? 'ring-2 ring-white border-transparent z-10' : 'border-white/10 hover:brightness-110'}`} style={{ left: item.startTime * zoom, width: Math.max(10, item.duration * zoom), backgroundColor: item.color }} onMouseDown={(e) => handleMouseDownItem(e, item.id, 'broll', item.startTime, item.duration, item.trackIndex || 0)}>
                                        {item.type === 'text' ? (<div className="flex items-center gap-1 px-2 truncate pointer-events-none"><Icon name="Type" className="w-3 h-3"/><span>{item.textContent || item.label}</span></div>) : (<span className="truncate px-2 pointer-events-none drop-shadow-md z-10 relative">{item.label}</span>)}
                                        <div className="absolute right-0 top-0 bottom-0 w-3 cursor-e-resize hover:bg-white/20 z-20" onMouseDown={(e) => handleMouseDownItem(e, item.id, 'broll-resize', item.startTime, item.duration)}></div>
                                    </div>
                                ))}
                            </div>
                        );
                     })}

                     <div className="h-4"></div>
                     <div className={`h-24 rounded border relative ${trackBgClass}`}>
                        <div className="absolute top-1 left-1 text-[10px] font-bold opacity-30 uppercase pointer-events-none">{t.tracks.voice}</div>
                        {lines.map(line => {
                            const speaker = speakers.find(s => s.id === line.speakerId);
                            return (
                                <div key={line.id} className={`absolute top-6 bottom-2 rounded border overflow-hidden flex flex-col px-2 py-1 cursor-grab active:cursor-grabbing transition-colors ${selectedItemId === line.id ? 'ring-2 ring-brand-500 border-transparent' : 'border-gray-600/20 hover:border-gray-500'}`} style={{ left: (line.startTime || 0) * zoom, width: Math.max(10, (line.duration || 1) * zoom), backgroundColor: theme === 'light' ? '#f3f4f6' : '#1f2937' }} onMouseDown={(e) => handleMouseDownItem(e, line.id, 'line', line.startTime || 0, line.duration || 0)}>
                                    <div className="flex items-center gap-1 mb-1 pointer-events-none relative z-10"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: speaker?.color }}></div><span className={`text-[10px] font-bold truncate ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>{speaker?.name}</span></div>
                                    <div className={`text-[9px] truncate opacity-70 leading-tight relative z-10 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>{line.text}</div>
                                    {line.waveform && line.waveform.length > 0 ? (<div className="absolute bottom-0 left-0 right-0 h-1/2 opacity-30 flex items-end gap-[1px] justify-between px-1">{line.waveform.map((val, i) => (<div key={i} className="w-full bg-current rounded-t-sm transition-all" style={{ height: `${val}%`, color: speaker?.color || 'currentColor' }}></div>))}</div>) : (<div className="absolute bottom-1 left-1 right-1 h-[1px] bg-gray-500/20"></div>)}
                                </div>
                            );
                        })}
                     </div>
                     <div className={`h-12 rounded border border-dashed relative flex items-center justify-center opacity-60 hover:opacity-100 cursor-pointer transition-all mt-1 ${hasMusic ? 'border-green-500/50 bg-green-500/5' : (theme === 'light' ? 'border-gray-300' : 'border-gray-800')} ${selectedItemId === 'music' ? 'ring-2 ring-green-500' : ''}`} onClick={() => onSelect('music')}>
                        <div className="absolute top-1 left-1 text-[10px] font-bold opacity-30 uppercase pointer-events-none">{t.tracks.musicLabel}</div>
                        <Icon name="Music" className="w-4 h-4 mr-2"/>
                        <span className="text-xs">{hasMusic ? t.tracks.music : t.tracks.noMusic}</span>
                     </div>
                 </div>
             </div>
        </div>
      </div>
  );
};