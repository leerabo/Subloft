

import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from 'react';
import { ProjectState, SubtitleStyle, Language, BRollItem } from '../types';
import { Icon } from './Icon';
import { TRANSLATIONS } from '../constants';

function easeOutExpo(x: number): number { 
    return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); 
}

function easeInExpo(x: number): number { 
    return x === 0 ? 0 : Math.pow(2, 10 * x - 10); 
}

function applyTransition(ctx: CanvasRenderingContext2D, type: string, progress: number, width: number, height: number) {
    switch (type) {
        case 'fade':
            ctx.globalAlpha *= progress;
            break;
        case 'slide_left':
            ctx.translate(width * (1 - progress), 0);
            break;
        case 'slide_right':
            ctx.translate(-width * (1 - progress), 0);
            break;
        case 'slide_up':
            ctx.translate(0, height * (1 - progress));
            break;
        case 'slide_down':
            ctx.translate(0, -height * (1 - progress));
            break;
        case 'zoom_in':
            ctx.scale(progress, progress);
            break;
        case 'zoom_out':
            const scale = 2 - progress;
            ctx.scale(scale, scale);
            ctx.globalAlpha *= progress;
            break;
        case 'pop':
             ctx.scale(progress, progress);
             break;
    }
}

function applyEffect(ctx: CanvasRenderingContext2D, type: string, progress: number, width: number, height: number) {
    const t = Date.now() / 1000;
    switch (type) {
        case 'pulse':
            const s = 1 + Math.sin(t * 2) * 0.05;
            ctx.scale(s, s);
            break;
        case 'shake':
            const dx = Math.sin(t * 10) * 5;
            const dy = Math.cos(t * 11) * 5;
            ctx.translate(dx, dy);
            break;
        case 'float':
            ctx.translate(0, Math.sin(t) * 10);
            break;
    }
}

interface Props {
  project: ProjectState;
  currentTime: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  width?: number;
  height?: number;
  lang?: Language;
  onToggleLoop: () => void;
  onUpdateBRoll?: (item: BRollItem) => void;
  onUpdateBRollCommit?: (item: BRollItem) => void; 
  onSelect?: (itemId: string | null) => void;
}

interface DragState {
    type: 'none' | 'move' | 'rotate' | 'resize';
    itemId: string | null;
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    initialRotation: number;
    initialScale: number;
    handle?: string; 
}

