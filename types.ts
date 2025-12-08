
export type Language = 'en' | 'zh';
export type Theme = 'dark' | 'light' | 'midnight';

export type TTSEngine = 'gemini' | 'custom';

export interface LogEntry {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'warning';
  timestamp: number;
}

export interface GlobalSettings {
  engine: TTSEngine;
  geminiApiKey?: string;
  customBaseUrl?: string;
  customApiKey?: string;
}

export interface VoiceConfig {
  voiceName: string;
  gender: 'Male' | 'Female';
}

export interface Speaker {
  id: string;
  name: string;
  color: string;
  voiceType: 'preset' | 'custom';
  voice: VoiceConfig;
  speed?: number; // 0.5 to 2.0
  style?: string; // e.g. "Cheerful"
  customVoice?: {
      source: 'upload' | 'record';
      data: string;
      mimeType: string;
      name?: string;
  };
}

export interface ScriptLine {
  id: string;
  speakerId: string;
  text: string;
  startTime?: number;
  duration?: number;
  audioId?: string; // IndexedDB Reference
  isGenerating?: boolean;
  waveform?: number[];
  style?: string; // Local override for tone/style
  speed?: number; // Local override for speed
  keywords?: string[]; // AI Highlighting
}

export interface StockItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  thumb: string;
  duration?: number; // For videos
  label: string;
  category: string;
}

export interface MotionConfig {
    intro?: { type: TransitionType; duration: number };
    outro?: { type: TransitionType; duration: number };
    effect?: EffectType;
}

export type TransitionType = 'none' | 'fade' | 'slide_left' | 'slide_right' | 'slide_up' | 'slide_down' | 'zoom_in' | 'zoom_out' | 'pop';
export type EffectType = 'none' | 'ken_burns' | 'pulse' | 'float' | 'shake';

export interface BRollItem {
  id: string;
  startTime: number;
  duration: number;
  type: 'image' | 'effect' | 'video' | 'text';
  label: string;
  color: string;
  src?: string;
  opacity: number;
  fadeIn: number;
  fadeOut: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  trackIndex: number;
  textContent?: string;
  fontSize?: number;
  fontColor?: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  motion?: MotionConfig;
  mediaStartOffset?: number; // Start offset for video playback (Razor tool)
}

export interface ProjectMetadata {
  id: string;
  title: string;
  lastModified: number;
  previewText: string;
}

export interface ProjectState {
  id: string;
  title: string;
  lastModified: number;
  previewText: string;
  script: string;
  speakers: Speaker[];
  parsedLines: ScriptLine[];
  bRoll: BRollItem[];
  audioBuffer: AudioBuffer | null;
  duration: number;
  subtitleStyle: SubtitleStyle;
  aspectRatio: '9:16' | '16:9';
  backgroundMusic?: string;
  voiceVolume: number;
  musicVolume: number;
  musicFadeIn: number;
  musicFadeOut: number;
  audioDucking: boolean;
  selectedItemIds: string[]; // Multi-select support
  isLooping?: boolean;
}

export enum SubtitleStyle {
  Simple = 'SIMPLE', 
  FullScreen = 'FULL_SCREEN', 
  FixedBottom = 'FIXED_BOTTOM', 
  Split = 'SPLIT', 
  Kinetic = 'KINETIC', 
  Viral = 'VIRAL',
  Sketch = 'SKETCH', 
  Storyboard = 'STORYBOARD', 
  Knowledge = 'KNOWLEDGE', 
  Emotion = 'EMOTION', 
  News = 'NEWS', 
  Interaction = 'INTERACTION'
}