
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Task, Priority, ViewType, List, AppSettings, Habit } from '../types';
import { 
  CheckCircle2, Plus, Inbox, Search, Layers, Archive, Sun, CalendarDays, Trash2, Menu,
  MoreVertical, Check, X, Notebook, Pin, Image as ImageIcon, ChevronDown,
  Palette, Clock, ListTodo, Hash, Lock, PenTool, Mic, Type, MousePointer2, Sparkles, Loader2, Users, LayoutGrid, List as ListIcon,
  Calendar, FolderInput, ArrowRight, Eye, EyeOff, Circle, Grid, LayoutList, CheckSquare, Brush, Target, Flag
} from 'lucide-react';
import { format, isSameDay, addDays, isBefore, isPast, isToday, isTomorrow, isAfter } from 'date-fns';
import TaskInputSheet from './TaskInputSheet';
import { NoteBackground } from './NoteBackgrounds';
import SelectionToolbar from './SelectionToolbar';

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
  habits?: Habit[];
  onUpdateHabit?: (habit: Habit) => void;
}

// --- Swipeable Task Item Component (For Task Lists) ---
interface SwipeableTaskItemProps {
    task: Task;
    isSimplified: boolean;
    onToggle: () => void;
    onSelect: () => void;
    onDelete: () => void;
    onMove: () => void;
    onDate: () => void;
}

