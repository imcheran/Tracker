
import React, { useState, useRef, useEffect } from 'react';
import { Task, Priority, ViewType, List, AppSettings, Subtask } from '../types';
import { 
  Circle, CheckCircle2, Calendar as CalendarIcon, Plus, 
  Inbox, Search, Layers, Archive, Sun, CalendarDays, Trash2, Menu,
  MoreVertical, Check, FolderInput, LayoutList, X,
  Notebook, Pin, Image as ImageIcon, ChevronDown, RefreshCw,
  Palette, Bell, Undo, Redo, PenTool, Lock, Clock, ListTodo, Tag, Hash, GripVertical, UserPlus
} from 'lucide-react';
import { format, isSameDay, addDays, isAfter, isBefore, startOfDay, differenceInCalendarDays } from 'date-fns';
import TaskInputSheet from './TaskInputSheet';
import { parseSmartInput } from '../services/nlpService';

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
  
  // Note specific state
  const [noteFilter, setNoteFilter] = useState<'active' | 'archive' | 'trash'>('active');
  const [showNoteFilterMenu, setShowNoteFilterMenu] = useState(false);
  
  // Note Input State
  const [isNoteInputExpanded, setIsNoteInputExpanded] = useState(false);
  const [isChecklistMode, setIsChecklistMode] = useState(false);
  const [noteInputTitle, setNoteInputTitle] = useState('');
  const [noteInputContent, setNoteInputContent] = useState('');
  const [checklistItems, setChecklistItems] = useState<{id: string, text: string, isCompleted: boolean}[]>([]);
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
  }, [isNoteInputExpanded, isChecklistMode, noteInputTitle, noteInputContent, checklistItems, noteInputColor, noteInputIsPinned, noteInputAttachments, noteInputIsArchived, noteInputReminder]);

  const handleSaveNoteInput = () => {
      const hasChecklist = checklistItems.some(i => i.text.trim());
      const hasContent = noteInputTitle.trim() || noteInputContent.trim() || hasChecklist || noteInputAttachments.length > 0;

      if (hasContent) {
          const finalSubtasks = checklistItems.filter(i => i.text.trim()).map(i => ({
              id: i.id,
              title: i.text,
              isCompleted: i.isCompleted
          }));

          // Smart Parsing
          const combinedText = `${noteInputTitle} ${noteInputContent}`;
          const { tags, dueDate: parsedDate } = parseSmartInput(combinedText);
          
          let finalReminder = noteInputReminder;
          if (!finalReminder && parsedDate) {
              finalReminder = parsedDate;
              finalReminder.setHours(9, 0, 0, 0);
          }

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
              tags: tags,
              subtasks: finalSubtasks,
              attachments: noteInputAttachments,
              isArchived: noteInputIsArchived,
              reminder: finalReminder
          });
      }
      resetNoteInput();
  };

  const resetNoteInput = () => {
      setIsNoteInputExpanded(false);
      setIsChecklistMode(false);
      setNoteInputTitle('');
      setNoteInputContent('');
      setChecklistItems([]);
      setNoteInputColor('#ffffff');
      setNoteInputIsPinned(false);
      setNoteInputAttachments([]);
      setNoteInputIsArchived(false);
      setNoteInputReminder(undefined);
  };

  const toggleChecklistMode = () => {
      if (!isChecklistMode) {
          const lines = noteInputContent.split('\n').filter(l => l.trim());
          const items = lines.length > 0 
              ? lines.map(l => ({ id: Math.random().toString(36).substr(2, 9), text: l, isCompleted: false }))
              : [{ id: Math.random().toString(36).substr(2, 9), text: '', isCompleted: false }];
          setChecklistItems(items);
          setNoteInputContent('');
      } else {
          const text = checklistItems.map(i => i.text).join('\n');
          setNoteInputContent(text);
          setChecklistItems([]);
      }
      setIsChecklistMode(!isChecklistMode);
  };

  const handleChecklistChange = (id: string, text: string) => {
      setChecklistItems(prev => prev.map(item => item.id === id ? { ...item, text } : item));
  };

  const handleChecklistEnter = (index: number) => {
      const newItems = [...checklistItems];
      newItems.splice(index + 1, 0, { id: Math.random().toString(36).substr(2, 9), text: '', isCompleted: false });
      setChecklistItems(newItems);
  };

  const handleChecklistDelete = (index: number) => {
      if (checklistItems.length > 1) {
          setChecklistItems(prev => prev.filter((_, i) => i !== index));
      }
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

  const toggleReminder = () => {
      if (noteInputReminder) {
          setNoteInputReminder(undefined);
      } else {
          const tmrw = addDays(new Date(), 1);
          tmrw.setHours(9, 0, 0, 0);
          setNoteInputReminder(tmrw);
      }
  };

  const insertTag = () => {
      setNoteInputContent(prev => prev + (prev.endsWith(' ') || prev.length === 0 ? '#' : ' #'));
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
    if (task.isEvent) return false;

    if (viewType === ViewType.Search) {
        if (!searchQuery) return false;
        if (task.isDeleted) return false; 
        const query = searchQuery.toLowerCase();
        return (task.title || '').toLowerCase().includes(query) || 
               (task.description || '').toLowerCase().includes(query) ||
               (task.tags || []).some(t => t.toLowerCase().includes(query));
    }

    if (viewType === ViewType.Notes) {
        if (noteFilter === 'active') return task.isNote && !task.isArchived && !task.isDeleted;
        if (noteFilter === 'archive') return task.isNote && task.isArchived && !task.isDeleted;
        if (noteFilter === 'trash') return task.isNote && task.isDeleted;
        return false;
    }

    if (viewType === ViewType.Trash) return (task.isDeleted || task.isWontDo) && !task.isNote;
    if (viewType === ViewType.Archive) return task.isArchived && !task.isNote;
    if (viewType === ViewType.Completed) return task.isCompleted && !task.isNote && !task.isDeleted && !task.isArchived;

    if (task.isDeleted || task.isArchived || task.isNote) return false;
    if (task.isWontDo) return false;

    const today = new Date();
    
    if (viewType === ViewType.Inbox) return task.listId === 'inbox';
    if (viewType === ViewType.All) return true;
    if (viewType === ViewType.Today) return task.dueDate && isSameDay(new Date(task.dueDate), today);
    if (viewType === ViewType.Next7Days) {
      const nextWeek = addDays(today, 7);
      return task.dueDate && isAfter(new Date(task.dueDate), today) && !isAfter(new Date(task.dueDate), nextWeek);
    }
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
        case ViewType.Inbox: return { title: "Inbox", icon: <Inbox size={22} className="text-blue-500"/>, subtitle: "Keep it clear" };
        case ViewType.Today: return { title: "Today", icon: <Sun size={22} className="text-amber-500"/>, subtitle: format(new Date(), 'EEEE, MMM do') };
        case ViewType.Next7Days: return { title: "Next 7 Days", icon: <CalendarDays size={22} className="text-purple-500"/>, subtitle: "Upcoming tasks" };
        case ViewType.All: return { title: "All Tasks", icon: <Layers size={22} className="text-slate-500"/>, subtitle: "Everything" };
        case ViewType.Completed: return { title: "Completed", icon: <CheckCircle2 size={22} className="text-emerald-500"/>, subtitle: "History" };
        case ViewType.Trash: return { title: "Trash", icon: <Trash2 size={22} className="text-red-500"/>, subtitle: "Deleted items" };
        case ViewType.Archive: return { title: "Archive", icon: <Archive size={22} className="text-slate-500"/>, subtitle: "Stored tasks" };
        case ViewType.Search: return { title: `Search`, icon: <Search size={22} className="text-slate-500"/>, subtitle: `"${searchQuery}"` };
        case ViewType.Notes: 
            let title = "Notes";
            if (noteFilter === 'archive') title = "Archive";
            if (noteFilter === 'trash') title = "Trash";
            return { title: title, icon: <Notebook size={22} className="text-yellow-500"/>, subtitle: "Ideas" };
        default: 
            const list = lists.find(l => l.id === viewType);
            return { title: list?.name || "Tasks", icon: <div className="w-4 h-4 rounded-full border-2" style={{borderColor: list?.color}}/>, subtitle: "List" };
    }
  };

  const { title, icon, subtitle } = getHeaderInfo();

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

  const renderNoteCard = (note: Task) => {
      const isSelected = selectedIds.has(note.id);
      const firstImage = (note.attachments || []).find(a => a.type === 'image' || a.type === 'drawing');
      const borderColor = KEEP_COLORS.find(c => c.color === note.color)?.border || 'border-slate-200';
      const isDarkBg = note.color === '#1e293b'; 
      const textColor = isDarkBg ? 'text-white' : 'text-slate-800';
      const subtextColor = isDarkBg ? 'text-slate-300' : 'text-slate-600';
      const incompleteSubtasks = note.subtasks?.filter(s => !s.isCompleted) || [];
      const completedSubtasks = note.subtasks?.filter(s => s.isCompleted) || [];
      
      const chipClass = `px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 border transition-colors max-w-full truncate ${isDarkBg ? 'bg-white/10 border-white/10 text-white hover:bg-white/20' : 'bg-black/5 border-black/5 text-slate-700 hover:bg-black/10'}`;

      return (
          <div 
              key={note.id}
              className={`break-inside-avoid rounded-2xl shadow-sm border transition-all relative group overflow-hidden mb-4 flex flex-col ${isSelected ? 'ring-2 ring-blue-500 z-10' : `${borderColor} hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600`}`}
              style={{ backgroundColor: note.color || '#ffffff' }}
          >
              <div onClick={() => handleNoteClick(note)} className="cursor-pointer flex-1 flex flex-col">
                  {note.isLocked ? (
                      <div className="flex flex-col items-center justify-center p-8 text-slate-400">
                          <Lock size={32} />
                          <span className="text-xs font-bold mt-2">Locked Note</span>
                      </div>
                  ) : (
                      <>
                          {firstImage && (
                              <div className="relative w-full">
                                  <img src={firstImage.url} alt="Note Attachment" className="w-full h-auto max-h-60 object-cover" />
                              </div>
                          )}

                          <div className="p-4 flex flex-col gap-2">
                              {note.title && <h3 className={`font-bold ${textColor} text-base leading-snug tracking-tight`}>{note.title}</h3>}
                              {note.description && <p className={`${subtextColor} text-sm whitespace-pre-wrap leading-relaxed opacity-90 line-clamp-[8]`}>{note.description}</p>}
                              
                              {/* Subtasks Preview */}
                              {incompleteSubtasks.length > 0 && (
                                  <div className="flex flex-col gap-1.5 mt-1">
                                      {incompleteSubtasks.slice(0, 4).map(st => (
                                          <div key={st.id} className="flex items-center gap-2">
                                              <div className={`w-3.5 h-3.5 border rounded-sm flex-shrink-0 ${isDarkBg ? 'border-slate-500' : 'border-slate-400'}`} />
                                              <span className={`text-sm ${subtextColor} truncate`}>{st.title}</span>
                                          </div>
                                      ))}
                                      {incompleteSubtasks.length > 4 && (
                                          <div className={`pl-6 text-[11px] font-medium ${subtextColor} opacity-70`}>+ {incompleteSubtasks.length - 4} more items</div>
                                      )}
                                  </div>
                              )}
                              
                              {incompleteSubtasks.length === 0 && completedSubtasks.length > 0 && (
                                   <div className={`mt-1 text-xs font-medium ${subtextColor} opacity-70 flex items-center gap-1.5`}>
                                       <CheckCircle2 size={12}/> {completedSubtasks.length} Checked items
                                   </div>
                              )}

                              {/* Footer (Tags, Reminder) */}
                              {(note.tags?.length > 0 || note.reminder) && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                    {note.reminder && (
                                        <span className={chipClass}>
                                            <Clock size={10} /> {format(new Date(note.reminder), 'MMM d, h:mm a')}
                                        </span>
                                    )}
                                    {note.tags?.map(tag => (
                                        <span key={tag} className={chipClass}>
                                            <Hash size={9} /> {tag}
                                        </span>
                                    ))}
                                </div>
                              )}
                          </div>
                      </>
                  )}
              </div>

              {/* Selection Checkmark Overlay */}
              {isSelectMode && (
                   <div className="absolute top-2 right-2 z-20">
                       <div className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors ${isSelected ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white/80 border-slate-300 text-transparent'}`}>
                           <Check size={14} strokeWidth={3} />
                       </div>
                   </div>
              )}

              {/* Pin Icon (Absolute) */}
              {note.isPinned && !isSelectMode && (
                  <div className="absolute top-2 right-2 z-20">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center bg-black/5 dark:bg-white/10 backdrop-blur-sm text-slate-700 dark:text-white">
                           <Pin size={14} fill="currentColor" />
                      </div>
                  </div>
              )}

              {/* Hover Actions Bar */}
              <div className="hidden group-hover:flex items-center justify-between px-2 pb-2 pt-1 transition-opacity duration-200">
                  <div className="flex gap-0.5">
                      <button 
                          onClick={(e) => { e.stopPropagation(); onUpdateTask({...note, reminder: addDays(new Date(), 1)})}}
                          className={`p-1.5 rounded-full ${isDarkBg ? 'hover:bg-white/20 text-slate-300' : 'hover:bg-black/10 text-slate-500'}`} 
                          title="Remind me"
                      >
                          <Bell size={16}/>
                      </button>
                      <button 
                         onClick={(e) => { e.stopPropagation(); /* Collaborator Logic */ }}
                         className={`p-1.5 rounded-full ${isDarkBg ? 'hover:bg-white/20 text-slate-300' : 'hover:bg-black/10 text-slate-500'}`} 
                         title="Collaborator"
                      >
                          <UserPlus size={16}/>
                      </button>
                      <button 
                         onClick={(e) => { e.stopPropagation(); /* Color Palette Logic */ }}
                         className={`p-1.5 rounded-full ${isDarkBg ? 'hover:bg-white/20 text-slate-300' : 'hover:bg-black/10 text-slate-500'}`} 
                         title="Background options"
                      >
                          <Palette size={16}/>
                      </button>
                      <button 
                         onClick={(e) => { e.stopPropagation(); /* Image Logic */ }}
                         className={`p-1.5 rounded-full ${isDarkBg ? 'hover:bg-white/20 text-slate-300' : 'hover:bg-black/10 text-slate-500'}`} 
                         title="Add image"
                      >
                          <ImageIcon size={16}/>
                      </button>
                      <button 
                          onClick={(e) => { e.stopPropagation(); onUpdateTask({...note, isArchived: !note.isArchived})}}
                          className={`p-1.5 rounded-full ${isDarkBg ? 'hover:bg-white/20 text-slate-300' : 'hover:bg-black/10 text-slate-500'}`} 
                          title={note.isArchived ? "Unarchive" : "Archive"}
                      >
                          <Archive size={16}/>
                      </button>
                      <button 
                         onClick={(e) => { e.stopPropagation(); /* More Options */ }}
                         className={`p-1.5 rounded-full ${isDarkBg ? 'hover:bg-white/20 text-slate-300' : 'hover:bg-black/10 text-slate-500'}`} 
                         title="More"
                      >
                          <MoreVertical size={16}/>
                      </button>
                  </div>
              </div>
          </div>
      );
  };

  const renderNoteInput = () => {
      if (!isNoteInputExpanded) {
          return (
              <div 
                  className="w-full max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-xl shadow-[0_1px_2px_0_rgba(60,64,67,0.3),0_1px_3px_1px_rgba(60,64,67,0.15)] border border-transparent dark:border-slate-800 flex items-center justify-between px-4 py-3 cursor-text transition-all hover:shadow-[0_1px_3px_0_rgba(60,64,67,0.3),0_4px_8px_3px_rgba(60,64,67,0.15)]"
                  onClick={() => setIsNoteInputExpanded(true)}
              >
                  <span className="text-slate-600 dark:text-slate-400 font-bold text-sm tracking-wide">Take a note...</span>
                  <div className="flex items-center gap-4 text-slate-500">
                      <button className="hover:text-slate-700 dark:hover:text-slate-200 transition-colors" title="New list"><ListTodo size={20} /></button>
                      <button className="hover:text-slate-700 dark:hover:text-slate-200 transition-colors" title="New note with image"><ImageIcon size={20} /></button>
                  </div>
              </div>
          );
      }

      return (
          <div 
              ref={noteInputRef}
              className="w-full max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-xl shadow-[0_1px_2px_0_rgba(60,64,67,0.3),0_2px_6px_2px_rgba(60,64,67,0.15)] border border-slate-200 dark:border-slate-700 relative overflow-visible transition-all animate-scale-in"
              style={{ backgroundColor: noteInputColor !== '#ffffff' ? noteInputColor : undefined }}
          >
              <div className="flex items-start p-4 pb-2 gap-2">
                  <div className="flex-1 space-y-2">
                       <div className="flex items-center justify-between">
                           <input 
                              value={noteInputTitle}
                              onChange={(e) => setNoteInputTitle(e.target.value)}
                              placeholder="Title"
                              className={`flex-1 text-base font-bold bg-transparent outline-none placeholder:text-slate-500 text-slate-900 dark:text-white ${noteInputColor === '#1e293b' ? 'text-white' : ''}`}
                              autoFocus={!isChecklistMode}
                           />
                           <button 
                              onClick={() => setNoteInputIsPinned(!noteInputIsPinned)}
                              className={`p-2 rounded-full hover:bg-black/5 transition-colors ${noteInputIsPinned ? 'text-slate-900' : 'text-slate-400'}`}
                           >
                               <Pin size={20} fill={noteInputIsPinned ? "currentColor" : "none"} />
                           </button>
                       </div>
                       
                       {isChecklistMode ? (
                           <div className="space-y-1">
                               {checklistItems.map((item, index) => (
                                   <div key={item.id} className="flex items-center gap-2 group">
                                       <Plus size={16} className="text-slate-400" />
                                       <input 
                                           value={item.text}
                                           onChange={(e) => handleChecklistChange(item.id, e.target.value)}
                                           onKeyDown={(e) => {
                                               if (e.key === 'Enter') {
                                                   e.preventDefault();
                                                   handleChecklistEnter(index);
                                               }
                                               if (e.key === 'Backspace' && !item.text) {
                                                   e.preventDefault();
                                                   handleChecklistDelete(index);
                                               }
                                           }}
                                           className={`flex-1 bg-transparent outline-none text-sm ${noteInputColor === '#1e293b' ? 'text-slate-300' : 'text-slate-700 dark:text-slate-300'}`}
                                           placeholder="List item"
                                           autoFocus
                                       />
                                       <button onClick={() => handleChecklistDelete(index)} className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500"><X size={14}/></button>
                                   </div>
                               ))}
                               <div className="flex items-center gap-2 py-1 cursor-text" onClick={() => handleChecklistEnter(checklistItems.length - 1)}>
                                   <Plus size={16} className="text-slate-400" />
                                   <span className="text-sm text-slate-500">List item</span>
                               </div>
                           </div>
                       ) : (
                           <textarea 
                              value={noteInputContent}
                              onChange={(e) => setNoteInputContent(e.target.value)}
                              placeholder="Take a note..."
                              className={`w-full text-sm font-medium bg-transparent outline-none placeholder:text-slate-500/70 text-slate-800 dark:text-slate-200 resize-none min-h-[46px] ${noteInputColor === '#1e293b' ? 'text-slate-300' : ''}`}
                              rows={2}
                           />
                       )}
                       
                       {/* Chips Row: Reminder / Tags Preview */}
                       {(noteInputReminder) && (
                           <div className="flex gap-2 pt-1">
                               {noteInputReminder && (
                                   <div className="flex items-center gap-1 bg-black/5 dark:bg-white/10 px-2 py-0.5 rounded-full text-[11px] font-bold text-slate-700 dark:text-slate-300 border border-black/5">
                                       <Clock size={12} />
                                       {format(noteInputReminder, 'MMM d, h:mm a')}
                                       <button onClick={() => setNoteInputReminder(undefined)} className="ml-1 hover:text-red-500"><X size={12}/></button>
                                   </div>
                               )}
                           </div>
                       )}

                       {/* Attachments Preview */}
                       {noteInputAttachments.length > 0 && (
                           <div className="flex gap-2 overflow-x-auto pt-2">
                               {noteInputAttachments.map(att => (
                                   <div key={att.id} className="w-16 h-16 rounded-md overflow-hidden relative group border border-black/10">
                                       <img src={att.url} className="w-full h-full object-cover" />
                                       <button onClick={() => setNoteInputAttachments(prev => prev.filter(a => a.id !== att.id))} className="absolute top-0 right-0 bg-black/50 text-white p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"><X size={12}/></button>
                                   </div>
                               ))}
                           </div>
                       )}
                  </div>
              </div>

              {/* Toolbar */}
              <div className="flex items-center justify-between px-2 py-1">
                   <div className="flex items-center gap-0.5">
                       <button onClick={toggleReminder} className={`p-2 rounded-full hover:bg-black/5 transition-colors ${noteInputReminder ? 'text-slate-800 bg-black/5' : 'text-slate-600 dark:text-slate-400'}`} title="Remind me">
                           <Bell size={18} />
                       </button>
                       <button className="p-2 rounded-full hover:bg-black/5 text-slate-600 dark:text-slate-400 transition-colors" title="Collaborator">
                           <UserPlus size={18} />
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
                       <button onClick={() => fileInputRef.current?.click()} className="p-2 rounded-full hover:bg-black/5 text-slate-600 dark:text-slate-400 transition-colors" title="Add image">
                           <ImageIcon size={18} />
                           <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload}/>
                       </button>
                       <button onClick={() => setNoteInputIsArchived(!noteInputIsArchived)} className={`p-2 rounded-full hover:bg-black/5 transition-colors ${noteInputIsArchived ? 'text-slate-800 bg-black/5' : 'text-slate-600 dark:text-slate-400'}`} title="Archive">
                           <Archive size={18} />
                       </button>
                       <button onClick={() => { /* More options logic */ }} className="p-2 rounded-full hover:bg-black/5 text-slate-600 dark:text-slate-400 transition-colors" title="More">
                           <MoreVertical size={18} />
                       </button>
                       <button onClick={toggleChecklistMode} className={`p-2 rounded-full hover:bg-black/5 transition-colors ${isChecklistMode ? 'text-slate-800 bg-black/5' : 'text-slate-600 dark:text-slate-400'}`} title="Checklist">
                           <ListTodo size={18} />
                       </button>
                   </div>
                   <button 
                      onClick={handleSaveNoteInput}
                      className="px-6 py-2 rounded-md font-bold text-slate-800 dark:text-white hover:bg-black/5 transition-colors text-sm"
                   >
                       Close
                   </button>
              </div>
          </div>
      );
  };

  const isTaskView = viewType !== ViewType.Notes && viewType !== ViewType.Search;
  const pinnedNotes = filteredTasks.filter(t => t.isPinned);
  const otherNotes = filteredTasks.filter(t => !t.isPinned);

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-950 relative overflow-hidden">
      {/* Header */}
      <div className="min-h-[64px] pt-safe pb-2 flex items-center justify-between px-6 sticky top-0 z-30 shrink-0 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200/50 dark:border-slate-800/50 transition-all">
        {!isSelectMode ? (
            <>
                <div className="flex items-center gap-4">
                    <button onClick={onMenuClick} className="md:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors active:scale-95">
                        <Menu size={20} />
                    </button>
                    <div>
                        {viewType === ViewType.Notes ? (
                            <div className="relative group cursor-pointer" onClick={() => setShowNoteFilterMenu(!showNoteFilterMenu)}>
                                <div className="flex items-center gap-2">
                                    <h1 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                        {icon}
                                        {title}
                                    </h1>
                                    <ChevronDown size={14} className="text-slate-400 group-hover:text-slate-600 transition-colors" />
                                </div>
                                {showNoteFilterMenu && (
                                    <>
                                        <div className="fixed inset-0 z-20" onClick={(e) => { e.stopPropagation(); setShowNoteFilterMenu(false); }}/>
                                        <div className="absolute top-full left-0 mt-2 w-48 bg-white dark:bg-slate-900 rounded-xl shadow-xl ring-1 ring-slate-100 dark:ring-slate-700 z-30 py-1 animate-scale-in">
                                            <button onClick={() => { setNoteFilter('active'); setShowNoteFilterMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Notebook size={16} className="text-yellow-500"/> Notes
                                            </button>
                                            <button onClick={() => { setNoteFilter('archive'); setShowNoteFilterMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Archive size={16} className="text-slate-500"/> Archive
                                            </button>
                                            <button onClick={() => { setNoteFilter('trash'); setShowNoteFilterMenu(false); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 text-red-600">
                                                <Trash2 size={16} className="text-red-500"/> Trash
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ) : isTaskView ? (
                            <div className="relative group cursor-pointer" onClick={() => setShowTaskViewMenu(!showTaskViewMenu)}>
                                <div className="flex items-center gap-2">
                                    <h1 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                                        {icon}
                                        {title}
                                    </h1>
                                    <ChevronDown size={14} className="text-slate-400 group-hover:text-slate-600 transition-colors" />
                                </div>
                                {showTaskViewMenu && (
                                    <>
                                        <div className="fixed inset-0 z-20" onClick={(e) => { e.stopPropagation(); setShowTaskViewMenu(false); }}/>
                                        <div className="absolute top-full left-0 mt-2 w-52 bg-white dark:bg-slate-900 rounded-xl shadow-xl ring-1 ring-slate-100 dark:ring-slate-700 z-30 py-1 animate-scale-in">
                                            <div className="px-4 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Switch View</div>
                                            <button onClick={() => { onChangeView?.(ViewType.Inbox); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Inbox size={16} className="text-blue-500"/> Inbox
                                            </button>
                                            <button onClick={() => { onChangeView?.(ViewType.Today); }} className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                                <Sun size={16} className="text-amber-500"/> Today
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
                    </div>
                </div>
                <div className="flex items-center gap-2">
                   <div className="relative">
                       <button onClick={() => setShowMenu(!showMenu)} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors active:scale-95">
                           <MoreVertical size={20} />
                       </button>
                       {showMenu && (
                           <>
                               <div className="fixed inset-0 z-20" onClick={() => setShowMenu(false)} />
                               <div className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-slate-900 rounded-xl shadow-xl ring-1 ring-slate-100 dark:ring-slate-700 z-30 py-1 animate-scale-in origin-top-right">
                                   <button 
                                      onClick={toggleSelectMode}
                                      className="w-full text-left px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2"
                                    >
                                       <CheckCircle2 size={16} /> Select Items
                                   </button>
                               </div>
                           </>
                       )}
                   </div>
                </div>
            </>
        ) : (
            <>
                <div className="flex items-center gap-3">
                    <button onClick={toggleSelectMode} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full">
                        <X size={20} />
                    </button>
                    <span className="text-lg font-bold text-slate-800 dark:text-white">{selectedIds.size} Selected</span>
                </div>
                <button onClick={selectAll} className="text-blue-600 font-medium text-sm hover:underline">
                    {selectedIds.size === filteredTasks.length ? "Deselect All" : "Select All"}
                </button>
            </>
        )}
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-0 relative">
        {filteredTasks.length === 0 && viewType !== ViewType.Notes ? (
            <div className="text-center py-32 text-slate-300 dark:text-slate-600 flex flex-col items-center select-none animate-fade-in">
                <div className="mb-6 p-6 bg-white dark:bg-slate-900 rounded-full shadow-sm border border-slate-100 dark:border-slate-800">
                    <Sun size={48} strokeWidth={1.5} className="text-slate-200 dark:text-slate-700"/>
                </div>
                <p className="text-lg font-medium text-slate-400 dark:text-slate-500">
                    All clear for now!
                </p>
                <button onClick={() => setIsQuickAddOpen(true)} className="mt-4 text-blue-600 font-bold text-sm hover:underline">
                    Add a task
                </button>
            </div>
        ) : (
            (viewType === ViewType.Notes) ? (
                <div className="p-4 sm:p-6 pb-32 space-y-4 max-w-[1200px] mx-auto">
                    {noteFilter === 'active' && <div className="flex justify-center mb-8 relative z-20">{renderNoteInput()}</div>}
                    
                    {filteredTasks.length === 0 ? (
                        <div className="text-center py-20 text-slate-300 dark:text-slate-600">
                            <Notebook size={48} className="mx-auto mb-4 opacity-20"/>
                            <p>No notes here.</p>
                        </div>
                    ) : (
                        <>
                            {pinnedNotes.length > 0 && (
                                <div className="mb-8">
                                    <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 px-1 flex items-center gap-1">
                                        <Pin size={12} fill="currentColor"/> Pinned
                                    </h3>
                                    <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
                                        {pinnedNotes.map(renderNoteCard)}
                                    </div>
                                </div>
                            )}
                            
                            {(pinnedNotes.length > 0 && otherNotes.length > 0) && (
                                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 px-1">Others</h3>
                            )}
                            
                            <div className="columns-1 sm:columns-2 lg:columns-3 gap-4 space-y-4">
                                {otherNotes.map(renderNoteCard)}
                            </div>
                        </>
                    )}
                </div>
            ) : (
                <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-3 pb-32 animate-fade-in">
                    {filteredTasks.map(task => {
                        const now = new Date();
                        const taskDate = task.dueDate ? new Date(task.dueDate) : null;
                        const isOverdue = taskDate && !task.isCompleted && !task.isNote && isBefore(startOfDay(taskDate), startOfDay(now));
                        const isSelected = selectedIds.has(task.id);
                        
                        return (
                            <div 
                                key={task.id} 
                                className={`
                                    group relative flex items-start p-4 rounded-xl transition-all duration-200 cursor-pointer border
                                    ${isSelected 
                                        ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 shadow-none' 
                                        : 'bg-white dark:bg-slate-900 border-transparent shadow-[0_1px_3px_rgba(0,0,0,0.05)] hover:shadow-md hover:border-slate-200 dark:hover:border-slate-700 hover:-translate-y-0.5'
                                    }
                                `}
                                onClick={() => isSelectMode ? toggleSelection(task.id) : onSelectTask(task.id)}
                            >
                                <div className="mr-3.5 mt-0.5 flex-shrink-0">
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); isSelectMode ? toggleSelection(task.id) : onToggleTask(task.id); }}
                                        className={`w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center transition-all duration-200 
                                            ${isSelectMode && isSelected 
                                                ? 'bg-blue-500 border-blue-500 text-white' 
                                                : task.isCompleted 
                                                    ? 'bg-slate-400 border-slate-400 text-white' 
                                                    : `bg-transparent hover:border-blue-500 ${getPriorityColor(task.priority).replace('text-', 'border-')}`
                                            }`}
                                    >
                                        {(task.isCompleted || (isSelectMode && isSelected)) && <Check size={12} strokeWidth={3} />}
                                    </button>
                                </div>
                                
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex flex-col gap-0.5">
                                            <span className={`text-[15px] font-medium leading-relaxed transition-colors ${task.isCompleted ? 'line-through text-slate-400 dark:text-slate-500 decoration-slate-300' : 'text-slate-800 dark:text-slate-200'}`}>
                                                {task.title}
                                            </span>
                                            {(task.description || (task.tags||[]).length > 0 || task.listId !== 'inbox' || taskDate) && (
                                                <div className="flex flex-wrap items-center gap-2 mt-1">
                                                     {taskDate && !task.isCompleted && (
                                                        <span className={`text-[11px] font-bold flex items-center gap-1 ${isOverdue ? 'text-red-500' : 'text-slate-400'}`}>
                                                            <CalendarIcon size={10} />
                                                            {isOverdue ? "Overdue" : format(taskDate, 'MMM d')}
                                                        </span>
                                                    )}
                                                    {task.listId !== 'inbox' && (
                                                        <span className="flex items-center gap-1 text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded-md">
                                                            <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: lists.find(l => l.id === task.listId)?.color }} />
                                                            {lists.find(l => l.id === task.listId)?.name}
                                                        </span>
                                                    )}
                                                    {(task.tags||[]).map(tag => (
                                                        <span key={tag} className="text-[10px] font-bold text-blue-500 bg-blue-50 dark:bg-blue-900/30 px-1.5 py-0.5 rounded-md">#{tag}</span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )
        )}
      </div>

      {/* FAB */}
      {viewType !== ViewType.Trash && viewType !== ViewType.Completed && viewType !== ViewType.Archive && viewType !== ViewType.Notes && !isSelectMode && (
          <div className="absolute bottom-20 right-6 md:bottom-8 md:right-8 z-20 animate-scale-in mb-safe">
              <button 
                onClick={() => setIsQuickAddOpen(true)}
                className="group w-14 h-14 flex items-center justify-center bg-blue-600 text-white rounded-full shadow-xl shadow-blue-500/30 hover:bg-blue-500 hover:scale-105 transition-all duration-300 active:scale-95"
              >
                  <Plus size={28} />
              </button>
          </div>
      )}

      {/* Bulk Actions */}
      {isSelectMode && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-[95%] max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl p-2 flex justify-between items-center z-30 animate-slide-up mb-safe">
             <button onClick={handleBulkComplete} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-blue-600 hover:bg-slate-50 rounded-xl transition-all">
                 <CheckCircle2 size={20} />
                 <span className="text-[10px] font-bold">Done</span>
             </button>
             <button onClick={handleBulkDate} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-orange-500 hover:bg-slate-50 rounded-xl transition-all">
                 <CalendarIcon size={20} />
                 <span className="text-[10px] font-bold">Date</span>
             </button>
             <button onClick={handleBulkDelete} className="flex-1 flex flex-col items-center gap-1 py-2 text-slate-600 dark:text-slate-400 hover:text-red-500 hover:bg-slate-50 rounded-xl transition-all">
                 <Trash2 size={20} />
                 <span className="text-[10px] font-bold">Delete</span>
             </button>
          </div>
      )}

      {/* PIN Modal */}
      {pendingUnlockId && (
          <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-6">
              <div className="bg-white dark:bg-slate-900 w-full max-w-xs rounded-3xl p-6 shadow-2xl animate-scale-in">
                  <div className="flex flex-col items-center gap-4">
                      <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center text-blue-600 dark:text-blue-400">
                          <Lock size={24} />
                      </div>
                      <h3 className="font-bold text-lg text-slate-900 dark:text-white">Locked Note</h3>
                      <input 
                          type="password"
                          placeholder="Enter PIN"
                          maxLength={4}
                          autoFocus
                          value={pinInput}
                          onChange={(e) => setPinInput(e.target.value)}
                          className="w-full bg-slate-100 dark:bg-slate-800 border-none rounded-xl py-3 px-4 text-center font-bold text-xl tracking-widest outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <div className="flex gap-2 w-full mt-2">
                          <button onClick={() => { setPendingUnlockId(null); setPinInput(''); }} className="flex-1 py-2.5 text-slate-500 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">Cancel</button>
                          <button onClick={handleUnlock} className="flex-1 py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/30">Unlock</button>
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
