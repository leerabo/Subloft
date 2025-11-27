
import React, { useState } from 'react';
import { Icon } from './Icon';
import { Theme, Language } from '../types';
import { TRANSLATIONS } from '../constants';

interface Props {
  onLogin: (username: string) => void;
  theme: Theme;
  lang: Language;
}

export const LoginScreen: React.FC<Props> = ({ onLogin, theme, lang }) => {
  const [username, setUsername] = useState('');
  const t = TRANSLATIONS[lang].login;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim()) {
      onLogin(username.trim());
    }
  };

  const bgClass = theme === 'light' ? 'bg-gray-50' : 'bg-black';
  const cardClass = theme === 'light' ? 'bg-white border-gray-200' : 'bg-gray-900 border-gray-800';
  const textClass = theme === 'light' ? 'text-gray-900' : 'text-white';

  return (
    <div className={`flex items-center justify-center min-h-screen ${bgClass}`}>
      <div className={`w-full max-w-md p-8 rounded-2xl border shadow-2xl ${cardClass} animate-in fade-in zoom-in duration-500`}>
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-brand-600 rounded-2xl flex items-center justify-center shadow-lg shadow-brand-500/30 mb-4">
             <Icon name="Waves" className="w-8 h-8 text-white" />
          </div>
          <h1 className={`text-2xl font-bold ${textClass}`}>{t.title}</h1>
          <p className="text-gray-500 text-sm mt-2">{t.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-500 uppercase tracking-wider">{t.label}</label>
            <div className={`flex items-center gap-3 p-3 rounded-xl border transition-all focus-within:ring-2 focus-within:ring-brand-500 ${theme === 'light' ? 'bg-gray-50 border-gray-200' : 'bg-gray-950 border-gray-800'}`}>
              <Icon name="User" className="w-5 h-5 text-gray-400" />
              <input 
                type="text"
                autoFocus
                placeholder={t.placeholder}
                className={`bg-transparent flex-1 focus:outline-none font-medium ${textClass}`}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
          </div>

          <button 
            type="submit"
            disabled={!username.trim()}
            className="w-full bg-brand-600 hover:bg-brand-500 text-white font-bold py-3.5 rounded-xl transition-all transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-brand-500/20"
          >
            {t.button}
          </button>
        </form>

        <div className="mt-8 text-center">
            <p className="text-xs text-gray-500">
                {t.footer}
            </p>
        </div>
      </div>
    </div>
  );
};
