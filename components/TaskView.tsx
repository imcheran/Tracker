
import React, { useState, useMemo } from 'react';
import { Task, Priority, ViewType, List, AppSettings } from '../types';
import { 
  Plus, Search, MoreVertical, Share2, Calendar as CalendarIcon, 
  Link2, MessageSquare, Check, LayoutGrid, 
  CheckCircle2, Circle, ListTodo, ClipboardCheck, ArrowLeft, MoreHorizontal, User,
  CloudSun, ChevronRight, Clock, MapPin
} from 'lucide-react';
import { format, isSameDay, startOfWeek, addDays } from 'date-fns';
import TaskInputSheet from './TaskInputSheet';

interface TaskViewProps {
  tasks: Task[];
  lists: List[];
  viewType: ViewType | string;
  searchQuery?: string;
  onToggleTask: (taskId: string) => void;
  onAddTask: (task: Task) => void;
  onUpdateTask: (task: Task) => void;
  onSelectTask: (taskId: string) => void;
  onDeleteTask?: (taskId: string) => void;
  onMenuClick?: () => void;
  onChangeView?: (view: ViewType | string) => void;
  settings?: AppSettings;
  user?: any;
}

const TaskCard: React.FC<{
    task: Task;
    onToggle: () => void;
    onSelect: () => void;
    variant?: 'grid' | 'list';
}> = ({ task, onToggle, onSelect, variant = 'grid' }) => {
    // Generate soft background colors based on list or task ID
    const getSoftBg = () => {
        const colors = ['bg-orange-50', 'bg-blue-50', 'bg-emerald-50', 'bg-purple-50', 'bg-rose-50'];
        const index = task.id.length % colors.length;
        return colors[index];
    };

    const getIconColor = () => {
        const colors = ['text-orange-400', 'text-blue-400', 'text-emerald-400', 'text-purple-400', 'text-rose-400'];
        const index = task.id.length % colors.length;
        return colors[index];
    };

    if (variant === 'list') {
        return (
            <div 
                onClick={onSelect}
                className="bg-white dark:bg-slate-900 p-5 rounded-[2rem] border border-slate-100 dark:border-slate-800 flex items-center justify-between mb-4 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
            >
                <div className="flex items-center gap-4 overflow-hidden">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-xl shrink-0 ${getSoftBg()}`}>
                        <ListTodo className={getIconColor()} size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-slate-800 dark:text-white text-base leading-tight truncate">{task.title}</h3>
                        <p className="text-xs text-slate-400 font-medium mt-0.5 truncate">Today</p>
                    </div>
                </div>
                <button className="p-2 text-slate-300 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <MoreVertical size={20} />
                </button>
            </div>
        );
    }

    return (
        <div 
            onClick={onSelect}
            className={`relative flex flex-col min-w-[180px] h-[220px] rounded-[2.5rem] p-6 ${getSoftBg()} dark:bg-slate-900 border border-transparent shadow-sm active:scale-[0.98] transition-all cursor-pointer overflow-hidden group`}
        >
            {/* Background Pattern */}
            <div className="absolute bottom-0 right-0 opacity-10 pointer-events-none group-hover:scale-110 transition-transform">
                <svg width="100" height="100" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M0 100C30 80 60 90 100 60V100H0Z" fill="currentColor"/>
                    <path d="M0 80C20 60 40 70 80 40" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4"/>
                </svg>
            </div>

            <div className="relative z-10 flex-1">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white leading-tight mb-2 line-clamp-3 break-words">
                    {task.title}
                </h3>
                
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-4">
                    <Clock size={12} className="shrink-0" />
                    <span className="truncate">{task.dueDate ? format(new Date(task.dueDate), 'HH:mm') : '10:00'} - {task.endDate ? format(new Date(task.endDate), 'HH:mm') : '11:30 PM'}</span>
                </div>

                <div className="text-[10px] font-bold text-slate-400 uppercase">Today</div>
            </div>

            <div className="mt-auto flex items-center justify-between relative z-10">
                <div className="flex -space-x-2">
                    {[1, 2].map((_, i) => (
                        <div key={i} className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-800 bg-slate-200 flex items-center justify-center overflow-hidden">
                            <User size={14} className="text-slate-400" />
                        </div>
                    ))}
                    <div className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-800 bg-white dark:bg-slate-700 text-[8px] font-bold flex items-center justify-center text-slate-500">
                        2+
                    </div>
                </div>
            </div>
        </div>
    );
};

const TaskView: React.FC<TaskViewProps> = ({ 
    tasks, lists, viewType, searchQuery, onToggleTask, onAddTask, onUpdateTask, onSelectTask, onDeleteTask, onMenuClick, onChangeView, user 
}) => {
  const [showInputSheet, setShowInputSheet] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [activeRange, setActiveRange] = useState<'Today' | 'Week' | 'Month'>('Today');

  const calendarDays = useMemo(() => {
      const start = startOfWeek(new Date(), { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, []);

  const filteredTasks = useMemo(() => {
      let filtered = tasks.filter(t => !t.isDeleted && !t.isArchived);
      if (searchQuery) {
          const q = searchQuery.toLowerCase();
          filtered = filtered.filter(t => t.title.toLowerCase().includes(q));
      }
      return filtered;
  }, [tasks, searchQuery]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  };

  return (
    <div className="flex-1 h-full bg-[#fdfdfd] dark:bg-slate-950 flex flex-col relative overflow-hidden font-sans">
        
        {/* Header Section */}
        <div className="px-6 pt-safe mt-6 pb-2 flex justify-between items-center z-20 gap-4">
            <div className="flex flex-col min-w-0">
                <h1 className="text-2xl font-black text-[#1e3a8a] dark:text-blue-400 tracking-tight whitespace-nowrap">
                    {getGreeting()}
                </h1>
                <p className="text-xl font-bold text-slate-400 dark:text-slate-500 truncate">
                    {user?.displayName || 'Abdullah'}
                </p>
            </div>
            
            <div className="flex items-center gap-3 shrink-0">
                <div className="bg-[#5d58ff] text-white p-3 rounded-[1.5rem] flex flex-col items-center shadow-lg shadow-blue-500/20">
                    <CloudSun size={20} className="mb-1" />
                    <span className="text-sm font-bold leading-none">21°<span className="text-[10px] opacity-70">c</span></span>
                </div>
            </div>
        </div>

        {/* Horizontal Calendar Strip - Scrollable */}
        <div className="px-4 py-6">
            <div className="flex items-center bg-white dark:bg-slate-900 p-2 rounded-[2.5rem] shadow-sm border border-slate-50 dark:border-slate-800 overflow-x-auto no-scrollbar gap-2">
                {calendarDays.map(day => {
                    const isSelected = isSameDay(day, selectedDate);
                    return (
                        <button 
                            key={day.toString()}
                            onClick={() => setSelectedDate(day)}
                            className={`
                                flex flex-col items-center justify-center min-w-[3.5rem] h-16 rounded-[1.5rem] transition-all duration-300 shrink-0
                                ${isSelected 
                                    ? 'bg-[#5d58ff] text-white shadow-xl scale-100' 
                                    : 'text-slate-400 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }
                            `}
                        >
                            <span className="text-[9px] font-bold mb-1.5 uppercase tracking-tighter">{format(day, 'E')[0]}</span>
                            <span className="text-sm font-black">{format(day, 'd')}</span>
                            {isSelected && <div className="w-1 h-1 bg-white rounded-full mt-1"></div>}
                        </button>
                    );
                })}
            </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-32 custom-scrollbar">
            {/* Grid Tasks Section */}
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-lg font-black text-slate-800 dark:text-white">Today Task</h2>
                <button 
                    onClick={() => setShowInputSheet(true)}
                    className="w-8 h-8 rounded-xl border-2 border-slate-100 flex items-center justify-center text-slate-400 hover:text-blue-500 transition-colors"
                >
                    <Plus size={18} />
                </button>
            </div>

            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-4 mb-4 -mx-6 px-6">
                {filteredTasks.filter(t => !t.isCompleted).slice(0, 3).map(task => (
                    <TaskCard 
                        key={task.id}
                        task={task}
                        onToggle={() => onToggleTask(task.id)}
                        onSelect={() => onSelectTask(task.id)}
                    />
                ))}
            </div>

            {/* List Selection Section */}
            <div className="flex items-center gap-8 mb-6 border-b border-slate-100 dark:border-slate-800 pb-2 overflow-x-auto no-scrollbar">
                {(['Today', 'Week', 'Month'] as const).map(range => (
                    <button 
                        key={range}
                        onClick={() => setActiveRange(range)}
                        className={`text-base font-bold transition-all relative whitespace-nowrap ${activeRange === range ? 'text-slate-800 dark:text-white' : 'text-slate-300 dark:text-slate-600'}`}
                    >
                        {range}
                        {activeRange === range && <div className="absolute -bottom-[10px] left-0 right-0 h-1 bg-[#5d58ff] rounded-full"></div>}
                    </button>
                ))}
            </div>

            <div className="space-y-4">
                {filteredTasks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-10 opacity-30">
                        <ClipboardCheck size={48} className="mb-2" />
                        <p className="text-sm font-bold">No tasks found</p>
                    </div>
                ) : (
                    filteredTasks.map(task => (
                        <TaskCard 
                            key={task.id}
                            task={task}
                            variant="list"
                            onToggle={() => onToggleTask(task.id)}
                            onSelect={() => onSelectTask(task.id)}
                        />
                    ))
                )}
            </div>
        </div>

        {/* Floating Centered Add Button (Inspired by Nav Style) */}
        <div className="absolute bottom-28 left-0 right-0 flex justify-center z-30 pointer-events-none">
            <button 
                onClick={() => setShowInputSheet(true)}
                className="w-16 h-16 bg-[#5d58ff] text-white rounded-[2rem] shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all pointer-events-auto border-4 border-white dark:border-slate-900"
            >
                <Plus size={36} />
            </button>
        </div>

        <TaskInputSheet 
            isOpen={showInputSheet}
            onClose={() => setShowInputSheet(false)}
            onAddTask={onAddTask}
            lists={lists}
        />
    </div>
  );
};

export default React.memo(TaskView);