const SwipeableTaskItem: React.FC<SwipeableTaskItemProps> = React.memo(({ 
    task, isSimplified, onToggle, onSelect, onDelete, onMove, onDate 
}) => {
    const [offsetX, setOffsetX] = useState(0);
    const startX = useRef(0);
    const isDragging = useRef(false);
    const itemRef = useRef<HTMLDivElement>(null);

    const handleTouchStart = (e: React.TouchEvent) => {
        startX.current = e.touches[0].clientX;
        isDragging.current = true;
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isDragging.current) return;
        const currentX = e.touches[0].clientX;
        const diff = currentX - startX.current;
        // Limit swipe distance
        if (diff > 150) setOffsetX(150);
        else if (diff < -100) setOffsetX(-100);
        else setOffsetX(diff);
    };

    const handleTouchEnd = () => {
        isDragging.current = false;
        if (offsetX > 60) {
            setOffsetX(120); // Keep open right
        } else if (offsetX < -60) {
            setOffsetX(-80); // Keep open left
        } else {
            setOffsetX(0); // Snap back
        }
    };

    // Reset if user interacts elsewhere
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (itemRef.current && !itemRef.current.contains(e.target as Node)) {
                setOffsetX(0);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const priorityColor = {
        [Priority.High]: 'text-red-500',
        [Priority.Medium]: 'text-yellow-500',
        [Priority.Low]: 'text-blue-500',
        [Priority.None]: 'text-slate-300'
    };

    const isOverdue = task.dueDate && isPast(new Date(task.dueDate)) && !isSameDay(new Date(task.dueDate), new Date()) && !task.isCompleted;

    return (
        <div className="relative mb-3 select-none touch-pan-y" ref={itemRef}>
            {/* Actions Layer */}
            <div className="absolute inset-0 flex items-center justify-between rounded-xl overflow-hidden">
                {/* Left Actions (Swipe Right) */}
                <div className="flex h-full">
                    <button 
                        onClick={(e) => { e.stopPropagation(); onMove(); setOffsetX(0); }}
                        className="bg-blue-500 text-white w-14 h-full flex items-center justify-center"
                    >
                        <FolderInput size={20} />
                    </button>
                    <button 
                        onClick={(e) => { e.stopPropagation(); onDate(); setOffsetX(0); }}
                        className="bg-orange-500 text-white w-14 h-full flex items-center justify-center"
                    >
                        <Calendar size={20} />
                    </button>
                </div>
                
                {/* Right Actions (Swipe Left) */}
                <div className="flex h-full">
                    <button 
                        onClick={(e) => { e.stopPropagation(); onDelete(); }}
                        className="bg-red-500 text-white w-16 h-full flex items-center justify-center"
                    >
                        <Trash2 size={20} />
                    </button>
                </div>
            </div>

            {/* Task Card Layer */}
            <div 
                className={`
                    relative bg-white dark:bg-slate-900 rounded-xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 flex items-center gap-3 transition-transform duration-200 ease-out z-10 active:scale-[0.98]
                    ${task.isCompleted ? 'opacity-60' : ''}
                `}
                style={{ transform: `translateX(${offsetX}px)` }}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onClick={onSelect}
            >
                <button 
                    onClick={(e) => { e.stopPropagation(); onToggle(); }}
                    className={`shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${task.isCompleted ? 'bg-blue-500 border-blue-500' : 'border-slate-300 dark:border-slate-600 hover:border-blue-500'}`}
                >
                    {task.isCompleted && <Check size={14} className="text-white" strokeWidth={3} />}
                </button>

                <div className="flex-1 min-w-0">
                    <div className={`text-base font-medium truncate ${task.isCompleted ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                        {task.title}
                    </div>
                    {!isSimplified && (
                        <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {task.dueDate && (
                                <span className={`flex items-center gap-1 ${isOverdue ? 'text-red-500' : ''}`}>
                                    <CalendarDays size={12} />
                                    {format(new Date(task.dueDate), 'MMM d')}
                                </span>
                            )}
                            {task.priority !== Priority.None && (
                                <Flag size={12} className={priorityColor[task.priority]} fill="currentColor" />
                            )}
                            {task.listId !== 'inbox' && (
                                <span className="flex items-center gap-1">
                                    <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                                    List
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
});

// --- Main TaskView Component ---

const TaskView: React.FC<TaskViewProps> = ({ 
    tasks, lists, viewType, searchQuery, onToggleTask, onAddTask, onUpdateTask, onSelectTask, onDeleteTask, onMenuClick, onChangeView, settings, habits, onUpdateHabit 
}) => {
  const [showInputSheet, setShowInputSheet] = useState(false);
  const [inputMode, setInputMode] = useState<'text' | 'voice' | 'image'>('text');
  
  // Selection Mode State
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // --- Derived Task Lists (Memoized) ---
  const filteredTasks = useMemo(() => {
      let filtered = tasks;

      // 1. Filter by View Type
      switch (viewType) {
          case ViewType.Inbox:
              filtered = filtered.filter(t => t.listId === 'inbox' && !t.isCompleted && !t.isDeleted && !t.isArchived);
              break;
          case ViewType.Today: {
              const today = new Date();
              filtered = filtered.filter(t => t.dueDate && isSameDay(new Date(t.dueDate), today) && !t.isCompleted && !t.isDeleted);
              break;
          }
          case ViewType.Next7Days: {
              const today = new Date();
              const next7 = addDays(today, 7);
              filtered = filtered.filter(t => t.dueDate && isAfter(new Date(t.dueDate), today) && isBefore(new Date(t.dueDate), next7) && !t.isCompleted && !t.isDeleted);
              break;
          }
          case ViewType.Search:
              if (searchQuery) {
                  const q = searchQuery.toLowerCase();
                  filtered = filtered.filter(t => t.title.toLowerCase().includes(q) || t.description?.toLowerCase().includes(q));
              }
              break;
          case ViewType.Completed:
              filtered = filtered.filter(t => t.isCompleted && !t.isDeleted);
              break;
          case ViewType.Trash:
              filtered = filtered.filter(t => t.isDeleted);
              break;
          case ViewType.All:
              filtered = filtered.filter(t => !t.isDeleted && !t.isArchived && !t.isCompleted);
              break;
          case ViewType.Archive:
              filtered = filtered.filter(t => t.isArchived && !t.isDeleted);
              break;
          case ViewType.Notes:
              filtered = filtered.filter(t => t.isNote && !t.isDeleted && !t.isArchived);
              break;
          default:
              // Custom List
              filtered = filtered.filter(t => t.listId === viewType && !t.isCompleted && !t.isDeleted && !t.isArchived);
      }

      // 2. Sort Logic
      return filtered.sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          // Priority desc
          if (a.priority !== b.priority) return b.priority - a.priority;
          // Due Date asc (nulls last)
          if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
          if (a.dueDate) return -1;
          if (b.dueDate) return 1;
          return 0;
      });
  }, [tasks, viewType, searchQuery]);

  // --- View Helpers ---
  const getTitle = () => {
      switch(viewType) {
          case ViewType.Inbox: return 'Inbox';
          case ViewType.Today: return 'Today';
          case ViewType.Next7Days: return 'Next 7 Days';
          case ViewType.Search: return 'Search';
          case ViewType.Completed: return 'Completed';
          case ViewType.Trash: return 'Trash';
          case ViewType.All: return 'All';
          case ViewType.Notes: return 'Notes';
          case ViewType.Archive: return 'Archived';
          default: return lists.find(l => l.id === viewType)?.name || 'List';
      }
  };

  // --- Renderers ---

  if (viewType === ViewType.Notes) {
      return (
          <div className="flex-1 h-full bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden">
              {/* Header */}
              <div className="h-16 pt-safe flex items-center justify-between px-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0">
                  <div className="flex items-center gap-3">
                      {onMenuClick && <button onClick={onMenuClick} className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"><Menu size={20}/></button>}
                      <h1 className="text-xl font-bold text-slate-800 dark:text-white">Notes</h1>
                  </div>
                  <button onClick={() => onChangeView?.(ViewType.Search)} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"><Search size={20}/></button>
              </div>

              {/* Masonry Grid for Notes */}
              <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
                  <div className="columns-2 gap-2 space-y-2">
                      {filteredTasks.map(note => (
                          <div 
                              key={note.id} 
                              onClick={() => onSelectTask(note.id)}
                              className="break-inside-avoid rounded-2xl p-4 shadow-sm border border-black/5 dark:border-white/10 relative overflow-hidden group cursor-pointer hover:shadow-md transition-shadow"
                              style={{ backgroundColor: note.color || '#ffffff' }}
                          >
                              <NoteBackground themeId={note.backgroundImage || 'none'} className="opacity-50" />
                              <div className="relative z-10">
                                  {note.title && <h3 className="font-bold text-slate-900 dark:text-slate-800 mb-2">{note.title}</h3>}
                                  <div className="text-sm text-slate-700 dark:text-slate-800 line-clamp-[8] whitespace-pre-wrap">{note.description}</div>
                                  {note.attachments && note.attachments.length > 0 && (
                                      <div className="mt-3 rounded-lg overflow-hidden h-24 bg-black/10">
                                          {/* Simple preview of first attachment */}
                                          {note.attachments[0].type === 'image' && <img src={note.attachments[0].url} className="w-full h-full object-cover" />}
                                      </div>
                                  )}
                              </div>
                          </div>
                      ))}
                  </div>
              </div>

              {/* FAB */}
              <div className="absolute bottom-6 right-6 flex flex-col gap-3 z-30">
                  <button onClick={() => { setInputMode('text'); setShowInputSheet(true); }} className="w-14 h-14 bg-blue-600 rounded-2xl shadow-lg shadow-blue-500/30 flex items-center justify-center text-white hover:scale-105 transition-transform active:scale-95">
                      <Plus size={28} />
                  </button>
              </div>

              <TaskInputSheet 
                  isOpen={showInputSheet} 
                  onClose={() => setShowInputSheet(false)} 
                  onAddTask={onAddTask} 
                  lists={lists}
                  initialConfig={{ isNote: true }}
              />
          </div>
      );
  }

  // --- Default Task List View ---
  return (
    <div className="flex-1 h-full bg-slate-50 dark:bg-slate-950 flex flex-col relative overflow-hidden">
        {/* Header */}
        <div className="min-h-16 pt-safe flex items-center justify-between px-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0 z-20">
            <div className="flex items-center gap-3">
                {onMenuClick && (
                    <button onClick={onMenuClick} className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors">
                        <Menu size={20} />
                    </button>
                )}
                <h1 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">{getTitle()}</h1>
            </div>
            
            <div className="flex items-center gap-1">
                {viewType !== ViewType.Trash && (
                    <>
                        <button onClick={() => onChangeView?.(ViewType.Search)} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors">
                            <Search size={20} />
                        </button>
                        <button className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors">
                            <MoreVertical size={20} />
                        </button>
                    </>
                )}
            </div>
        </div>

        {/* Task List */}
        <div className="flex-1 overflow-y-auto px-4 pt-4 pb-24 custom-scrollbar">
            {filteredTasks.length === 0 && (
                <div className="flex flex-col items-center justify-center h-64 text-center opacity-60">
                    <div className="w-24 h-24 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
                        <Inbox size={48} className="text-slate-300 dark:text-slate-600" />
                    </div>
                    <p className="text-slate-500 dark:text-slate-400 font-medium">All clear! No tasks here.</p>
                </div>
            )}

            {filteredTasks.map(task => (
                <SwipeableTaskItem 
                    key={task.id}
                    task={task}
                    isSimplified={false}
                    onToggle={() => onToggleTask(task.id)}
                    onSelect={() => onSelectTask(task.id)}
                    onDelete={() => onDeleteTask && onDeleteTask(task.id)}
                    onMove={() => { /* Implement move logic */ }}
                    onDate={() => { /* Implement date picker logic */ }}
                />
            ))}
        </div>

        {/* Bottom Bar (FAB) */}
        {viewType !== ViewType.Trash && viewType !== ViewType.Archive && viewType !== ViewType.Completed && (
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-white via-white/90 to-transparent dark:from-slate-950 dark:via-slate-950/90 z-20 flex justify-between items-end pointer-events-none pb-safe">
                <div className="flex gap-4 pointer-events-auto">
                    {/* Quick Access Icons could go here */}
                </div>
                
                <div className="pointer-events-auto flex items-center gap-3">
                    {/* Voice Add */}
                    <button 
                        onClick={() => { setInputMode('voice'); setShowInputSheet(true); }}
                        className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full flex items-center justify-center shadow-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                    >
                        <Mic size={20} />
                    </button>
                    
                    {/* Main Add Button */}
                    <button 
                        onClick={() => { setInputMode('text'); setShowInputSheet(true); }}
                        className="w-14 h-14 bg-blue-600 rounded-2xl shadow-xl shadow-blue-500/30 flex items-center justify-center text-white hover:scale-105 transition-transform active:scale-95 group"
                    >
                        <Plus size={32} className="group-hover:rotate-90 transition-transform duration-300" />
                    </button>
                </div>
            </div>
        )}

        <TaskInputSheet 
            isOpen={showInputSheet}
            onClose={() => setShowInputSheet(false)}
            onAddTask={onAddTask}
            lists={lists}
            initialMode={inputMode}
            initialConfig={{ listId: viewType === ViewType.Inbox || viewType === ViewType.Today ? 'inbox' : (lists.find(l => l.id === viewType) ? viewType : 'inbox') }}
        />

        {selectionMode && (
            <SelectionToolbar 
                count={selectedIds.size}
                onClear={() => { setSelectionMode(false); setSelectedIds(new Set()); }}
                onArchive={() => { /* Implement batch archive */ }}
                onDelete={() => { /* Implement batch delete */ }}
                onColor={() => {}}
                onLabel={() => {}}
                onPin={() => {}}
            />
        )}
    </div>
  );
};

// Memoize the entire view to prevent re-rendering when unrelated App state changes
export default React.memo(TaskView);