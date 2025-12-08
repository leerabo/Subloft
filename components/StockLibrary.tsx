
import React, { useState } from 'react';
import { Icon } from './Icon';
import { STOCK_ASSETS, TRANSLATIONS } from '../constants';
import { StockItem, Language, Theme } from '../types';

interface Props {
  onDragStart?: (item: StockItem) => void;
  theme: Theme;
  lang?: Language;
}

export const StockLibrary: React.FC<Props> = ({ onDragStart, theme, lang = 'en' }) => {
  const [filter, setFilter] = useState<'all' | 'image' | 'video'>('all');
  const [search, setSearch] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  
  const bgClass = theme === 'light' ? 'bg-white' : 'bg-gray-900';
  const textClass = theme === 'light' ? 'text-gray-900' : 'text-white';
  const borderClass = theme === 'light' ? 'border-gray-200' : 'border-gray-800';
  const itemBgClass = theme === 'light' ? 'bg-gray-50 hover:bg-gray-100' : 'bg-gray-800 hover:bg-gray-750';
  const inputClass = theme === 'light' ? 'bg-gray-50 border-gray-200 focus:bg-white' : 'bg-black/20 border-gray-700 focus:bg-black/40';

  const [customAssets, setCustomAssets] = useState<StockItem[]>([]);

  const handleAddFromUrl = () => {
      if (!customUrl.trim()) return;
      
      const type = customUrl.match(/\.(mp4|webm|mov)$/i) ? 'video' : 'image';
      const newItem: StockItem = {
          id: `custom_${Date.now()}`,
          type: type as 'image' | 'video',
          url: customUrl,
          thumb: customUrl,
          label: 'Custom Asset',
          category: 'Custom',
          duration: type === 'video' ? 10 : undefined
      };
      
      setCustomAssets(prev => [newItem, ...prev]);
      setCustomUrl('');
  };

  const assets: StockItem[] = [
    ...customAssets,
    ...STOCK_ASSETS.images.map((item, index) => ({
        id: `stock_img_${index}`,
        type: 'image' as const,
        url: item.url,
        thumb: item.url,
        label: item.label,
        category: 'Images'
    })),
    ...STOCK_ASSETS.videos.map((item, index) => ({
        id: `stock_vid_${index}`,
        type: 'video' as const,
        url: item.url,
        thumb: item.url, 
        label: item.label,
        category: 'Videos',
        duration: 10
    }))
  ];
  
  const filteredAssets = assets.filter(item => {
      const matchesType = filter === 'all' || item.type === filter;
      const matchesSearch = item.label.toLowerCase().includes(search.toLowerCase());
      return matchesType && matchesSearch;
  });

  const handleDragStart = (e: React.DragEvent, item: StockItem) => {
      // Create a JSON payload for internal drag-and-drop
      e.dataTransfer.setData('application/json', JSON.stringify(item));
      e.dataTransfer.effectAllowed = 'copy';
      if (onDragStart) onDragStart(item);
  };

  return (
    <div className={`flex flex-col h-full ${bgClass} ${textClass}`}>
        <div className={`p-4 border-b ${borderClass} space-y-3`}>
            {/* Add Custom URL Input */}
            <div className={`flex gap-2`}>
                <div className={`flex-1 flex items-center gap-2 px-3 py-1.5 rounded-lg border ${inputClass}`}>
                    <Icon name="Link" className="w-3.5 h-3.5 opacity-50"/>
                    <input 
                        className="bg-transparent border-none outline-none text-xs w-full placeholder-gray-500"
                        placeholder={lang === 'zh' ? "粘贴图片/视频链接..." : "Paste image/video URL..."}
                        value={customUrl}
                        onChange={(e) => setCustomUrl(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleAddFromUrl()}
                    />
                </div>
                <button 
                    onClick={handleAddFromUrl}
                    disabled={!customUrl}
                    className="px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-bold hover:bg-brand-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    <Icon name="Plus" className="w-3.5 h-3.5"/>
                </button>
            </div>

            <div className={`flex items-center gap-2 px-3 py-2 rounded-lg border ${inputClass}`}>
                <Icon name="Search" className="w-4 h-4 opacity-50"/>
                <input 
                    className="bg-transparent border-none outline-none text-xs w-full placeholder-gray-500"
                    placeholder={lang === 'zh' ? "搜索素材..." : "Search stock assets..."}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>
            <div className="flex gap-2">
                {(['all', 'image', 'video'] as const).map(f => (
                    <button 
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`flex-1 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded border transition-colors ${filter === f ? 'bg-brand-600 border-brand-600 text-white' : `border-transparent opacity-60 hover:opacity-100 hover:bg-gray-500/10`}`}
                    >
                        {f}
                    </button>
                ))}
            </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            <div className="grid grid-cols-2 gap-3">
                {filteredAssets.map((item) => (
                    <div 
                        key={item.id}
                        className={`group relative aspect-square rounded-lg overflow-hidden cursor-grab border transition-all ${itemBgClass} ${theme === 'light' ? 'border-gray-200' : 'border-gray-700'}`}
                        draggable
                        onDragStart={(e) => handleDragStart(e, item)}
                    >
                        {item.type === 'image' ? (
                            <img src={item.url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" alt={item.label} onError={(e) => e.currentTarget.src = 'https://via.placeholder.com/150?text=Error'}/>
                        ) : (
                            <video src={item.url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" muted />
                        )}
                        
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2">
                            <span className="text-[10px] font-bold text-white truncate">{item.label}</span>
                            <div className="flex items-center gap-1 text-[9px] text-gray-300">
                                <Icon name={item.type === 'video' ? 'Video' : 'Image'} className="w-3 h-3"/>
                                <span className="capitalize">{item.type}</span>
                            </div>
                        </div>

                        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <div className="p-1 rounded bg-black/50 text-white">
                                <Icon name="GripHorizontal" className="w-3 h-3"/>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            {filteredAssets.length === 0 && (
                <div className="text-center py-8 opacity-40">
                    <Icon name="SearchX" className="w-8 h-8 mx-auto mb-2"/>
                    <p className="text-xs">No assets found</p>
                </div>
            )}
        </div>
    </div>
  );
};
