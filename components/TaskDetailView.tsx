import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Task, Priority, List, Subtask, TaskLocation } from '../types';
import { 
  X, 
  Calendar as CalendarIcon, 
  Flag, 
  CheckCircle2, 
  Circle, 
  Trash2, 
  Repeat,
  Tag,
  MapPin,
  Paperclip,
  Plus,
  ChevronRight,
  Clock,
  MoreVertical,
  Share2,
  Zap,
  CheckSquare,
  Sun,
  Moon,
  CalendarDays,
  Check,
  Hash,
  ArrowUp,
  Edit2,
  Pin,
  XCircle,
  Link as LinkIcon,
  FileText,
  Activity,
  Search,
  Image as ImageIcon,
  Sparkles,
  Loader2,
  CornerDownRight,
  Palette,
  Mic,
  PlayCircle,
  Archive,
  Copy,
  Users,
  PenTool,
  ChevronDown,
  ListTodo,
  CornerDownLeft,
  ArrowRight,
  RefreshCw
} from 'lucide-react';
import { 
    format, isBefore, startOfDay, addDays, nextMonday, 
    startOfWeek, endOfWeek, eachDayOfInterval, startOfMonth, 
    endOfMonth, isSameMonth, isToday, setHours, setMinutes, addMinutes, isSameDay
} from 'date-fns';
import { WheelPicker } from './WheelPicker';
import { parseSmartInput } from '../services/nlpService';
import { generateSubtasks } from '../services/aiService';

interface TaskDetailViewProps {
  task: Task;
  lists: List[];
  tasks?: Task[]; // Add this prop to access other tasks
  onClose: () => void;
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void; 
  onStartFocus?: (taskId: string) => void;
  onPermanentDelete?: (taskId: string) => void;
  onLinkTask?: (childId: string, parentId: string) => void;
  onSelectTask?: (taskId: string) => void;
}

const NOTE_COLORS = ['#ffffff', '#f28b82', '#fbbc04', '#fff475', '#ccff90', '#a7ffeb', '#cbf0f8', '#aecbfa', '#d7aefb', '#fdcfe8', '#e6c9a8', '#e8eaed'];

