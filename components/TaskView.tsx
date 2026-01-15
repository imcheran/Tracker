import React, { useState, useRef, useEffect } from 'react';
import { Task, Priority, ViewType, List, Subtask, AppSettings } from '../types';
import { 
  Circle, CheckCircle2, Flag, Calendar as CalendarIcon, Plus, 
  CheckSquare, Inbox, Search, Layers, Archive, Sun, CalendarDays, Trash2, Menu,
  MoreVertical, Check, FolderInput, LayoutList, X,
  Notebook, Pin, Image as ImageIcon, Users, ChevronDown, RefreshCw,
  Palette, Bell, Undo, Redo, PenTool, Lock
} from 'lucide-react';
import { format, isSameDay, addDays, isAfter, isBefore, startOfDay, differenceInCalendarDays } from 'date-fns';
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
}

const KEEP_COLORS = [
  { color: '#ffffff', name: 'Default', border: 'border-slate-200' },
  { color: '#faafa8', name: 'Coral', border: 'border-transparent' },
  { color: '#f39f76', name: 'Peach', border: 'border-transparent' },
  { color: '#fff8b8', name: 'Sand', border: 'border-transparent' },
  { color: '#e2f6d3', name: 'Mint', border: 'border-transparent' },
  { color: '#b4ddd3', name: 'Sage', border: 'border-transparent' },
  { color: '#d4e4ed', name: 'Fog', border: 'border-transparent' },
  { color: '#aeccdc', name: 'Storm', border: 'border-transparent' },
  { color: '#d3bfdb', name: 'Dusk', border: 'border-transparent' },
  { color: '#f6e2dd', name: 'Blossom', border: 'border-transparent' },
  { color: '#e9e3d4', name: 'Clay', border: 'border-transparent' },
  { color: '#efeff1', name: 'Chalk', border: 'border-transparent' },
];

