
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  X, Calendar, ChevronRight, ChevronLeft, 
  Plane, ShoppingBag, Bike, Utensils, Briefcase, GraduationCap, 
  ArrowRight
} from 'lucide-react';
import { 
  format, addDays, startOfToday, isSameDay, 
  startOfMonth, endOfMonth, eachDayOfInterval, 
  addMonths, subMonths, isToday, startOfWeek, endOfWeek, isSameMonth
} from 'date-fns';
import { Task, List, Priority } from '../types';

// --- Configuration ---

const CATEGORIES = [
  { id: 'travel', name: 'Travel', icon: Plane, color: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300' },
  { id: 'shopping', name: 'Shopping', icon: ShoppingBag, color: 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' },
  { id: 'fitness', name: 'Fitness', icon: Bike, color: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300' },
  { id: 'food', name: 'Dining', icon: Utensils, color: 'bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300' },
  { id: 'work', name: 'Work', icon: Briefcase, color: 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300' },
  { id: 'study', name: 'Study', icon: GraduationCap, color: 'bg-purple-100 text-purple-600 dark:bg-purple-500/20 dark:text-purple-300' },
];

const PRESET_DATES = [
  { label: 'Today', value: startOfToday() },
  { label: 'Tomorrow', value: addDays(startOfToday(), 1) },
  { label: 'Next Week', value: addDays(startOfToday(), 7) },
];

// --- Types ---

interface TaskInputSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTask: (task: Task) => void;
  lists?: List[]; 
  initialConfig?: Partial<Task>;
}

const TaskInputSheet: React.FC<TaskInputSheetProps> = ({ 
  isOpen, 
  onClose, 
  onAddTask, 
  initialConfig 
}) => {
  // State
  const [title, setTitle] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0]);
  const [dueDate, setDueDate] = useState<Date>(new Date());
  
  // UI State
  const [showCalendar, setShowCalendar] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const titleInputRef = useRef<HTMLInputElement>(null);

  // --- Effects ---

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => titleInputRef.current?.focus(), 150);
      if (initialConfig?.title) setTitle(initialConfig.title);
      if (initialConfig?.dueDate) setDueDate(new Date(initialConfig.dueDate));
      // Reset UI state
      setShowCalendar(false);
    }
  }, [isOpen, initialConfig]);

  // --- Handlers ---

  const handleSave = () => {
    if (!title.trim()) return;

    const task: Task = {
        id: Date.now().toString(),
        title: title.trim(),
        description: `Category: ${selectedCategory.name}`,
        isCompleted: false,
        priority: Priority.Medium,
        listId: 'inbox',
        tags: [selectedCategory.name],
        dueDate: dueDate,
        subtasks: [],
        attachments: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        ...initialConfig // Override with any specific config passed (like parentId)
    };

    onAddTask(task);
    setTitle('');
    onClose();
  };

  const toggleCalendar = () => setShowCalendar(!showCalendar);

  // --- Calendar Logic ---

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentMonth));
    const end = endOfWeek(endOfMonth(currentMonth));
    return eachDayOfInterval({ start, end });
  }, [currentMonth]);

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 z-[150] bg-slate-900/40 backdrop-blur-sm transition-opacity duration-300" 
        onClick={onClose} 
      />

      {/* Sheet */}
      <div className="fixed bottom-0 left-0 right-0 z-[160] bg-white dark:bg-slate-950 rounded-t-[2.5rem] shadow-2xl flex flex-col max-h-[90vh] overflow-y-auto overflow-x-hidden pb-safe animate-in slide-in-from-bottom duration-300 border-t border-slate-100 dark:border-slate-800">
        
        {/* Drag Handle */}
        <div className="w-full flex justify-center pt-4 pb-2" onClick={onClose}>
            <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full" />
        </div>

        <div className="px-6 pb-8 pt-2">
            {/* Header */}
            <div className="flex justify-between items-center mb-8">
                <h2 className="text-2xl font-black text-slate-800 dark:text-white tracking-tight">
                    {initialConfig?.parentId ? 'New Subtask' : 'New Goal'}
                </h2>
                <button onClick={onClose} className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full text-slate-500 transition-colors">
                    <X size={20} />
                </button>
            </div>

            <div className="space-y-8">
                
                {/* 1. Category Grid */}
                <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3 block px-1">Category</label>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                        {CATEGORIES.map(cat => {
                            const isSelected = selectedCategory.id === cat.id;
                            return (
                                <button 
                                    key={cat.id}
                                    onClick={() => setSelectedCategory(cat)}
                                    className={`relative flex flex-col items-center gap-2 p-3 rounded-2xl transition-all duration-200 border-2 ${
                                        isSelected 
                                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/10 scale-105 shadow-sm' 
                                        : 'border-transparent bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    {isSelected && (
                                        <div className="absolute top-2 right-2 w-2 h-2 bg-blue-500 rounded-full animate-in zoom-in" />
                                    )}
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${cat.color}`}>
                                        <cat.icon size={20} />
                                    </div>
                                    <span className={`text-[10px] font-bold truncate w-full text-center ${isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500'}`}>
                                        {cat.name}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* 2. Main Input */}
                <div className="bg-slate-50 dark:bg-slate-900 p-2 rounded-3xl border border-slate-100 dark:border-slate-800 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all">
                    <input 
                        ref={titleInputRef}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                        placeholder={initialConfig?.parentId ? "What needs to be done?" : "What is your goal?"}
                        className="w-full bg-transparent border-none px-4 py-4 text-xl font-bold text-slate-800 dark:text-white placeholder:text-slate-300 outline-none"
                    />
                </div>

                {/* 3. Date Selection Section */}
                <div>
                    <div className="flex justify-between items-center mb-3 px-1">
                        <label className="text-xs font-bold text-slate-400 uppercase tracking-widest">Target Date</label>
                        <button 
                            onClick={toggleCalendar}
                            className="text-xs font-bold text-blue-500 flex items-center gap-1 hover:text-blue-600 transition-colors"
                        >
                           {showCalendar ? 'Hide Calendar' : 'Show Calendar'}
                        </button>
                    </div>

                    {/* Quick Chips */}
                    {!showCalendar && (
                        <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
                            {PRESET_DATES.map(preset => {
                                const active = isSameDay(dueDate, preset.value);
                                return (
                                    <button
                                        key={preset.label}
                                        onClick={() => setDueDate(preset.value)}
                                        className={`px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-all border ${
                                            active 
                                            ? 'bg-slate-800 text-white border-slate-800 dark:bg-white dark:text-slate-900 shadow-md' 
                                            : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-900 dark:border-slate-800 hover:bg-slate-50'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                );
                            })}
                            <button 
                                onClick={toggleCalendar}
                                className="px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap bg-blue-50 text-blue-600 border border-blue-100 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-900/50 flex items-center gap-2 hover:bg-blue-100 transition-colors"
                            >
                                <Calendar size={14} />
                                {format(dueDate, 'MMM d')}
                            </button>
                        </div>
                    )}

                    {/* Custom Integrated Calendar */}
                    {showCalendar && (
                        <div className="bg-slate-50 dark:bg-slate-900 rounded-3xl p-4 animate-in fade-in zoom-in-95 border border-slate-100 dark:border-slate-800">
                            <div className="flex justify-between items-center mb-4 px-2">
                                <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full transition-colors">
                                    <ChevronLeft size={20} className="text-slate-400" />
                                </button>
                                <span className="font-bold text-slate-700 dark:text-slate-200">
                                    {format(currentMonth, 'MMMM yyyy')}
                                </span>
                                <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="p-1 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full transition-colors">
                                    <ChevronRight size={20} className="text-slate-400" />
                                </button>
                            </div>
                            
                            <div className="grid grid-cols-7 gap-1 mb-2">
                                {['S','M','T','W','T','F','S'].map(d => (
                                    <div key={d} className="text-center text-[10px] font-bold text-slate-400">{d}</div>
                                ))}
                            </div>

                            <div className="grid grid-cols-7 gap-1">
                                {calendarDays.map((day, i) => {
                                    const isSelected = isSameDay(day, dueDate);
                                    const isCurrentMonth = isSameMonth(day, currentMonth);
                                    const isTodayDate = isToday(day);

                                    return (
                                        <button
                                            key={i}
                                            onClick={() => setDueDate(day)}
                                            className={`
                                                h-10 rounded-xl flex items-center justify-center text-sm font-bold transition-all
                                                ${!isCurrentMonth ? 'opacity-30' : ''}
                                                ${isSelected 
                                                    ? 'bg-blue-500 text-white shadow-md scale-105' 
                                                    : isTodayDate 
                                                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-900/20' 
                                                        : 'hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                                }
                                            `}
                                        >
                                            {format(day, 'd')}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Footer Action */}
            <div className="mt-10">
                <button 
                    onClick={handleSave}
                    disabled={!title.trim()}
                    className="group w-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 py-4 rounded-[1.5rem] font-bold text-lg shadow-xl shadow-slate-900/10 dark:shadow-white/5 active:scale-[0.98] transition-all disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2"
                >
                    {initialConfig?.parentId ? 'Add Subtask' : 'Create Goal'}
                    <ArrowRight size={20} className="opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all" />
                </button>
            </div>
        </div>
      </div>
    </>
  );
};

export default TaskInputSheet;
