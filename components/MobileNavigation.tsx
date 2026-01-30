
import React from 'react';
import { Layers, Calendar, LayoutGrid, Clock, Menu } from 'lucide-react';
import { ViewType } from '../types';

interface MobileNavigationProps {
  currentView: ViewType | string;
  onChangeView: (view: ViewType) => void;
  onMenuClick: () => void;
}

export const MobileNavigation: React.FC<MobileNavigationProps> = React.memo(({ currentView, onChangeView, onMenuClick }) => {
  const navItems = [
    { id: ViewType.Inbox, icon: Layers, label: 'Tasks' },
    { id: ViewType.Calendar, icon: Calendar, label: 'Calendar' },
    { id: ViewType.Matrix, icon: LayoutGrid, label: 'Matrix' },
    { id: ViewType.Focus, icon: Clock, label: 'Focus' },
  ];

  return (
    <div 
        className="md:hidden fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 z-30 pb-safe"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0px)' }}
    >
      <div className="flex justify-around items-center h-12 px-2">
        {navItems.map((item) => {
          const isActive = currentView === item.id || (item.id === ViewType.Inbox && (currentView === ViewType.All || currentView === ViewType.Today || currentView === ViewType.Next7Days));
          return (
            <button
              key={item.id}
              onClick={() => onChangeView(item.id)}
              className="flex flex-col items-center justify-center w-full h-full gap-0.5 group"
            >
              <div className={`
                  px-3 py-0.5 rounded-full transition-all duration-300
                  ${isActive ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300' : 'text-slate-500 dark:text-slate-400 group-hover:bg-slate-50 dark:group-hover:bg-slate-800'}
              `}>
                  <item.icon size={18} strokeWidth={isActive ? 2.5 : 2} />
              </div>
              <span className={`text-[9px] font-bold transition-colors ${isActive ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                  {item.label}
              </span>
            </button>
          );
        })}
        
        <button
          onClick={onMenuClick}
          className="flex flex-col items-center justify-center w-full h-full gap-0.5 group"
        >
          <div className="px-3 py-0.5 rounded-full text-slate-500 dark:text-slate-400 group-hover:bg-slate-50 dark:group-hover:bg-slate-800 transition-all">
              <Menu size={18} />
          </div>
          <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">Menu</span>
        </button>
      </div>
    </div>
  );
});
