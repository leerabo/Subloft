
import React, { useEffect, useRef, useImperativeHandle, forwardRef, useState } from 'react';
import { ProjectState, SubtitleStyle, Language, BRollItem } from '../types';
import { Icon } from './Icon';
import { TRANSLATIONS } from '../constants';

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
  onSelect?: (itemId: string | null) => void;
}

/**
 * Player Component
 * Handles rendering of video, images, text overlays, and subtitles onto a Canvas.
 * Fully responsive container logic.
 */
export const Player = forwardRef<HTMLCanvasElement, Props>(({ project, currentTime, isPlaying, onTogglePlay, onSeek, width, height, lang = 'en', onToggleLoop, onUpdateBRoll, onSelect }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videosRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const [resourceVersion, setResourceVersion] = useState(0); // Force redraw trigger
  
  const t = TRANSLATIONS[lang].player;

  // Expose local ref
  useImperativeHandle(ref, () => canvasRef.current!);

  const currentLine = project.parsedLines.find(
      l => l.startTime !== undefined && l.duration !== undefined && currentTime >= l.startTime && currentTime <= l.startTime + l.duration
  );

  const currentSpeaker = currentLine ? project.speakers.find(s => s.id === currentLine.speakerId) : null;
  
  // Get active B-Rolls sorted by track (Z-Index)
  // Track 0 = Bottom ... Track N = Top
  const activeBRolls = project.bRoll.filter(
      b => currentTime >= b.startTime && currentTime <= b.startTime + b.duration
  ).sort((a, b) => (a.trackIndex || 0) - (b.trackIndex || 0)); 
  
  const canvasWidth = width || (project.aspectRatio === '9:16' ? 360 : 640);
  const canvasHeight = height || (project.aspectRatio === '9:16' ? 640 : 360);

  // --- Preload Resources ---
  useEffect(() => {
    project.bRoll.forEach(item => {
        if (item.type === 'video' && item.src) {
             if (!videosRef.current.has(item.src)) {
                 const vid = document.createElement('video');
                 vid.src = item.src;
                 vid.preload = 'auto'; // Fix for stuttering
                 vid.crossOrigin = "anonymous";
                 vid.muted = true;
                 vid.playsInline = true;
                 
                 // Force redraw when ready
                 vid.onloadeddata = () => setResourceVersion(v => v + 1);
                 vid.load(); // Explicit load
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

  // --- Render Loop ---
  useEffect(() => {
      const canvas = canvasRef.current;
      if(!canvas) return;
      const ctx = canvas.getContext('2d');
      if(!ctx) return;
      
      let animationId: number;

      const draw = () => {
          const w = canvas.width;
          const h = canvas.height;
          
          // 1. Clear & Background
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

          // 2. B-Roll Layers
          activeBRolls.forEach(currentBRoll => {
              // Calculate Opacity
              const timeInItem = currentTime - currentBRoll.startTime;
              const timeUntilEnd = (currentBRoll.startTime + currentBRoll.duration) - currentTime;
              let alpha = currentBRoll.opacity ?? 1.0;
              
              if (currentBRoll.fadeIn > 0 && timeInItem < currentBRoll.fadeIn) {
                  alpha *= (timeInItem / currentBRoll.fadeIn);
              }
              if (currentBRoll.fadeOut > 0 && timeUntilEnd < currentBRoll.fadeOut) {
                  alpha *= (timeUntilEnd / currentBRoll.fadeOut);
              }
              alpha = Math.max(0, Math.min(1, alpha));

              ctx.save();
              ctx.globalAlpha = alpha;
              
              // Transform
              const posX = (w/2) + ((currentBRoll.x || 0) * (w/2)); 
              const posY = (h/2) + ((currentBRoll.y || 0) * (h/2));
              ctx.translate(posX, posY);
              ctx.rotate((currentBRoll.rotation || 0) * Math.PI / 180);
              const scaleFactor = currentBRoll.scale || 1;
              ctx.scale(scaleFactor, scaleFactor);

              let drawW = w;
              let drawH = h;
              
              if (currentBRoll.type === 'text') {
                  // --- Text Rendering ---
                  const fontSize = (currentBRoll.fontSize || 0.05) * h;
                  ctx.font = `bold ${fontSize}px Inter, sans-serif`;
                  ctx.textAlign = 'center';
                  ctx.textBaseline = 'middle';
                  
                  const txt = currentBRoll.textContent || currentBRoll.label;
                  
                  // Handle Multiline splitting
                  const lines = txt.split('\n');
                  const lineHeight = fontSize * 1.2;
                  const totalHeight = lines.length * lineHeight;
                  
                  // Calculate max width for background box
                  let maxWidth = 0;
                  lines.forEach(line => {
                      const m = ctx.measureText(line);
                      if (m.width > maxWidth) maxWidth = m.width;
                  });
                  
                  const boxW = maxWidth + (fontSize); // padding
                  const boxH = totalHeight + (fontSize * 0.5); // padding

                  // Background Box
                  if (currentBRoll.backgroundOpacity !== undefined && currentBRoll.backgroundOpacity > 0) {
                      ctx.fillStyle = currentBRoll.backgroundColor || 'black';
                      ctx.globalAlpha = alpha * (currentBRoll.backgroundOpacity); // Multiply alphas
                      ctx.fillRect(-boxW/2, -boxH/2, boxW, boxH);
                      ctx.globalAlpha = alpha; // Restore
                  }
                  
                  ctx.fillStyle = currentBRoll.fontColor || 'white';
                  
                  // Draw Lines
                  lines.forEach((line, i) => {
                      // Center the block of lines vertically around 0
                      // Formula: (i - (lines.length - 1) / 2) * lineHeight
                      const yOffset = (i - (lines.length - 1) / 2) * lineHeight;
                      ctx.fillText(line, 0, yOffset);
                  });

                  // Selection Box visual
                   if (project.selectedItemId === currentBRoll.id) {
                       ctx.strokeStyle = '#6366f1';
                       ctx.lineWidth = 4;
                       ctx.strokeRect(-boxW/2 - 4, -boxH/2 - 4, boxW + 8, boxH + 8);
                   }

              } else if (currentBRoll.type === 'video' && currentBRoll.src && videosRef.current.has(currentBRoll.src)) {
                   const vid = videosRef.current.get(currentBRoll.src)!;
                   
                   // Sync Time
                   const relativeTime = currentTime - currentBRoll.startTime;
                   if (Math.abs(vid.currentTime - relativeTime) > 0.3) {
                       vid.currentTime = relativeTime;
                   }
                   if (isPlaying && vid.paused) {
                       vid.play().catch(() => {});
                   } else if (!isPlaying && !vid.paused) {
                       vid.pause();
                   }
                   
                   if (vid.readyState >= 2) {
                       const vidScale = Math.max(w / vid.videoWidth, h / vid.videoHeight);
                       drawW = vid.videoWidth * vidScale;
                       drawH = vid.videoHeight * vidScale;
                       ctx.drawImage(vid, -drawW/2, -drawH/2, drawW, drawH);
                       
                       // Selection Box visual
                       if (project.selectedItemId === currentBRoll.id) {
                           ctx.strokeStyle = '#6366f1';
                           ctx.lineWidth = 4;
                           ctx.strokeRect(-drawW/2, -drawH/2, drawW, drawH);
                       }
                   }
              } else if (currentBRoll.src && imagesRef.current.has(currentBRoll.src)) {
                  const img = imagesRef.current.get(currentBRoll.src)!;
                  if (img.complete && img.naturalWidth > 0) {
                      const imgScale = Math.max(w / img.width, h / img.height);
                      drawW = img.width * imgScale;
                      drawH = img.height * imgScale;
                      ctx.drawImage(img, -drawW/2, -drawH/2, drawW, drawH);
                      
                       if (project.selectedItemId === currentBRoll.id) {
                           ctx.strokeStyle = '#6366f1';
                           ctx.lineWidth = 4;
                           ctx.strokeRect(-drawW/2, -drawH/2, drawW, drawH);
                       }
                  } else {
                      ctx.fillStyle = currentBRoll.color;
                      ctx.fillRect(-w/2, -h/2, w, h);
                  }
              } else {
                  ctx.fillStyle = currentBRoll.color; 
                  ctx.fillRect(-w/2, -h/2, w, h);
                  if (project.selectedItemId === currentBRoll.id) {
                       ctx.strokeStyle = '#6366f1';
                       ctx.lineWidth = 4;
                       ctx.strokeRect(-w/2, -h/2, w, h);
                   }
              }
              ctx.restore();
          });
          
          // Pause invisible videos
          videosRef.current.forEach((v, src) => {
              const isActive = activeBRolls.some(b => b.src === src);
              if (!isActive && !v.paused) v.pause();
          });

          // 3. Audio Visualization
          if (activeBRolls.length === 0 && project.subtitleStyle !== SubtitleStyle.FullScreen && project.subtitleStyle !== SubtitleStyle.Viral && isPlaying) {
            ctx.save();
            ctx.fillStyle = 'rgba(255,255,255,0.05)';
            const bars = 30;
            const barWidth = w / bars;
            for(let i=0; i<bars; i++) {
                const noise = Math.sin(currentTime * 10 + i) * 0.5 + 0.5;
                const height = noise * (h * 0.3);
                ctx.fillRect(i * barWidth, h - height, barWidth - 2, height);
            }
            ctx.restore();
          }

          // 4. Subtitles (Top Layer)
          if (currentLine) {
             drawSubtitleOnCanvas(
                 ctx, currentLine.text, w, h, 
                 project.subtitleStyle, 
                 currentSpeaker?.color || '#3b82f6',
                 currentSpeaker?.name || '',
                 currentTime, project.aspectRatio
             );
          }

          if (isPlaying) {
             animationId = requestAnimationFrame(draw);
          }
      };
      
      draw();
      return () => cancelAnimationFrame(animationId);
  }, [isPlaying, project.subtitleStyle, currentLine, activeBRolls, currentTime, project.speakers, project.aspectRatio, canvasWidth, canvasHeight, resourceVersion, project.selectedItemId, t]);

  // --- Subtitle Rendering Helpers (Auto-fit logic) ---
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
                  const isCJK = /[\u4e00-\u9fa5]/.test(char);
                  const lastSpace = currentLine.lastIndexOf(' ');
                  if (!isCJK && lastSpace > -1 && lastSpace > currentLine.length * 0.5) {
                      lines.push(currentLine.substring(0, lastSpace));
                      currentLine = currentLine.substring(lastSpace + 1) + char;
                  } else {
                      lines.push(currentLine);
                      currentLine = char;
                  }
              } else {
                  currentLine = testLine;
              }
          }
          if (currentLine) lines.push(currentLine);
      }
      return lines;
  };

  const drawSubtitleOnCanvas = (
      ctx: CanvasRenderingContext2D, text: string, w: number, h: number, 
      style: SubtitleStyle, speakerColor: string, speakerName: string, time: number, aspectRatio: '9:16' | '16:9'
  ) => {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const isVertical = h > w;
      const baseFontSize = isVertical ? w * 0.08 : h * 0.06; 
      const margin = isVertical ? w * 0.08 : h * 0.1;
      const safeWidth = w - (margin * 2);
      
      let targetFontSize = baseFontSize;
      let fontWeight = 'bold';
      let fontFace = 'Inter, sans-serif';
      
      if (style === SubtitleStyle.Viral || style === SubtitleStyle.FullScreen) {
          targetFontSize = baseFontSize * 1.5;
          fontFace = '"Impact", "Arial Black", sans-serif';
          fontWeight = '900';
      }

      let yPos = h * 0.85; 
      if (aspectRatio === '9:16') yPos = h * 0.65;
      if (style === SubtitleStyle.FullScreen || style === SubtitleStyle.Kinetic || style === SubtitleStyle.Viral) {
          yPos = h / 2;
      }
      
      let finalFontSize = targetFontSize;
      let lines: string[] = [];
      const minFontSize = baseFontSize * 0.4;
      const maxBlockHeight = h * 0.45;

      for (let size = targetFontSize; size >= minFontSize; size -= (targetFontSize * 0.05)) {
          ctx.font = `${fontWeight} ${size}px ${fontFace}`;
          const testLines = getWrappedLines(ctx, text, safeWidth);
          const blockH = testLines.length * (size * 1.25);
          if (blockH <= maxBlockHeight || size <= minFontSize + 1) {
              finalFontSize = size;
              lines = testLines;
              break;
          }
      }
      const lineHeight = finalFontSize * 1.25;

      switch(style) {
          case SubtitleStyle.Viral:
              ctx.font = `${fontWeight} ${finalFontSize}px ${fontFace}`;
              ctx.fillStyle = speakerColor; // Neon color
              ctx.shadowColor = 'rgba(0,0,0,1)';
              ctx.shadowBlur = 0;
              ctx.shadowOffsetX = w * 0.005;
              ctx.shadowOffsetY = w * 0.005;
              ctx.lineWidth = finalFontSize * 0.15;
              ctx.strokeStyle = 'black';
              ctx.lineJoin = 'round';
              renderLines(ctx, lines, w/2, h/2, lineHeight, true);
              break;
          case SubtitleStyle.FixedBottom:
              const boxHeight = (lines.length * lineHeight) + (h * 0.1);
              const boxY = Math.min(yPos - (boxHeight/2), h - boxHeight - (h * 0.03));
              ctx.fillStyle = 'rgba(0,0,0,0.7)';
              ctx.fillRect(margin - 10, boxY, safeWidth + 20, boxHeight); 
              ctx.font = `bold ${baseFontSize * 0.6}px Inter, sans-serif`;
              ctx.fillStyle = speakerColor;
              ctx.fillText(speakerName, w/2, boxY + (h * 0.04));
              ctx.font = `${fontWeight} ${finalFontSize}px ${fontFace}`;
              ctx.fillStyle = 'white';
              renderLines(ctx, lines, w/2, boxY + (h * 0.1) + ((lines.length-1) * lineHeight * 0.5), lineHeight);
              break;
          default: // Simple & Others
              ctx.shadowColor = 'black';
              ctx.shadowBlur = w * 0.01;
              ctx.lineWidth = w * 0.01;
              ctx.strokeStyle = 'black';
              ctx.font = `bold ${finalFontSize}px Inter, sans-serif`;
              ctx.fillStyle = 'white';
              renderLines(ctx, lines, w/2, yPos, lineHeight, true);
              break;
      }
      ctx.restore();
  };

  const renderLines = (ctx: CanvasRenderingContext2D, lines: string[], x: number, centerY: number, lineHeight: number, stroke: boolean = false) => {
      const totalHeight = lines.length * lineHeight;
      const startY = centerY - (totalHeight / 2) + (lineHeight / 2);
      lines.forEach((line, k) => {
          if (stroke) ctx.strokeText(line, x, startY + (k * lineHeight));
          ctx.fillText(line, x, startY + (k * lineHeight));
      });
  };

  return (
    <div className="w-full h-full flex items-center justify-center p-4">
      <div 
        className="relative shadow-2xl bg-gray-900 border border-gray-800 rounded-lg overflow-hidden group transition-all duration-300"
        style={{
            aspectRatio: project.aspectRatio.replace(':','/'),
            maxHeight: '100%',
            maxWidth: '100%',
            height: 'auto',
            width: 'auto'
        }}
      >
        <canvas 
            ref={canvasRef} 
            width={canvasWidth} 
            height={canvasHeight} 
            className="w-full h-full object-contain bg-black"
        />
        {/* Controls */}
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex items-center gap-4 bg-gray-900/80 p-2 rounded-full border border-white/10 backdrop-blur transition-opacity opacity-0 group-hover:opacity-100 z-10">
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
