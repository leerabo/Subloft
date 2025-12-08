
import React, { useRef, useEffect, useState, useCallback } from 'react';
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
  selectedItemIds: string[]; // Updated for Multi-Select
  onLineUpdate: (lines: ScriptLine[]) => void;
  onBRollUpdate: (items: BRollItem[]) => void;
  onLineUpdateTransient: (lines: ScriptLine[]) => void; 
  onBRollUpdateTransient: (items: BRollItem[]) => void;
  onSelect: (id: string | null, isMultiSelect?: boolean) => void;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  hasMusic: boolean;
  theme: Theme;
  lang: Language;
  onSplit?: () => void; // Razor Tool Callback
}

const TRACK_HEIGHT = 64;
const TRACK_GAP = 8;
const SCROLL_EDGE_THRESHOLD = 100; 

export const Timeline: React.FC<Props> = ({ 
    duration, currentTime, onSeek, lines, bRoll, speakers, isPlaying,
    selectedItemIds, onLineUpdate, onBRollUpdate, onLineUpdateTransient, onBRollUpdateTransient,
    onSelect, onDelete, onUndo, onRedo, canUndo, canRedo, hasMusic, theme, lang, onSplit
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  const [zoom, setZoom] = useState(50);
  
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragType, setDragType] = useState<'line' | 'broll' | 'broll-resize' | null>(null);
  
  // Drag State
  const [dragStartY, setDragStartY] = useState(0);
  const [dragStartMouseTime, setDragStartMouseTime] = useState(0);
  // Store initial state of ALL selected items for group moving
  const [initialDragState, setInitialDragState] = useState<Record<string, { startTime: number, trackIndex?: number, duration?: number }>>({});

  const [isSnapping, setIsSnapping] = useState(false);
  const [snapTime, setSnapTime] = useState<number | null>(null); // For Visual Guide
  
  const lastMousePos = useRef<{x: number, y: number} | null>(null);

  const t = TRANSLATIONS[lang].timeline;
  const bgClass = theme === 'light' ? 'bg-gray-100' : 'bg-gray-900';
  const trackBgClass = theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800/30 border-gray-800';
  const toolbarClass = theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-850 border-gray-750';
  const rulerClass = theme === 'light' ? 'border-gray-300 bg-gray-50/90' : 'border-gray-800 bg-gray-900/50';

  const maxOccupiedTrack = bRoll.length > 0 
      ? bRoll.reduce((max, item) => Math.max(max, item.trackIndex || 0), 0)
      : 0;
  const totalRenderTracks = maxOccupiedTrack + 1;

  const maxItemEndTime = Math.max(
      duration, 
      ...lines.map(l => (l.startTime || 0) + (l.duration || 0)),
      ...bRoll.map(b => b.startTime + b.duration)
  );
  
  const timelineWidth = Math.max(
      scrollContainerRef.current?.clientWidth || 0, 
      (maxItemEndTime + 120) * zoom 
  );

  const addBRollItem = (type: 'effect' | 'text' = 'effect') => {
      const maxTrack = bRoll.length > 0 ? Math.max(...bRoll.map(b => b.trackIndex || 0)) : -1;
      const trackIndex = maxTrack + 1;
      const startTime = currentTime;
      const newItem: BRollItem = {
          id: `br_${Date.now()}`, startTime, duration: 3, type: type === 'text' ? 'text' : 'effect',
          label: type === 'text' ? 'Text Overlay' : `Effect ${bRoll.length + 1}`,
          color: BROLL_COLORS[bRoll.length % BROLL_COLORS.length], src: '', opacity: 1, fadeIn: 0, fadeOut: 0,
          x: 0, y: 0, scale: 1, rotation: 0, trackIndex,
          textContent: type === 'text' ? 'New Text' : undefined, fontSize: 0.05, fontColor: '#ffffff', backgroundColor: '#000000', backgroundOpacity: 0.5
      };
      onBRollUpdate([...bRoll, newItem]); 
      onSelect(newItem.id);
  };

  const handleMouseDownItem = (e: React.MouseEvent, id: string, type: 'line' | 'broll' | 'broll-resize') => {
      e.stopPropagation(); 
      if (!scrollContainerRef.current) return;

      const rect = scrollContainerRef.current.getBoundingClientRect();
      const scrollLeft = scrollContainerRef.current.scrollLeft;
      const mouseX = e.clientX - rect.left + scrollLeft;
      const mouseTime = mouseX / zoom;
      
      // Multi-select Logic
      if (e.shiftKey) {
          onSelect(id, true);
      } else {
          // If clicking an item that is NOT in the selection group, clear and select only this one.
          // If clicking an item THAT IS already selected, keep selection (to allow group drag).
          if (!selectedItemIds.includes(id)) {
              onSelect(id, false);
          }
      }

      // Initialize Drag State for Group
      const currentSelectedIds = e.shiftKey ? [...selectedItemIds, id] : (selectedItemIds.includes(id) ? selectedItemIds : [id]);
      const initialState: Record<string, { startTime: number, trackIndex?: number, duration?: number }> = {};
      
      if (type === 'broll' || type === 'broll-resize') {
          bRoll.forEach(b => {
              if (currentSelectedIds.includes(b.id)) {
                  initialState[b.id] = { startTime: b.startTime, trackIndex: b.trackIndex, duration: b.duration };
              }
          });
      }

      setDraggingId(id); 
      setDragType(type); 
      setDragStartMouseTime(mouseTime);
      setDragStartY(e.clientY);
      setInitialDragState(initialState);
      
      lastMousePos.current = { x: e.clientX, y: e.clientY };
  };

  const getSnapTime = useCallback((targetTime: number, excludeIds: string[], threshold: number = 0.2): number => {
      const snapPoints = [0, currentTime];
      const allItems = dragType === 'line' ? lines : bRoll;
      allItems.forEach(item => {
          if (!excludeIds.includes(item.id)) {
              snapPoints.push(item.startTime || 0);
              snapPoints.push((item.startTime || 0) + (item.duration || 0));
          }
      });
      let closest = targetTime;
      let minDist = threshold;
      let snapped = false;
      
      snapPoints.forEach(pt => { 
          const dist = Math.abs(targetTime - pt); 
          if (dist < minDist) { minDist = dist; closest = pt; snapped = true; } 
      });
      
      setIsSnapping(snapped); 
      setSnapTime(snapped ? closest : null);
      return closest;
  }, [bRoll, lines, currentTime, dragType]);

  const updateDragState = useCallback((clientX: number, clientY: number) => {
      if (!scrollContainerRef.current || !draggingId || !dragType) return;
      
      const rect = scrollContainerRef.current.getBoundingClientRect();
      const scrollLeft = scrollContainerRef.current.scrollLeft;
      const mouseXRelative = clientX - rect.left + scrollLeft;
      const currentMouseTime = mouseXRelative / zoom;
      const timeDelta = currentMouseTime - dragStartMouseTime;
      const deltaY = clientY - dragStartY;

      if (dragType === 'line') {
          // Lines don't support multi-drag properly in this view yet, stick to single reordering
          // (Legacy logic for lines kept simple)
          const idx = lines.findIndex(l => l.id === draggingId); if (idx === -1) return;
          let newIdx = idx;
          for (let i = 0; i < lines.length; i++) { 
              if (i === idx) continue; 
              const t = lines[i];
              const tc = (t.startTime||0) + (t.duration!/2); 
              if (idx < i && currentMouseTime > tc) newIdx = i; 
              else if (idx > i && currentMouseTime < tc) { newIdx = i; break; } 
          }
          if (newIdx !== idx) {
              let updated = [...lines]; 
              const [moved] = updated.splice(idx, 1); 
              updated.splice(newIdx, 0, moved);
              let offset = 0; 
              updated = updated.map(l => { const nl = {...l, startTime: offset}; offset += (l.duration||0); return nl; });
              onLineUpdateTransient(updated);
          }
      } else if (dragType === 'broll') {
          // Group Dragging logic
          const idsToMove = Object.keys(initialDragState);
          
          // Calculate snapped delta based on the PRIMARY dragged item
          const primaryInit = initialDragState[draggingId];
          if (!primaryInit) return;
          
          let proposedTime = Math.max(0, primaryInit.startTime + timeDelta);
          const snappedTime = getSnapTime(proposedTime, idsToMove);
          const actualTimeDelta = snappedTime - primaryInit.startTime;
          
          // Calculate track delta
          const tracksMoved = Math.round(-deltaY / (TRACK_HEIGHT + TRACK_GAP));
          
          const updatedBRoll = bRoll.map(b => {
              if (idsToMove.includes(b.id)) {
                  const init = initialDragState[b.id];
                  const newTrack = Math.max(0, (init.trackIndex || 0) + tracksMoved);
                  return { 
                      ...b, 
                      startTime: Math.max(0, init.startTime + actualTimeDelta),
                      trackIndex: newTrack
                  };
              }
              return b;
          });
          onBRollUpdateTransient(updatedBRoll);

      } else if (dragType === 'broll-resize') {
          // Resize only supports single item currently for simplicity
          const item = bRoll.find(b => b.id === draggingId);
          const init = initialDragState[draggingId];
          if (item && init) {
             let newDur = Math.max(0.5, (init.duration || 3) + timeDelta);
             // Snap end time
             const proposedEndTime = init.startTime + newDur;
             const snappedEndTime = getSnapTime(proposedEndTime, [draggingId]);
             if (isSnapping) newDur = Math.max(0.5, snappedEndTime - init.startTime);
             
             onBRollUpdateTransient(bRoll.map(b => b.id === draggingId ? { ...b, duration: newDur } : b));
          }
      }
  }, [draggingId, dragType, lines, bRoll, zoom, dragStartMouseTime, initialDragState, dragStartY, isSnapping, getSnapTime, onLineUpdateTransient, onBRollUpdateTransient]);

  const handleWindowMouseMove = useCallback((e: MouseEvent) => {
      lastMousePos.current = { x: e.clientX, y: e.clientY };
      updateDragState(e.clientX, e.clientY);
  }, [updateDragState]);

  const handleWindowMouseUp = useCallback(() => {
      if (draggingId) {
          if (dragType === 'line') onLineUpdate(lines);
          if (dragType === 'broll' || dragType === 'broll-resize') onBRollUpdate(bRoll);
      }
      setDraggingId(null);
      setDragType(null);
      setIsSnapping(false);
      setSnapTime(null);
      lastMousePos.current = null;
  }, [draggingId, dragType, lines, bRoll, onLineUpdate, onBRollUpdate]);

  // ... (Auto Scroll Loop same as before) ...
  useEffect(() => {
      if (!draggingId) return;
      const interval = setInterval(() => {
          if (!scrollContainerRef.current || !lastMousePos.current) return;
          const { x, y } = lastMousePos.current;
          const rect = scrollContainerRef.current.getBoundingClientRect();
          let scrolled = false;
          let speed = 0;
          if (x < rect.left + SCROLL_EDGE_THRESHOLD) {
              const distance = (rect.left + SCROLL_EDGE_THRESHOLD) - x;
              const ratio = distance / SCROLL_EDGE_THRESHOLD; 
              speed = Math.min(80, Math.max(5, ratio * 25));
              scrollContainerRef.current.scrollLeft -= speed;
              scrolled = true;
          } 
          else if (x > rect.right - SCROLL_EDGE_THRESHOLD) {
              const distance = x - (rect.right - SCROLL_EDGE_THRESHOLD);
              const ratio = distance / SCROLL_EDGE_THRESHOLD;
              speed = Math.min(80, Math.max(5, ratio * 25));
              scrollContainerRef.current.scrollLeft += speed;
              scrolled = true;
          }
          if (scrolled) updateDragState(x, y);
      }, 16); 
      return () => clearInterval(interval);
  }, [draggingId, updateDragState]);

  useEffect(() => {
      if (draggingId) {
          window.addEventListener('mousemove', handleWindowMouseMove);
          window.addEventListener('mouseup', handleWindowMouseUp);
      }
      return () => {
          window.removeEventListener('mousemove', handleWindowMouseMove);
          window.removeEventListener('mouseup', handleWindowMouseUp);
      };
  }, [draggingId, handleWindowMouseMove, handleWindowMouseUp]);

  return (
      <div className={`flex flex-col h-full ${bgClass} select-none`} ref={containerRef}>
        <div className={`h-10 border-b flex items-center px-4 justify-between shrink-0 ${toolbarClass}`}>
             <div className="flex items-center gap-2">
                 <button onClick={onUndo} disabled={!canUndo} className="p-1.5 rounded hover:bg-black/10 disabled:opacity-30"><Icon name="Undo" className="w-4 h-4"/></button>
                 <button onClick={onRedo} disabled={!canRedo} className="p-1.5 rounded hover:bg-black/10 disabled:opacity-30"><Icon name="Redo" className="w-4 h-4"/></button>
                 <div className="w-[1px] h-4 bg-gray-500/30 mx-2"></div>
                 <button onClick={onSplit} disabled={selectedItemIds.length === 0} className="p-1.5 rounded hover:bg-black/10 disabled:opacity-30" title="Split (Razor Tool)"><Icon name="Scissors" className="w-4 h-4"/></button>
                 <button onClick={onDelete} disabled={selectedItemIds.length === 0} className="p-1.5 rounded hover:bg-red-500/10 text-red-500 disabled:opacity-30"><Icon name="Trash2" className="w-4 h-4"/></button>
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

        <div 
            ref={scrollContainerRef}
            className="flex-1 overflow-y-auto overflow-x-auto custom-scrollbar relative" 
            onMouseDown={(e) => e.target === e.currentTarget && onSelect(null)}
        >
             <div className="min-h-full relative" style={{ width: timelineWidth }}>
                 {/* Snap Guide Line */}
                 {snapTime !== null && (
                     <div className="absolute top-0 bottom-0 w-[1px] bg-cyan-400 z-50 pointer-events-none" style={{ left: snapTime * zoom, boxShadow: '0 0 4px cyan' }}></div>
                 )}

                 <div className={`h-6 border-b sticky top-0 z-20 flex items-end ${rulerClass}`} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek((e.clientX - r.left + (scrollContainerRef.current?.scrollLeft||0))/zoom); }}>
                     {Array.from({ length: Math.ceil(timelineWidth / zoom) }).map((_, i) => (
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
                                {bRoll.filter(b => (b.trackIndex || 0) === trackIdx).map(item => {
                                    const isSelected = selectedItemIds.includes(item.id);
                                    return (
                                        <div key={item.id} className={`absolute top-4 bottom-2 rounded-md border overflow-hidden cursor-pointer flex items-center justify-center text-xs font-medium text-white shadow-sm transition-all ${isSelected ? 'ring-2 ring-white border-transparent z-10' : 'border-white/10 hover:brightness-110'}`} style={{ left: item.startTime * zoom, width: Math.max(10, item.duration * zoom), backgroundColor: item.color }} onMouseDown={(e) => handleMouseDownItem(e, item.id, 'broll')}>
                                            {item.type === 'text' ? (<div className="flex items-center gap-1 px-2 truncate pointer-events-none"><Icon name="Type" className="w-3 h-3"/><span>{item.textContent || item.label}</span></div>) : (<span className="truncate px-2 pointer-events-none drop-shadow-md z-10 relative">{item.label}</span>)}
                                            <div className="absolute right-0 top-0 bottom-0 w-3 cursor-e-resize hover:bg-white/20 z-20" onMouseDown={(e) => handleMouseDownItem(e, item.id, 'broll-resize')}></div>
                                        </div>
                                    );
                                })}
                            </div>
                        );
                     })}

                     <div className="h-4"></div>
                     <div className={`h-24 rounded border relative ${trackBgClass}`}>
                        <div className="absolute top-1 left-1 text-[10px] font-bold opacity-30 uppercase pointer-events-none">{t.tracks.voice}</div>
                        {lines.map(line => {
                            const speaker = speakers.find(s => s.id === line.speakerId);
                            const isSelected = selectedItemIds.includes(line.id);
                            return (
                                <div key={line.id} className={`absolute top-6 bottom-2 rounded border overflow-hidden flex flex-col px-2 py-1 cursor-grab active:cursor-grabbing transition-colors ${isSelected ? 'ring-2 ring-brand-500 border-transparent' : 'border-gray-600/20 hover:border-gray-500'}`} style={{ left: (line.startTime || 0) * zoom, width: Math.max(10, (line.duration || 1) * zoom), backgroundColor: theme === 'light' ? '#f3f4f6' : '#1f2937' }} onMouseDown={(e) => handleMouseDownItem(e, line.id, 'line')}>
                                    <div className="flex items-center gap-1 mb-1 pointer-events-none relative z-10"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: speaker?.color }}></div><span className={`text-[10px] font-bold truncate ${theme === 'light' ? 'text-gray-700' : 'text-gray-300'}`}>{speaker?.name}</span></div>
                                    <div className={`text-[9px] truncate opacity-70 leading-tight relative z-10 ${theme === 'light' ? 'text-gray-500' : 'text-gray-400'}`}>{line.text}</div>
                                    {line.waveform && line.waveform.length > 0 ? (<div className="absolute bottom-0 left-0 right-0 h-1/2 opacity-30 flex items-end gap-[1px] justify-between px-1">{line.waveform.map((val, i) => (<div key={i} className="w-full bg-current rounded-t-sm transition-all" style={{ height: `${val}%`, color: speaker?.color || 'currentColor' }}></div>))}</div>) : (<div className="absolute bottom-1 left-1 right-1 h-[1px] bg-gray-500/20"></div>)}
                                </div>
                            );
                        })}
                     </div>
                     <div className={`h-12 rounded border border-dashed relative flex items-center justify-center opacity-60 hover:opacity-100 cursor-pointer transition-all mt-1 ${hasMusic ? 'border-green-500/50 bg-green-500/5' : (theme === 'light' ? 'border-gray-300' : 'border-gray-800')} ${selectedItemIds.includes('music') ? 'ring-2 ring-green-500' : ''}`} onClick={(e) => onSelect('music', e.shiftKey)}>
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