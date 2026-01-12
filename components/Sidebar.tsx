import React, { useState } from 'react';
import { 
  Inbox, 
  Calendar, 
  CheckSquare, 
  Clock, 
  LayoutGrid, 
  Target, 
  Sun,
  CalendarDays,
  KanbanSquare,
  Tags,
  Layers,
  Archive,
  Settings,
  Trash2,
  X,
  Plus,
  Search,
  Zap,
  Notebook
} from 'lucide-react';
import { ViewType } from '../types';

interface SidebarProps {
  currentView: ViewType;
  onChangeView: (view: ViewType) => void;
  lists: { id: string; name: string; color: string }[];
  enabledFeatures?: string[];
  onOpenSettings?: () => void;
  isOpen: boolean;
  onClose: () => void;
  onAddList?: (name: string, color: string) => void;
  onDeleteList?: (id: string) => void;
  onSearch: (query: string) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ 
    currentView, 
    onChangeView, 
    lists, 
    enabledFeatures = ['tasks', 'calendar', 'matrix', 'habits', 'focus', 'notes'],
    onOpenSettings,
    isOpen,
    onClose,
    onAddList,
    onDeleteList,
    onSearch
}) => {
  const [isManagingLists, setIsManagingLists] = useState(false);
  const [newListTitle, setNewListTitle] = useState('');

  // Premium Active State: Soft background + Colored Text + Indicator
  const navItemClass = (view: ViewType) => `
    relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl cursor-pointer transition-all duration-200 text-sm font-medium select-none group
    ${currentView === view 
        ? 'bg-blue-50/80 text-blue-700 shadow-sm' 
        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }
  `;

  const iconClass = (view: ViewType) => `
    transition-colors duration-200
    ${currentView === view ? 'text-blue-600' : 'text-slate-400 group-hover:text-slate-600'}
  `;

  const showFeature = (id: string) => enabledFeatures.includes(id);

  const handleCreateList = () => {
      if (newListTitle.trim() && onAddList) {
          const colors = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#818cf8', '#c084fc', '#f472b6'];
          const randomColor = colors[Math.floor(Math.random() * colors.length)];
          onAddList(newListTitle, randomColor);
          setNewListTitle('');
      }
  };

  return (
    <>
        {/* Mobile Overlay with Blur */}
        <div 
            className={`fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40 transition-opacity duration-300 md:hidden ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            onClick={onClose}
        />

        <div className={`
            fixed md:static inset-y-0 left-0 z-50
            h-full bg-white flex flex-col 
            transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)]
            w-[280px] border-r border-slate-100/80
            ${isOpen ? 'translate-x-0' : '-translate-x-full md:-ml-[280px]'}
            shadow-2xl md:shadow-none
        `}>
        
        <div className="flex flex-col h-full p-5 min-w-[280px]">
            {/* Header: Logo */}
            <div className="mb-6 pt-safe flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-200">
                        <Zap size={22} fill="currentColor" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-lg font-bold text-slate-900 tracking-tight leading-none">TickTick</span>
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-widest mt-1">Premium</span>
                    </div>
                </div>
                <button onClick={onClose} className="md:hidden p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors">
                    <X size={20} />
                </button>
            </div>

            {/* Search Input */}
            <div className="mb-6">
                <div className="bg-slate-50 border border-slate-200/50 flex items-center px-3.5 py-2.5 rounded-xl gap-2 focus-within:bg-white focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 transition-all group cursor-text shadow-sm">
                    <Search size={18} className="text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                    <input 
                        id="sidebar-search"
                        placeholder="Quick Search..." 
                        className="bg-transparent border-none outline-none text-sm w-full text-slate-700 placeholder:text-slate-400 font-medium"
                        onChange={(e) => { 
                            onSearch(e.target.value); 
                            if(e.target.value) {
                                onChangeView(ViewType.Search);
                            }
                        }} 
                    />
                </div>
            </div>

            {/* Nav Items */}
            <div className="space-y-1 flex-1 overflow-y-auto no-scrollbar pb-4">
                {showFeature('tasks') && (
                    <>
                        <div onClick={() => onChangeView(ViewType.All)} className={navItemClass(ViewType.All)}>
                            <Layers size={18} className={iconClass(ViewType.All)} /> All Tasks
                        </div>
                        <div onClick={() => onChangeView(ViewType.Inbox)} className={navItemClass(ViewType.Inbox)}>
                            <Inbox size={18} className={iconClass(ViewType.Inbox)} /> Inbox
                        </div>
                        <div onClick={() => onChangeView(ViewType.Today)} className={navItemClass(ViewType.Today)}>
                            <Sun size={18} className={iconClass(ViewType.Today)} /> Today
                        </div>
                        <div onClick={() => onChangeView(ViewType.Next7Days)} className={navItemClass(ViewType.Next7Days)}>
                            <CalendarDays size={18} className={iconClass(ViewType.Next7Days)} /> Next 7 Days
                        </div>
                        {showFeature('notes') && (
                            <div onClick={() => onChangeView(ViewType.Notes)} className={navItemClass(ViewType.Notes)}>
                                <Notebook size={18} className={iconClass(ViewType.Notes)} /> Notes
                            </div>
                        )}
                    </>
                )}

                <div className="mt-8 mb-3 px-3.5 flex items-center justify-between">
                     <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Planning</span>
                </div>
                
                {showFeature('calendar') && (
                    <div onClick={() => onChangeView(ViewType.Calendar)} className={navItemClass(ViewType.Calendar)}>
                        <Calendar size={18} className={iconClass(ViewType.Calendar)} /> Calendar
                    </div>
                )}
                {showFeature('matrix') && (
                    <div onClick={() => onChangeView(ViewType.Matrix)} className={navItemClass(ViewType.Matrix)}>
                        <LayoutGrid size={18} className={iconClass(ViewType.Matrix)} /> Eisenhower Matrix
                    </div>
                )}
                <div onClick={() => onChangeView(ViewType.Kanban)} className={navItemClass(ViewType.Kanban)}>
                    <KanbanSquare size={18} className={iconClass(ViewType.Kanban)} /> Kanban Board
                </div>

                <div className="mt-8 mb-3 px-3.5 flex items-center justify-between">
                     <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Health</span>
                </div>

                {showFeature('habits') && (
                    <div onClick={() => onChangeView(ViewType.Habits)} className={navItemClass(ViewType.Habits)}>
                        <Target size={18} className={iconClass(ViewType.Habits)} /> Habits
                    </div>
                )}
                {showFeature('focus') && (
                    <div onClick={() => onChangeView(ViewType.Focus)} className={navItemClass(ViewType.Focus)}>
                        <Clock size={18} className={iconClass(ViewType.Focus)} /> Focus
                    </div>
                )}

                <div className="mt-8 mb-2 px-3.5 flex items-center justify-between group">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Lists</span>
                    <button onClick={() => setIsManagingLists(true)} className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-blue-600 transition-colors opacity-0 group-hover:opacity-100">
                        <Plus size={14} />
                    </button>
                </div>
                
                <div onClick={() => onChangeView(ViewType.Tags)} className={navItemClass(ViewType.Tags)}>
                    <Tags size={18} className={iconClass(ViewType.Tags)} /> Tags
                </div>

                {lists.map(list => (
                    <div 
                        key={list.id} 
                        onClick={() => onChangeView(list.id as any)} 
                        className={`
                            relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl cursor-pointer transition-all duration-200 text-sm font-medium select-none mb-0.5
                            ${currentView === (list.id as any) 
                                ? 'bg-slate-100 text-slate-900' 
                                : 'text-slate-600 hover:bg-slate-50'
                            }
                        `}
                    >
                        <div className={`w-2.5 h-2.5 rounded-full ring-2 ring-white shadow-sm`} style={{ backgroundColor: list.color }} />
                        <span className="truncate flex-1">{list.name}</span>
                        {currentView === (list.id as any) && <div className="w-1.5 h-1.5 rounded-full bg-slate-900" />}
                    </div>
                ))}
            </div>

            {/* Bottom Actions */}
            <div className="pt-4 mt-2 border-t border-slate-100 pb-safe space-y-1">
                <div onClick={() => onChangeView(ViewType.Archive)} className={navItemClass(ViewType.Archive)}>
                    <Archive size={18} className={iconClass(ViewType.Archive)} /> Archive
                </div>
                <div onClick={() => onChangeView(ViewType.Completed)} className={navItemClass(ViewType.Completed)}>
                    <CheckSquare size={18} className={iconClass(ViewType.Completed)} /> Completed
                </div>
                <div onClick={() => onChangeView(ViewType.Trash)} className={navItemClass(ViewType.Trash)}>
                    <Trash2 size={18} className={iconClass(ViewType.Trash)} /> Trash
                </div>
                <button 
                    onClick={onOpenSettings}
                    className="w-full flex items-center gap-3 px-3.5 py-3 text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-xl cursor-pointer transition-all mt-4 font-medium active:scale-95"
                >
                    <Settings size={20} />
                    <span className="text-sm">Settings</span>
                </button>
            </div>
        </div>

        {/* Manage Lists Modal */}
        {isManagingLists && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-6" onClick={() => setIsManagingLists(false)}>
                <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 flex flex-col max-h-[80vh] m-auto relative" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="text-xl font-bold text-slate-800">Manage Lists</h3>
                        <button onClick={() => setIsManagingLists(false)} className="p-2 rounded-full hover:bg-slate-100 text-slate-400 transition-colors">
                            <X size={20} />
                        </button>
                    </div>

                    <div className="flex gap-3 mb-6">
                        <input 
                            autoFocus
                            value={newListTitle}
                            onChange={(e) => setNewListTitle(e.target.value)}
                            placeholder="List name"
                            className="flex-1 text-sm font-medium bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all"
                        />
                        <button onClick={handleCreateList} disabled={!newListTitle.trim()} className="bg-slate-900 text-white p-3 rounded-xl hover:bg-slate-800 disabled:opacity-50 disabled:hover:bg-slate-900 shadow-md transition-all active:scale-95">
                            <Plus size={20} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto no-scrollbar space-y-2">
                        {lists.map(list => (
                            <div key={list.id} className="flex items-center justify-between p-3 bg-white border border-slate-100 hover:border-slate-300 rounded-xl group transition-all">
                                <div className="flex items-center gap-3">
                                    <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: list.color }} />
                                    <span className="font-medium text-slate-700">{list.name}</span>
                                </div>
                                <button onClick={() => onDeleteList?.(list.id)} className="text-slate-300 hover:text-red-500 p-2 rounded-lg hover:bg-red-50 transition-colors">
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        )}
        </div>
    </>
  );
};

export default Sidebar;