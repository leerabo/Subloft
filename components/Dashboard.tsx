

import React from 'react';
import { ProjectMetadata, Language } from '../types';
import { TRANSLATIONS } from '../constants';
import { Icon } from './Icon';

interface Props {
  projects: ProjectMetadata[];
  onCreate: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onImport: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onExport: (id: string) => void;
  onShowShortcuts: () => void;
  lang: Language;
}

export const Dashboard: React.FC<Props> = ({ projects, onCreate, onOpen, onDelete, onImport, onExport, onShowShortcuts, lang }) => {
  const t = TRANSLATIONS[lang].dashboard;

  return (
    <div className="flex-1 bg-gray-950 p-8 overflow-y-auto">
       <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
             <div className="flex items-center gap-4">
                 <h1 className="text-3xl font-bold text-white tracking-tight">{t.title}</h1>
                 <button 
                    onClick={onShowShortcuts} 
                    className="p-2 bg-gray-800 rounded-full hover:bg-gray-700 transition"
                    title={t.shortcuts}
                 >
                     <Icon name="Keyboard" className="w-5 h-5 text-gray-400" />
                 </button>
             </div>
             <div className="flex items-center gap-3">
                 <label className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-700 hover:bg-gray-800 text-gray-300 text-sm cursor-pointer transition">
                     <Icon name="Upload" className="w-4 h-4"/>
                     <span>{t.restore}</span>
                     <input type="file" accept=".json" className="hidden" onChange={onImport} />
                 </label>
             </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {/* Create New Card */}
              <button 
                 onClick={onCreate}
                 className="group h-48 rounded-2xl border-2 border-dashed border-gray-800 hover:border-brand-500 hover:bg-brand-500/5 flex flex-col items-center justify-center gap-4 transition-all"
              >
                  <div className="w-12 h-12 rounded-full bg-gray-800 group-hover:bg-brand-500 group-hover:text-white flex items-center justify-center transition-colors">
                      <Icon name="Plus" className="w-6 h-6" />
                  </div>
                  <span className="font-semibold text-gray-400 group-hover:text-brand-400">{t.createNew}</span>
              </button>

              {/* Project Cards */}
              {projects.map(project => (
                  <div key={project.id} className="group bg-gray-900 rounded-2xl border border-gray-800 hover:border-gray-600 hover:shadow-xl hover:shadow-black/50 transition-all overflow-hidden flex flex-col relative">
                      <div className="h-28 bg-gradient-to-br from-gray-800 to-gray-900 flex items-center justify-center relative cursor-pointer" onClick={() => onOpen(project.id)}>
                          <Icon name="Waves" className="w-12 h-12 text-gray-700 group-hover:text-brand-500/50 transition-colors" />
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                      </div>
                      
                      <div className="p-4 flex-1 flex flex-col justify-between cursor-pointer" onClick={() => onOpen(project.id)}>
                          <div>
                            <h3 className="font-bold text-white truncate">{project.title || t.untitled}</h3>
                            <p className="text-xs text-gray-500 mt-1 truncate">{project.previewText || 'No description'}</p>
                          </div>
                          <div className="mt-4 flex items-center justify-between text-xs text-gray-600">
                             <span>{new Date(project.lastModified).toLocaleDateString()}</span>
                             <div className="flex gap-2">
                                <button
                                    onClick={(e) => { e.stopPropagation(); onExport(project.id); }}
                                    className="p-1.5 hover:text-brand-400 transition"
                                    title={t.backup}
                                >
                                    <Icon name="Download" className="w-3.5 h-3.5" />
                                </button>
                                <button 
                                    onClick={(e) => { e.stopPropagation(); onDelete(project.id); }}
                                    className="p-1.5 hover:text-red-400 transition"
                                    title={t.delete}
                                >
                                    <Icon name="Trash2" className="w-3.5 h-3.5" />
                                </button>
                             </div>
                          </div>
                      </div>
                  </div>
              ))}
          </div>
       </div>
    </div>
  );
};
