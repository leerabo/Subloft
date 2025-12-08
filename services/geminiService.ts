

import { GoogleGenAI, Modality, Type } from "@google/genai";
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

// Map Gemini voices to OpenAI equivalents for Custom API compatibility
const OPENAI_VOICE_MAP: Record<string, string> = {
    'puck': 'onyx',
    'charon': 'echo',
    'kore': 'nova',
    'fenrir': 'alloy',
    'zephyr': 'shimmer',
    'aoede': 'fable'
};

// Default ID from Voicv docs to ensure connectivity if mapping fails
const VOICV_FALLBACK_ID = "8c97bbb2ff424bb1a580651576774d2d";

async function generateCustomTTS(text: string, voiceName: string, settings: GlobalSettings): Promise<Blob | null> {
    const rawApiKey = settings.customApiKey || '';
    let baseUrl = settings.customBaseUrl?.trim();
    
    if (!baseUrl || !rawApiKey) throw new Error("Custom API Config missing");
    
    // Normalize Base URL
    baseUrl = baseUrl.replace(/\/+$/, '');
    
    // ==================================================================================
    // STRATEGY A: VOICV INTEGRATION
    // Detects if the user is connecting to Voicv and uses their specific API signature
    // ==================================================================================
    if (baseUrl.includes('voicv.com')) {
        const endpoint = 'https://api.voicv.com/v1/tts';
        
        // Aggressive Key Cleaning: Remove "Bearer", "x-api-key", quotes, and extra whitespace
        const cleanApiKey = rawApiKey
            .replace(/^(Bearer|x-api-key|key|api-key)\s*[:=]?\s*/i, '')
            .replace(/["']/g, '')
            .trim();

        // LOGIC FIX: Check if the voiceName is a preset (like "Puck") or a custom UUID.
        // If it is a preset name, we MUST fallback to a valid UUID because "Puck" is not a valid ID for Voicv.
        // If it is NOT a preset, we assume the user entered a valid UUID.
        const lowerName = voiceName.toLowerCase().trim();
        const isPreset = ['puck', 'charon', 'kore', 'fenrir', 'zephyr', 'aoede', 'narrator', 'alice', 'bob'].includes(lowerName);
        
        // Use user input if it's custom, otherwise fallback
        let voiceId = isPreset ? VOICV_FALLBACK_ID : voiceName.trim();
        
        // Safety: If for some reason input is empty, fallback
        if (!voiceId) voiceId = VOICV_FALLBACK_ID;

        console.log(`[Voicv] Active. Key: ${cleanApiKey.substring(0,3)}*** | VoiceID: ${voiceId} (Input: ${voiceName})`);

        try {
            const headers = new Headers();
            headers.append('Content-Type', 'application/json');
            headers.append('x-api-key', cleanApiKey);

            const response = await fetch(endpoint, {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({ 
                    voiceId: voiceId, 
                    text: text, 
                    format: 'mp3' 
                })
            });

            if (!response.ok) {
                const errorText = await response.text();
                console.error("[Voicv HTTP Error]", response.status, errorText);
                
                // Try to parse JSON error message from body if possible
                let friendlyMsg = errorText;
                try {
                    const errJson = JSON.parse(errorText);
                    if (errJson.message) friendlyMsg = errJson.message;
                } catch(e) {}
                
                throw new Error(`Voicv Error (${response.status}): ${friendlyMsg}`);
            }

            const json = await response.json();
            
            // Check Voicv specific success code
            if (json.code !== 200) {
                throw new Error(`Voicv API Error (${json.code}): ${json.message}`);
            }

            if (!json.data || !json.data.audioUrl) {
                console.error("[Voicv Response Invalid]", json);
                throw new Error("Voicv response missing 'data.audioUrl'");
            }

            // Download the actual audio file from the returned URL
            const audioResponse = await fetch(json.data.audioUrl);
            if (!audioResponse.ok) throw new Error("Failed to download audio file from Voicv CDN");
            
            return await audioResponse.blob();

        } catch (e: any) {
            console.error("Voicv Generation Failed:", e);
            throw e; // Re-throw to trigger the main retry loop
        }
    }

    // ==================================================================================
    // STRATEGY B: STANDARD OPENAI COMPATIBLE
    // Fallback for other providers (OpenAI, standard clones)
    // ==================================================================================

    // Remove specific endpoint tails if user pasted full URL (robustness)
    if (baseUrl.endsWith('/audio/speech')) {
        baseUrl = baseUrl.substring(0, baseUrl.length - '/audio/speech'.length);
    }
    
    // Auto-detect version path
    let url = '';
    if (baseUrl.endsWith('/v1')) {
        url = `${baseUrl}/audio/speech`;
    } else {
        url = `${baseUrl}/v1/audio/speech`;
    }

    // Map the voice name
    const lowerName = voiceName.toLowerCase();
    const mappedVoice = OPENAI_VOICE_MAP[lowerName] || 'alloy';
    const cleanApiKey = rawApiKey.trim();

    console.log(`[CustomTTS] Calling: ${url}, Voice: ${mappedVoice}`);

    const response = await fetch(url, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json', 
            'Authorization': `Bearer ${cleanApiKey}` 
        },
        body: JSON.stringify({ 
            model: 'tts-1', 
            input: text, 
            voice: mappedVoice 
        })
    });

    if (!response.ok) {
        const errorText = await response.text();
        let errorMsg = response.statusText;
        try {
            const errJson = JSON.parse(errorText);
            errorMsg = errJson.error?.message || errJson.message || JSON.stringify(errJson);
        } catch (e) {
            errorMsg = errorText.substring(0, 300);
        }
        throw new Error(`Custom API Error (${response.status}): ${errorMsg}`);
    }
    return await response.blob();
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
            
            // 1. Style/Tone (Priority: Line > Speaker)
            // If the line has a specific style override, use it. Otherwise use the speaker default.
            const effectiveStyle = line.style && line.style.trim() !== '' ? line.style : speaker.style;
            
            if (effectiveStyle && effectiveStyle.trim().length > 0) {
                modifiers.push(`in a ${effectiveStyle} tone`);
            }
            
            // 2. Speed (Priority: Line > Speaker)
            const effectiveSpeed = line.speed || speaker.speed || 1.0;
            if (effectiveSpeed !== 1.0) {
                if (effectiveSpeed <= 0.6) modifiers.push("speaking very slowly");
                else if (effectiveSpeed <= 0.8) modifiers.push("speaking slowly");
                else if (effectiveSpeed >= 1.5) modifiers.push("speaking very quickly");
                else if (effectiveSpeed >= 1.2) modifiers.push("speaking quickly");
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

// Generate Script with AI
export async function generateScriptWithAI(prompt: string, settings: GlobalSettings): Promise<any> {
    const apiKey = settings.geminiApiKey || process.env.API_KEY;
    if (!apiKey) throw new Error("API Key missing");
    const ai = new GoogleGenAI({ apiKey });
  
    // STRICT Voice-Over Oriented Prompt
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `You are a professional scriptwriter for TTS (Text-to-Speech) videos. 
      Write a script based on this topic: "${prompt}".

      RULES:
      1. The output MUST be strictly dialogue ONLY. 
      2. Use the format "SpeakerName: Spoken text" for every single line.
      3. CRITICAL: Put each dialogue on a new line. Separate each speaker turn with a newline character.
      4. Do NOT include scene headers, visual descriptions, acting notes in parentheses, or Markdown bolding (**).
      5. Do NOT include 'Scene 1', 'Int. Day', or 'Fade in'.
      6. The output must be ready to be pasted into a TTS engine.
      7. Use standard names like "Narrator", "Alice", "Bob" unless specified.

      Example Valid Output:
      Narrator: In the heart of the city, a new innovation was born.
      Alice: I can't believe how fast it works.
      Bob: It truly changes everything.
      `,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
            type: Type.OBJECT,
            properties: {
                script: { type: Type.STRING, description: "The full multi-line dialogue script string. MUST include newline characters (\\n) between each line." },
                characters: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of unique character names found in the script." }
            }
        }
      }
    });
  
    try {
        return JSON.parse(response.text);
    } catch (e) {
        // Fallback if JSON fails, return simple object
        return { script: response.text, characters: [] };
    }
}

// Analyze Script for Visuals
export async function analyzeScriptForVisuals(script: string, settings: GlobalSettings): Promise<{ keywords: string[], searchQuery: string }[]> {
    const apiKey = settings.geminiApiKey || process.env.API_KEY;
    if (!apiKey) throw new Error("API Key missing");
    const ai = new GoogleGenAI({ apiKey });

    // IMPORTANT: Prompt tuned to ask for broad keywords compatible with our mock stock library (Business, City, Tech, Nature)
    const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Analyze the video script below. 
        For EACH line, provide:
        1. "keywords": A list of 1-3 important words to highlight in subtitles.
        2. "searchQuery": A broad visual category for stock footage. Use simple terms like: "Business", "City", "Technology", "Nature", "Ocean", "Abstract", "Travel", "People".

        Script:
        ${script}`,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                        searchQuery: { type: Type.STRING }
                    }
                }
            }
        }
    });
    
    try {
        const json = JSON.parse(response.text);
        return Array.isArray(json) ? json : [];
    } catch (e) {
        console.error("Failed to parse visual analysis JSON", e);
        return [];
    }
}