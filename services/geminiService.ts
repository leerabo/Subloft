

import { GoogleGenAI, Modality } from "@google/genai";
import { Speaker, ScriptLine, GlobalSettings } from "../types";
import { storageService } from "./storageService";

// Helper to decode Base64 to ArrayBuffer
export function base64ToArrayBuffer(base64: string) {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

// Calculate RMS Waveform Data (0-100)
export function calculateWaveform(buffer: AudioBuffer, samples: number = 40): number[] {
  const channelData = buffer.getChannelData(0);
  const step = Math.floor(channelData.length / samples);
  const waveform: number[] = [];

  for (let i = 0; i < samples; i++) {
      const start = i * step;
      let sum = 0;
      for (let j = 0; j < step; j++) {
          if (start + j < channelData.length) {
              sum += channelData[start + j] * channelData[start + j];
          }
      }
      const rms = Math.sqrt(sum / step);
      waveform.push(Math.min(100, Math.round(rms * 400))); 
  }
  return waveform;
}

// Robust Audio Decoder
export async function safeDecodeAudioData(
  audioContext: AudioContext,
  arrayBuffer: ArrayBuffer
): Promise<AudioBuffer> {
  if (!arrayBuffer || !(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength === 0) {
      return audioContext.createBuffer(1, 12000, 24000); // 0.5s silence
  }

  // 1. Try Standard Decode FIRST (WAV/MP3 with headers)
  try {
      const bufferCopy = arrayBuffer.slice(0);
      return await audioContext.decodeAudioData(bufferCopy);
  } catch (stdError) {
      // 2. Fallback to Raw PCM
      try {
          const dataView = new DataView(arrayBuffer);
          const numSamples = arrayBuffer.byteLength / 2;
          const buffer = audioContext.createBuffer(1, numSamples, 24000);
          const channelData = buffer.getChannelData(0);
          for (let i = 0; i < numSamples; i++) {
              const int16 = dataView.getInt16(i * 2, true); 
              channelData[i] = int16 / 32768.0;
          }
          return buffer;
      } catch (rawError) {
          return audioContext.createBuffer(1, 12000, 24000); 
      }
  }
}

export async function safeDecodeBlob(audioContext: AudioContext, blob: Blob): Promise<AudioBuffer> {
    const arrayBuffer = await blob.arrayBuffer();
    return safeDecodeAudioData(audioContext, arrayBuffer);
}

async function generateCustomTTS(text: string, voice: string, settings: GlobalSettings): Promise<Blob | null> {
    if (!settings.customBaseUrl || !settings.customApiKey) throw new Error("Custom API Config missing");
    const url = `${settings.customBaseUrl}/audio/speech`;
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${settings.customApiKey}` },
            body: JSON.stringify({ model: 'tts-1', input: text, voice: voice.toLowerCase() })
        });
        if (!response.ok) throw new Error(`Custom API Error: ${response.statusText}`);
        return await response.blob();
    } catch (e) { return null; }
}

// Generate Audio returning Blob with Retry Logic
export async function generateLineAudio(
    line: ScriptLine, 
    speaker: Speaker,
    settings: GlobalSettings
): Promise<Blob | null> {
    const maxRetries = 3;
    let lastError;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
            if (settings.engine === 'custom') {
                return await generateCustomTTS(line.text, speaker.voice.voiceName, settings);
            }

            const apiKey = settings.geminiApiKey || process.env.API_KEY;
            if (!apiKey) throw new Error("API Key missing");
            
            const ai = new GoogleGenAI({ apiKey });
            let voiceName = speaker.voiceType === 'custom' ? 'Zephyr' : speaker.voice.voiceName;
            
            // --- Prompt Modifier for Style and Speed ---
            let promptText = line.text.trim();
            // Sanitize text
            promptText = promptText.replace(/[\x00-\x1F\x7F-\x9F]/g, ""); 
            
            const modifiers = [];
            
            // 1. Style/Tone
            if (speaker.style && speaker.style.trim().length > 0) {
                modifiers.push(`in a ${speaker.style} tone`);
            }
            
            // 2. Speed (Approximation via prompt)
            if (speaker.speed && speaker.speed !== 1.0) {
                if (speaker.speed <= 0.6) modifiers.push("speaking very slowly");
                else if (speaker.speed <= 0.8) modifiers.push("speaking slowly");
                else if (speaker.speed >= 1.5) modifiers.push("speaking very quickly");
                else if (speaker.speed >= 1.2) modifiers.push("speaking quickly");
            }
            
            if (modifiers.length > 0) {
                promptText = `Say ${modifiers.join(' and ')}: ${promptText}`;
            }
            // ------------------------------------------

            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash-preview-tts",
                contents: [{ parts: [{ text: promptText }] }],
                config: { responseModalities: [Modality.AUDIO], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } },
            });
            const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (!base64Audio) throw new Error("No audio data returned");
            
            const binaryString = window.atob(base64Audio);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) { bytes[i] = binaryString.charCodeAt(i); }
            return new Blob([bytes], { type: 'audio/wav' });

        } catch (e) { 
            console.warn(`Generation attempt ${attempt + 1} failed:`, e);
            lastError = e;
            // Exponential backoff
            await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, attempt)));
        }
    }
    console.error("All generation attempts failed", lastError);
    return null;
}

// Generate Voice Preview
export async function generateVoicePreview(text: string, voiceName: string, settings: GlobalSettings): Promise<AudioBuffer | null> {
    const mockLine = { text } as ScriptLine;
    const mockSpeaker = { voice: { voiceName }, voiceType: 'preset' } as Speaker;
    const blob = await generateLineAudio(mockLine, mockSpeaker, settings);
    if (!blob) return null;
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const buffer = await safeDecodeBlob(ctx, blob);
    ctx.close();
    return buffer;
}

// Stitch using Audio IDs from IndexedDB
export async function stitchAudioBuffers(
    ctx: AudioContext,
    lines: ScriptLine[]
): Promise<{ masterBuffer: AudioBuffer, updatedLines: ScriptLine[] }> {
    
    const decodedBuffers: { buffer: AudioBuffer, index: number }[] = [];
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.audioId) {
            try {
                const blob = await storageService.getAudioBlob(line.audioId);
                if (blob) {
                    const buffer = await safeDecodeBlob(ctx, blob);
                    decodedBuffers.push({ buffer, index: i });
                } else {
                    throw new Error("Blob not found");
                }
            } catch (e) {
                const silence = ctx.createBuffer(1, 12000, 24000);
                decodedBuffers.push({ buffer: silence, index: i });
            }
        } else {
            const silence = ctx.createBuffer(1, 12000, 24000); 
            decodedBuffers.push({ buffer: silence, index: i });
        }
    }

    const totalSamples = decodedBuffers.reduce((acc, item) => acc + item.buffer.length, 0);
    const masterBuffer = ctx.createBuffer(1, Math.max(1, totalSamples), 24000);
    const channelData = masterBuffer.getChannelData(0);

    let currentSampleOffset = 0;
    const updatedLines = [...lines];

    for (const item of decodedBuffers) {
        const { buffer, index } = item;
        const line = updatedLines[index];

        if (buffer.numberOfChannels > 0) {
            const data = buffer.getChannelData(0);
            for(let i=0; i<data.length; i++) {
                channelData[currentSampleOffset + i] = data[i];
            }
        }

        const duration = buffer.duration;
        const startTime = currentSampleOffset / 24000;
        const waveform = calculateWaveform(buffer);

        updatedLines[index] = {
            ...line,
            startTime,
            duration,
            waveform
        };

        currentSampleOffset += buffer.length;
    }

    return { masterBuffer, updatedLines };
}