
import React from 'react';
import { Icon } from './Icon';
import { Language, Theme } from '../types';
import { TRANSLATIONS } from '../constants';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  theme: Theme;
  lang: Language;
}

export const ShortcutsModal: React.FC<Props> = ({ isOpen, onClose, theme, lang }) => {
  if (!isOpen) return null;
  const t = TRANSLATIONS[lang].shortcuts;

  const bgClass = theme === 'light' ? 'bg-white text-gray-900' : 'bg-gray-900 text-white';
  const borderClass = theme === 'light' ? 'border-gray-200' : 'border-gray-800';
  const kbdClass = theme === 'light' ? 'bg-gray-100 border-gray-300 text-gray-700' : 'bg-gray-800 border-gray-700 text-gray-300';

  const shortcuts = [
    { label: t.playPause, keys: ['Space'] },
    { label: t.delete, keys: ['Del', 'Backspace'] },
    { label: t.undo, keys: ['Ctrl', 'Z'] },
    { label: t.redo, keys: ['Ctrl', 'Y'] },
    { label: t.seek, keys: ['←', '→'] },
    { label: t.split, keys: ['S'] },
    { label: t.multiSelect, keys: ['Shift', 'Click'] },
    { label: t.groupDrag, keys: ['Shift', 'Drag'] },
    { label: t.snap, keys: ['Snap'] },
  ];

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className={`w-96 rounded-2xl border shadow-2xl overflow-hidden ${bgClass} ${borderClass}`}>
        <div className={`flex items-center justify-between p-4 border-b ${borderClass}`}>
          <h3 className="font-bold flex items-center gap-2"><Icon name="Keyboard" className="w-4 h-4" /> {t.title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-brand-500"><Icon name="X" className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-2">
          {shortcuts.map((s, i) => (
            <div key={i} className="flex items-center justify-between py-2">
              <span className="text-sm font-medium opacity-80">{s.label}</span>
              <div className="flex gap-1">
                {s.keys.map(k => (
                  <kbd key={k} className={`px-2 py-1 rounded text-xs font-bold border shadow-sm ${kbdClass}`}>{k}</kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
