
import React, { useState, useEffect } from 'react';
import { Icon } from './Icon';
import { Language, Theme, GlobalSettings } from '../types';
import { TRANSLATIONS } from '../constants';
import { storageService } from '../services/storageService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  setLang: (l: Language) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  settings: GlobalSettings;
  onUpdateSettings: (s: GlobalSettings) => void;
}

export const SettingsModal: React.FC<Props> = ({ isOpen, onClose, lang, setLang, theme, setTheme, settings, onUpdateSettings }) => {
  if (!isOpen) return null;
  const t = TRANSLATIONS[lang].settings;
  const [activeTab, setActiveTab] = useState<'general' | 'engine' | 'storage'>('general');
  const [stats, setStats] = useState({ usage: 0, count: 0 });

  useEffect(() => {
      if (activeTab === 'storage') {
          storageService.getStorageStats().then(setStats);
      }
  }, [activeTab]);

  const handleClearStorage = async () => {
      if (confirm("This will delete all generated audio files. Project text will remain. Continue?")) {
          await storageService.clearStorage();
          setStats(await storageService.getStorageStats());
      }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className={`${theme === 'light' ? 'bg-white border-gray-200 text-gray-900' : 'bg-gray-900 border-gray-800 text-white'} w-[500px] rounded-2xl border shadow-2xl overflow-hidden transform transition-all scale-100`}>
        <div className={`flex items-center justify-between p-4 border-b ${theme === 'light' ? 'bg-gray-50 border-gray-200' : 'bg-gray-850 border-gray-800'}`}>
           <h3 className="font-bold flex items-center gap-2"><Icon name="Settings" className="w-4 h-4" /> {t.title}</h3>
           <button onClick={onClose} className="text-gray-400 hover:text-brand-500"><Icon name="X" className="w-5 h-5" /></button>
        </div>

        <div className={`flex border-b ${theme === 'light' ? 'border-gray-200' : 'border-gray-800'}`}>
            {['general', 'engine', 'storage'].map((tab) => (
                <button key={tab} onClick={() => setActiveTab(tab as any)} className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors capitalize ${activeTab === tab ? 'border-brand-500 text-brand-500' : 'border-transparent opacity-60 hover:opacity-100'}`}>
                    {tab === 'storage' ? (lang === 'zh' ? '存储' : 'Storage') : (tab === 'engine' ? t.engine : (lang === 'zh' ? '通用' : 'General'))}
                </button>
            ))}
        </div>
        
        <div className="p-6 space-y-6 h-[400px] overflow-y-auto">
            {activeTab === 'general' && (
                <>
                <div className="space-y-2"><label className="text-xs font-semibold text-gray-500 uppercase">{t.language}</label><div className={`flex p-1 rounded-lg ${theme === 'light' ? 'bg-gray-100' : 'bg-gray-800'}`}><button onClick={() => setLang('en')} className={`flex-1 py-1.5 text-sm rounded-md transition-all ${lang === 'en' ? 'bg-brand-600 text-white shadow' : 'text-gray-500'}`}>English</button><button onClick={() => setLang('zh')} className={`flex-1 py-1.5 text-sm rounded-md transition-all ${lang === 'zh' ? 'bg-brand-600 text-white shadow' : 'text-gray-500'}`}>中文</button></div></div>
                <div className="space-y-2"><label className="text-xs font-semibold text-gray-500 uppercase">{t.theme}</label><div className="grid grid-cols-3 gap-2">{(['dark', 'light', 'midnight'] as Theme[]).map(th => (<button key={th} onClick={() => setTheme(th)} className={`h-10 rounded border-2 flex items-center justify-center capitalize ${theme === th ? 'border-brand-500' : 'border-gray-700'} ${th === 'light' ? 'bg-white text-black' : 'bg-gray-900 text-white'}`}>{th}</button>))}</div></div>
                </>
            )}

            {activeTab === 'engine' && (
                <>
                <div className="space-y-2"><label className="text-xs font-semibold text-gray-500 uppercase">{t.engine}</label><div className="flex flex-col gap-2"><label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${settings.engine === 'gemini' ? 'border-brand-500 bg-brand-500/10' : (theme === 'light' ? 'border-gray-200' : 'border-gray-800')}`}><input type="radio" name="engine" checked={settings.engine === 'gemini'} onChange={() => onUpdateSettings({...settings, engine: 'gemini'})} className="accent-brand-500"/><span className="font-bold text-sm">{t.gemini}</span></label><label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${settings.engine === 'custom' ? 'border-brand-500 bg-brand-500/10' : (theme === 'light' ? 'border-gray-200' : 'border-gray-800')}`}><input type="radio" name="engine" checked={settings.engine === 'custom'} onChange={() => onUpdateSettings({...settings, engine: 'custom'})} className="accent-brand-500"/><span className="font-bold text-sm">{t.custom}</span></label></div></div>
                {settings.engine === 'gemini' ? (<div className="space-y-2"><label className="text-xs font-semibold text-gray-500 uppercase">{t.apiKey} (Optional)</label><input type="password" className={`w-full p-2 rounded border ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`} placeholder="Built-in key used if empty" value={settings.geminiApiKey || ''} onChange={(e) => onUpdateSettings({...settings, geminiApiKey: e.target.value})} /></div>) : (<><div className="space-y-2"><label className="text-xs font-semibold text-gray-500 uppercase">{t.baseUrl}</label><input type="text" className={`w-full p-2 rounded border ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`} placeholder="https://api.openai.com/v1" value={settings.customBaseUrl || ''} onChange={(e) => onUpdateSettings({...settings, customBaseUrl: e.target.value})} /></div><div className="space-y-2"><label className="text-xs font-semibold text-gray-500 uppercase">{t.apiKey}</label><input type="password" className={`w-full p-2 rounded border ${theme === 'light' ? 'bg-white border-gray-300' : 'bg-gray-800 border-gray-700'}`} placeholder="sk-..." value={settings.customApiKey || ''} onChange={(e) => onUpdateSettings({...settings, customApiKey: e.target.value})} /></div></>)}
                </>
            )}

            {activeTab === 'storage' && (
                <div className="space-y-4 text-center pt-8">
                    <div className="w-20 h-20 mx-auto rounded-full bg-gray-800 flex items-center justify-center"><Icon name="Database" className="w-10 h-10 text-brand-500"/></div>
                    <div><div className="text-3xl font-bold text-brand-500">{(stats.usage / 1024 / 1024).toFixed(2)} MB</div><div className="text-sm opacity-60">{stats.count} cached files</div></div>
                    <p className="text-xs opacity-40 max-w-xs mx-auto">Local audio cache prevents re-generation and improves performance. Clearing it will remove all generated speech.</p>
                    <button onClick={handleClearStorage} className="px-6 py-2 bg-red-500/10 text-red-500 border border-red-500/50 rounded-lg hover:bg-red-500 hover:text-white transition-colors">Clear All Cache</button>
                </div>
            )}
        </div>

        <div className={`p-4 border-t flex justify-end ${theme === 'light' ? 'bg-gray-50 border-gray-200' : 'bg-gray-850 border-gray-800'}`}>
            <button onClick={onClose} className={`px-4 py-2 rounded text-sm font-medium transition-colors ${theme === 'light' ? 'bg-gray-200 hover:bg-gray-300 text-gray-800' : 'bg-gray-800 hover:bg-gray-700 text-white'}`}>{t.close}</button>
        </div>
      </div>
    </div>
  );
};
