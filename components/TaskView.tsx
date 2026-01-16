
import React, { useState, useRef, useEffect } from 'react';
import { Task, Priority, ViewType, List, AppSettings } from '../types';
import { 
  CheckCircle2, Plus, Inbox, Search, Layers, Archive, Sun, CalendarDays, Trash2, Menu,
  MoreVertical, Check, X, Notebook, Pin, Image as ImageIcon, ChevronDown,
  Palette, Clock, ListTodo, Hash, Lock, PenTool, Mic, Type, MousePointer2, Sparkles, Loader2, Users, LayoutGrid, List as ListIcon,
  Calendar, FolderInput, ArrowRight
} from 'lucide-react';
import { format, isSameDay, addDays, isBefore } from 'date-fns';
import TaskInputSheet from './TaskInputSheet';
import SelectionToolbar from './SelectionToolbar';
import { NoteBackground } from './NoteBackgrounds';
import { generateMagicList } from '../services/aiService';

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

// Define NoteCard outside to prevent re-creation on every render
interface NoteCardProps {
  note: Task;
  isSelected: boolean;
  isDarkMode: boolean;
  isGridView: boolean;
  onToggleSelection: (id: string) => void;
  onNoteClick: (note: Task) => void;
  index: number;
}

const NoteCard: React.FC<NoteCardProps> = ({ 
  note, isSelected, isDarkMode, isGridView, onToggleSelection, onNoteClick, index 
}) => (
    <div 
        onClick={() => onNoteClick(note)}
        onContextMenu={(e) => { e.preventDefault(); onToggleSelection(note.id); }}
        className={`relative p-4 rounded-2xl border transition-all duration-300 cursor-pointer hover:shadow-xl active:scale-[0.98] group flex flex-col overflow-hidden break-inside-avoid mb-4 stagger-appear ${isSelected ? 'ring-2 ring-blue-500 border-blue-500' : 'border-slate-200 dark:border-slate-800'}`}
        style={{ 
            backgroundColor: note.color || (isDarkMode ? '#0f172a' : '#ffffff'),
            animationDelay: `${Math.min(index * 50, 600)}ms`
        }}
    >
        <NoteBackground themeId={note.backgroundImage || 'none'} isDark={isDarkMode} />

        {note.isPinned && <Pin size={14} className="absolute top-3 right-3 text-slate-400 rotate-45 z-10" fill="currentColor"/>}
        {note.isLocked && <Lock size={18} className="absolute inset-0 m-auto text-slate-400 opacity-20 z-10" />}
        
        <div className="relative z-10 flex flex-col h-full">
            {note.attachments && note.attachments.length > 0 && (
                <div className={`flex gap-0.5 mb-3 rounded-xl overflow-hidden -mx-1 -mt-1 ${isGridView ? 'h-24' : 'h-48'}`}>
                    {note.attachments.slice(0, 3).map((att) => (
                        <div key={att.id} className="flex-1 bg-black/5">
                            <img src={att.url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                        </div>
                    ))}
                </div>
            )}

            {note.title && <h3 className={`font-bold mb-1.5 truncate ${note.isLocked ? 'blur-sm select-none' : 'text-slate-900 dark:text-white'}`}>{note.title}</h3>}
            <p className={`text-sm line-clamp-6 flex-1 ${note.isLocked ? 'blur-md select-none' : 'text-slate-700 dark:text-slate-300'} ${!note.title ? 'font-medium text-base' : ''}`}>
                {note.description}
            </p>

            <div className="mt-4 flex items-center gap-2 flex-wrap empty:mt-0">
                {note.collaborators && note.collaborators.length > 0 && (
                    <div className="flex items-center gap-1 px-2 py-0.5 bg-black/5 rounded-full text-[9px] font-bold uppercase tracking-widest text-slate-500">
                        <Users size={10} /> {note.collaborators.length + 1}
                    </div>
                )}
                {note.reminder && (
                    <div className="flex items-center gap-1 px-2 py-0.5 bg-black/5 rounded-full text-[9px] font-bold uppercase tracking-widest text-slate-500">
                        <Clock size={10} /> {format(new Date(note.reminder), 'MMM d')}
                    </div>
                )}
                {note.tags && note.tags.length > 0 && (
                    <div className="flex items-center gap-1 px-2 py-0.5 bg-black/5 rounded-full text-[9px] font-bold uppercase tracking-widest text-blue-600">
                        <Hash size={10} /> {note.tags[0]}
                    </div>
                )}
            </div>
        </div>

        {/* Multi-select checkmark indicator */}
        {isSelected && (
            <div className="absolute top-2 left-2 bg-blue-500 text-white rounded-full p-0.5 z-20 animate-pop">
                <Check size={14} strokeWidth={4} />
            </div>
        )}
    </div>
);

// Swipeable Task Item Component
interface SwipeableTaskItemProps {
    task: Task;
    isSelected: boolean;
    lists: List[];
    onToggle: () => void;
    onSelect: () => void;
    onDelete: () => void;
    onPin: () => void;
    onDate: () => void;
    onMove: () => void;
}

const SwipeableTaskItem: React.FC<SwipeableTaskItemProps> = ({ 
    task, isSelected, lists, onToggle, onSelect, onDelete, onPin, onDate, onMove 
}) => {
    const [offset, setOffset] = useState(0);
    const [isSwiping, setIsSwiping] = useState(false);
    const startX = useRef(0);
    
    // Thresholds
    const SWIPE_THRESHOLD = 50; // Distance to snap open
    const MAX_LEFT_OFFSET = 160; // Max drag distance right (reveals left buttons)
    const MAX_RIGHT_OFFSET = -110; // Max drag distance left (reveals right buttons)

    const handleTouchStart = (e: React.TouchEvent) => {
        startX.current = e.touches[0].clientX;
        setIsSwiping(true);
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isSwiping) return;
        const currentX = e.touches[0].clientX;
        const diff = currentX - startX.current;
        
        // Limit swipe range visually during drag
        if (diff > MAX_LEFT_OFFSET + 20) setOffset(MAX_LEFT_OFFSET + 20);
        else if (diff < MAX_RIGHT_OFFSET - 20) setOffset(MAX_RIGHT_OFFSET - 20);
        else setOffset(diff);
    };

    const handleTouchEnd = () => {
        setIsSwiping(false);
        // Snap logic based on offset
        if (offset > SWIPE_THRESHOLD) setOffset(MAX_LEFT_OFFSET); // Snap open right (Left actions)
        else if (offset < -SWIPE_THRESHOLD) setOffset(MAX_RIGHT_OFFSET); // Snap open left (Right actions)
        else setOffset(0); // Snap closed
    };

    useEffect(() => {
        setOffset(0);
    }, [task.isCompleted, task.isDeleted]);

    return (
        <div className="relative overflow-hidden mb-1 rounded-xl select-none group touch-pan-y h-[52px]">
            {/* Left Actions (Revealed on Swipe Right - dragging finger to right) */}
            <div className="absolute inset-y-0 left-0 flex items-center bg-white dark:bg-slate-900 rounded-xl z-0" style={{ width: `${MAX_LEFT_OFFSET}px` }}>
                <div className="flex h-full w-full">
                    <button onClick={(e) => { e.stopPropagation(); onMove(); setOffset(0); }} className="flex-1 bg-blue-500 text-white flex flex-col items-center justify-center active:bg-blue-600 transition-colors">
                        <FolderInput size={16} />
                        <span className="text-[8px] font-bold mt-0.5">Move</span>
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onDelete(); setOffset(0); }} className="flex-1 bg-red-500 text-white flex flex-col items-center justify-center active:bg-red-600 transition-colors">
                        <Trash2 size={16} />
                        <span className="text-[8px] font-bold mt-0.5">Delete</span>
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onDate(); setOffset(0); }} className="flex-1 bg-orange-500 text-white flex flex-col items-center justify-center active:bg-orange-600 transition-colors">
                        <Calendar size={16} />
                        <span className="text-[8px] font-bold mt-0.5">Date</span>
                    </button>
                </div>
            </div>

            {/* Right Actions (Revealed on Swipe Left - dragging finger to left) */}
            <div className="absolute inset-y-0 right-0 flex items-center justify-end bg-white dark:bg-slate-900 rounded-xl z-0" style={{ width: `${Math.abs(MAX_RIGHT_OFFSET)}px` }}>
                <div className="flex h-full w-full">
                    <button onClick={(e) => { e.stopPropagation(); onPin(); setOffset(0); }} className="flex-1 bg-yellow-500 text-white flex flex-col items-center justify-center active:bg-yellow-600 transition-colors">
                        <Pin size={16} />
                        <span className="text-[8px] font-bold mt-0.5">{task.isPinned ? 'Unpin' : 'Pin'}</span>
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onToggle(); setOffset(0); }} className="flex-1 bg-green-500 text-white flex flex-col items-center justify-center active:bg-green-600 transition-colors">
                        <CheckCircle2 size={16} />
                        <span className="text-[8px] font-bold mt-0.5">{task.isCompleted ? 'Undo' : 'Done'}</span>
                    </button>
                </div>
            </div>

            {/* Main Content */}
            <div 
                onClick={onSelect}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                className={`relative bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 px-3 py-2 rounded-xl shadow-sm flex items-center gap-3 h-full transition-transform duration-300 ease-out z-10 ${isSelected ? 'ring-2 ring-blue-500' : ''}`}
                style={{ 
                    transform: `translateX(${offset}px)`,
                    transition: isSwiping ? 'none' : 'transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)'
                }}
            >
                <button onClick={(e) => { e.stopPropagation(); onToggle(); }} className={`w-4 h-4 rounded border flex items-center justify-center transition-all shrink-0 ${task.isCompleted ? 'bg-blue-500 border-blue-500 text-white' : 'border-slate-300 dark:border-slate-600 hover:border-blue-400'}`}>
                    {task.isCompleted && <Check size={10} strokeWidth={4}/>}
                </button>
                
                <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <div className="flex items-center gap-2">
                        <div className={`text-xs font-semibold truncate transition-all ${task.isCompleted ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>{task.title}</div>
                        {task.isPinned && <Pin size={10} className="text-orange-500 rotate-45 shrink-0" fill="currentColor"/>}
                    </div>
                    
                    {(task.dueDate || task.tags?.length > 0 || task.listId !== 'inbox') && (
                        <div className="flex items-center gap-2 mt-0.5 text-[9px] font-bold text-slate-400 uppercase tracking-wide leading-none">
                            {task.dueDate && <span className={isBefore(new Date(task.dueDate), new Date()) && !task.isCompleted ? "text-red-500" : ""}>{format(task.dueDate, 'MMM d')}</span>}
                            {task.tags?.length > 0 && <span className="text-blue-500">#{task.tags[0]}</span>}
                            {task.listId !== 'inbox' && (
                                <div className="flex items-center gap-1">
                                    <div className="w-1 h-1 rounded-full" style={{ backgroundColor: lists.find(l => l.id === task.listId)?.color }}/>
                                    <span>{lists.find(l => l.id === task.listId)?.name}</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                
                {/* Priority Indicator Line */}
                <div className={`w-0.5 h-6 rounded-full ${task.priority === Priority.High ? 'bg-red-500' : task.priority === Priority.Medium ? 'bg-yellow-500' : task.priority === Priority.Low ? 'bg-blue-500' : 'bg-transparent'}`} />
            </div>
        </div>
    );
};

const TaskView: React.FC<TaskViewProps> = ({ 
    tasks, lists, viewType, searchQuery, 
    onToggleTask, onAddTask, onUpdateTask, onSelectTask, onDeleteTask, onMenuClick, settings
}) => {
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isGridView, setIsGridView] = useState(true);
  const [noteFilter, setNoteFilter] = useState<'active' | 'archive' | 'trash'>('active');
  const [showNoteFilterMenu, setShowNoteFilterMenu] = useState(false);
  
  const [isNoteInputExpanded, setIsNoteInputExpanded] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [noteInputTitle, setNoteInputTitle] = useState('');
  const [noteInputContent, setNoteInputContent] = useState('');
  const [noteInputColor, setNoteInputColor] = useState('#ffffff');
  const [noteInputTheme, setNoteInputTheme] = useState('none');
  const [noteInputIsPinned, setNoteInputIsPinned] = useState(false);
  const [noteInputAttachments, setNoteInputAttachments] = useState<Task['attachments']>([]);
  const [noteInputIsArchived, setNoteInputIsArchived] = useState(false);
  const [noteInputSubtasks, setNoteInputSubtasks] = useState<Task['subtasks']>([]);
  
  const noteInputRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingUnlockId, setPendingUnlockId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');

  // Get current system theme
  const isDarkMode = document.documentElement.classList.contains('dark');

  const toggleSelection = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      if (next.size === 0) setIsSelectMode(false);
      else setIsSelectMode(true);
      return next;
    });
  };

  useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
          if (noteInputRef.current && !noteInputRef.current.contains(event.target as Node)) {
              if (isNoteInputExpanded && !isAiLoading) handleSaveNoteInput();
          }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isNoteInputExpanded, noteInputTitle, noteInputContent, noteInputColor, noteInputIsPinned, noteInputAttachments, noteInputIsArchived, isAiLoading, noteInputSubtasks, noteInputTheme]);

  const handleSaveNoteInput = () => {
      if (noteInputTitle.trim() || noteInputContent.trim() || noteInputAttachments.length > 0 || noteInputSubtasks.length > 0) {
          onAddTask({
              id: Date.now().toString(),
              title: noteInputTitle,
              description: noteInputContent,
              isNote: true,
              color: noteInputColor,
              backgroundImage: noteInputTheme,
              isPinned: noteInputIsPinned,
              isCompleted: false,
              priority: Priority.None,
              listId: 'inbox',
              tags: [],
              subtasks: noteInputSubtasks,
              attachments: noteInputAttachments,
              isArchived: noteInputIsArchived,
              createdAt: new Date(),
              updatedAt: new Date()
          });
      }
      setIsNoteInputExpanded(false);
      setNoteInputTitle('');
      setNoteInputContent('');
      setNoteInputColor('#ffffff');
      setNoteInputTheme('none');
      setNoteInputIsPinned(false);
      setNoteInputAttachments([]);
      setNoteInputSubtasks([]);
      setNoteInputIsArchived(false);
  };

  const handleMagicList = async () => {
      const query = noteInputTitle || noteInputContent;
      if (!query.trim()) return;
      setIsAiLoading(true);
      try {
          const result = await generateMagicList(query);
          if (result.items.length > 0) {
              setNoteInputTitle(result.title);
              setNoteInputSubtasks(result.items.map((item, i) => ({
                  id: `ai-${Date.now()}-${i}`,
                  title: item,
                  isCompleted: false
              })));
          }
      } catch (err) { console.error(err); } finally { setIsAiLoading(false); }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64String = reader.result as string;
              setNoteInputAttachments(prev => [...prev, {
                  id: Date.now().toString(),
                  title: file.name,
                  type: 'image',
                  url: base64String
              }]);
          };
          reader.readAsDataURL(file);
      }
  };

  const handleNoteClick = (note: Task) => {
      if (isSelectMode) toggleSelection(note.id);
      else if (note.isLocked) { setPendingUnlockId(note.id); setPinInput(''); }
      else onSelectTask(note.id);
  };

  const handleUnlock = () => {
      if (settings?.security?.pin && pinInput === settings.security.pin) {
          if (pendingUnlockId) { onSelectTask(pendingUnlockId); setPendingUnlockId(null); }
      } else { alert("Incorrect PIN"); setPinInput(''); }
  };

  const handleBulkArchive = () => {
      selectedIds.forEach(id => {
          const task = tasks.find(t => t.id === id);
          if (task) onUpdateTask({ ...task, isArchived: true });
      });
      setSelectedIds(new Set());
      setIsSelectMode(false);
  };

  const handleBulkDelete = () => {
      if (!confirm(`Delete ${selectedIds.size} items?`)) return;
      selectedIds.forEach(id => onDeleteTask?.(id));
      setSelectedIds(new Set());
      setIsSelectMode(false);
  };

  const filteredTasks = tasks.filter(task => {
    if (task.isEvent) return false;
    
    // Global filter: Notes are handled separately
    if (viewType === ViewType.Notes) {
        if (task.isDeleted) return noteFilter === 'trash';
        if (!task.isNote) return false;
        
        if (noteFilter === 'active') return !task.isArchived;
        if (noteFilter === 'archive') return task.isArchived;
        return false;
    }

    if (task.isNote) return false;

    // View specific filtering
    if (viewType === ViewType.Search) {
        if (!searchQuery || task.isDeleted) return false; 
        const query = searchQuery.toLowerCase();
        return (task.title || '').toLowerCase().includes(query) || 
               (task.description || '').toLowerCase().includes(query) ||
               (task.tags || []).some(t => t.toLowerCase().includes(query));
    }

    if (viewType === ViewType.Trash) return (task.isDeleted || task.isWontDo);
    if (viewType === ViewType.Archive) return task.isArchived;
    
    // Explicit Completed View
    if (viewType === ViewType.Completed) {
        return task.isCompleted && !task.isDeleted && !task.isArchived;
    }

    // For all other views (Inbox, Today, etc.), HIDE completed tasks
    if (task.isCompleted || task.isDeleted || task.isArchived) return false;
    if (task.isWontDo) return false;

    const today = new Date();
    if (viewType === ViewType.Inbox) return task.listId === 'inbox';
    if (viewType === ViewType.Today) return task.dueDate && isSameDay(new Date(task.dueDate), today);
    if (viewType === ViewType.Next7Days) {
      const nextWeek = addDays(today, 7);
      return task.dueDate && !isBefore(new Date(task.dueDate), today) && !isBefore(nextWeek, new Date(task.dueDate));
    }
    return task.listId === viewType;
  });

  const pinnedNotes = filteredTasks.filter(t => t.isPinned && t.isNote);
  const otherNotes = filteredTasks.filter(t => !t.isPinned && t.isNote);

  const getHeaderInfo = () => {
    switch (viewType) {
        case ViewType.Inbox: return { title: "Inbox", icon: <Inbox size={22} className="text-blue-500"/>, subtitle: "Keep it clear" };
        case ViewType.Today: return { title: "Today", icon: <Sun size={22} className="text-orange-500"/>, subtitle: format(new Date(), 'EEEE, MMM d') };
        case ViewType.Next7Days: return { title: "Next 7 Days", icon: <CalendarDays size={22} className="text-purple-500"/>, subtitle: "Keep the momentum" };
        case ViewType.Search: return { title: "Search", icon: <Search size={22} className="text-slate-400"/>, subtitle: `Results for "${searchQuery}"` };
        case ViewType.Notes: return { title: "Notes", icon: <Notebook size={22} className="text-yellow-600"/>, subtitle: noteFilter.charAt(0).toUpperCase() + noteFilter.slice(1) };
        case ViewType.Trash: return { title: "Trash", icon: <Trash2 size={22} className="text-slate-400"/>, subtitle: "Items are kept for 30 days" };
        case ViewType.Archive: return { title: "Archive", icon: <Archive size={22} className="text-slate-400"/>, subtitle: "Completed projects" };
        case ViewType.Completed: return { title: "Completed", icon: <CheckCircle2 size={22} className="text-green-500"/>, subtitle: "Accomplished tasks" };
        default: {
            const list = lists.find(l => l.id === viewType);
            return { title: list?.name || "Tasks", icon: <Layers size={22} style={{color: list?.color}}/>, subtitle: "Custom List" };
        }
    }
  };

  const header = getHeaderInfo();

  return (
    <div className="flex-1 flex flex-col h-full bg-white dark:bg-slate-950 overflow-hidden relative">
      <div className="h-16 flex items-center justify-between px-6 border-b border-slate-100 dark:border-slate-800 shrink-0 sticky top-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md z-20 transition-all">
          <div className="flex items-center gap-4">
              <button onClick={onMenuClick} className="md:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full">
                  <Menu size={20} />
              </button>
              <div className="flex items-center gap-3">
                  <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl">{header.icon}</div>
                  <div>
                      <h1 className="text-xl font-bold text-slate-900 dark:text-white leading-none">{header.title}</h1>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">{header.subtitle}</p>
                  </div>
              </div>
          </div>
          
          <div className="flex items-center gap-1">
              {viewType === ViewType.Notes && (
                  <>
                      <button 
                        onClick={() => setIsGridView(!isGridView)}
                        className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors active:scale-95"
                        title={isGridView ? "List view" : "Grid view"}
                      >
                          {isGridView ? <ListIcon size={20} /> : <LayoutGrid size={20} />}
                      </button>
                      <button onClick={() => setShowNoteFilterMenu(!showNoteFilterMenu)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full relative active:scale-95">
                          <MoreVertical size={20} />
                          {showNoteFilterMenu && (
                              <div className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-100 dark:border-slate-800 z-30 py-1 overflow-hidden animate-in zoom-in-95">
                                  {(['active', 'archive', 'trash'] as const).map(f => (
                                      <button key={f} onClick={() => { setNoteFilter(f); setShowNoteFilterMenu(false); }} className={`w-full text-left px-4 py-3 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${noteFilter === f ? 'text-blue-600' : 'text-slate-600 dark:text-slate-300'}`}>
                                          {f.charAt(0).toUpperCase() + f.slice(1)} Notes
                                      </button>
                                  ))}
                              </div>
                          )}
                      </button>
                  </>
              )}
          </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-6 space-y-2 md:space-y-4 pb-32">
          {viewType === ViewType.Notes && noteFilter === 'active' && !isSelectMode && (
              <div ref={noteInputRef} className={`w-full max-w-xl mx-auto rounded-2xl shadow-sm border transition-all duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${isNoteInputExpanded ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 p-4 shadow-xl scale-[1.01]' : 'bg-slate-50 dark:bg-slate-900 border-transparent p-2 cursor-text hover:shadow-md'}`} style={{ backgroundColor: isNoteInputExpanded ? noteInputColor : undefined }} onClick={() => !isNoteInputExpanded && setIsNoteInputExpanded(true)}>
                  {isNoteInputExpanded && <NoteBackground themeId={noteInputTheme} isDark={isDarkMode} />}
                  {isNoteInputExpanded ? (
                      <div className="space-y-4 relative z-10 animate-fade-in">
                          <div className="flex justify-between items-center">
                              <input value={noteInputTitle} onChange={(e) => setNoteInputTitle(e.target.value)} placeholder="Title" className="flex-1 bg-transparent text-lg font-bold outline-none text-slate-800 dark:text-white placeholder:text-slate-400" />
                              <button onClick={() => setNoteInputIsPinned(!noteInputIsPinned)} className={`p-2 rounded-full transition-colors ${noteInputIsPinned ? 'text-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}><Pin size={20} fill={noteInputIsPinned ? 'currentColor' : 'none'} /></button>
                          </div>
                          <textarea autoFocus value={noteInputContent} onChange={(e) => setNoteInputContent(e.target.value)} placeholder="Take a note..." className="w-full bg-transparent text-base outline-none text-slate-700 dark:text-slate-200 min-h-[120px] resize-none placeholder:text-slate-400" />
                          <div className="flex items-center justify-between pt-2">
                              <div className="flex items-center gap-1">
                                  <button onClick={() => fileInputRef.current?.click()} className="p-2 text-slate-500 hover:bg-black/5 rounded-lg transition-colors"><ImageIcon size={18}/></button>
                                  <button onClick={handleMagicList} className="p-2 text-purple-500 hover:bg-purple-50 rounded-lg transition-colors" title="AI Magic List">{isAiLoading ? <Loader2 size={18} className="animate-spin"/> : <Sparkles size={18}/>}</button>
                                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload}/>
                              </div>
                              <button onClick={handleSaveNoteInput} className="px-6 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold rounded-xl text-sm transition-all hover:shadow-lg active:scale-95">Close</button>
                          </div>
                      </div>
                  ) : (
                      <div className="flex items-center justify-between px-4 py-2">
                          <span className="text-slate-400 font-medium text-sm">Take a note...</span>
                          <div className="flex items-center gap-2 text-slate-400"><CheckCircle2 size={20} /><PenTool size={20} /><ImageIcon size={20} /></div>
                      </div>
                  )}
              </div>
          )}

          {viewType === ViewType.Notes && noteFilter === 'active' ? (
              <div className="space-y-8">
                  {pinnedNotes.length > 0 && (
                      <section>
                          <h2 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-4 px-1">Pinned</h2>
                          <div className={isGridView ? "columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4" : "space-y-3 max-w-2xl mx-auto"}>
                              {pinnedNotes.map((note, i) => (
                                <NoteCard 
                                    key={note.id} 
                                    index={i}
                                    note={note} 
                                    isSelected={selectedIds.has(note.id)} 
                                    isDarkMode={isDarkMode}
                                    isGridView={isGridView}
                                    onToggleSelection={toggleSelection}
                                    onNoteClick={handleNoteClick}
                                />
                              ))}
                          </div>
                      </section>
                  )}
                  <section>
                      {pinnedNotes.length > 0 && <h2 className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mb-4 px-1">Others</h2>}
                      <div className={isGridView ? "columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4" : "space-y-3 max-w-2xl mx-auto"}>
                          {otherNotes.map((note, i) => (
                            <NoteCard 
                                key={note.id} 
                                index={i}
                                note={note} 
                                isSelected={selectedIds.has(note.id)} 
                                isDarkMode={isDarkMode}
                                isGridView={isGridView}
                                onToggleSelection={toggleSelection}
                                onNoteClick={handleNoteClick}
                            />
                          ))}
                      </div>
                  </section>
              </div>
          ) : (
              <div className={viewType === ViewType.Notes ? (isGridView ? "columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4" : "space-y-3 max-w-2xl mx-auto") : "space-y-1"}>
                  {filteredTasks.length === 0 && (
                      <div className="col-span-full py-20 flex flex-col items-center opacity-30">
                          {viewType === ViewType.Completed ? (
                              <>
                                <CheckCircle2 size={64} strokeWidth={1} className="mb-4 text-green-500" />
                                <p className="font-bold">No completed tasks yet</p>
                              </>
                          ) : (
                              <>
                                <Layers size={64} strokeWidth={1} className="mb-4" />
                                <p className="font-bold">No items found</p>
                              </>
                          )}
                      </div>
                  )}
                  {filteredTasks.map((task, i) => (
                      <div key={task.id} className="relative break-inside-avoid stagger-appear" style={{ animationDelay: `${Math.min(i * 50, 600)}ms` }}>
                          {task.isNote ? (
                              <NoteCard 
                                  index={i}
                                  note={task} 
                                  isSelected={selectedIds.has(task.id)} 
                                  isDarkMode={isDarkMode}
                                  isGridView={isGridView}
                                  onToggleSelection={toggleSelection}
                                  onNoteClick={handleNoteClick}
                              />
                          ) : (
                              <SwipeableTaskItem
                                task={task}
                                isSelected={selectedIds.has(task.id)}
                                lists={lists}
                                onToggle={() => onToggleTask(task.id)}
                                onSelect={() => handleNoteClick(task)}
                                onDelete={() => onDeleteTask?.(task.id)}
                                onPin={() => onUpdateTask({ ...task, isPinned: !task.isPinned })}
                                onDate={() => onSelectTask(task.id)} 
                                onMove={() => onSelectTask(task.id)} 
                              />
                          )}
                      </div>
                  ))}
              </div>
          )}
      </div>

      {isSelectMode && (
          <SelectionToolbar 
            count={selectedIds.size}
            onClear={() => { setSelectedIds(new Set()); setIsSelectMode(false); }}
            onArchive={handleBulkArchive}
            onDelete={handleBulkDelete}
            onColor={() => {}}
            onLabel={() => {}}
            onPin={() => {}}
          />
      )}

      {!isSelectMode && viewType !== ViewType.Notes && (
          <div className="fixed bottom-24 md:bottom-8 right-8 z-30">
              <button onClick={() => setIsQuickAddOpen(true)} className="w-14 h-14 bg-blue-600 text-white rounded-full shadow-2xl flex items-center justify-center hover:bg-blue-700 transition-all hover:scale-110 active:scale-95"><Plus size={28} strokeWidth={3} /></button>
          </div>
      )}

      {pendingUnlockId && (
          <div className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-md flex items-center justify-center p-6 animate-in fade-in">
              <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-8 shadow-2xl animate-scale-in text-center">
                  <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/30 text-blue-500 rounded-full flex items-center justify-center mx-auto mb-6"><Lock size={32} /></div>
                  <h3 className="text-xl font-bold mb-2 text-slate-900 dark:text-white">Note is Locked</h3>
                  <p className="text-slate-500 dark:text-slate-400 text-sm mb-8">Enter your PIN to view this note</p>
                  <input type="password" value={pinInput} onChange={(e) => setPinInput(e.target.value)} placeholder="••••" className="w-full text-center text-3xl font-bold tracking-[1em] py-3 bg-slate-100 dark:bg-slate-800 rounded-2xl mb-8 outline-none border-2 border-transparent focus:border-blue-500 transition-all" autoFocus onKeyDown={(e) => e.key === 'Enter' && handleUnlock()} />
                  <div className="flex gap-4">
                      <button onClick={() => setPendingUnlockId(null)} className="flex-1 py-3 font-bold text-slate-400 hover:text-slate-600 transition-colors">Cancel</button>
                      <button onClick={handleUnlock} className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-2xl shadow-lg shadow-blue-500/30 active:scale-95 transition-transform">Unlock</button>
                  </div>
              </div>
          </div>
      )}

      <TaskInputSheet isOpen={isQuickAddOpen} onClose={() => setIsQuickAddOpen(false)} onAddTask={onAddTask} lists={lists} initialConfig={{ listId: typeof viewType === 'string' && !Object.values(ViewType).includes(viewType as any) ? viewType : 'inbox' }} />
    </div>
  );
};

export default TaskView;