const TaskDetailView: React.FC<TaskDetailViewProps> = ({ 
    task, lists, tasks = [], onClose, onUpdateTask, onDeleteTask, onStartFocus, onPermanentDelete, onLinkTask, onSelectTask 
}) => {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [priority, setPriority] = useState(task.priority);
  const [dueDate, setDueDate] = useState<Date | undefined>(task.dueDate);
  const [subtasks, setSubtasks] = useState<Subtask[]>(task.subtasks || []);
  const [noteColor, setNoteColor] = useState(task.color || '#ffffff');
  
  // Checklist Options
  const [hideCompletedSubtasks, setHideCompletedSubtasks] = useState(false);

  // Subtask Editing State
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  
  // New/Edit Subtask Input State
  const [subtaskTitleInput, setSubtaskTitleInput] = useState('');
  const [subtaskPriority, setSubtaskPriority] = useState<Priority>(Priority.None);
  const [subtaskDueDate, setSubtaskDueDate] = useState<Date | undefined>(undefined);
  const [subtaskIsAllDay, setSubtaskIsAllDay] = useState(true);
  const [activeSubtaskPicker, setActiveSubtaskPicker] = useState<'none' | 'date'>('none');
  const [subtaskDateTab, setSubtaskDateTab] = useState<'date' | 'time'>('date');
  const [isSubtaskInputFocused, setIsSubtaskInputFocused] = useState(false);
  
  // AI State
  const [isGeneratingSubtasks, setIsGeneratingSubtasks] = useState(false);

  // Main Task States
  const [showOptions, setShowOptions] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateTab, setDateTab] = useState<'date' | 'time'>('date');
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  
  // Link Parent Task State
  const [isLinkingParent, setIsLinkingParent] = useState(false);
  const [parentSearchQuery, setParentSearchQuery] = useState('');

  // Location State
  const [showLocationInput, setShowLocationInput] = useState(false);
  const [locationName, setLocationName] = useState(task.location?.name || '');
  
  // File Input Ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);
  const subtaskInputRef = useRef<HTMLInputElement>(null);
  
  // Time Picker State
  const [selectedHour, setSelectedHour] = useState('09');
  const [selectedMinute, setSelectedMinute] = useState('00');
  const hours = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0'));
  const minutes = Array.from({ length: 12 }, (_, i) => (i * 5).toString().padStart(2, '0'));

  // Sync state if task prop changes (Remote Sync Support)
  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description || '');
    setPriority(task.priority);
    setDueDate(task.dueDate);
    setNoteColor(task.color || '#ffffff');
    if (JSON.stringify(task.subtasks) !== JSON.stringify(subtasks)) {
         setSubtasks(task.subtasks || []);
    }
    setLocationName(task.location?.name || '');
  }, [task]); // Watch the entire task object for remote updates

  const handleSave = (updatedFields: Partial<Task> = {}) => {
    onUpdateTask({
      ...task,
      title,
      description,
      priority,
      dueDate,
      subtasks,
      color: noteColor,
      ...updatedFields
    });
  };

  const handleTitleBlur = () => handleSave({ title });
  const handleDescBlur = () => handleSave({ description });

  // Debounced subtask update to avoid excessive writes
  useEffect(() => {
    const handler = setTimeout(() => {
        if (JSON.stringify(subtasks) !== JSON.stringify(task.subtasks)) {
            onUpdateTask({ ...task, subtasks });
        }
    }, 500);
    return () => clearTimeout(handler);
  }, [subtasks]);

  const saveSubtask = () => {
    // Smart Parsing
    let finalTitle = subtaskTitleInput;
    let finalPriority = subtaskPriority;
    let finalDate = subtaskDueDate;
    let finalIsAllDay = subtaskIsAllDay;
    let finalTags: string[] = [];

    if (subtaskTitleInput.trim()) {
        const result = parseSmartInput(subtaskTitleInput);
        finalTitle = result.cleanTitle;
        if (result.priority !== undefined && subtaskPriority === Priority.None) finalPriority = result.priority;
        if (result.dueDate && !subtaskDueDate) {
            finalDate = result.dueDate;
            finalIsAllDay = result.isAllDay;
        }
        if (result.tags.length > 0) finalTags = result.tags;
    }

    if (!finalTitle.trim()) return;

    if (editingSubtaskId) {
        // Update Existing
        const updatedSubtasks = subtasks.map(s => {
            if (s.id === editingSubtaskId) {
                return {
                    ...s,
                    title: finalTitle,
                    priority: finalPriority,
                    dueDate: finalDate,
                    isAllDay: finalIsAllDay,
                    tags: finalTags
                };
            }
            return s;
        });
        setSubtasks(updatedSubtasks);
        // Exit Edit Mode
        setEditingSubtaskId(null);
        resetSubtaskInput();
    } else {
        // Create New - Add to top or appropriate position
        const newSubtask: Subtask = {
            id: Date.now().toString(),
            title: finalTitle,
            isCompleted: false,
            priority: finalPriority,
            dueDate: finalDate,
            isAllDay: finalIsAllDay,
            tags: finalTags
        };
        // Add to the beginning of active tasks
        const active = subtasks.filter(s => !s.isCompleted);
        const completed = subtasks.filter(s => s.isCompleted);
        setSubtasks([...active, newSubtask, ...completed]);
        
        // FAST ADD: Clear input but KEEP edit mode active (focus remains)
        setSubtaskTitleInput('');
        setSubtaskPriority(Priority.None);
        setSubtaskDueDate(undefined);
        setSubtaskIsAllDay(true);
        setActiveSubtaskPicker('none');
        
        // Ensure focus stays
        setTimeout(() => subtaskInputRef.current?.focus(), 0);
    }
  };

  const resetSubtaskInput = () => {
      setSubtaskTitleInput('');
      setSubtaskPriority(Priority.None);
      setSubtaskDueDate(undefined);
      setSubtaskIsAllDay(true);
      setActiveSubtaskPicker('none');
      setSubtaskDateTab('date');
      setEditingSubtaskId(null);
  };

  const handleAiSubtasks = async () => {
      setIsGeneratingSubtasks(true);
      try {
          const suggestions = await generateSubtasks(title);
          const newSubtasks: Subtask[] = suggestions.map((t, i) => ({
              id: Date.now().toString() + i,
              title: t,
              isCompleted: false
          }));
          
          setSubtasks([...subtasks, ...newSubtasks]);
      } catch (e) {
          console.error(e);
      } finally {
          setIsGeneratingSubtasks(false);
      }
  };

  const startEditingSubtask = (st: Subtask) => {
      setEditingSubtaskId(st.id);
      setSubtaskTitleInput(st.title);
      setSubtaskPriority(st.priority || Priority.None);
      setSubtaskDueDate(st.dueDate ? new Date(st.dueDate) : undefined);
      setSubtaskIsAllDay(st.isAllDay !== undefined ? st.isAllDay : true);
      setIsSubtaskInputFocused(true);
      
      // Focus after render
      setTimeout(() => subtaskInputRef.current?.focus(), 50);
  };

  const toggleSubtask = (id: string) => {
    // When toggling, we want to visually move item to bottom/top
    const updatedSubtasks = subtasks.map(st => st.id === id ? { ...st, isCompleted: !st.isCompleted } : st);
    
    // Auto Sort: Active first, Completed last
    const sortedSubtasks = [...updatedSubtasks].sort((a, b) => {
        if (a.isCompleted === b.isCompleted) return 0;
        return a.isCompleted ? 1 : -1;
    });

    setSubtasks(sortedSubtasks);
  };

  const deleteSubtask = (id: string) => {
      setSubtasks(subtasks.filter(s => s.id !== id));
      if (editingSubtaskId === id) resetSubtaskInput();
  }

  const updateDate = (d: Date, isSubtask = false) => {
      let newDate = d;
      // Preserve time if modifying existing
      const current = isSubtask ? subtaskDueDate : dueDate;
      if (current) {
          newDate = setHours(setMinutes(d, current.getMinutes()), current.getHours());
      }
      
      if (isSubtask) {
          setSubtaskDueDate(newDate);
      } else {
          setDueDate(newDate);
          onUpdateTask({ ...task, dueDate: newDate });
          setShowDatePicker(false);
      }
  };

  const updateTime = (h: string, m: string, isSubtask = false) => {
      if (isSubtask) {
        setSelectedHour(h);
        setSelectedMinute(m);
        if (subtaskDueDate) {
            const newDate = setHours(setMinutes(subtaskDueDate, parseInt(m)), parseInt(h));
            setSubtaskDueDate(newDate);
            setSubtaskIsAllDay(false);
        } else {
            // If no date selected, assume today
            const today = new Date();
            const newDate = setHours(setMinutes(today, parseInt(m)), parseInt(h));
            setSubtaskDueDate(newDate);
            setSubtaskIsAllDay(false);
        }
      } else {
        setSelectedHour(h);
        setSelectedMinute(m);
        if (dueDate) {
            const newDate = setHours(setMinutes(dueDate, parseInt(m)), parseInt(h));
            setDueDate(newDate);
            onUpdateTask({ ...task, dueDate: newDate, isAllDay: false });
        }
      }
  };

  const handleLocationSave = () => {
      if (locationName.trim()) {
          onUpdateTask({ ...task, location: { name: locationName } });
      } else {
          onUpdateTask({ ...task, location: undefined });
      }
      setShowLocationInput(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64String = reader.result as string;
              const newAttachment = {
                  id: Date.now().toString(),
                  title: file.name,
                  type: 'image' as const,
                  url: base64String
              };
              onUpdateTask({
                  ...task,
                  attachments: [...(task.attachments || []), newAttachment]
              });
          };
          reader.readAsDataURL(file);
      }
  };

  const handleAddDrawing = () => {
      const newAttachment = {
          id: Date.now().toString(),
          title: "Drawing",
          type: 'drawing' as const,
          url: "https://via.placeholder.com/400x300/e2e8f0/94a3b8?text=Drawing+Canvas"
      };
      onUpdateTask({
          ...task,
          attachments: [...(task.attachments || []), newAttachment]
      });
  };

  const handleCopyToDocs = () => {
      alert("Content copied to Google Docs (Simulated)");
      setShowOptions(false);
  };

  const handleAddCollaborator = () => {
      const newCollab = "User " + (Math.floor(Math.random() * 100));
      onUpdateTask({ ...task, collaborators: [...(task.collaborators || []), newCollab] });
      setShowOptions(false);
  };

  const currentList = lists.find(l => l.id === task.listId);
  
  const getDateText = (date?: Date, isAllDay = false) => {
      if (!date) return null;
      const now = new Date();
      let text = format(date, 'd MMM yyyy');
      
      if (!isAllDay) {
          text += `, ${format(date, 'HH:mm')}`;
      }

      if (isBefore(date, startOfDay(now)) && !task.isCompleted) {
           return <span className="text-red-500 font-medium">{text}</span>;
      }
      
      return <span className="text-slate-500 font-medium">{text}</span>;
  };

  const getPriorityColor = (p: Priority) => {
      switch (p) {
          case Priority.High: return 'text-red-500';
          case Priority.Medium: return 'text-yellow-500';
          case Priority.Low: return 'text-blue-500';
          default: return 'text-slate-400';
      }
  };

  // --- Search Logic for Linking Parent ---
  const filteredParentTasks = useMemo(() => {
      if (!isLinkingParent) return [];
      const query = parentSearchQuery.toLowerCase();
      return tasks.filter(t => 
          t.id !== task.id && // Exclude self
          !t.isDeleted && 
          (t.title.toLowerCase().includes(query) || (t.description || '').toLowerCase().includes(query))
      ).slice(0, 20); // Limit to top 20 matches
  }, [tasks, task.id, parentSearchQuery, isLinkingParent]);

  // --- Find Linked Tasks Objects ---
  const linkedTaskObjects = useMemo(() => {
      if (!task.linkedTasks || task.linkedTasks.length === 0) return [];
      return tasks.filter(t => task.linkedTasks?.includes(t.id));
  }, [task.linkedTasks, tasks]);

  // --- Renderers for Date Picker ---
  const renderCalendar = (isSubtask = false) => {
      const today = new Date();
      const calendarDays = eachDayOfInterval({
          start: startOfWeek(startOfMonth(calendarMonth)),
          end: endOfWeek(endOfMonth(calendarMonth))
      });

      return (
          <div className="p-4 space-y-4">
              <div className="flex justify-between gap-2 overflow-x-auto pb-2 no-scrollbar">
                  <button onClick={() => updateDate(today, isSubtask)} className="flex flex-col items-center gap-1 p-2 bg-blue-50 rounded-lg min-w-[70px]">
                      <Sun size={20} className="text-blue-500"/>
                      <span className="text-xs font-bold text-blue-700">Today</span>
                  </button>
                  <button onClick={() => updateDate(addDays(today, 1), isSubtask)} className="flex flex-col items-center gap-1 p-2 bg-orange-50 rounded-lg min-w-[70px]">
                      <Sun size={20} className="text-orange-500"/>
                      <span className="text-xs font-bold text-orange-700">Tmrw</span>
                  </button>
                  <button onClick={() => updateDate(nextMonday(today), isSubtask)} className="flex flex-col items-center gap-1 p-2 bg-purple-50 rounded-lg min-w-[70px]">
                      <CalendarDays size={20} className="text-purple-500"/>
                      <span className="text-xs font-bold text-purple-700">Next Wk</span>
                  </button>
              </div>

              <div>
                  <div className="flex items-center justify-between mb-4">
                      <span className="font-bold text-lg">{format(calendarMonth, 'MMMM yyyy')}</span>
                  </div>
                  <div className="grid grid-cols-7 text-center text-xs text-slate-400 font-bold mb-2">
                      {['S','M','T','W','T','F','S'].map(d => <div key={d}>{d}</div>)}
                  </div>
                  <div className="grid grid-cols-7 gap-y-1">
                      {calendarDays.map((day, i) => {
                          const isCurrent = isSameMonth(day, calendarMonth);
                          const targetDate = isSubtask ? subtaskDueDate : dueDate;
                          const isSelected = targetDate && isSameDay(day, targetDate);
                          
                          return (
                              <button 
                                key={i} 
                                onClick={() => updateDate(day, isSubtask)}
                                className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors ${isSelected ? 'bg-blue-600 text-white' : (isCurrent ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-300')}`}
                              >
                                  {format(day, 'd')}
                              </button>
                          )
                      })}
                  </div>
              </div>
          </div>
      )
  };

  const renderTimePicker = (isSubtask = false) => (
      <div className="p-4 flex flex-col items-center justify-center gap-2 h-48">
           <div className="flex items-center justify-center gap-2">
                <WheelPicker items={hours} selected={selectedHour} onSelect={(h) => updateTime(h, selectedMinute, isSubtask)} />
                <span className="text-xl font-bold">:</span>
                <WheelPicker items={minutes} selected={selectedMinute} onSelect={(m) => updateTime(selectedHour, m, isSubtask)} />
           </div>
           {isSubtask && (
               <button 
                onClick={() => setSubtaskIsAllDay(!subtaskIsAllDay)} 
                className={`mt-2 px-3 py-1 rounded-full text-xs font-bold transition-colors ${subtaskIsAllDay ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}
               >
                   {subtaskIsAllDay ? "All Day" : "Specific Time"}
               </button>
           )}
      </div>
  );

  const renderSubtaskInputArea = () => (
      <>
        <div className="flex items-center gap-3 p-3">
            <Plus size={18} className="text-slate-400" />
            <input 
                ref={subtaskInputRef}
                value={subtaskTitleInput}
                onChange={(e) => setSubtaskTitleInput(e.target.value)}
                onFocus={() => setIsSubtaskInputFocused(true)}
                onKeyDown={(e) => { 
                    if (e.key === 'Enter') {
                        e.preventDefault(); 
                        saveSubtask(); 
                    }
                    if (e.key === 'Escape') resetSubtaskInput();
                }}
                placeholder={isSubtaskInputFocused ? (editingSubtaskId ? "Edit subtask..." : "Add next item...") : "List item"}
                className="flex-1 bg-transparent text-sm outline-none placeholder-slate-400"
            />
            {subtaskTitleInput && (
                <button 
                    onClick={saveSubtask} 
                    className="text-white bg-blue-500 p-1.5 rounded-full hover:bg-blue-600 transition-colors shadow-sm"
                    title="Add Item"
                >
                    <CornerDownLeft size={14} strokeWidth={3} />
                </button>
            )}
        </div>
        
        {/* Subtask Toolbar - Visible when focused or editing. Simplified for Notes */}
        {(isSubtaskInputFocused || subtaskTitleInput || editingSubtaskId) && (
            <div className="flex items-center justify-between px-3 pb-2 animate-in slide-in-from-top-1">
                <div className="flex gap-1">
                    {!task.isNote && (
                        <>
                            <button 
                            onClick={() => setActiveSubtaskPicker(activeSubtaskPicker === 'date' ? 'none' : 'date')}
                            className={`p-1.5 rounded-lg transition-colors ${subtaskDueDate || activeSubtaskPicker === 'date' ? 'text-orange-500 bg-orange-50' : 'text-slate-400 hover:bg-slate-200'}`}
                            >
                                <CalendarIcon size={16} />
                                {subtaskDueDate && <span className="ml-1 text-[10px] font-bold">{format(subtaskDueDate, 'dd/MM')}</span>}
                            </button>
                            
                            <button 
                            onClick={() => setSubtaskPriority(prev => prev === Priority.High ? Priority.None : prev + 1)}
                            className={`p-1.5 rounded-lg transition-colors ${subtaskPriority !== Priority.None ? 'bg-slate-200' : 'text-slate-400 hover:bg-slate-200'}`}
                            >
                                <Flag size={16} className={subtaskPriority !== Priority.None ? getPriorityColor(subtaskPriority) : ''} fill={subtaskPriority !== Priority.None ? "currentColor" : "none"}/>
                            </button>
                        </>
                    )}
                    
                    <button 
                    onClick={() => setSubtaskTitleInput(prev => prev + " #")}
                    className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200"
                    >
                        <Hash size={16} />
                    </button>
                </div>
                {editingSubtaskId && (
                    <button onClick={resetSubtaskInput} className="text-xs text-slate-400 hover:text-slate-600 px-2">Cancel</button>
                )}
            </div>
        )}
        
        {/* Inline Calendar for Subtasks */}
        {activeSubtaskPicker === 'date' && (
            <div className="border-t border-slate-100 bg-white rounded-b-xl overflow-hidden">
                <div className="flex border-b border-slate-200">
                    <button onClick={() => setSubtaskDateTab('date')} className={`flex-1 py-2 text-xs font-bold ${subtaskDateTab === 'date' ? 'bg-white text-blue-600' : 'text-slate-500'}`}>Date</button>
                    <button onClick={() => setSubtaskDateTab('time')} className={`flex-1 py-2 text-xs font-bold ${subtaskDateTab === 'time' ? 'bg-white text-blue-600' : 'text-slate-500'}`}>Time</button>
                </div>
                {subtaskDateTab === 'date' ? renderCalendar(true) : renderTimePicker(true)}
            </div>
        )}
      </>
  );

  const renderSubtaskList = () => (
      <div className={`${task.isNote ? 'mt-2' : 'pt-4 border-t border-black/5'}`}>
          <div className="flex items-center justify-between mb-2">
              {!task.isNote && (
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <CheckSquare size={16} className="text-slate-400" /> Subtasks
                  </h3>
              )}
              {/* Only show AI for standard tasks or if user wants it */}
              {!task.isNote && (
                  <button 
                    onClick={handleAiSubtasks}
                    disabled={isGeneratingSubtasks}
                    className="text-xs font-bold text-purple-600 bg-purple-50 hover:bg-purple-100 px-2 py-1 rounded-md transition-colors flex items-center gap-1"
                  >
                      {isGeneratingSubtasks ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      AI Breakdown
                  </button>
              )}
          </div>
          
          <div className="space-y-1">
              {/* Active Subtasks */}
              {subtasks.filter(s => !s.isCompleted).map(st => (
                  <div key={st.id}>
                      {editingSubtaskId === st.id ? (
                          <div className="bg-slate-50 rounded-xl border border-blue-200 shadow-sm ring-1 ring-blue-100 mt-2 mb-2">
                              {renderSubtaskInputArea()}
                          </div>
                      ) : (
                          <div className={`flex items-start gap-3 group py-2 hover:bg-black/5 px-2 -mx-2 rounded-lg transition-colors cursor-pointer ${st.isCompleted ? 'opacity-60' : ''}`} onClick={() => startEditingSubtask(st)}>
                              <button 
                                onClick={(e) => { e.stopPropagation(); toggleSubtask(st.id); }} 
                                className={`mt-0.5 transition-colors ${st.isCompleted ? 'text-slate-500' : 'text-slate-400 hover:text-slate-600'}`}
                              >
                                  {st.isCompleted ? (
                                      <Check size={20} className="text-slate-500" strokeWidth={2.5} />
                                  ) : (
                                      <div className="w-5 h-5 border-2 border-slate-300 rounded-sm hover:border-slate-500 transition-colors" />
                                  )}
                              </button>
                              <div className="flex-1 min-w-0">
                                  <div className={`text-sm leading-relaxed ${st.isCompleted ? 'line-through text-slate-500' : 'text-slate-800'}`}>
                                      {st.title}
                                  </div>
                                  {/* Hide meta for Note Subtasks unless they have specific data */}
                                  {(st.dueDate || st.priority || (st.tags && st.tags.length > 0)) && !task.isNote && (
                                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                                          {st.dueDate && (
                                              <span className="text-[10px] bg-orange-50 text-orange-600 px-1.5 rounded flex items-center gap-1 border border-orange-100 font-medium">
                                                  <CalendarIcon size={10} /> 
                                                  {format(new Date(st.dueDate), 'MMM d')}
                                                  {!st.isAllDay && ` ${format(new Date(st.dueDate), 'HH:mm')}`}
                                              </span>
                                          )}
                                          {!!st.priority && (
                                              <span className={`text-[10px] px-1.5 rounded flex items-center gap-1 border ${getPriorityColor(st.priority)} border-current bg-white font-medium`}>
                                                  <Flag size={10} fill="currentColor" /> {Priority[st.priority]}
                                              </span>
                                          )}
                                          {st.tags && st.tags.map(tag => (
                                              <span key={tag} className="text-[10px] bg-blue-50 text-blue-500 px-1.5 rounded font-medium border border-blue-100">#{tag}</span>
                                          ))}
                                      </div>
                                  )}
                              </div>
                              <button onClick={(e) => { e.stopPropagation(); deleteSubtask(st.id); }} className="opacity-0 group-hover:opacity-100 p-1 text-slate-300 hover:text-red-500 transition-opacity">
                                  <X size={16} />
                              </button>
                          </div>
                      )}
                  </div>
              ))}
              
              {/* Add Subtask Input (Always visible for appending new items) */}
              {!editingSubtaskId && (
                  <div className={`mt-2 bg-white/50 rounded-xl border transition-colors ${isSubtaskInputFocused ? 'border-blue-200 shadow-sm ring-1 ring-blue-100' : 'border-transparent'}`}>
                      {renderSubtaskInputArea()}
                  </div>
              )}

              {/* Completed Subtasks Section */}
              {subtasks.some(s => s.isCompleted) && !hideCompletedSubtasks && (
                  <>
                      <div className="h-px bg-black/5 my-4 mx-2" />
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wide px-2 mb-2 flex items-center gap-2">
                          Checked Items <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px]">{subtasks.filter(s => s.isCompleted).length}</span>
                      </h4>
                      {subtasks.filter(s => s.isCompleted).map(st => (
                          <div key={st.id} className={`flex items-start gap-3 group py-2 hover:bg-black/5 px-2 -mx-2 rounded-lg transition-colors cursor-pointer ${st.isCompleted ? 'opacity-60' : ''}`} onClick={() => startEditingSubtask(st)}>
                              <button 
                                onClick={(e) => { e.stopPropagation(); toggleSubtask(st.id); }} 
                                className={`mt-0.5 transition-colors ${st.isCompleted ? 'text-slate-500' : 'text-slate-400 hover:text-slate-600'}`}
                              >
                                  {st.isCompleted ? (
                                      <Check size={20} className="text-slate-500" strokeWidth={2.5} />
                                  ) : (
                                      <div className="w-5 h-5 border-2 border-slate-300 rounded-sm hover:border-slate-500 transition-colors" />
                                  )}
                              </button>
                              <div className="flex-1 min-w-0">
                                  <div className={`text-sm leading-relaxed ${st.isCompleted ? 'line-through text-slate-500' : 'text-slate-800'}`}>
                                      {st.title}
                                  </div>
                              </div>
                              <button onClick={(e) => { e.stopPropagation(); deleteSubtask(st.id); }} className="opacity-0 group-hover:opacity-100 p-1 text-slate-300 hover:text-red-500 transition-opacity">
                                  <X size={16} />
                              </button>
                          </div>
                      ))}
                  </>
              )}
              
              {hideCompletedSubtasks && subtasks.some(s => s.isCompleted) && (
                  <div className="mt-4 flex justify-center">
                      <button 
                        onClick={() => setHideCompletedSubtasks(false)}
                        className="text-xs text-slate-400 hover:text-slate-600 bg-black/5 px-3 py-1.5 rounded-full font-medium transition-colors flex items-center gap-1"
                      >
                          <ChevronDown size={12} /> Show {subtasks.filter(s => s.isCompleted).length} checked items
                      </button>
                  </div>
              )}
          </div>
      </div>
  );

  return (
    <div className="h-full flex flex-col relative transition-colors duration-300" style={{ backgroundColor: noteColor }}>
      {/* 1. Header - MODIFIED for Safe Area */}
      <div className="min-h-16 pt-safe flex items-center justify-between px-4 border-b border-black/5 shrink-0">
         <div className="flex items-center gap-4">
             <div className="flex items-center gap-2 bg-white/50 px-3 py-1.5 rounded-lg border border-black/5 backdrop-blur-sm">
                 <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: lists.find(l => l.id === task.listId)?.color || '#ccc' }} />
                 <span className="text-sm font-medium text-slate-700">{lists.find(l => l.id === task.listId)?.name || 'Inbox'}</span>
             </div>
         </div>
         <div className="flex items-center gap-2">
             {task.isPinned && <Pin size={20} className="text-blue-500 mr-2 rotate-45" fill="currentColor" />}
             {(task.collaborators || []).length > 0 && (
                 <div className="flex -space-x-1.5 mr-2">
                     {task.collaborators?.map((c, i) => (
                         <div key={i} className="w-6 h-6 rounded-full bg-blue-500 border border-white flex items-center justify-center text-[8px] text-white font-bold">
                             {c.charAt(0)}
                         </div>
                     ))}
                 </div>
             )}
             <button onClick={() => setShowOptions(!showOptions)} className={`p-2 rounded-full transition-colors relative ${showOptions ? 'bg-black/10 text-slate-800' : 'text-slate-500 hover:bg-black/5'}`}>
                 <MoreVertical size={22} />
             </button>
             <button onClick={onClose} className="p-2 text-slate-500 hover:bg-black/5 rounded-full transition-colors">
                 <X size={24} />
             </button>
         </div>
      </div>

      {/* Options Menu - Bottom Sheet Style */}
      {showOptions && (
          <div className="absolute inset-0 z-50 bg-black/20 flex flex-col justify-end animate-in fade-in" onClick={() => setShowOptions(false)}>
              <div className="bg-white rounded-t-2xl shadow-2xl p-4 animate-in slide-in-from-bottom" onClick={e => e.stopPropagation()}>
                  <div className="flex justify-center mb-4">
                      <div className="w-12 h-1.5 bg-slate-200 rounded-full"></div>
                  </div>
                  
                  {/* Color Picker for Note */}
                  {task.isNote && (
                      <div className="mb-6 overflow-x-auto pb-2">
                          <div className="flex gap-3">
                              {NOTE_COLORS.map(c => (
                                  <button 
                                    key={c} 
                                    onClick={() => { setNoteColor(c); handleSave({ color: c }); }}
                                    className={`w-10 h-10 rounded-full border-2 shrink-0 ${noteColor === c ? 'border-slate-500 scale-110' : 'border-slate-200'}`}
                                    style={{ backgroundColor: c }}
                                  />
                              ))}
                          </div>
                      </div>
                  )}
                  
                  {/* Top Row Icons */}
                  <div className="grid grid-cols-4 gap-2 mb-6 border-b border-slate-100 pb-6">
                      <button 
                        onClick={() => { handleSave({ isPinned: !task.isPinned }); setShowOptions(false); }}
                        className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 active:scale-95 transition-all"
                      >
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl ${task.isPinned ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-600'}`}>
                              <Pin size={22} fill={task.isPinned ? "currentColor" : "none"} />
                          </div>
                          <span className="text-xs font-bold text-slate-600">Pin</span>
                      </button>
                      
                      <button onClick={handleAddCollaborator} className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 active:scale-95 transition-all">
                          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xl">
                              <Users size={22} />
                          </div>
                          <span className="text-xs font-bold text-slate-600">Share</span>
                      </button>
                      
                      {task.isDeleted ? (
                          <button 
                             onClick={() => { handleSave({ isDeleted: false }); setShowOptions(false); }}
                             className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 active:scale-95 transition-all"
                          >
                              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl bg-blue-100 text-blue-600`}>
                                  <RefreshCw size={22} />
                              </div>
                              <span className="text-xs font-bold text-slate-600">Restore</span>
                          </button>
                      ) : (
                          <button 
                             onClick={() => { handleSave({ isArchived: !task.isArchived }); setShowOptions(false); if (!task.isArchived) onClose(); }}
                             className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 active:scale-95 transition-all"
                          >
                              <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl ${task.isArchived ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-600'}`}>
                                  <Archive size={22} />
                              </div>
                              <span className="text-xs font-bold text-slate-600">{task.isArchived ? 'Unarchive' : 'Archive'}</span>
                          </button>
                      )}
                      
                      <button 
                         onClick={() => { if(task.isDeleted) onPermanentDelete?.(task.id); else onDeleteTask(task.id); setShowOptions(false); onClose(); }}
                         className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 active:scale-95 transition-all"
                      >
                          <div className="w-12 h-12 rounded-full bg-slate-100 text-red-500 flex items-center justify-center text-xl">
                              <Trash2 size={22} />
                          </div>
                          <span className="text-xs font-bold text-slate-600">{task.isDeleted ? 'Delete Permanently' : 'Delete'}</span>
                      </button>
                  </div>

                  {/* Feature List */}
                  <div className="space-y-1 max-h-[40vh] overflow-y-auto">
                      <button 
                        onClick={() => { setHideCompletedSubtasks(!hideCompletedSubtasks); setShowOptions(false); }}
                        className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50"
                      >
                          <CheckSquare size={20} className="text-slate-500" />
                          <span className="font-medium text-slate-700">{hideCompletedSubtasks ? "Show Completed Items" : "Hide Completed Items"}</span>
                      </button>

                      <button onClick={() => { setIsSubtaskInputFocused(true); setShowOptions(false); }} className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50">
                          <CheckSquare size={20} className="text-slate-500" />
                          <span className="font-medium text-slate-700">Add Subtask</span>
                      </button>
                      
                      <button onClick={handleCopyToDocs} className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50">
                          <Copy size={20} className="text-slate-500" />
                          <span className="font-medium text-slate-700">Copy to Google Docs</span>
                      </button>

                      <button onClick={handleAddDrawing} className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50">
                          <PenTool size={20} className="text-slate-500" />
                          <span className="font-medium text-slate-700">Add Drawing</span>
                      </button>
                      
                      <button 
                        onClick={() => { 
                            setIsLinkingParent(true); 
                            setShowOptions(false); 
                        }} 
                        className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50"
                      >
                          <LinkIcon size={20} className="text-slate-500" />
                          <span className="font-medium text-slate-700">Link Task</span>
                      </button>
                      
                      <button onClick={() => { onStartFocus?.(task.id); setShowOptions(false); }} className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50">
                          <Zap size={20} className="text-slate-500" />
                          <span className="font-medium text-slate-700">Start Focus</span>
                      </button>
                      
                      <button onClick={() => { handleSave({ isNote: !task.isNote }); setShowOptions(false); }} className="w-full flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50">
                          <FileText size={20} className="text-slate-500" />
                          <span className="font-medium text-slate-700">{task.isNote ? "Convert to Task" : "Convert to Note"}</span>
                      </button>
                  </div>
                  
                  <button onClick={() => setShowOptions(false)} className="w-full py-3 mt-4 text-center font-bold text-slate-500 bg-slate-100 rounded-xl hover:bg-slate-200">
                      Cancel
                  </button>
              </div>
          </div>
      )}

      {/* Link Task Search Overlay */}
      {isLinkingParent && (
          <div className="absolute inset-0 z-50 bg-white flex flex-col animate-in fade-in">
              <div className="h-16 border-b border-slate-100 flex items-center gap-3 px-4 shrink-0">
                  <button onClick={() => setIsLinkingParent(false)} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 rounded-full transition-colors">
                      <X size={24} />
                  </button>
                  <div className="flex-1 bg-slate-100 rounded-xl flex items-center px-3 py-2">
                      <Search size={18} className="text-slate-400 mr-2" />
                      <input 
                          autoFocus
                          value={parentSearchQuery}
                          onChange={(e) => setParentSearchQuery(e.target.value)}
                          placeholder={task.isNote ? "Search task to link..." : "Search parent task..."}
                          className="bg-transparent border-none outline-none w-full text-sm placeholder-slate-400"
                      />
                  </div>
              </div>
              
              <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
                  <h3 className="px-4 py-2 text-xs font-bold text-slate-400 uppercase tracking-wide">
                      {parentSearchQuery ? 'Search Results' : 'Recent Tasks'}
                  </h3>
                  
                  {filteredParentTasks.length === 0 ? (
                      <div className="text-center py-10 text-slate-400">
                          <p>No suitable tasks found.</p>
                      </div>
                  ) : (
                      <div className="space-y-1">
                          {filteredParentTasks.map(t => (
                              <button
                                  key={t.id}
                                  onClick={() => {
                                      if (onLinkTask) {
                                          onLinkTask(task.id, t.id); // Bi-directional link
                                          setIsLinkingParent(false);
                                      }
                                  }}
                                  className="w-full text-left p-3 hover:bg-slate-50 rounded-xl transition-colors flex items-center gap-3 border border-transparent hover:border-slate-100"
                              >
                                  <Circle size={18} className={`${getPriorityColor(t.priority)}`} />
                                  <div className="flex-1 min-w-0">
                                      <div className="font-medium text-slate-800 truncate">{t.title}</div>
                                      {t.dueDate && (
                                          <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                                              <CalendarIcon size={10} />
                                              {format(new Date(t.dueDate), 'MMM d')}
                                          </div>
                                      )}
                                  </div>
                              </button>
                          ))}
                      </div>
                  )}
              </div>
          </div>
      )}

      {/* 2. Scrollable Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
          <div className="p-5 space-y-6 pb-24">
              
              {/* Title & Checkbox */}
              <div className="flex items-start gap-4">
                  {!task.isNote && (
                      <button 
                          onClick={() => handleSave({ isCompleted: !task.isCompleted })}
                          className={`mt-1 flex-shrink-0 transition-colors ${task.isCompleted ? 'text-blue-500' : getPriorityColor(priority)}`}
                      >
                          {task.isCompleted ? <CheckCircle2 size={26} /> : <Circle size={26} strokeWidth={2.5} />}
                      </button>
                  )}
                  <div className="flex-1">
                      <textarea 
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          onBlur={handleTitleBlur}
                          placeholder="Title"
                          rows={1}
                          className={`w-full text-xl font-bold bg-transparent border-none outline-none resize-none placeholder-slate-400/70 ${task.isCompleted ? 'line-through text-slate-400' : 'text-slate-900'}`}
                          style={{ minHeight: '32px', height: 'auto' }}
                          onInput={(e) => {
                              const target = e.target as HTMLTextAreaElement;
                              target.style.height = 'auto';
                              target.style.height = `${target.scrollHeight}px`;
                          }}
                      />
                  </div>
              </div>

              {/* Description */}
              <div className={task.isNote ? "" : "pl-11"}>
                  <textarea 
                      ref={descRef}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      onBlur={handleDescBlur}
                      placeholder={task.isNote ? "Start typing..." : "Add details..."}
                      className="w-full text-base text-slate-700 bg-transparent border-none outline-none resize-none placeholder-slate-400/70 min-h-[80px]"
                  />
                  
                  {/* Linked Tasks Section */}
                  {linkedTaskObjects.length > 0 && (
                      <div className="mt-4 mb-2">
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wide mb-2 flex items-center gap-2">
                              <LinkIcon size={12} /> Linked Items
                          </h4>
                          <div className="space-y-2">
                              {linkedTaskObjects.map(linkedTask => (
                                  <div 
                                    key={linkedTask.id}
                                    onClick={() => onSelectTask?.(linkedTask.id)}
                                    className="flex items-center gap-3 p-3 bg-white/60 border border-black/5 rounded-xl hover:bg-white cursor-pointer transition-colors group"
                                  >
                                      <div className={`w-2 h-2 rounded-full ${linkedTask.isNote ? 'bg-yellow-400' : 'bg-blue-500'}`} />
                                      <span className={`text-sm font-medium flex-1 truncate ${linkedTask.isCompleted ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                                          {linkedTask.title}
                                      </span>
                                      <ArrowRight size={14} className="text-slate-300 group-hover:text-blue-500 transition-colors" />
                                  </div>
                              ))}
                          </div>
                      </div>
                  )}

                  {/* Note Quick Toolbar */}
                  {task.isNote && (
                      <div className="flex items-center gap-2 mt-4 mb-4 overflow-x-auto no-scrollbar pb-2">
                          <button 
                            onClick={() => setIsSubtaskInputFocused(true)} 
                            className="px-3 py-2 rounded-xl bg-black/5 hover:bg-black/10 text-slate-600 flex items-center gap-2 text-xs font-bold transition-colors whitespace-nowrap"
                          >
                              <ListTodo size={16} /> Checklist
                          </button>
                          <button 
                            onClick={() => fileInputRef.current?.click()} 
                            className="px-3 py-2 rounded-xl bg-black/5 hover:bg-black/10 text-slate-600 transition-colors"
                          >
                              <ImageIcon size={16} />
                          </button>
                          <button 
                            onClick={handleAddDrawing}
                            className="px-3 py-2 rounded-xl bg-black/5 hover:bg-black/10 text-slate-600 transition-colors"
                          >
                              <PenTool size={16} />
                          </button>
                          <button 
                            onClick={() => setIsLinkingParent(true)}
                            className="px-3 py-2 rounded-xl bg-black/5 hover:bg-black/10 text-slate-600 flex items-center gap-2 text-xs font-bold transition-colors whitespace-nowrap"
                          >
                              <LinkIcon size={16} /> Link
                          </button>
                      </div>
                  )}

                  {/* Attachments List */}
                  {task.attachments && task.attachments.length > 0 && (
                      <div className="flex flex-col gap-3 mt-4">
                          {task.attachments.map(att => (
                              <div key={att.id} className="relative group">
                                  {(att.type === 'image' || att.type === 'drawing') && (
                                      <div className="rounded-xl overflow-hidden border border-black/5 shadow-sm">
                                          <img src={att.url} alt={att.title} className="w-full max-h-[300px] object-cover" />
                                          {att.text && (
                                              <div className="p-3 bg-white/90 backdrop-blur-sm text-xs border-t border-black/5">
                                                  <div className="font-bold text-slate-500 mb-1 flex items-center gap-1"><Sparkles size={10}/> OCR Text</div>
                                                  <p className="text-slate-700">{att.text}</p>
                                              </div>
                                          )}
                                          {att.type === 'drawing' && <div className="absolute top-2 left-2 bg-black/50 text-white text-[10px] px-2 py-1 rounded-full backdrop-blur-sm">Drawing</div>}
                                      </div>
                                  )}
                                  
                                  {att.type === 'voice' && (
                                      <div className="bg-white/50 border border-black/5 p-3 rounded-xl flex items-center gap-3">
                                          <div className="w-10 h-10 rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0">
                                              <PlayCircle size={20} />
                                          </div>
                                          <div className="flex-1 min-w-0">
                                              <div className="text-sm font-bold text-slate-700">Voice Note</div>
                                              {att.text && <p className="text-xs text-slate-500 line-clamp-1">{att.text}</p>}
                                          </div>
                                          <audio controls src={att.url} className="w-32 h-8" />
                                      </div>
                                  )}

                                  <button 
                                     onClick={() => {
                                         const newAtt = (task.attachments || []).filter(a => a.id !== att.id);
                                         onUpdateTask({...task, attachments: newAtt});
                                     }}
                                     className="absolute top-2 right-2 bg-black/50 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                  >
                                      <X size={14} />
                                  </button>
                              </div>
                          ))}
                      </div>
                  )}
                  
                  {/* Note Subtasks (Moved up for notes) */}
                  {task.isNote && renderSubtaskList()}
              </div>

              {/* Properties Grid - HIDDEN FOR NOTES */}
              {!task.isNote && (
                  <div className="space-y-4 pt-4 border-t border-black/5">
                      {/* Date */}
                      <div 
                        className="flex items-center gap-4 py-2 hover:bg-black/5 rounded-lg px-2 -mx-2 transition-colors cursor-pointer relative"
                        onClick={() => setShowDatePicker(!showDatePicker)}
                      >
                          <div className="w-8 h-8 rounded-lg bg-orange-50 text-orange-500 flex items-center justify-center shrink-0">
                              <CalendarIcon size={18} />
                          </div>
                          <div className="flex-1">
                              <div className="text-xs font-bold text-slate-400 uppercase tracking-wide">Due Date</div>
                              <div className="text-sm font-medium text-slate-700">{getDateText(dueDate, task.isAllDay) || "No Date"}</div>
                          </div>
                          <ChevronRight size={16} className={`text-slate-300 transition-transform ${showDatePicker ? 'rotate-90' : ''}`} />
                      </div>

                      {showDatePicker && (
                          <div className="bg-white/80 rounded-xl border border-black/5 overflow-hidden animate-in slide-in-from-top-2">
                              <div className="flex border-b border-black/5">
                                  <button onClick={() => setDateTab('date')} className={`flex-1 py-2 text-xs font-bold ${dateTab === 'date' ? 'bg-white text-blue-600' : 'text-slate-500'}`}>Date</button>
                                  <button onClick={() => setDateTab('time')} className={`flex-1 py-2 text-xs font-bold ${dateTab === 'time' ? 'bg-white text-blue-600' : 'text-slate-500'}`}>Time</button>
                              </div>
                              {dateTab === 'date' ? renderCalendar() : renderTimePicker()}
                          </div>
                      )}

                      {/* Priority */}
                      <div className="flex items-center gap-4 py-2 hover:bg-black/5 rounded-lg px-2 -mx-2 transition-colors cursor-pointer" onClick={() => {
                          const nextP = priority === Priority.High ? Priority.None : priority + 1;
                          setPriority(nextP);
                          handleSave({ priority: nextP });
                      }}>
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${priority === Priority.High ? 'bg-red-50 border-red-100' : 'bg-slate-50 border-slate-100'}`}>
                              <Flag size={18} className={getPriorityColor(priority)} fill={priority !== Priority.None ? "currentColor" : "none"} />
                          </div>
                          <div className="flex-1">
                              <div className="text-xs font-bold text-slate-400 uppercase tracking-wide">Priority</div>
                              <div className="text-sm font-medium text-slate-700">{Priority[priority]}</div>
                          </div>
                      </div>

                      {/* Tags */}
                      <div className="flex items-center gap-4 py-2 hover:bg-black/5 rounded-lg px-2 -mx-2 transition-colors cursor-pointer">
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-500 flex items-center justify-center shrink-0">
                              <Tag size={18} />
                          </div>
                          <div className="flex-1">
                              <div className="text-xs font-bold text-slate-400 uppercase tracking-wide">Tags</div>
                              <div className="flex gap-2 flex-wrap mt-1">
                                  {(task.tags || []).length > 0 ? (task.tags || []).map(t => (
                                      <span key={t} className="text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded font-medium">#{t}</span>
                                  )) : <span className="text-sm text-slate-400">None</span>}
                              </div>
                          </div>
                      </div>

                      {/* Location (Manual Input) */}
                       <div className="flex items-center gap-4 py-2 hover:bg-black/5 rounded-lg px-2 -mx-2 transition-colors cursor-pointer" onClick={() => setShowLocationInput(!showLocationInput)}>
                          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0">
                              <MapPin size={18} />
                          </div>
                          <div className="flex-1">
                              <div className="text-xs font-bold text-slate-400 uppercase tracking-wide">Location</div>
                              <div className="text-sm font-medium text-slate-700">{task.location?.name || "None"}</div>
                          </div>
                      </div>
                      {showLocationInput && (
                          <div className="flex gap-2 animate-in slide-in-from-top-2">
                              <input 
                                  value={locationName}
                                  onChange={(e) => setLocationName(e.target.value)}
                                  placeholder="Enter location name..."
                                  className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm outline-none focus:border-blue-500"
                                  autoFocus
                                  onKeyDown={(e) => e.key === 'Enter' && handleLocationSave()}
                              />
                              <button onClick={handleLocationSave} className="bg-blue-600 text-white px-3 py-2 rounded-lg text-sm font-bold">OK</button>
                          </div>
                      )}
                  </div>
              )}

              {/* Subtasks Section - RENDER IF NOT A NOTE (Notes rendered above) */}
              {!task.isNote && renderSubtaskList()}

          </div>
      </div>

      {/* 3. Sticky Bottom Action Bar (Mobile) */}
      <div 
        className="border-t border-black/5 p-3 bg-white/90 backdrop-blur-md pb-safe"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}
      >
          <div className="flex items-center justify-between">
              <div className="flex gap-1">
                 <button onClick={() => fileInputRef.current?.click()} className="p-3 rounded-xl text-slate-500 hover:bg-black/5 transition-colors">
                     <ImageIcon size={24} />
                     <input 
                        type="file" 
                        ref={fileInputRef} 
                        className="hidden" 
                        accept="image/*" 
                        onChange={handleFileUpload}
                    />
                 </button>
                 <button className="p-3 rounded-xl text-slate-500 hover:bg-black/5 transition-colors">
                     <Mic size={24} />
                 </button>
                 <button onClick={handleAddDrawing} className="p-3 rounded-xl text-slate-500 hover:bg-black/5 transition-colors">
                     <PenTool size={24} />
                 </button>
              </div>
              <div className="flex items-center gap-3">
                  {task.isNote && (
                      <button 
                        onClick={() => { handleSave({ isArchived: !task.isArchived }); if(!task.isArchived) onClose(); }}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-500 hover:bg-black/5 hover:text-blue-600 transition-colors text-xs font-bold"
                      >
                          <Archive size={18} /> {task.isArchived ? "Unarchive" : "Archive"}
                      </button>
                  )}
                  <div className="flex items-center text-xs font-medium text-slate-400">
                      {task.isNote ? "Edited just now" : "Created today"}
                  </div>
              </div>
          </div>
      </div>
    </div>
  );
};

export default TaskDetailView;