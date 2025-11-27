
import React, { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { LogEntry } from '../types';

interface Props {
  logs: LogEntry[];
}

export const StatusBar: React.FC<Props> = ({ logs }) => {
  const [lastLog, setLastLog] = useState<LogEntry | null>(null);

  useEffect(() => {
    if (logs.length > 0) {
      setLastLog(logs[logs.length - 1]);
      const timer = setTimeout(() => setLastLog(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [logs]);

  if (!lastLog) return null;

  const bgClass = 
    lastLog.type === 'error' ? 'bg-red-500' : 
    lastLog.type === 'success' ? 'bg-green-500' : 
    lastLog.type === 'warning' ? 'bg-yellow-500' : 'bg-brand-600';

  return (
    <div className={`fixed bottom-20 right-6 z-50 flex items-center gap-2 px-4 py-2 rounded-full shadow-lg text-white text-xs font-medium animate-pulse ${bgClass}`}>
      <Icon name={lastLog.type === 'error' ? 'AlertCircle' : lastLog.type === 'success' ? 'CheckCircle' : 'Info'} className="w-4 h-4" />
      <span>{lastLog.message}</span>
    </div>
  );
};
