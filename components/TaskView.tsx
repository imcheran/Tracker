
import React, { useState, useMemo, useEffect } from 'react';
import { Task, Priority, ViewType, List, AppSettings } from '../types';
import { 
  Plus, Search, MoreVertical, Share2, Calendar as CalendarIcon, 
  Link2, MessageSquare, Check, LayoutGrid, 
  CheckCircle2, Circle, ListTodo, ClipboardCheck, ArrowLeft, MoreHorizontal, User,
  CloudSun, ChevronRight, Clock, MapPin, SlidersHorizontal
} from 'lucide-react';
import { format, isSameDay, startOfWeek, addDays } from 'date-fns';
import TaskInputSheet from './TaskInputSheet';
import TaskItem from './TaskItem';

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
  habits?: any[];
  onUpdateHabit?: (habit: any) => void;
  user?: any;
}

const TaskView: React.FC<TaskViewProps> = ({ 
    tasks, lists, viewType, searchQuery, onToggleTask, onAddTask, onUpdateTask, onSelectTask, onDeleteTask, onMenuClick, onChangeView, user 
}) => {
  const [showInputSheet, setShowInputSheet] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [greeting, setGreeting] = useState('');

  // Update greeting dynamically
  useEffect(() => {
    const updateGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) setGreeting('Good Morning');
        else if (hour < 18) setGreeting('Good Afternoon');
        else setGreeting('Good Evening');
    };
    updateGreeting();
    const interval = setInterval(updateGreeting, 60000); // Update every minute
    return () => clearInterval(interval);
  }, []);

  const calendarDays = useMemo(() => {
      const start = startOfWeek(new Date(), { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, []);

  const filteredTasks = useMemo(() => {
      let filtered = tasks.filter(t => !t.isDeleted && !t.isArchived);
      
      if (searchQuery) {
          const q = searchQuery.toLowerCase();
          filtered = filtered.filter(t => t.title.toLowerCase().includes(q));
      } else {
          // View specific filtering
          if (viewType === ViewType.Today) {
             filtered = filtered.filter(t => t.dueDate && isSameDay(new Date(t.dueDate), new Date()));
          } else if (viewType === ViewType.Inbox) {
             // Show everything or just inbox? Typically inbox shows all tasks not in a specific list, 
             // but for simplicity in this clone 'Inbox' acts as 'All Active'.
             // Or we can filter by isSameDay(selectedDate) if we want the calendar strip to drive the view.
             if (selectedDate) {
                 // Optional: Filter by the selected date from the strip
                 // filtered = filtered.filter(t => t.dueDate && isSameDay(new Date(t.dueDate), selectedDate));
             }
          }
      }
      
      // Sort: Pending first, then by priority
      return filtered.sort((a, b) => {
          if (a.isCompleted === b.isCompleted) {
              return b.priority - a.priority;
          }
          return a.isCompleted ? 1 : -1;
      });
  }, [tasks, searchQuery, viewType, selectedDate]);

  const activeTasks = filteredTasks.filter(t => !t.isCompleted);
  const completedTasks = filteredTasks.filter(t => t.isCompleted);

  return (
    <div className="flex-1 h-full bg-[#fdfdfd] dark:bg-slate-950 flex flex-col relative overflow-hidden font-sans">
        
        {/* Header Section */}
        <div className="px-4 pt-safe mt-6 pb-2 flex justify-between items-center z-20 gap-4 shrink-0">
            <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2">
                    <button onClick={onMenuClick} className="md:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                        <ListTodo size={24} />
                    </button>
                    <h1 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight whitespace-nowrap">
                        {greeting}
                    </h1>
                </div>
                <p className="text-sm font-bold text-slate-400 dark:text-slate-500 truncate ml-1">
                    {user?.displayName || 'Ready to focus?'}
                </p>
            </div>
            
            <div className="flex items-center gap-3 shrink-0">
                <button className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                    <Search size={20} />
                </button>
                <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-slate-100 dark:border-slate-800">
                     {user?.photoURL ? (
                        <img src={user.photoURL} alt="User" className="w-full h-full object-cover" />
                    ) : (
                        <div className="w-full h-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-400">
                            <User size={20} />
                        </div>
                    )}
                </div>
            </div>
        </div>

        {/* Horizontal Calendar Strip - Scrollable */}
        <div className="px-4 py-4 shrink-0">
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                {calendarDays.map(day => {
                    const isSelected = isSameDay(day, selectedDate);
                    return (
                        <button 
                            key={day.toString()}
                            onClick={() => setSelectedDate(day)}
                            className={`
                                flex flex-col items-center justify-center min-w-[3.5rem] h-16 rounded-2xl transition-all duration-300 shrink-0 border
                                ${isSelected 
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-lg shadow-blue-500/30 scale-105' 
                                    : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:border-blue-200'
                                }
                            `}
                        >
                            <span className="text-[10px] font-bold mb-1 uppercase tracking-wider">{format(day, 'EEE')}</span>
                            <span className="text-lg font-black">{format(day, 'd')}</span>
                        </button>
                    );
                })}
            </div>
        </div>

        {/* Task List Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-32 custom-scrollbar">
            
            {/* Header for list */}
            <div className="flex justify-between items-end mb-4 mt-2">
                <h2 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    My Tasks 
                    <span className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 px-2 py-0.5 rounded-full">{activeTasks.length}</span>
                </h2>
                <button className="text-slate-400 hover:text-blue-600 transition-colors">
                    <SlidersHorizontal size={18} />
                </button>
            </div>

            <div className="space-y-3">
                {activeTasks.length === 0 && completedTasks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 opacity-40">
                        <ClipboardCheck size={64} className="text-slate-300 mb-4" />
                        <p className="text-base font-bold text-slate-500">All caught up!</p>
                        <p className="text-xs text-slate-400 mt-1">Enjoy your free time.</p>
                    </div>
                ) : (
                    <>
                        {activeTasks.map(task => (
                            <TaskItem 
                                key={task.id}
                                task={task}
                                onToggle={onToggleTask}
                                onSelect={onSelectTask}
                                selected={false}
                            />
                        ))}

                        {completedTasks.length > 0 && (
                            <div className="mt-8">
                                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 px-1">Completed</h3>
                                <div className="space-y-3 opacity-60 hover:opacity-100 transition-opacity">
                                    {completedTasks.map(task => (
                                        <TaskItem 
                                            key={task.id}
                                            task={task}
                                            onToggle={onToggleTask}
                                            onSelect={onSelectTask}
                                            selected={false}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>

        {/* Floating Centered Add Button - Moved up to avoid nav overlap */}
        <div className="absolute bottom-32 right-6 z-40 md:bottom-10 md:right-10">
            <button 
                onClick={() => setShowInputSheet(true)}
                className="w-14 h-14 bg-blue-600 text-white rounded-full shadow-lg shadow-blue-600/30 flex items-center justify-center hover:scale-110 active:scale-95 transition-all border-2 border-white dark:border-slate-800"
            >
                <Plus size={28} />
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