const TaskView: React.FC<TaskViewProps> = ({ 
    tasks, lists, viewType, searchQuery, 
    onToggleTask, onAddTask, onUpdateTask, onSelectTask, onDeleteTask, onMenuClick, onChangeView, settings
}) => {
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showMenu, setShowMenu] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  
  // Note specific state
  const [noteFilter, setNoteFilter] = useState<'active' | 'archive' | 'trash'>('active');
  const [showNoteFilterMenu, setShowNoteFilterMenu] = useState(false);
  
  // Note Input State
  const [isNoteInputExpanded, setIsNoteInputExpanded] = useState(false);
  const [noteInputTitle, setNoteInputTitle] = useState('');
  const [noteInputContent, setNoteInputContent] = useState('');
  const [noteInputColor, setNoteInputColor] = useState('#ffffff');
  const [noteInputIsPinned, setNoteInputIsPinned] = useState(false);
  const [noteInputAttachments, setNoteInputAttachments] = useState<Task['attachments']>([]);
  const [noteInputIsArchived, setNoteInputIsArchived] = useState(false);
  const [noteInputReminder, setNoteInputReminder] = useState<Date | undefined>(undefined);
  
  const noteInputRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Task View Dropdown State
  const [showTaskViewMenu, setShowTaskViewMenu] = useState(false);

  // PIN Prompt State
  const [pendingUnlockId, setPendingUnlockId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');

  // Click outside to save note
  useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
          if (noteInputRef.current && !noteInputRef.current.contains(event.target as Node)) {
              if (isNoteInputExpanded) {
                  handleSaveNoteInput();
              }
          }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isNoteInputExpanded, noteInputTitle, noteInputContent, noteInputColor, noteInputIsPinned, noteInputAttachments, noteInputIsArchived, noteInputReminder]);

  const handleSaveNoteInput = () => {
      if (noteInputTitle.trim() || noteInputContent.trim() || noteInputAttachments.length > 0) {
          onAddTask({
              id: Date.now().toString(),
              title: noteInputTitle,
              description: noteInputContent,
              isNote: true,
              color: noteInputColor,
              isPinned: noteInputIsPinned,
              isCompleted: false,
              priority: Priority.None,
              listId: 'inbox',
              tags: [],
              subtasks: [],
              attachments: noteInputAttachments,
              isArchived: noteInputIsArchived,
              reminder: noteInputReminder
          });
      }
      // Reset
      setIsNoteInputExpanded(false);
      setNoteInputTitle('');
      setNoteInputContent('');
      setNoteInputColor('#ffffff');
      setNoteInputIsPinned(false);
      setNoteInputAttachments([]);
      setNoteInputIsArchived(false);
      setNoteInputReminder(undefined);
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
      if (isSelectMode) {
          toggleSelection(note.id);
      } else if (note.isLocked) {
          setPendingUnlockId(note.id);
          setPinInput('');
      } else {
          onSelectTask(note.id);
      }
  };

  const handleUnlock = () => {
      if (settings?.security?.pin && pinInput === settings.security.pin) {
          if (pendingUnlockId) {
              onSelectTask(pendingUnlockId);
              setPendingUnlockId(null);
          }
      } else {
          alert("Incorrect PIN");
          setPinInput('');
      }
  };

  // Filter tasks based on view
  const filteredTasks = tasks.filter(task => {
    // 1. Search Filter
    if (viewType === ViewType.Search) {
        if (!searchQuery) return false;
        if (task.isDeleted) return false; 
        const query = searchQuery.toLowerCase();
        return (task.title || '').toLowerCase().includes(query) || 
               (task.description || '').toLowerCase().includes(query) ||
               (task.tags || []).some(t => t.toLowerCase().includes(query));
    }

    // 2. View Specific Logic
    if (viewType === ViewType.Notes) {
        if (noteFilter === 'active') return task.isNote && !task.isArchived && !task.isDeleted;
        if (noteFilter === 'archive') return task.isNote && task.isArchived && !task.isDeleted;
        if (noteFilter === 'trash') return task.isNote && task.isDeleted;
        return false;
    }

    // 3. Global Views
    if (viewType === ViewType.Trash) {
        return (task.isDeleted || task.isWontDo) && !task.isNote;
    }
    
    if (viewType === ViewType.Archive) {
        return task.isArchived && !task.isNote;
    }

    if (viewType === ViewType.Completed) {
        return task.isCompleted && !task.isNote && !task.isDeleted && !task.isArchived;
    }

    // 4. Standard Task Views
    if (task.isDeleted || task.isArchived || task.isNote) return false;
    if (task.isWontDo) return false;

    const today = new Date();
    const hideCompleted = true; 
    
    if (hideCompleted && task.isCompleted) return false;

    if (viewType === ViewType.Inbox) return task.listId === 'inbox';
    if (viewType === ViewType.All) return true;
    
    if (viewType === ViewType.Today) {
      return task.dueDate && isSameDay(new Date(task.dueDate), today);
    }
    
    if (viewType === ViewType.Next7Days) {
      const nextWeek = addDays(today, 7);
      return task.dueDate && isAfter(new Date(task.dueDate), today) && !isAfter(new Date(task.dueDate), nextWeek);
    }

    // Custom Lists
    return task.listId === viewType;
  });

  const getPriorityColor = (p: Priority) => {
    switch (p) {
      case Priority.High: return 'text-red-500';
      case Priority.Medium: return 'text-amber-500';
      case Priority.Low: return 'text-blue-500';
      default: return 'text-slate-300 dark:text-slate-600';
    }
  };

  const getHeaderInfo = () => {
    switch (viewType) {
        case ViewType.Inbox: return { title: "Inbox", icon: <Inbox size={24} className="text-blue-500"/>, subtitle: "Keep it clear" };
        case ViewType.Today: return { title: "Today", icon: <Sun size={24} className="text-amber-500"/>, subtitle: format(new Date(), 'EEEE, MMMM do') };
        case ViewType.Next7Days: return { title: "Next 7 Days", icon: <CalendarDays size={24} className="text-purple-500"/>, subtitle: "Plan ahead" };
        case ViewType.All: return { title: "All Tasks", icon: <Layers size={24} className="text-slate-500 dark:text-slate-400"/>, subtitle: "Everything in one place" };
        case ViewType.Completed: return { title: "Completed", icon: <CheckSquare size={24} className="text-emerald-500"/>, subtitle: "History" };
        case ViewType.Trash: return { title: "Trash", icon: <Trash2 size={24} className="text-red-500"/>, subtitle: "Deleted items" };
        case ViewType.Archive: return { title: "Archive", icon: <Archive size={24} className="text-slate-500 dark:text-slate-400"/>, subtitle: "Stored tasks" };
        case ViewType.Search: return { title: `Search`, icon: <Search size={24} className="text-slate-500 dark:text-slate-400"/>, subtitle: `"${searchQuery}"` };
        case ViewType.Notes: 
            let subtitle = "Ideas & Capture";
            if (noteFilter === 'archive') subtitle = "Archived Notes";
            if (noteFilter === 'trash') subtitle = "Deleted Notes";
            return { title: "Notes", icon: <Notebook size={24} className="text-yellow-500"/>, subtitle };
        default: 
            const list = lists.find(l => l.id === viewType);
            return { title: list?.name || "Tasks", icon: <CheckSquare size={24} style={{ color: list?.color }}/>, subtitle: "List" };
    }
  };

  const { title, icon, subtitle } = getHeaderInfo();

  // --- Select Mode Handlers ---
  const toggleSelectMode = () => {
      setIsSelectMode(!isSelectMode);
      setSelectedIds(new Set());
      setShowMenu(false);
  };

  const toggleSelection = (id: string) => {
      const newSet = new Set(selectedIds);
      if (newSet.has(id)) newSet.delete(id);
      else newSet.add(id);
      setSelectedIds(newSet);
  };

  const selectAll = () => {
      if (selectedIds.size === filteredTasks.length) {
          setSelectedIds(new Set());
      } else {
          setSelectedIds(new Set(filteredTasks.map(t => t.id)));
      }
  };

  const handleBulkComplete = () => {
      selectedIds.forEach(id => {
          const task = tasks.find(t => t.id === id);
          if (task) onUpdateTask({ ...task, isCompleted: true });
      });
      toggleSelectMode();
  };

  const handleBulkDelete = () => {
      if (onDeleteTask) {
          selectedIds.forEach(id => onDeleteTask(id));
      }
      toggleSelectMode();
  };
  
  const handleBulkRestore = () => {
      selectedIds.forEach(id => {
          const task = tasks.find(t => t.id === id);
          if (task) onUpdateTask({ ...task, isDeleted: false });
      });
      toggleSelectMode();
  };
  
  const handleBulkDate = () => {
     const today = new Date();
     selectedIds.forEach(id => {
          const task = tasks.find(t => t.id === id);
          if(task) onUpdateTask({ ...task, dueDate: today });
     });
     toggleSelectMode();
  }

  const handleBulkMove = (targetListId: string) => {
      selectedIds.forEach(id => {
          const task = tasks.find(t => t.id === id);
          if (task) onUpdateTask({ ...task, listId: targetListId });
      });
      setShowMoveMenu(false);
      toggleSelectMode();
  };

  const handleToggleSubtaskInCard = (taskId: string, subtaskId: string) => {
      const task = tasks.find(t => t.id === taskId);
      if (!task || !task.subtasks) return;

      const updatedSubtasks = task.subtasks.map(st => 
          st.id === subtaskId ? { ...st, isCompleted: !st.isCompleted } : st
      );

      onUpdateTask({ ...task, subtasks: updatedSubtasks });
  };

  const renderNoteCard = (note: Task) => {
      const isSelected = selectedIds.has(note.id);
      const firstImage = (note.attachments || []).find(a => a.type === 'image' || a.type === 'drawing');
      const voiceNotes = (note.attachments || []).filter(a => a.type === 'voice');
      const sortedSubtasks = [...(note.subtasks || [])].slice(0, 5);
      const remainingCount = Math.max(0, (note.subtasks || []).length - 5);
      
      const borderColor = KEEP_COLORS.find(c => c.color === note.color)?.border || 'border-slate-200';
      const isDarkBg = note.color === '#1e293b'; 
      const textColor = isDarkBg ? 'text-white' : 'text-slate-800';
      const subtextColor = isDarkBg ? 'text-slate-300' : 'text-slate-700';

      return (
          <div 
              key={note.id}
              className={`break-inside-avoid rounded-2xl shadow-sm border transition-all relative group overflow-visible mb-4 ${isSelected ? 'ring-2 ring-blue-500 z-10' : `${borderColor} hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600`}`}
              style={{ backgroundColor: note.color || '#ffffff' }}
          >
              <div onClick={() => handleNoteClick(note)} className="cursor-pointer">
                  {note.isLocked ? (
                      <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                          <Lock size={32} />
                          <span className="text-xs font-bold mt-2">Locked Note</span>
                      </div>
                  ) : (
                      <>
                          {firstImage && (
                              <div className="h-40 overflow-hidden relative border-b border-black/5 rounded-t-2xl">
                                  <img src={firstImage.url} alt="Note Attachment" className="w-full h-full object-cover" />
                              </div>
                          )}

                          <div className="p-4 pb-2">
                              {note.title && <h3 className={`font-bold ${textColor} text-base mb-2 leading-tight`}>{note.title}</h3>}
                              
                              {note.description && (
                                  <p className={`${subtextColor} text-sm whitespace-pre-line mb-3 font-normal opacity-90 line-clamp-[10]`}>
                                      {note.description}
                                  </p>
                              )}

                              {sortedSubtasks.length > 0 && (
                                  <div className="space-y-1 mb-3">
                                      {sortedSubtasks.map(st => (
                                          <div 
                                            key={st.id} 
                                            className={`flex items-start gap-2 text-sm ${subtextColor}`}
                                            onClick={(e) => e.stopPropagation()} 
                                          >
                                              <button 
                                                onClick={() => handleToggleSubtaskInCard(note.id, st.id)}
                                                className={`mt-0.5 w-4 h-4 border rounded-sm flex items-center justify-center transition-colors ${st.isCompleted ? 'bg-slate-400 border-slate-400' : 'border-slate-400 hover:border-slate-600'}`}
                                              >
                                                  {st.isCompleted && <Check size={10} className="text-white" strokeWidth={3} />}
                                              </button>
                                              <span className={`truncate flex-1 ${st.isCompleted ? 'line-through text-slate-400' : ''}`}>
                                                  {st.title}
                                              </span>
                                          </div>
                                      ))}
                                      {remainingCount > 0 && <div className="text-xs text-slate-400 pl-6">+{remainingCount} more items</div>}
                                  </div>
                              )}

                              <div className="flex flex-wrap gap-2 items-center min-h-[24px]">
                                  {(note.tags || []).map(tag => (
                                      <span key={tag} className="px-2 py-0.5 bg-black/5 rounded-md text-[10px] font-bold text-slate-600 uppercase tracking-wide border border-black/5">#{tag}</span>
                                  ))}
                                  {note.reminder && (
                                      <span className="px-2 py-0.5 bg-black/5 rounded-full text-[10px] font-bold text-slate-600 flex items-center gap-1 border border-black/5">
                                          <Bell size={10} /> {format(new Date(note.reminder), 'MMM d')}
                                      </span>
                                  )}
                              </div>
                          </div>
                      </>
                  )}

                  {isSelectMode && (
                      <div className="absolute top-2 right-2 z-10">
                          <div className={`w-6 h-6 rounded-full flex items-center justify-center border-2 ${isSelected ? 'bg-blue-500 border-blue-500 text-white' : 'bg-white/80 border-slate-300'}`}>
                              {isSelected && <Check size={14} strokeWidth={3} />}
                          </div>
                      </div>
                  )}
                  
                  {note.isPinned && !isSelectMode && (
                      <div className="absolute top-2 right-2 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            onClick={(e) => { e.stopPropagation(); onUpdateTask({ ...note, isPinned: false }); }}
                            className="w-8 h-8 rounded-full bg-black/5 hover:bg-black/10 flex items-center justify-center text-slate-700"
                          >
                              <Pin size={16} fill="currentColor" />
                          </button>
                      </div>
                  )}
              </div>

              {/* Action Toolbar */}
              <div className="px-2 pb-2 pt-0 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                   <div className="flex items-center gap-0.5">
                       <button className="p-2 rounded-full hover:bg-black/10 text-slate-600 transition-colors" title="Remind me" onClick={(e) => { e.stopPropagation(); onUpdateTask({...note, reminder: new Date()}); }}>
                           <Bell size={16} />
                       </button>
                       
                       <div className="relative group/color">
                           <button className="p-2 rounded-full hover:bg-black/10 text-slate-600 transition-colors" title="Background options">
                               <Palette size={16} />
                           </button>
                           <div className="absolute bottom-full left-0 pb-2 hidden group-hover/color:block z-50 w-max">
                                <div className="bg-white dark:bg-slate-800 p-2 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 flex gap-1">
                                    {KEEP_COLORS.slice(0, 6).map(c => (
                                        <button 
                                            key={c.color} 
                                            onClick={(e) => { e.stopPropagation(); onUpdateTask({ ...note, color: c.color }); }}
                                            className={`w-6 h-6 rounded-full border border-slate-200 hover:scale-110 transition-transform`}
                                            style={{ backgroundColor: c.color }}
                                            title={c.name}
                                        />
                                    ))}
                                </div>
                           </div>
                       </div>
                       
                       <button className="p-2 rounded-full hover:bg-black/10 text-slate-600 transition-colors" title="Add Image">
                           <ImageIcon size={16} />
                       </button>
                       <button 
                          onClick={(e) => { e.stopPropagation(); onUpdateTask({ ...note, isArchived: !note.isArchived }); }}
                          className="p-2 rounded-full hover:bg-black/10 text-slate-600 transition-colors" 
                          title="Archive"
                        >
                           <Archive size={16} />
                       </button>
                       
                       <div className="relative group/more">
                           <button className="p-2 rounded-full hover:bg-black/10 text-slate-600 transition-colors" title="More">
                               <MoreVertical size={16} />
                           </button>
                           <div className="absolute bottom-full left-0 pb-2 hidden group-hover/more:block z-50 min-w-[150px]">
                               <div className="bg-white dark:bg-slate-800 rounded-lg shadow-xl border border-slate-100 dark:border-slate-700 py-1">
                                   <button 
                                      onClick={(e) => { e.stopPropagation(); if(onDeleteTask) onDeleteTask(note.id); }}
                                      className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium text-red-600"
                                   >
                                       Delete Note
                                   </button>
                               </div>
                           </div>
                       </div>
                   </div>
              </div>
          </div>
      );
  };

  const renderNoteInput = () => {
      if (!isNoteInputExpanded) {
          return (
              <div 
                  className="w-full max-w-2xl mx-auto bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 flex items-center justify-between px-4 py-3 cursor-text transition-shadow hover:shadow-md"
                  onClick={() => setIsNoteInputExpanded(true)}
              >
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Take a note...</span>
                  <div className="flex items-center gap-2 text-slate-400">
                      <button className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors" title="New List"><CheckSquare size={20} /></button>
                      <button className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors" title="New Drawing"><PenTool size={20} /></button>
                      <button className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors" title="New Image"><ImageIcon size={20} /></button>
                  </div>
              </div>
          );
      }

      return (
          <div 
              ref={noteInputRef}
              className="w-full max-w-2xl mx-auto bg-white dark:bg-slate-800 rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 relative overflow-visible transition-all"
              style={{ backgroundColor: noteInputColor !== '#ffffff' ? noteInputColor : undefined }}
          >
              <div className="flex items-start p-4 pb-2 gap-2">
                  <div className="flex-1 space-y-2">
                       <input 
                          value={noteInputTitle}
                          onChange={(e) => setNoteInputTitle(e.target.value)}
                          placeholder="Title"
                          className="w-full text-base font-bold bg-transparent outline-none placeholder:text-slate-400 text-slate-800 dark:text-slate-200"
                          autoFocus
                       />
                       <textarea 
                          value={noteInputContent}
                          onChange={(e) => setNoteInputContent(e.target.value)}
                          placeholder="Take a note..."
                          className="w-full text-sm font-medium bg-transparent outline-none placeholder:text-slate-500 text-slate-700 dark:text-slate-300 resize-none min-h-[60px]"
                          rows={3}
                       />
                       {noteInputAttachments.length > 0 && (
                           <div className="flex gap-2 overflow-x-auto pb-2">
                               {noteInputAttachments.map(att => (
                                   <div key={att.id} className="w-20 h-20 rounded-lg border border-black/10 relative overflow-hidden shrink-0">
                                       <img src={att.url} className="w-full h-full object-cover" />
                                   </div>
                               ))}
                           </div>
                       )}
                  </div>
                  <button 
                      onClick={() => setNoteInputIsPinned(!noteInputIsPinned)}
                      className={`p-2 rounded-full transition-colors ${noteInputIsPinned ? 'text-slate-800 bg-black/10' : 'text-slate-400 hover:bg-black/5'}`}
                  >
                      <Pin size={20} fill={noteInputIsPinned ? "currentColor" : "none"} />
                  </button>
              </div>

              {/* Toolbar */}
              <div className="flex items-center justify-between px-2 py-2">
                   <div className="flex items-center gap-1">
                       <button 
                          onClick={() => setNoteInputReminder(noteInputReminder ? undefined : new Date())}
                          className={`p-2 rounded-full transition-colors ${noteInputReminder ? 'bg-black/10 text-blue-600' : 'hover:bg-black/5 text-slate-600 dark:text-slate-400'}`} 
                          title="Remind me"
                       >
                           <Bell size={18} />
                       </button>
                       
                       <div className="relative group/color">
                           <button className="p-2 rounded-full hover:bg-black/5 text-slate-600 dark:text-slate-400 transition-colors" title="Background options">
                               <Palette size={18} />
                           </button>
                           <div className="absolute bottom-full left-0 pb-2 hidden group-hover/color:block z-50 w-max">
                                <div className="bg-white dark:bg-slate-800 p-2 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 flex gap-1">
                                    {KEEP_COLORS.map(c => (
                                        <button 
                                            key={c.color} 
                                            onClick={() => setNoteInputColor(c.color)}
                                            className={`w-6 h-6 rounded-full border border-slate-200 hover:scale-110 transition-transform ${noteInputColor === c.color ? 'ring-2 ring-slate-400' : ''}`}
                                            style={{ backgroundColor: c.color }}
                                            title={c.name}
                                        />
                                    ))}
                                </div>
                           </div>
                       </div>
                       
                       <button onClick={() => fileInputRef.current?.click()} className="p-2 rounded-full hover:bg-black/5 text-slate-600 dark:text-slate-400 transition-colors" title="Add Image">
                           <ImageIcon size={18} />
                           <input type="file" className="hidden" ref={fileInputRef} accept="image/*" onChange={handleFileUpload} />
                       </button>
                       <button 
                          onClick={() => setNoteInputIsArchived(!noteInputIsArchived)}
                          className={`p-2 rounded-full transition-colors ${noteInputIsArchived ? 'bg-black/10 text-slate-800' : 'hover:bg-black/5 text-slate-600 dark:text-slate-400'}`} 
                          title="Archive"
                       >
                           <Archive size={18} />
                       </button>
                       
                       <button className="p-2 rounded-full hover:bg-black/5 text-slate-400 transition-colors ml-2 disabled:opacity-50"><Undo size={18} /></button>
                       <button className="p-2 rounded-full hover:bg-black/5 text-slate-400 transition-colors disabled:opacity-50"><Redo size={18} /></button>
                   </div>
                   <button 
                      onClick={handleSaveNoteInput}
                      className="px-6 py-2 rounded-md font-bold text-slate-800 dark:text-slate-200 hover:bg-black/5 transition-colors text-sm"
                   >
                       Close
                   </button>
              </div>
          </div>
      );
  };

  const renderNoteGrid = () => {
      const pinnedNotes = filteredTasks.filter(t => t.isPinned);
      const otherNotes = filteredTasks.filter(t => !t.isPinned);
      
      return (
          <div className="p-4 sm:p-6 pb-32 space-y-12 max-w-[1400px] mx-auto">
              {noteFilter === 'active' && (
                  <div className="flex justify-center mb-8 relative z-20">
                      {renderNoteInput()}
                  </div>
              )}

              {pinnedNotes.length > 0 && (
                  <div className="space-y-3">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-4">Pinned</h4>
                      <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 space-y-4">
                          {pinnedNotes.map(renderNoteCard)}
                      </div>
                  </div>
              )}

              {otherNotes.length > 0 && (
                  <div className="space-y-3">
                      {pinnedNotes.length > 0 && <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-4">Others</h4>}
                      <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4 space-y-4">
                          {otherNotes.map(renderNoteCard)}
                      </div>
                  </div>
              )}
              
              {pinnedNotes.length === 0 && otherNotes.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-20 text-slate-300 dark:text-slate-600">
                       <Notebook size={64} strokeWidth={1} className="mb-4" />
                       <p className="text-lg font-medium">Notes you add appear here</p>
                  </div>
              )}
          </div>
      );
  };

  const isTaskView = viewType !== ViewType.Notes && viewType !== ViewType.Search;

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-950 relative overflow-hidden">
      {/* Header */}
      <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-6 sticky top-0 z-20 shrink-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200/50 dark:border-slate-800/50 transition-all">
        {!isSelectMode ? (
            <>
                <div className="flex items-center gap-4">
                    <button onClick={onMenuClick} className="md:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors active:scale-95">
                        <Menu size={24} />
                    </button>
                    <div>
                        {viewType === ViewType.Notes ? (
                            <div className="relative">
                                <button 
                                    onClick={() => setShowNoteFilterMenu(!showNoteFilterMenu)}
                                    className="flex items-center gap-2 text-xl font-bold text-slate-800 dark:text-white hover:opacity-70 transition-opacity"
                                >
                                    {icon}
                                    {noteFilter === 'active' ? "Keep" : noteFilter === 'archive' ? "Archive" : "Trash"}
                                </button>
                                
                                {showNoteFilterMenu && (
                                    <>
                                        <div className="fixed inset-0 z-20" onClick={() => setShowNoteFilterMenu(false)}/>
                                        <div className="absolute top-full left-0 mt-2 w-48 bg-white dark:bg-slate-800 rounded-xl shadow-xl ring-1 ring-slate-100 dark:ring-slate-700 z-30 py-1 animate-in slide-in-from-top-2">
                                            <button onClick={() => { setNoteFilter('active'); setShowNoteFilterMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Notebook size={16} className="text-yellow-500"/> Notes
                                            </button>
                                            <button onClick={() => { setNoteFilter('archive'); setShowNoteFilterMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Archive size={16} className="text-slate-500"/> Archive
                                            </button>
                                            <button onClick={() => { setNoteFilter('trash'); setShowNoteFilterMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-red-600">
                                                <Trash2 size={16} /> Trash
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ) : isTaskView ? (
                            <div className="relative">
                                <button 
                                    onClick={() => setShowTaskViewMenu(!showTaskViewMenu)}
                                    className="flex items-center gap-2 text-xl font-bold text-slate-800 dark:text-white hover:opacity-70 transition-opacity"
                                >
                                    {icon}
                                    {title}
                                    <ChevronDown size={16} className="text-slate-400" />
                                </button>
                                
                                {showTaskViewMenu && (
                                    <>
                                        <div className="fixed inset-0 z-20" onClick={() => setShowTaskViewMenu(false)}/>
                                        <div className="absolute top-full left-0 mt-2 w-52 bg-white dark:bg-slate-800 rounded-xl shadow-xl ring-1 ring-slate-100 dark:ring-slate-700 z-30 py-1 animate-in slide-in-from-top-2">
                                            <div className="px-4 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Views</div>
                                            <button onClick={() => { onChangeView?.(ViewType.Inbox); setShowTaskViewMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Inbox size={16} className="text-blue-500"/> Inbox
                                            </button>
                                            <button onClick={() => { onChangeView?.(ViewType.All); setShowTaskViewMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Layers size={16} className="text-slate-500"/> All Tasks
                                            </button>
                                            <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
                                            <button onClick={() => { onChangeView?.(ViewType.Completed); setShowTaskViewMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <CheckSquare size={16} className="text-emerald-500"/> Completed
                                            </button>
                                            <button onClick={() => { onChangeView?.(ViewType.Archive); setShowTaskViewMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Archive size={16} className="text-slate-500"/> Archive
                                            </button>
                                            <button onClick={() => { onChangeView?.(ViewType.Trash); setShowTaskViewMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-2 text-red-600">
                                                <Trash2 size={16} /> Trash
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ) : (
                            <h1 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-3">
                                {icon}
                                {title}
                            </h1>
                        )}
                        <p className="text-xs font-medium text-slate-400 mt-0.5 ml-9">{subtitle}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                   {viewType !== ViewType.Search && viewType !== ViewType.Notes && (
                        <div className="bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full text-xs font-bold text-slate-500 shadow-sm border border-slate-200/50 dark:border-slate-700/50">{filteredTasks.length}</div>
                   )}
                   <div className="relative">
                       <button onClick={() => setShowMenu(!showMenu)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors active:scale-95">
                           <MoreVertical size={20} />
                       </button>
                       {showMenu && (
                           <>
                               <div className="fixed inset-0 z-20" onClick={() => setShowMenu(false)} />
                               <div className="absolute right-0 top-full mt-2 w-56 bg-white dark:bg-slate-800 rounded-2xl shadow-xl ring-1 ring-slate-100 dark:ring-slate-700 z-30 py-2 animate-in zoom-in-95 origin-top-right">
                                   <button 
                                      onClick={() => { setShowDetails(!showDetails); setShowMenu(false); }}
                                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-3"
                                   >
                                       <LayoutList size={16} /> {showDetails ? "Simple View" : "Detailed View"}
                                   </button>
                                   <button 
                                      onClick={toggleSelectMode}
                                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-3"
                                    >
                                       <CheckSquare size={16} /> Select Multiple
                                   </button>
                               </div>
                           </>
                       )}
                   </div>
                </div>
            </>
        ) : (
            <>
                <div className="flex items-center gap-4">
                    <button onClick={toggleSelectMode} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full">
                        <X size={24} />
                    </button>
                    <span className="text-lg font-bold text-slate-800 dark:text-white">{selectedIds.size} Selected</span>
                </div>
                <button onClick={selectAll} className="p-2 text-blue-600 font-medium text-sm hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg">
                    {selectedIds.size === filteredTasks.length ? "Deselect All" : "Select All"}
                </button>
            </>
        )}
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-0 relative">
        {filteredTasks.length === 0 && viewType !== ViewType.Notes ? (
            <div className="text-center py-32 text-slate-300 dark:text-slate-600 flex flex-col items-center select-none">
                <div className="mb-6 p-6 bg-white dark:bg-slate-800 rounded-full shadow-sm border border-slate-100 dark:border-slate-700">
                    {(viewType === ViewType.Trash || noteFilter === 'trash') ? <Trash2 size={48} strokeWidth={1.5} className="text-red-200 dark:text-red-900" /> : 
                     viewType === ViewType.Search ? <Search size={48} strokeWidth={1.5} /> : 
                     (viewType === ViewType.Archive || noteFilter === 'archive') ? <Archive size={48} strokeWidth={1.5} className="text-slate-200 dark:text-slate-600" /> :
                     <Sun size={48} strokeWidth={1.5} className="text-amber-200 dark:text-amber-900"/>}
                </div>
                <p className="text-lg font-medium text-slate-400 dark:text-slate-500">
                    {viewType === ViewType.Search ? "No matching items found." : 
                     (viewType === ViewType.Trash || noteFilter === 'trash') ? "Trash is empty." :
                     (viewType === ViewType.Archive || noteFilter === 'archive') ? "No archived items." :
                     "You're all clear for now!"}
                </p>
            </div>
        ) : (
            (viewType === ViewType.Notes) ? renderNoteGrid() : (
                <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-3 pb-32">
                    {filteredTasks.map(task => {
                        const now = new Date();
                        const taskDate = task.dueDate ? new Date(task.dueDate) : null;
                        const isOverdue = taskDate && !task.isCompleted && !task.isNote && isBefore(startOfDay(taskDate), startOfDay(now));
                        const overdueDays = isOverdue && taskDate ? differenceInCalendarDays(startOfDay(now), startOfDay(taskDate)) : 0;
                        const isSelected = selectedIds.has(task.id);
                        
                        return (
                            <div 
                                key={task.id} 
                                className={`
                                    group relative flex items-start p-4 rounded-2xl transition-all duration-200 cursor-pointer border
                                    ${isSelected 
                                        ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 shadow-sm' 
                                        : 'bg-white dark:bg-slate-900 border-transparent shadow-[0_2px_8px_rgba(0,0,0,0.02)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)] hover:border-slate-100 dark:hover:border-slate-700'
                                    }
                                `}
                                onClick={() => isSelectMode ? toggleSelection(task.id) : onSelectTask(task.id)}
                            >
                                <div className="mr-4 mt-0.5 flex-shrink-0">
                                    {isSelectMode ? (
                                        <button className={`w-6 h-6 flex items-center justify-center rounded-full border-2 transition-all duration-200 ${isSelected ? 'bg-blue-500 border-blue-500 text-white scale-100' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 scale-90'}`}>
                                            {isSelected && <Check size={14} strokeWidth={3} />}
                                        </button>
                                    ) : (
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); onToggleTask(task.id); }}
                                            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all duration-200 group-hover:scale-110 active:scale-95 ${task.isCompleted ? 'bg-blue-500 border-blue-500 text-white' : `bg-white dark:bg-slate-800 hover:border-blue-500 dark:hover:border-blue-400 ${getPriorityColor(task.priority).replace('text-', 'border-')}`}`}
                                        >
                                            {task.isCompleted && <Check size={14} strokeWidth={3} />}
                                        </button>
                                    )}
                                </div>
                                
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex flex-col gap-0.5">
                                            <span className={`text-[15px] font-medium leading-relaxed transition-colors ${task.isCompleted ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-800 dark:text-slate-200'}`}>
                                                {task.title}
                                            </span>
                                            {(task.description || (task.tags||[]).length > 0 || task.listId !== 'inbox') && (
                                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                                    {task.description && showDetails && (
                                                        <span className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 max-w-[200px]">{task.description}</span>
                                                    )}
                                                    {(task.tags||[]).map(tag => (
                                                        <span key={tag} className="text-[10px] font-bold text-blue-500 bg-blue-50 dark:bg-blue-900/30 px-1.5 py-0.5 rounded-md">#{tag}</span>
                                                    ))}
                                                    {task.listId !== 'inbox' && (
                                                        <span className="flex items-center gap-1 text-[10px] font-medium text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-md">
                                                            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: lists.find(l => l.id === task.listId)?.color }} />
                                                            {lists.find(l => l.id === task.listId)?.name}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {taskDate && !task.isCompleted && (
                                            <div className={`flex-shrink-0 flex flex-col items-end ${isOverdue ? 'text-red-500' : isSameDay(taskDate, now) ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}>
                                                <span className={`text-xs font-bold ${isOverdue ? 'bg-red-50 dark:bg-red-900/20 px-2 py-0.5 rounded-full' : ''}`}>
                                                    {isOverdue ? `${overdueDays}d late` : format(taskDate, 'MMM d')}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )
        )}
      </div>

      {/* Footer Quick Add / FAB */}
      {viewType !== ViewType.Trash && viewType !== ViewType.Completed && viewType !== ViewType.Archive && viewType !== ViewType.Notes && !isSelectMode && (
          <div className="absolute bottom-24 right-6 md:bottom-8 md:right-8 z-20 animate-in zoom-in duration-300 mb-safe">
              <button 
                onClick={() => setIsQuickAddOpen(true)}
                className="group relative w-14 h-14 flex items-center justify-center bg-blue-600 text-white rounded-full shadow-[0_8px_30px_rgb(37,99,235,0.4)] hover:shadow-[0_8px_40px_rgb(37,99,235,0.6)] hover:bg-blue-500 hover:scale-105 transition-all duration-300 active:scale-95"
              >
                  <Plus size={28} />
              </button>
          </div>
      )}

      {/* Bulk Action Bar */}
      {isSelectMode && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-[90%] max-w-md bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-white/20 shadow-2xl rounded-2xl p-2 flex justify-between items-center z-30 animate-in slide-in-from-bottom-6 mb-safe md:mb-0">
              {(viewType === ViewType.Trash || noteFilter === 'trash') ? (
                  <>
                    <button onClick={handleBulkRestore} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-900/30 rounded-xl active:scale-95 transition-all">
                        <RefreshCw size={20} />
                        <span className="text-[10px] font-bold">Restore</span>
                    </button>
                    <button onClick={handleBulkDelete} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50/50 dark:hover:bg-red-900/30 rounded-xl active:scale-95 transition-all">
                        <Trash2 size={20} />
                        <span className="text-[10px] font-bold">Delete Forever</span>
                    </button>
                  </>
              ) : (
                  <>
                    <button onClick={handleBulkComplete} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-900/30 rounded-xl active:scale-95 transition-all">
                        <CheckSquare size={20} />
                        <span className="text-[10px] font-bold">Done</span>
                    </button>
                    <button onClick={handleBulkDate} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-orange-600 hover:bg-orange-50/50 rounded-xl active:scale-95 transition-all">
                        <CalendarIcon size={20} />
                        <span className="text-[10px] font-bold">Date</span>
                    </button>
                    <button 
                        onClick={() => setShowMoveMenu(true)}
                        className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-purple-600 hover:bg-purple-50/50 rounded-xl active:scale-95 transition-all"
                    >
                        <FolderInput size={20} />
                        <span className="text-[10px] font-bold">Move</span>
                    </button>
                    <button onClick={handleBulkDelete} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-red-600 hover:bg-red-50/50 rounded-xl active:scale-95 transition-all">
                        <Trash2 size={20} />
                        <span className="text-[10px] font-bold">Delete</span>
                    </button>
                  </>
              )}
          </div>
      )}

      {/* PIN Modal */}
      {pendingUnlockId && (
          <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6">
              <div className="bg-white dark:bg-slate-900 w-full max-w-xs rounded-3xl p-6 shadow-2xl animate-in zoom-in-95">
                  <div className="flex flex-col items-center gap-4">
                      <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center text-blue-600 dark:text-blue-400">
                          <Lock size={24} />
                      </div>
                      <h3 className="font-bold text-lg text-slate-900 dark:text-white">Locked Note</h3>
                      <input 
                          type="password"
                          placeholder="Enter 4-digit PIN"
                          maxLength={4}
                          autoFocus
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          className="w-full bg-slate-100 dark:bg-slate-800 border-none rounded-xl py-3 px-4 text-center font-bold text-lg tracking-widest outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <div className="flex gap-2 w-full">
                          <button onClick={() => { setPendingUnlockId(null); setPinInput(''); }} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl">Cancel</button>
                          <button onClick={handleUnlock} className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700">Unlock</button>
                      </div>
                  </div>
              </div>
          </div>
      )}

      <TaskInputSheet 
          isOpen={isQuickAddOpen}
          onClose={() => setIsQuickAddOpen(false)}
          onAddTask={onAddTask}
          lists={lists}
          initialConfig={
              viewType === ViewType.Today ? { dueDate: new Date() } : 
              viewType === ViewType.Next7Days ? { dueDate: addDays(new Date(), 1) } :
              (typeof viewType === 'string' && !Object.values(ViewType).includes(viewType as ViewType)) ? { listId: viewType } : 
              undefined
          }
      />
    </div>
  );
};

export default TaskView;