
import React, { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { LogEntry } from '../types';

interface Props {
  logs: LogEntry[];
  onClear: () => void;
}

export const StatusBar: React.FC<Props> = ({ logs, onClear }) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [lastLog, setLastLog] = useState<LogEntry | null>(null);

  useEffect(() => {
    if (logs.length > 0) {
      setLastLog(logs[logs.length - 1]);
      // Only auto-hide if not expanded
      if (!isExpanded) {
          const timer = setTimeout(() => setLastLog(null), 4000);
          return () => clearTimeout(timer);
      }
    }
  }, [logs, isExpanded]);

  if (logs.length === 0) return null;

  const displayedLog = lastLog || logs[logs.length - 1];
  if (!displayedLog && !isExpanded) return null;

  const getBgClass = (type: string) => 
    type === 'error' ? 'bg-red-500' : 
    type === 'success' ? 'bg-green-500' : 
    type === 'warning' ? 'bg-yellow-500' : 'bg-brand-600';

  return (
    <div className={`fixed bottom-4 right-6 z-50 flex flex-col items-end transition-all duration-300 ${isExpanded ? 'max-h-64' : 'max-h-12'}`}>
        {isExpanded && (
            <div className="mb-2 w-80 bg-gray-900/95 border border-gray-700 backdrop-blur-md rounded-xl shadow-2xl overflow-hidden flex flex-col">
                <div className="p-2 border-b border-gray-700 flex justify-between items-center bg-black/20">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-2">System Logs</span>
                    <button onClick={onClear} className="p-1 hover:text-white text-gray-500"><Icon name="Trash2" className="w-3 h-3"/></button>
                </div>
                <div className="overflow-y-auto p-2 space-y-1 max-h-48 custom-scrollbar">
                    {[...logs].reverse().map(log => (
                        <div key={log.id} className="flex items-start gap-2 text-xs p-1.5 rounded hover:bg-white/5">
                            <div className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${getBgClass(log.type)}`}></div>
                            <span className="text-gray-300 flex-1 leading-tight">{log.message}</span>
                            <span className="text-[9px] text-gray-600">{new Date(log.timestamp).toLocaleTimeString()}</span>
                        </div>
                    ))}
                </div>
            </div>
        )}
        
        <div 
            onClick={() => setIsExpanded(!isExpanded)}
            className={`flex items-center gap-3 px-4 py-2 rounded-full shadow-lg text-white text-xs font-medium cursor-pointer transition-all hover:brightness-110 ${getBgClass(displayedLog?.type || 'info')}`}
        >
            <Icon name={displayedLog?.type === 'error' ? 'AlertCircle' : displayedLog?.type === 'success' ? 'CheckCircle' : 'Info'} className="w-4 h-4" />
            <span className="max-w-[200px] truncate">{displayedLog?.message || 'System Ready'}</span>
            <Icon name={isExpanded ? "ChevronDown" : "ChevronUp"} className="w-3 h-3 opacity-50" />
        </div>
    </div>
  );
};