export const Player = forwardRef<HTMLCanvasElement, Props>(({ project, currentTime, isPlaying, onTogglePlay, onSeek, width, height, lang = 'en', onToggleLoop, onUpdateBRoll, onUpdateBRollCommit, onSelect }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videosRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const [resourceVersion, setResourceVersion] = useState(0); 
  
  const [dragState, setDragState] = useState<DragState>({ type: 'none', itemId: null, startX: 0, startY: 0, initialX: 0, initialY: 0, initialRotation: 0, initialScale: 1 });
  const [cursor, setCursor] = useState('default');

  const t = TRANSLATIONS[lang].player;

  // Expose local ref
  useImperativeHandle(ref, () => canvasRef.current!);

  const currentLine = project.parsedLines.find(
      l => l.startTime !== undefined && l.duration !== undefined && currentTime >= l.startTime && currentTime <= l.startTime + l.duration
  );
  const currentSpeaker = currentLine ? project.speakers.find(s => s.id === currentLine.speakerId) : null;
  
  const activeBRolls = project.bRoll.filter(
      b => currentTime >= b.startTime && currentTime <= b.startTime + b.duration
  ).sort((a, b) => (a.trackIndex || 0) - (b.trackIndex || 0)); 
  
  const canvasWidth = width || (project.aspectRatio === '9:16' ? 360 : 640);
  const canvasHeight = height || (project.aspectRatio === '9:16' ? 640 : 360);

  const getItemDimensions = (item: BRollItem, w: number, h: number, ctx: CanvasRenderingContext2D) => {
      let width = 100, height = 100;
      if (item.type === 'video' && item.src && videosRef.current.has(item.src)) {
          const v = videosRef.current.get(item.src)!;
          const scale = Math.max(w / v.videoWidth, h / v.videoHeight);
          width = v.videoWidth * scale;
          height = v.videoHeight * scale;
      } else if (item.src && imagesRef.current.has(item.src) && item.type === 'image') {
          const img = imagesRef.current.get(item.src)!;
          const scale = Math.max(w / img.width, h / img.height);
          width = img.width * scale;
          height = img.height * scale;
      } else if (item.type === 'text') {
          const fontSize = (item.fontSize || 0.05) * h;
          ctx.font = `bold ${fontSize}px Inter, sans-serif`;
          const lines = (item.textContent || item.label).split('\n');
          let maxW = 0;
          lines.forEach(line => maxW = Math.max(maxW, ctx.measureText(line).width));
          width = maxW + fontSize;
          height = lines.length * (fontSize * 1.2) + (fontSize * 0.5);
      } else { width = w; height = h; }
      return { width, height };
  };

  const getPointerPos = (e: React.MouseEvent) => {
      if (!canvasRef.current) return { x: 0, y: 0 };
      const rect = canvasRef.current.getBoundingClientRect();
      const scaleX = canvasRef.current.width / rect.width;
      const scaleY = canvasRef.current.height / rect.height;
      return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const toLocalSpace = (px: number, py: number, item: BRollItem, w: number, h: number) => {
      const cx = (w/2) + ((item.x || 0) * (w/2));
      const cy = (h/2) + ((item.y || 0) * (h/2));
      const dx = px - cx;
      const dy = py - cy;
      const rad = -(item.rotation || 0) * Math.PI / 180;
      const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
      const scale = item.scale || 1;
      return { x: rx / scale, y: ry / scale };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
      if (!canvasRef.current) return;
      const { x, y } = getPointerPos(e);
      const w = canvasRef.current.width;
      const h = canvasRef.current.height;
      const ctx = canvasRef.current.getContext('2d');
      if (!ctx) return;

      // 1. Gizmo Interaction (Prioritize primary selected item)
      // Only allow Rotate/Resize if SINGLE item is selected
      const singleSelectedId = project.selectedItemIds.length === 1 ? project.selectedItemIds[0] : null;
      const selectedItem = singleSelectedId ? activeBRolls.find(b => b.id === singleSelectedId) : null;
      
      if (selectedItem) {
           const dims = getItemDimensions(selectedItem, w, h, ctx);
           const local = toLocalSpace(x, y, selectedItem, w, h);
           const halfW = dims.width / 2;
           const halfH = dims.height / 2;
           const rotHandleY = -halfH - 40;
           if (Math.abs(local.x) < 20 && Math.abs(local.y - rotHandleY) < 20) {
               setDragState({ type: 'rotate', itemId: selectedItem.id, startX: x, startY: y, initialX: 0, initialY: 0, initialRotation: selectedItem.rotation || 0, initialScale: 1 });
               return;
           }
           const handleSize = 20; 
           if (Math.abs(local.x - (-halfW)) < handleSize && Math.abs(local.y - (-halfH)) < handleSize) { setDragState({type:'resize', handle:'tl', itemId:selectedItem.id, startX:x, startY:y, initialScale:selectedItem.scale||1, initialX:0,initialY:0,initialRotation:0}); return; }
           if (Math.abs(local.x - (halfW)) < handleSize && Math.abs(local.y - (-halfH)) < handleSize) { setDragState({type:'resize', handle:'tr', itemId:selectedItem.id, startX:x, startY:y, initialScale:selectedItem.scale||1, initialX:0,initialY:0,initialRotation:0}); return; }
           if (Math.abs(local.x - (-halfW)) < handleSize && Math.abs(local.y - (halfH)) < handleSize) { setDragState({type:'resize', handle:'bl', itemId:selectedItem.id, startX:x, startY:y, initialScale:selectedItem.scale||1, initialX:0,initialY:0,initialRotation:0}); return; }
           if (Math.abs(local.x - (halfW)) < handleSize && Math.abs(local.y - (halfH)) < handleSize) { setDragState({type:'resize', handle:'br', itemId:selectedItem.id, startX:x, startY:y, initialScale:selectedItem.scale||1, initialX:0,initialY:0,initialRotation:0}); return; }
      }

      // 2. Drag/Move (Any selected item)
      // Reverse check front-to-back
      for (let i = activeBRolls.length - 1; i >= 0; i--) {
          const item = activeBRolls[i];
          const dims = getItemDimensions(item, w, h, ctx);
          const local = toLocalSpace(x, y, item, w, h);
          if (local.x >= -dims.width/2 && local.x <= dims.width/2 && local.y >= -dims.height/2 && local.y <= dims.height/2) {
              // If not already selected, select it
              if (!project.selectedItemIds.includes(item.id)) {
                   onSelect?.(item.id);
              }
              // Initiate Move
              setDragState({ type: 'move', itemId: item.id, startX: x, startY: y, initialX: item.x || 0, initialY: item.y || 0, initialRotation: 0, initialScale: 1 });
              return;
          }
      }
      onSelect?.(null);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
      if (!canvasRef.current) return;
      const { x, y } = getPointerPos(e);
      const w = canvasRef.current.width;
      const h = canvasRef.current.height;
      const ctx = canvasRef.current.getContext('2d');
      
      let hoverCursor = 'default';
      const singleSelectedId = project.selectedItemIds.length === 1 ? project.selectedItemIds[0] : null;
      const selectedItem = singleSelectedId ? activeBRolls.find(b => b.id === singleSelectedId) : null;
      
      if (!dragState.type || dragState.type === 'none') {
           if (selectedItem && ctx) {
               const dims = getItemDimensions(selectedItem, w, h, ctx);
               const local = toLocalSpace(x, y, selectedItem, w, h);
               const halfW = dims.width/2; const halfH = dims.height/2;
               if (Math.abs(local.x) < 20 && Math.abs(local.y - (-halfH - 40)) < 20) hoverCursor = 'grab'; 
               else if ((Math.abs(local.x - halfW) < 15 && Math.abs(local.y - halfH) < 15) || (Math.abs(local.x + halfW) < 15 && Math.abs(local.y + halfH) < 15)) hoverCursor = 'nwse-resize';
               else if ((Math.abs(local.x + halfW) < 15 && Math.abs(local.y - halfH) < 15) || (Math.abs(local.x - halfW) < 15 && Math.abs(local.y + halfH) < 15)) hoverCursor = 'nesw-resize';
               else if (local.x >= -halfW && local.x <= halfW && local.y >= -halfH && local.y <= halfH) hoverCursor = 'move';
           } else {
               // Check hover over any item
               for (let i = activeBRolls.length - 1; i >= 0; i--) {
                   const item = activeBRolls[i];
                   const dims = getItemDimensions(item, w, h, ctx);
                   const local = toLocalSpace(x, y, item, w, h);
                   if (local.x >= -dims.width/2 && local.x <= dims.width/2 && local.y >= -dims.height/2 && local.y <= dims.height/2) {
                       hoverCursor = 'move';
                       break;
                   }
               }
           }
      } else {
          hoverCursor = dragState.type === 'rotate' ? 'grabbing' : dragState.type === 'move' ? 'move' : 'nwse-resize';
      }
      setCursor(hoverCursor);

      if (dragState.type === 'none' || !dragState.itemId) return;
      
      const item = project.bRoll.find(b => b.id === dragState.itemId);
      if (!item) return;

      if (dragState.type === 'move') {
          const dx = (x - dragState.startX) / (w/2);
          const dy = (y - dragState.startY) / (h/2);
          onUpdateBRoll?.({ ...item, x: dragState.initialX + dx, y: dragState.initialY + dy });
      } else if (dragState.type === 'rotate') {
          const cx = (w/2) + ((item.x||0) * w/2);
          const cy = (h/2) + ((item.y||0) * h/2);
          const angle = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
          const newRot = angle + 90; 
          onUpdateBRoll?.({ ...item, rotation: newRot });
      } else if (dragState.type === 'resize') {
          const cx = (w/2) + ((item.x||0) * w/2);
          const cy = (h/2) + ((item.y||0) * h/2);
          const distStart = Math.sqrt(Math.pow(dragState.startX - cx, 2) + Math.pow(dragState.startY - cy, 2));
          const distNow = Math.sqrt(Math.pow(x - cx, 2) + Math.pow(y - cy, 2));
          const scaleFactor = distNow / distStart;
          onUpdateBRoll?.({ ...item, scale: Math.max(0.1, dragState.initialScale * scaleFactor) });
      }
  };

  const handleMouseUp = () => {
      if (dragState.type !== 'none' && dragState.itemId && onUpdateBRollCommit) {
          const item = project.bRoll.find(b => b.id === dragState.itemId);
          if (item) onUpdateBRollCommit(item);
      }
      setDragState({ type: 'none', itemId: null, startX: 0, startY: 0, initialX: 0, initialY: 0, initialRotation: 0, initialScale: 1 });
  };


  useEffect(() => {
    project.bRoll.forEach(item => {
        if (item.type === 'video' && item.src) {
             if (!videosRef.current.has(item.src)) {
                 const vid = document.createElement('video');
                 vid.src = item.src;
                 vid.preload = 'auto'; 
                 vid.crossOrigin = "anonymous";
                 vid.muted = true;
                 vid.playsInline = true;
                 vid.onloadeddata = () => setResourceVersion(v => v + 1);
                 vid.load(); 
                 videosRef.current.set(item.src, vid);
             }
        } else if (item.src && !imagesRef.current.has(item.src) && item.type === 'image') {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.src = item.src;
            img.onload = () => setResourceVersion(v => v + 1);
            imagesRef.current.set(item.src, img);
        }
    });
  }, [project.bRoll]);

  useEffect(() => {
      const canvas = canvasRef.current;
      if(!canvas) return;
      const ctx = canvas.getContext('2d');
      if(!ctx) return;
      
      let animationId: number;

      const draw = () => {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0,0,w,h);
          
          if (project.subtitleStyle === SubtitleStyle.Sketch || project.subtitleStyle === SubtitleStyle.Knowledge) {
              ctx.fillStyle = '#f0f4f8'; 
          } else if (project.subtitleStyle === SubtitleStyle.News) {
              ctx.fillStyle = '#0f172a';
          } else {
              const grad = ctx.createRadialGradient(w/2, h/2, 0, w/2, h/2, w);
              grad.addColorStop(0, '#1f2937');
              grad.addColorStop(1, '#000000');
              ctx.fillStyle = grad;
          }
          ctx.fillRect(0,0,w,h);

          // Render Active B-Rolls
          activeBRolls.forEach(currentBRoll => {
              // Apply Transformations/Animations
              const timeInItem = currentTime - currentBRoll.startTime;
              const timeUntilEnd = (currentBRoll.startTime + currentBRoll.duration) - currentTime;
              let alpha = currentBRoll.opacity ?? 1.0;
              
              if (currentBRoll.fadeIn > 0 && timeInItem < currentBRoll.fadeIn) alpha *= (timeInItem / currentBRoll.fadeIn);
              if (currentBRoll.fadeOut > 0 && timeUntilEnd < currentBRoll.fadeOut) alpha *= (timeUntilEnd / currentBRoll.fadeOut);
              alpha = Math.max(0, Math.min(1, alpha));

              ctx.save();
              ctx.globalAlpha = alpha;
              
              // Apply Motion Config (Transitions) - BEFORE manual transforms so they act on item base
              if (currentBRoll.motion) {
                  // Intro
                  if (currentBRoll.motion.intro && currentBRoll.motion.intro.type !== 'none') {
                      const introDur = currentBRoll.motion.intro.duration || 0.5;
                      if (timeInItem < introDur) {
                          const p = easeOutExpo(timeInItem / introDur);
                          applyTransition(ctx, currentBRoll.motion.intro.type, p, w, h);
                      }
                  }
                  
                  // Outro
                  if (currentBRoll.motion.outro && currentBRoll.motion.outro.type !== 'none') {
                      const outroDur = currentBRoll.motion.outro.duration || 0.5;
                      const timeRemaining = (currentBRoll.startTime + currentBRoll.duration) - currentTime;
                      if (timeRemaining < outroDur) {
                          const p = easeOutExpo(timeRemaining / outroDur);
                          applyTransition(ctx, currentBRoll.motion.outro.type, p, w, h);
                      }
                  }

                  // Continuous Effect
                  if (currentBRoll.motion.effect && currentBRoll.motion.effect !== 'none') {
                       applyEffect(ctx, currentBRoll.motion.effect, 0, w, h);
                  }
              }

              // Standard Transform
              let posX = (w/2) + ((currentBRoll.x || 0) * (w/2)); 
              let posY = (h/2) + ((currentBRoll.y || 0) * (h/2));
              let scaleX = currentBRoll.scale || 1;
              let scaleY = currentBRoll.scale || 1;
              let rotation = currentBRoll.rotation || 0;

              ctx.translate(posX, posY);
              ctx.rotate(rotation * Math.PI / 180);
              ctx.scale(scaleX, scaleY);

              let drawW = w;
              let drawH = h;
              
              if (currentBRoll.type === 'text') {
                  const fontSize = (currentBRoll.fontSize || 0.05) * h;
                  ctx.font = `bold ${fontSize}px Inter, sans-serif`;
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  const txt = currentBRoll.textContent || currentBRoll.label;
                  const lines = txt.split('\n');
                  const lineHeight = fontSize * 1.2;
                  let maxWidth = 0;
                  lines.forEach(line => maxWidth = Math.max(maxWidth, ctx.measureText(line).width));
                  const boxW = maxWidth + (fontSize);
                  const boxH = lines.length * lineHeight + (fontSize * 0.5);
                  if (currentBRoll.backgroundOpacity !== undefined && currentBRoll.backgroundOpacity > 0) {
                      ctx.fillStyle = currentBRoll.backgroundColor || 'black';
                      ctx.globalAlpha = alpha * (currentBRoll.backgroundOpacity); 
                      ctx.fillRect(-boxW/2, -boxH/2, boxW, boxH);
                      ctx.globalAlpha = alpha; 
                  }
                  ctx.fillStyle = currentBRoll.fontColor || 'white';
                  lines.forEach((line, i) => ctx.fillText(line, 0, (i - (lines.length - 1) / 2) * lineHeight));
                  drawW = boxW; drawH = boxH;
              } else if (currentBRoll.type === 'video' && currentBRoll.src && videosRef.current.has(currentBRoll.src)) {
                   const vid = videosRef.current.get(currentBRoll.src)!;
                   // Use mediaStartOffset for correct frame
                   const relativeTime = currentTime - currentBRoll.startTime + (currentBRoll.mediaStartOffset || 0);
                   if (Math.abs(vid.currentTime - relativeTime) > 0.3) vid.currentTime = relativeTime;
                   if (isPlaying && vid.paused) vid.play().catch(() => {});
                   else if (!isPlaying && !vid.paused) vid.pause();
                   
                   if (vid.readyState >= 2) {
                       const vidScale = Math.max(w / vid.videoWidth, h / vid.videoHeight);
                       drawW = vid.videoWidth * vidScale;
                       drawH = vid.videoHeight * vidScale;
                       ctx.drawImage(vid, -drawW/2, -drawH/2, drawW, drawH);
                   }
              } else if (currentBRoll.src && imagesRef.current.has(currentBRoll.src)) {
                  const img = imagesRef.current.get(currentBRoll.src)!;
                  if (img.complete) {
                      const imgScale = Math.max(w / img.width, h / img.height);
                      drawW = img.width * imgScale;
                      drawH = img.height * imgScale;
                      ctx.drawImage(img, -drawW/2, -drawH/2, drawW, drawH);
                  }
              } else {
                  ctx.fillStyle = currentBRoll.color; 
                  ctx.fillRect(-w/2, -h/2, w, h);
              }

              // --- Draw Selection Box ---
              if (project.selectedItemIds.includes(currentBRoll.id) && !isPlaying) {
                  ctx.save();
                  ctx.globalAlpha = 1.0; 
                  ctx.strokeStyle = '#3b82f6';
                  ctx.lineWidth = 2 / scaleX; 
                  ctx.strokeRect(-drawW/2, -drawH/2, drawW, drawH);

                  // Only show Gizmo Handles for SINGLE selection
                  if (project.selectedItemIds.length === 1) {
                      ctx.fillStyle = '#ffffff';
                      const handleSize = 10 / scaleX;
                      // Draw Handles (Corners) ...
                      ctx.fillRect(-drawW/2 - handleSize/2, -drawH/2 - handleSize/2, handleSize, handleSize); // TL
                      ctx.fillRect(drawW/2 - handleSize/2, -drawH/2 - handleSize/2, handleSize, handleSize); // TR
                      ctx.fillRect(-drawW/2 - handleSize/2, drawH/2 - handleSize/2, handleSize, handleSize); // BL
                      ctx.fillRect(drawW/2 - handleSize/2, drawH/2 - handleSize/2, handleSize, handleSize); // BR
                      // Rotate Handle
                      const rotY = -drawH/2 - (40 / scaleX);
                      ctx.beginPath(); ctx.moveTo(0, -drawH/2); ctx.lineTo(0, rotY); ctx.stroke();
                      ctx.beginPath(); ctx.arc(0, rotY, handleSize, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                  }
                  ctx.restore();
              }
              ctx.restore();
          });
          
          videosRef.current.forEach((v, src) => {
              const isActive = activeBRolls.some(b => b.src === src);
              if (!isActive && !v.paused) v.pause();
          });

          // Visualization and Subtitles
          if (currentLine) {
             drawSubtitleOnCanvas(ctx, currentLine.text, w, h, project.subtitleStyle, currentSpeaker?.color || '#3b82f6', currentSpeaker?.name || '', currentTime, project.aspectRatio, currentLine.keywords);
          }

          if (isPlaying) animationId = requestAnimationFrame(draw);
      };
      
      draw();
      return () => cancelAnimationFrame(animationId);
  }, [isPlaying, project.subtitleStyle, currentLine, activeBRolls, currentTime, project.speakers, project.aspectRatio, canvasWidth, canvasHeight, resourceVersion, project.selectedItemIds]);

  const getWrappedLines = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] => {
      const lines: string[] = [];
      const paragraphs = text.split('\n');
      for (const paragraph of paragraphs) {
          let currentLine = '';
          const chars = Array.from(paragraph); 
          for (let i = 0; i < chars.length; i++) {
              const char = chars[i];
              const testLine = currentLine + char;
              const metrics = ctx.measureText(testLine);
              if (metrics.width > maxWidth) {
                  if (i === 0) { lines.push(char); currentLine = ''; continue; }
                  lines.push(currentLine); currentLine = char;
              } else { currentLine = testLine; }
          }
          if (currentLine) lines.push(currentLine);
      }
      return lines;
  };

  const drawSubtitleOnCanvas = (ctx: CanvasRenderingContext2D, text: string, w: number, h: number, style: SubtitleStyle, speakerColor: string, speakerName: string, time: number, aspectRatio: '9:16' | '16:9', keywords?: string[]) => {
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const isVertical = h > w;
      const fontSize = isVertical ? w * 0.08 : h * 0.06;
      ctx.font = `bold ${fontSize}px Inter, sans-serif`;
      ctx.fillStyle = 'white';
      ctx.strokeStyle = 'black';
      ctx.lineWidth = fontSize * 0.1;
      
      const lines = getWrappedLines(ctx, text, w * 0.8);
      const lineHeight = fontSize * 1.25;
      const startY = (aspectRatio === '9:16' ? h * 0.65 : h * 0.85) - ((lines.length * lineHeight) / 2);
      
      lines.forEach((line, i) => {
          const y = startY + (i * lineHeight);
          // Simple keyword highlight logic
          if (keywords && keywords.some(k => line.toLowerCase().includes(k.toLowerCase()))) {
             ctx.fillStyle = '#fbbf24'; // Highlight color
          } else {
             ctx.fillStyle = 'white';
          }
          ctx.strokeText(line, w/2, y);
          ctx.fillText(line, w/2, y);
      });
      ctx.restore();
  };

  return (
    <div className="w-full h-full flex items-center justify-center p-4">
      <div 
        className="relative shadow-2xl bg-gray-900 border border-gray-800 rounded-lg overflow-hidden group transition-all duration-300"
        style={{ aspectRatio: project.aspectRatio.replace(':','/'), maxHeight: '100%', maxWidth: '100%', height: 'auto', width: 'auto' }}
      >
        <canvas 
            ref={canvasRef} 
            width={canvasWidth} 
            height={canvasHeight} 
            className="w-full h-full object-contain bg-black"
            style={{ cursor }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
        />
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex items-center gap-4 bg-gray-900/80 p-2 rounded-full border border-white/10 backdrop-blur transition-opacity opacity-0 group-hover:opacity-100 z-10 pointer-events-auto">
            <button className={`p-2 hover:text-brand-400 ${project.isLooping ? 'text-brand-500' : 'text-white'}`} onClick={onToggleLoop} title="Loop"><Icon name="Repeat" className="w-5 h-5"/></button>
            <button className="p-2 hover:text-brand-400 text-white" onClick={() => onSeek(Math.max(0, currentTime - 5))}><Icon name="SkipBack" className="w-5 h-5"/></button>
            <button className="w-12 h-12 flex items-center justify-center bg-white text-black rounded-full hover:scale-105 transition" onClick={onTogglePlay}><Icon name={isPlaying ? "Pause" : "Play"} className="w-5 h-5 fill-current"/></button>
            <button className="p-2 hover:text-brand-400 text-white" onClick={() => onSeek(currentTime + 5)}><Icon name="SkipForward" className="w-5 h-5"/></button>
        </div>
      </div>
    </div>
  );
});
Player.displayName = 'Player';