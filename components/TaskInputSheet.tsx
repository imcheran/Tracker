
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Calendar, Flag, FolderInput, ArrowUp, ArrowLeft, X, Hash, Check, Sun, Moon, 
  CalendarDays, Bell, Repeat, Zap, ChevronLeft, ChevronRight, Clock,
  Timer, Mic, Image as ImageIcon, Palette, Loader2, StopCircle, 
  Plane, ShoppingBag, Bike, Utensils, Briefcase, GraduationCap
} from 'lucide-react';
import { 
  format, addDays, isSameDay, 
  eachDayOfInterval, addMonths, 
  isToday, addMinutes, isSameMonth, differenceInMinutes, getDay
} from 'date-fns';
// Import Task, List and Priority types from the types file
import { Task, List, Priority } from '../types';
import { WheelPicker } from './WheelPicker';
import DrawingCanvas from './DrawingCanvas';

// Helper functions for date-fns members reported as missing
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const subMonths = (date: Date, n: number) => addMonths(date, -n);
const nextMonday = (date: Date) => addDays(date, (8 - getDay(date)) % 7 || 7);
const startOfWeek = (date: Date, options?: { weekStartsOn?: number }) => {
    const day = getDay(date);
    const startDay = options?.weekStartsOn || 0;
    const diff = (day < startDay ? 7 : 0) + day - startDay;
    return addDays(date, -diff);
};
const endOfWeek = (date: Date, options?: { weekStartsOn?: number }) => {
    const start = startOfWeek(date, options);
    return addDays(start, 6);
};
const setHours = (date: Date, hours: number) => {
    const d = new Date(date);
    d.setHours(hours);
    return d;
};
const setMinutes = (date: Date, minutes: number) => {
    const d = new Date(date);
    d.setMinutes(minutes);
    return d;
};

interface TaskInputSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTask: (task: Task) => void;
  lists: List[];
  initialConfig?: Partial<Task>;
  activePicker?: 'none' | 'date' | 'priority' | 'list' | 'color';
  existingTask?: Task; 
  initialMode?: 'text' | 'list' | 'voice' | 'image' | 'drawing';
}

const CATEGORIES = [
    { id: 'travel', name: 'Travel', icon: Plane, color: 'bg-indigo-100 text-indigo-500' },
    { id: 'shopping', name: 'Shopping', icon: ShoppingBag, color: 'bg-rose-100 text-rose-500' },
    { id: 'fitness', name: 'Bike Riding', icon: Bike, color: 'bg-emerald-100 text-emerald-500' },
    { id: 'food', name: 'Dining', icon: Utensils, color: 'bg-orange-100 text-orange-500' },
    { id: 'work', name: 'Work', icon: Briefcase, color: 'bg-blue-100 text-blue-500' },
    { id: 'study', name: 'Study', icon: GraduationCap, color: 'bg-purple-100 text-purple-500' },
];

const TaskInputSheet: React.FC<TaskInputSheetProps> = ({ isOpen, onClose, onAddTask, lists, initialConfig, existingTask }) => {
  const [title, setTitle] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0]);
  const [activePicker, setActivePicker] = useState<'none' | 'date'>('none');
  const [dueDate, setDueDate] = useState<Date>(new Date());
  
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => titleInputRef.current?.focus(), 150);
      if (initialConfig?.title) setTitle(initialConfig.title);
    }
  }, [isOpen, initialConfig]);

  const handleSave = () => {
    if (!title.trim()) return;

    const task: Task = {
        id: Date.now().toString(),
        title: title.trim(),
        description: `Goal: ${selectedCategory.name}`,
        isCompleted: false,
        priority: Priority.Medium,
        listId: 'inbox',
        tags: [selectedCategory.name],
        dueDate: dueDate,
        subtasks: [],
        attachments: [],
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    onAddTask(task);
    setTitle('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity" onClick={onClose} />
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-slate-900 rounded-t-[3rem] shadow-2xl animate-android-bottom-sheet flex flex-col max-h-[85vh] overflow-hidden pb-safe p-8">
        
        <div className="flex justify-between items-center mb-8">
            <h2 className="text-xl font-black text-slate-800 dark:text-white">Create New Goal</h2>
            <button onClick={onClose} className="p-2 bg-slate-50 dark:bg-slate-800 rounded-full text-slate-400">
                <X size={20} />
            </button>
        </div>

        <div className="space-y-6">
            <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Category</label>
                <div className="grid grid-cols-3 gap-3">
                    {CATEGORIES.map(cat => (
                        <button 
                            key={cat.id}
                            onClick={() => setSelectedCategory(cat)}
                            className={`flex flex-col items-center gap-2 p-4 rounded-3xl transition-all border-2 ${selectedCategory.id === cat.id ? 'border-[#5d58ff] bg-blue-50 dark:bg-blue-900/20' : 'border-slate-50 dark:border-slate-800 bg-white dark:bg-slate-900'}`}
                        >
                            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${cat.color}`}>
                                <cat.icon size={20} />
                            </div>
                            <span className={`text-[10px] font-bold ${selectedCategory.id === cat.id ? 'text-[#5d58ff]' : 'text-slate-400'}`}>{cat.name}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Goal Title</label>
                <input 
                    ref={titleInputRef}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="E.g. Visit Dhaka"
                    className="w-full bg-slate-50 dark:bg-slate-800 border-none rounded-2xl px-6 py-4 text-lg font-bold text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                />
            </div>

            <div>
                <label className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2 block">Date</label>
                <button 
                    onClick={() => setActivePicker('date')}
                    className="w-full flex items-center justify-between bg-slate-50 dark:bg-slate-800 rounded-2xl px-6 py-4 text-slate-600 dark:text-slate-300 font-bold"
                >
                    <div className="flex items-center gap-3">
                        {/* Fix: use imported 'Calendar' icon component */}
                        <Calendar size={20} className="text-[#5d58ff]" />
                        <span>{format(dueDate, 'EEEE, d MMMM')}</span>
                    </div>
                    <ChevronRight size={20} className="text-slate-300" />
                </button>
            </div>
        </div>

        <div className="mt-10">
            <button 
                onClick={handleSave}
                disabled={!title.trim()}
                className="w-full bg-[#5d58ff] text-white py-5 rounded-[2rem] font-black text-lg shadow-xl shadow-blue-500/20 active:scale-[0.98] transition-all disabled:opacity-50"
            >
                Start Goal
            </button>
        </div>

        {activePicker === 'date' && (
            <div className="absolute inset-0 bg-white dark:bg-slate-900 z-50 p-8 flex flex-col animate-in slide-in-from-bottom">
                <div className="flex justify-between items-center mb-8">
                    {/* Fix: use imported 'ArrowLeft' icon component */}
                    <button onClick={() => setActivePicker('none')} className="p-2"><ArrowLeft size={24}/></button>
                    <h3 className="text-lg font-black">Pick a Date</h3>
                    <div className="w-10"></div>
                </div>
                <input 
                    type="date" 
                    className="w-full bg-slate-50 dark:bg-slate-800 p-6 rounded-3xl text-xl font-bold border-none outline-none"
                    value={format(dueDate, 'yyyy-MM-dd')}
                    onChange={(e) => {
                        setDueDate(new Date(e.target.value));
                        setActivePicker('none');
                    }}
                />
            </div>
        )}
      </div>
    </>
  );
};

export default TaskInputSheet;
