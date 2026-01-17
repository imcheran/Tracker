import React, { useState, useRef, useEffect } from 'react';
import { Task, Priority, ViewType, List, AppSettings } from '../types';
import { 
  CheckCircle2, Plus, Inbox, Search, Layers, Archive, Sun, CalendarDays, Trash2, Menu,
  MoreVertical, Check, X, Notebook, Pin, Image as ImageIcon, ChevronDown,
  Palette, Clock, ListTodo, Hash, Lock, PenTool, Mic, Type, MousePointer2, Sparkles, Loader2, Users, LayoutGrid, List as ListIcon,
  Calendar, FolderInput, ArrowRight, Eye, EyeOff, Circle, Grid, LayoutList
} from 'lucide-react';
import { format, isSameDay, addDays, isBefore, isPast, isToday, isTomorrow } from 'date-fns';
import TaskInputSheet from './TaskInputSheet';
import { NoteBackground } from './NoteBackgrounds';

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

const SwipeableTaskItem: React.FC<SwipeableTaskItemProps> = ({ 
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
                        className="bg-red-500 text-white w-20 h-full flex items-center justify-center"
                    >
                        <Trash2 size={20} />
                    </button>
                </div>
            </div>

            {/* Task Content Layer */}
            <div 
                className="relative bg-white dark:bg-slate-900 p-4 rounded-xl shadow-sm border border-slate-100 dark:border-slate-800 flex items-start gap-3 transition-transform duration-200 ease-out z-10 active:scale-[0.98]"
                style={{ transform: `translateX(${offsetX}px)` }}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onClick={onSelect}
            >
                <button 
                    onClick={(e) => { e.stopPropagation(); onToggle(); }}
                    className={`mt-0.5 shrink-0 ${priorityColor[task.priority]}`}
                >
                    {task.isCompleted ? <CheckCircle2 size={22} className="text-slate-400" /> : <Circle size={22} />}
                </button>

                <div className="flex-1 min-w-0">
                    <div className={`text-base font-medium truncate ${task.isCompleted ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}>
                        {task.title}
                    </div>
                    
                    {!isSimplified && (
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                            {task.dueDate && (
                                <div className={`flex items-center gap-1 text-xs ${isOverdue ? 'text-red-500 font-bold' : 'text-blue-500 dark:text-blue-400'}`}>
                                    <Calendar size={12} />
                                    <span>
                                        {isToday(new Date(task.dueDate)) ? 'Today' : 
                                         isTomorrow(new Date(task.dueDate)) ? 'Tomorrow' : 
                                         format(new Date(task.dueDate), 'MMM d')}
                                    </span>
                                    {task.duration && <span className="text-slate-400">• {task.duration}m</span>}
                                </div>
                            )}
                            
                            {task.tags.length > 0 && (
                                <div className="flex items-center gap-1">
                                    {task.tags.map(tag => (
                                        <span key={tag} className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.5 rounded">#{tag}</span>
                                    ))}
                                </div>
                            )}

                            {task.description && (
                                <span className="text-xs text-slate-400 line-clamp-1 w-full mt-0.5">
                                    {task.description.replace(/<[^>]*>?/gm, '')}
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

// --- Note Item Component (Google Keep Style) ---
const NoteItem: React.FC<{ note: Task, onClick: () => void }> = ({ note, onClick }) => {
    const imageAttachment = note.attachments?.find(a => a.type === 'image' || a.type === 'drawing');
    const isDark = document.documentElement.classList.contains('dark');

    // Only render background if a color or theme is set
    const hasCustomBg = (note.color && note.color !== '#ffffff' && note.color !== '#0f172a') || (note.backgroundImage && note.backgroundImage !== 'none');

    return (
        <div 
            onClick={onClick}
            className={`
                break-inside-avoid mb-4 rounded-2xl overflow-hidden hover:shadow-md transition-shadow cursor-pointer flex flex-col group relative
                ${!hasCustomBg ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800' : 'border border-transparent'}
            `}
            style={{ 
                backgroundColor: note.color !== '#ffffff' ? note.color : undefined 
            }}
        >
            {/* Background Theme Pattern if present */}
            {note.backgroundImage && note.backgroundImage !== 'none' && (
                <NoteBackground themeId={note.backgroundImage} isDark={isDark} className="opacity-50" />
            )}

            {/* Image Attachment Header */}
            {imageAttachment && (
                <div className="w-full h-40 overflow-hidden relative z-10">
                    <img src={imageAttachment.url} alt="attachment" className="w-full h-full object-cover" />
                </div>
            )}
            
            <div className="p-4 flex flex-col gap-2 relative z-10">
                {note.title && (
                    <h3 className={`font-bold text-lg leading-tight ${note.isCompleted ? 'line-through text-slate-500' : 'text-slate-800 dark:text-slate-100'} ${!hasCustomBg ? 'dark:text-white' : ''}`}>
                        {note.title}
                    </h3>
                )}
                
                {note.description && (
                    <div 
                        className={`text-sm line-clamp-[8] whitespace-pre-wrap font-medium ${hasCustomBg ? 'text-slate-800/80 dark:text-slate-900/80' : 'text-slate-600 dark:text-slate-300'}`}
                        dangerouslySetInnerHTML={{ __html: note.description }}
                    />
                )}

                {note.subtasks && note.subtasks.length > 0 && (
                    <div className="space-y-1 mt-1">
                        {note.subtasks.slice(0, 4).map(st => (
                            <div key={st.id} className="flex items-center gap-2">
                                <div className={`w-3 h-3 rounded border ${st.isCompleted ? 'bg-slate-400 border-slate-400' : 'border-slate-400'}`} />
                                <span className={`text-xs ${st.isCompleted ? 'line-through text-slate-500' : 'text-slate-700'} ${!hasCustomBg ? 'dark:text-slate-300' : ''}`}>{st.title}</span>
                            </div>
                        ))}
                        {note.subtasks.length > 4 && <div className="text-xs text-slate-500 font-medium">+{note.subtasks.length - 4} more items</div>}
                    </div>
                )}

                {/* Footer: Tags & Date */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                    {note.tags.map(tag => (
                        <span key={tag} className="px-2 py-0.5 bg-black/5 dark:bg-white/10 rounded-full text-[10px] font-bold text-slate-600 dark:text-slate-300">
                            #{tag}
                        </span>
                    ))}
                    {note.isPinned && (
                        <div className="absolute top-3 right-3 text-slate-400">
                            <Pin size={16} fill="currentColor" />
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const TaskView: React.FC<TaskViewProps> = ({ 
    tasks, lists, viewType, searchQuery, onToggleTask, onAddTask, onUpdateTask, onSelectTask, onDeleteTask, onMenuClick 
}) => {
  const [showInputSheet, setShowInputSheet] = useState(false);
  const [isSimplifiedView, setIsSimplifiedView] = useState(false);
  const [isGridView, setIsGridView] = useState(true); // Toggle for Notes view
  
  // Move Task State
  const [taskToMove, setTaskToMove] = useState<string | null>(null);
  
  // Date Edit State
  const [taskToEditDate, setTaskToEditDate] = useState<Task | undefined>(undefined);

  // Determine if we are in "Notes" mode
  const isNotesView = viewType === ViewType.Notes;

  // Filter Logic
  const filteredTasks = tasks.filter(task => {
      if (task.isDeleted) return false;
      
      const matchesSearch = searchQuery 
        ? (task.title.toLowerCase().includes(searchQuery.toLowerCase()) || task.description?.toLowerCase().includes(searchQuery.toLowerCase()))
        : true;

      if (!matchesSearch) return false;
      
      const today = new Date();
      
      // Special View: Notes (Strict Separation)
      if (isNotesView) {
          return task.isNote === true;
      }

      // If NOT in Notes view/Search/Trash/All, generally hide notes from task lists unless "Inbox" if you want notes there (Keep usually separates them)
      // Decision: Hide notes from standard task lists to keep them clean as requested ("setup separately")
      if (task.isNote && viewType !== ViewType.All && viewType !== ViewType.Trash && viewType !== ViewType.Search && viewType !== ViewType.Tags) {
          return false;
      }
      
      switch (viewType) {
          case ViewType.Inbox: return task.listId === 'inbox' && !task.isCompleted && !task.isEvent;
          case ViewType.Today: return task.dueDate && isSameDay(new Date(task.dueDate), today) && !task.isCompleted;
          case ViewType.Next7Days: return task.dueDate && isBefore(new Date(task.dueDate), addDays(today, 7)) && !task.isCompleted;
          case ViewType.Completed: return task.isCompleted;
          case ViewType.All: return !task.isCompleted;
          case ViewType.Trash: return false; 
          case ViewType.Tags: return true; // Handled by parent usually, but good fallback
          case ViewType.Search: return true;
          default: return task.listId === viewType && !task.isCompleted;
      }
  }).sort((a, b) => {
      if (isNotesView) {
          // Notes: Pinned first, then Recent first
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          return (new Date(b.updatedAt || b.createdAt || 0).getTime()) - (new Date(a.updatedAt || a.createdAt || 0).getTime());
      }
      // Tasks: Priority then Date
      if (a.priority !== b.priority) return b.priority - a.priority;
      if (a.dueDate && b.dueDate) return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      return 0;
  });

  const getHeaderTitle = () => {
      if (searchQuery) return 'Search';
      switch (viewType) {
          case ViewType.Inbox: return 'Inbox';
          case ViewType.Today: return 'Today';
          case ViewType.Next7Days: return 'Next 7 Days';
          case ViewType.All: return 'All Tasks';
          case ViewType.Completed: return 'Completed';
          case ViewType.Notes: return 'Notes';
          default: return lists.find(l => l.id === viewType)?.name || 'Tasks';
      }
  };

  const pinnedNotes = isNotesView ? filteredTasks.filter(t => t.isPinned) : [];
  const otherNotes = isNotesView ? filteredTasks.filter(t => !t.isPinned) : [];

  return (
    <div className="h-full flex flex-col bg-slate-50 dark:bg-slate-950 relative overflow-hidden">
        {/* Header */}
        <div className="h-16 pt-safe flex items-center justify-between px-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0 sticky top-0 z-20">
            <div className="flex items-center gap-3">
                <button onClick={onMenuClick} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                    <Menu size={20} />
                </button>
                {/* Keep-like Search Bar style for Notes View */}
                {isNotesView ? (
                    <div className="flex-1 text-xl font-bold text-slate-800 dark:text-white">Keep Notes</div>
                ) : (
                    <h1 className="text-2xl font-bold text-slate-800 dark:text-white" style={{ color: viewType !== ViewType.Inbox && viewType !== ViewType.Today && !isNotesView ? lists.find(l => l.id === viewType)?.color : undefined }}>
                        {getHeaderTitle()}
                    </h1>
                )}
            </div>
            
            <div className="flex items-center gap-1">
                {isNotesView ? (
                    <button 
                        onClick={() => setIsGridView(!isGridView)}
                        className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                    >
                        {isGridView ? <LayoutList size={20} /> : <Grid size={20} />}
                    </button>
                ) : (
                    <button 
                        onClick={() => setIsSimplifiedView(!isSimplifiedView)}
                        className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-full transition-colors"
                    >
                        {isSimplifiedView ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                )}
                <button className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                    <MoreVertical size={20} />
                </button>
            </div>
        </div>

        {/* List / Grid Area */}
        <div className="flex-1 overflow-y-auto custom-scrollbar pb-24">
            {filteredTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-center p-4 mt-10">
                    <div className="w-32 h-32 mb-6 opacity-50 flex items-center justify-center bg-slate-100 dark:bg-slate-900 rounded-full">
                        {isNotesView ? <Notebook size={48} className="text-slate-300"/> : <Inbox size={48} className="text-slate-300"/>}
                    </div>
                    <p className="text-slate-500 font-medium text-lg">
                        {isNotesView ? "Notes you add appear here" : "All clear! No tasks here."}
                    </p>
                </div>
            ) : (
                isNotesView ? (
                    <div className="p-4 space-y-6">
                        {/* Pinned Notes Section */}
                        {pinnedNotes.length > 0 && (
                            <div className="space-y-2">
                                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">Pinned</div>
                                <div className={`${isGridView ? 'columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4' : 'flex flex-col space-y-3'}`}>
                                    {pinnedNotes.map(note => (
                                        <NoteItem key={note.id} note={note} onClick={() => onSelectTask(note.id)} />
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Other Notes Section */}
                        {otherNotes.length > 0 && (
                            <div className="space-y-2">
                                {pinnedNotes.length > 0 && <div className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">Others</div>}
                                <div className={`${isGridView ? 'columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4' : 'flex flex-col space-y-3'}`}>
                                    {otherNotes.map(note => (
                                        <NoteItem key={note.id} note={note} onClick={() => onSelectTask(note.id)} />
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    // Standard List for Tasks
                    <div className="space-y-1 p-4">
                        {filteredTasks.map(task => (
                            <SwipeableTaskItem 
                                key={task.id}
                                task={task}
                                isSimplified={isSimplifiedView}
                                onToggle={() => onToggleTask(task.id)}
                                onSelect={() => onSelectTask(task.id)}
                                onDelete={() => onDeleteTask?.(task.id)}
                                onMove={() => setTaskToMove(task.id)}
                                onDate={() => setTaskToEditDate(task)}
                            />
                        ))}
                    </div>
                )
            )}
        </div>

        {/* Floating Add Button */}
        {/* For Notes: Multi-option FAB or just simple Plus that opens Note Editor */}
        <div className="absolute bottom-6 right-6 z-30 mb-safe">
            <button 
                onClick={() => setShowInputSheet(true)}
                className={`
                    w-14 h-14 rounded-2xl shadow-xl flex items-center justify-center transition-all active:scale-95
                    ${isNotesView 
                        ? 'bg-gradient-to-br from-amber-200 to-yellow-400 text-slate-900 shadow-orange-500/20' 
                        : 'bg-blue-600 text-white shadow-blue-600/30 hover:bg-blue-700'
                    }
                `}
            >
                <Plus size={28} />
            </button>
        </div>

        {/* Task/Note Input Sheet */}
        <TaskInputSheet 
            isOpen={showInputSheet}
            onClose={() => setShowInputSheet(false)}
            onAddTask={onAddTask}
            lists={lists}
            // If in Notes view, force 'isNote' to true. Otherwise smart detect or list default.
            initialConfig={{ 
                listId: (!isNotesView && viewType !== ViewType.Inbox && viewType !== ViewType.Today && viewType !== ViewType.Next7Days && viewType !== ViewType.Completed) ? viewType : 'inbox',
                isNote: isNotesView 
            }}
        />

        {/* Date Edit Sheet (For Tasks) */}
        <TaskInputSheet 
            isOpen={!!taskToEditDate}
            onClose={() => setTaskToEditDate(undefined)}
            onAddTask={(updatedTask) => { onUpdateTask(updatedTask); setTaskToEditDate(undefined); }} 
            lists={lists}
            existingTask={taskToEditDate}
            activePicker='date'
        />

        {/* Move Task Dialog */}
        {taskToMove && (
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={() => setTaskToMove(null)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-xs rounded-2xl shadow-2xl overflow-hidden animate-in scale-in zoom-in-95" onClick={e => e.stopPropagation()}>
                    <div className="p-4 border-b border-slate-100 dark:border-slate-800">
                        <h3 className="font-bold text-slate-800 dark:text-white">Move Task To...</h3>
                    </div>
                    <div className="max-h-[300px] overflow-y-auto">
                        {[{id: 'inbox', name: 'Inbox', color: '#3b82f6'}, ...lists].map(list => (
                            <button 
                                key={list.id}
                                onClick={() => {
                                    const task = tasks.find(t => t.id === taskToMove);
                                    if (task) onUpdateTask({ ...task, listId: list.id });
                                    setTaskToMove(null);
                                }}
                                className="w-full flex items-center gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                            >
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: list.color }} />
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{list.name}</span>
                                {tasks.find(t => t.id === taskToMove)?.listId === list.id && <Check size={16} className="ml-auto text-blue-500" />}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};

export default TaskView;