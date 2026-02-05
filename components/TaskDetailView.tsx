
import React, { useState, useEffect, useRef } from 'react';
import { Task, Priority, List, AppSettings } from '../types';
import { 
  X, MoreVertical, Pin, Archive, Trash2, ChevronLeft, 
  Circle, CheckCircle2, Plus, Calendar, Flag, Tag as TagIcon, 
  Palette, Bell, Image as ImageIcon, CheckSquare, Folder,
  Clock, Mic, PenTool, ArrowRight, CornerDownRight, Hash
} from 'lucide-react';
import { format, isToday, isTomorrow, isYesterday } from 'date-fns';
import DrawingCanvas from './DrawingCanvas';
import ShareModal from './ShareModal';
import { NoteBackground, NOTE_THEMES } from './NoteBackgrounds';
import TaskInputSheet from './TaskInputSheet';

interface TaskDetailViewProps {
  task: Task;
  lists: List[];
  tasks?: Task[]; 
  onClose: () => void;
  onUpdateTask: (task: Task) => void;
  onAddTask?: (task: Task) => void;
  onDeleteTask: (taskId: string) => void; 
  onSelectTask?: (taskId: string) => void;
  onStartFocus?: (taskId: string) => void;
  settings?: AppSettings;
}

const KEEP_COLORS = [
  { color: '#ffffff', name: 'Default' },
  { color: '#fecaca', name: 'Red' },
  { color: '#fed7aa', name: 'Orange' },
  { color: '#fef08a', name: 'Yellow' },
  { color: '#bbf7d0', name: 'Green' },
  { color: '#bfdbfe', name: 'Blue' },
  { color: '#e9d5ff', name: 'Purple' },
  { color: '#fbcfe8', name: 'Pink' },
  { color: '#e2e8f0', name: 'Slate' },
];

const TaskDetailView: React.FC<TaskDetailViewProps> = ({ 
    task, lists, tasks = [], onClose, onUpdateTask, onDeleteTask, onAddTask, onSelectTask, onStartFocus
}) => {
  // --- State ---
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [noteColor, setNoteColor] = useState(task.color || '#ffffff');
  const [noteTheme, setNoteTheme] = useState(task.backgroundImage || 'none');
  
  // UI Toggles
  const [showOptions, setShowOptions] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showDrawing, setShowDrawing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  
  // Child Task Creation
  const [quickSubtaskTitle, setQuickSubtaskTitle] = useState('');
  
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  
  const editorRef = useRef<HTMLDivElement>(null);
  const quickSubtaskInputRef = useRef<HTMLInputElement>(null);
  
  const isDarkMode = document.documentElement.classList.contains('dark');
  
  // If task has subtasks, treat it as a Checklist Note
  const isChecklistMode = (task.subtasks && task.subtasks.length > 0) || task.isNote;
  
  const childTasks = tasks.filter(t => t.parentId === task.id && !t.isDeleted);

  // --- Effects ---

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description || '');
    setNoteColor(task.color || (isDarkMode ? '#0f172a' : '#ffffff'));
    setNoteTheme(task.backgroundImage || 'none');
  }, [task.id, isDarkMode]);

  // --- Handlers ---

  const handleSave = (updatedFields: Partial<Task> = {}) => {
    onUpdateTask({
      ...task,
      title,
      description,
      color: noteColor,
      backgroundImage: noteTheme,
      updatedAt: new Date(),
      ...updatedFields
    });
  };

  const handleEditorBlur = () => {
    if (editorRef.current) {
        const content = editorRef.current.innerText; 
        setDescription(content);
        handleSave({ description: content });
    }
  };

  const handleQuickAddSubtask = () => {
      if (!quickSubtaskTitle.trim()) return;
      
      if (task.isNote) {
          // For notes, we add to internal subtasks array instead of creating separate task entity
          const newSubtask = {
              id: Date.now().toString(),
              title: quickSubtaskTitle,
              isCompleted: false
          };
          onUpdateTask({
              ...task,
              subtasks: [...(task.subtasks || []), newSubtask]
          });
      } else if (onAddTask) {
          // Standard Task subtask logic
          const newChildTask: Task = {
              id: Date.now().toString(),
              parentId: task.id,
              title: quickSubtaskTitle,
              isCompleted: false,
              priority: Priority.None,
              listId: task.listId,
              tags: [],
              subtasks: [],
              attachments: [],
              createdAt: new Date(),
              updatedAt: new Date()
          };
          onAddTask(newChildTask);
      }
      setQuickSubtaskTitle('');
  };

  const toggleSubtask = (subtaskId: string) => {
      const updatedSubtasks = (task.subtasks || []).map(st => 
          st.id === subtaskId ? { ...st, isCompleted: !st.isCompleted } : st
      );
      handleSave({ subtasks: updatedSubtasks });
  };

  const handleSaveDrawing = (dataUrl: string) => {
      const newAttachment = { id: Date.now().toString(), title: "Drawing", type: 'drawing' as const, url: dataUrl };
      onUpdateTask({ ...task, attachments: [...(task.attachments || []), newAttachment] });
      setShowDrawing(false);
  };

  const cyclePriority = () => {
      const next = (task.priority + 1) % 4;
      handleSave({ priority: next });
  };

  const cycleList = () => {
      const currentIndex = lists.findIndex(l => l.id === task.listId);
      const nextIndex = (currentIndex + 1) % lists.length;
      handleSave({ listId: lists[nextIndex].id });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
              const base64String = reader.result as string;
              const newAttachment = { id: Date.now().toString(), title: file.name, type: 'image' as const, url: base64String };
              onUpdateTask({ ...task, attachments: [...(task.attachments || []), newAttachment] });
          };
          reader.readAsDataURL(file);
      }
  };

  // --- Render Helpers ---

  const editedDateStr = task.updatedAt ? format(new Date(task.updatedAt), 'MMM d, h:mm a') : 'Just now';
  
  // Dynamic contrast classes based on background
  const isDefaultBg = noteTheme === 'none' && (noteColor === '#ffffff' || noteColor === '#0f172a');
  const textColorClass = isDefaultBg ? 'text-slate-900 dark:text-slate-100' : 'text-slate-900 dark:text-slate-900'; 
  const placeholderColorClass = isDefaultBg ? 'placeholder:text-slate-400' : 'placeholder:text-slate-600/70';
  const iconColorClass = isDefaultBg ? 'text-slate-500 dark:text-slate-400' : 'text-slate-700/80 dark:text-slate-800/80';

  const getPriorityColor = (p: Priority) => {
      switch (p) {
          case Priority.High: return 'text-red-500';
          case Priority.Medium: return 'text-amber-500';
          case Priority.Low: return 'text-blue-500';
          default: return 'text-slate-400';
      }
  };

  const getPriorityLabel = (p: Priority) => {
      switch (p) {
          case Priority.High: return 'High Priority';
          case Priority.Medium: return 'Medium Priority';
          case Priority.Low: return 'Low Priority';
          default: return 'No Priority';
      }
  };

  const formatDueDate = (date?: Date) => {
      if (!date) return 'Set Date';
      if (isToday(new Date(date))) return 'Today';
      if (isTomorrow(new Date(date))) return 'Tomorrow';
      if (isYesterday(new Date(date))) return 'Yesterday';
      return format(new Date(date), 'MMM d');
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-white dark:bg-slate-950 animate-in slide-in-from-right sm:slide-in-from-bottom sm:duration-300 duration-200 transition-colors" style={{ backgroundColor: noteColor }}>
      <NoteBackground themeId={noteTheme} isDark={isDarkMode} />
      
      {/* Full Screen Image Preview */}
      {fullScreenImage && (
          <div className="fixed inset-0 z-[200] bg-black/95 backdrop-blur-xl flex flex-col animate-in fade-in duration-200" onClick={() => setFullScreenImage(null)}>
              <div className="h-16 flex items-center justify-between px-4 bg-transparent absolute top-0 left-0 right-0 z-10 pt-safe">
                  <button className="p-2 text-white/80 hover:text-white rounded-full hover:bg-white/10 transition-colors"><ChevronLeft size={24}/></button>
                  <button className="p-2 text-white/80 hover:text-white rounded-full hover:bg-white/10 transition-colors"><X size={24}/></button>
              </div>
              <div className="flex-1 flex items-center justify-center p-4">
                  <img src={fullScreenImage} className="max-w-full max-h-full object-contain shadow-2xl rounded-lg" alt="Preview" />
              </div>
          </div>
      )}

      {/* Top Bar (Glassmorphic Sticky) */}
      <div className="pt-safe shrink-0 sticky top-0 z-20 bg-white/0 backdrop-blur-sm transition-colors">
         <div className="h-16 flex items-center justify-between px-3">
             <div className="flex items-center gap-2">
                 <button onClick={onClose} className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-all active:scale-95 ${iconColorClass}`}>
                     <ChevronLeft size={26} strokeWidth={2.5} />
                 </button>
             </div>
             <div className="flex items-center gap-1 bg-black/5 dark:bg-white/5 backdrop-blur-md rounded-full p-1 pr-2">
                 <button onClick={() => handleSave({ isPinned: !task.isPinned })} className={`p-2.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors ${task.isPinned ? 'text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/30' : iconColorClass}`}>
                     <Pin size={18} fill={task.isPinned ? 'currentColor' : 'none'} className={task.isPinned ? 'rotate-45' : ''} />
                 </button>
                 <button className={`p-2.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors ${iconColorClass}`}>
                     <Bell size={18} />
                 </button>
                 <button onClick={() => { handleSave({ isArchived: !task.isArchived }); onClose(); }} className={`p-2.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors ${iconColorClass}`}>
                     <Archive size={18} />
                 </button>
             </div>
         </div>
      </div>

      {/* Main Content (Scrollable) */}
      <div className="flex-1 overflow-y-auto custom-scrollbar relative z-10 px-6 pb-32">
          
          <div className="space-y-6 pt-2">
              
              {/* Attachments Grid (Top) */}
              {task.attachments?.length > 0 && (
                  <div className={`grid gap-3 mb-4 ${task.attachments.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                      {task.attachments.map(att => (
                          <div key={att.id} onClick={() => setFullScreenImage(att.url)} className="relative aspect-video rounded-xl overflow-hidden group cursor-zoom-in shadow-sm border border-black/5">
                              <img src={att.url} alt={att.title} className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors" />
                              <button onClick={(e) => { e.stopPropagation(); const newAtt = task.attachments.filter(a => a.id !== att.id); onUpdateTask({...task, attachments: newAtt}); }} className="absolute top-2 right-2 p-2 bg-white/90 text-red-500 rounded-full opacity-0 group-hover:opacity-100 transition-all shadow-sm hover:scale-110"><Trash2 size={16}/></button>
                          </div>
                      ))}
                  </div>
              )}

              {/* Title Input */}
              <input 
                value={title} 
                onChange={(e) => setTitle(e.target.value)} 
                onBlur={() => handleSave()} 
                placeholder="Title" 
                className={`w-full bg-transparent border-none outline-none text-2xl font-bold leading-tight ${textColorClass} ${placeholderColorClass}`} 
              />

              {/* Description / Body Text */}
              {!task.isNote || (task.subtasks && task.subtasks.length === 0) ? (
                  <div 
                    ref={editorRef} 
                    contentEditable 
                    onBlur={handleEditorBlur} 
                    dangerouslySetInnerHTML={{ __html: description }} 
                    className={`w-full text-lg leading-relaxed bg-transparent border-none outline-none min-h-[100px] empty:before:content-[attr(data-placeholder)] empty:before:opacity-50 ${textColorClass}`}
                    data-placeholder="Note"
                  />
              ) : null}

              {/* Checklist Items (If in Note Checklist Mode) */}
              {(task.isNote && task.subtasks && task.subtasks.length > 0) && (
                  <div className="space-y-1">
                      {task.subtasks.map(st => (
                          <div key={st.id} className="flex items-start gap-3 py-1 group">
                              <button 
                                  onClick={() => toggleSubtask(st.id)}
                                  className={`mt-1 flex-shrink-0 transition-colors ${st.isCompleted ? 'text-slate-400' : 'text-slate-400 hover:text-slate-600'}`}
                              >
                                  {st.isCompleted ? <CheckSquare size={20} /> : <div className="w-5 h-5 border-2 border-slate-400 rounded-sm" />}
                              </button>
                              <div className={`flex-1 text-base ${st.isCompleted ? 'line-through text-slate-400' : textColorClass}`}>
                                  {st.title}
                              </div>
                              <button 
                                onClick={() => {
                                    const newSubtasks = task.subtasks.filter(s => s.id !== st.id);
                                    handleSave({ subtasks: newSubtasks });
                                }}
                                className="p-1 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                  <X size={16} />
                              </button>
                          </div>
                      ))}
                  </div>
              )}

              {/* Child Tasks (If standard task mode) */}
              {!task.isNote && childTasks.length > 0 && (
                  <div className="pt-2">
                      <div className="mb-2 text-xs font-bold text-slate-400 uppercase tracking-widest">Subtasks</div>
                      <div className="space-y-1">
                          {childTasks.map(child => (
                              <div 
                                key={child.id} 
                                onClick={() => onSelectTask && onSelectTask(child.id)}
                                className="flex items-center gap-3 p-2 rounded-xl cursor-pointer group transition-all hover:bg-black/5 dark:hover:bg-white/5 relative"
                              >
                                  <CornerDownRight size={16} className="text-slate-300 dark:text-slate-600 ml-2" />
                                  <button 
                                      onClick={(e) => { e.stopPropagation(); onUpdateTask({...child, isCompleted: !child.isCompleted}); }}
                                      className={`flex-shrink-0 transition-colors ${child.isCompleted ? 'text-blue-500' : 'text-slate-400 hover:text-slate-500'}`}
                                  >
                                      {child.isCompleted ? <CheckCircle2 size={18} className="fill-current" /> : <Circle size={18} />}
                                  </button>
                                  
                                  <div className="flex-1 min-w-0">
                                      <div className={`text-sm font-medium truncate transition-all ${child.isCompleted ? 'line-through text-slate-400' : textColorClass}`}>
                                          {child.title}
                                      </div>
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>
              )}

              {/* List Item Input */}
              {(task.isNote || childTasks.length > 0) && (
                  <div className="flex items-center gap-3 py-2 mt-2 group border-t border-black/5 dark:border-white/5 pt-4">
                      <Plus size={20} className="text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                      <input 
                          ref={quickSubtaskInputRef}
                          value={quickSubtaskTitle}
                          onChange={(e) => setQuickSubtaskTitle(e.target.value)}
                          onKeyDown={(e) => { if(e.key === 'Enter') handleQuickAddSubtask(); }}
                          placeholder="List item" 
                          className={`flex-1 bg-transparent text-base outline-none font-medium ${textColorClass} ${placeholderColorClass}`} 
                      />
                  </div>
              )}

              {/* Metadata Chips (Bottom of content) */}
              <div className="flex flex-wrap gap-2 pt-4">
                  {/* Tags Chip */}
                  {task.tags?.map(tag => (
                      <span key={tag} className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-black/5 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-transparent">
                          <Hash size={12} /> {tag}
                      </span>
                  ))}
                  
                  {/* Date Chip */}
                  {task.dueDate && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border bg-transparent border-slate-300 dark:border-slate-600 text-slate-500">
                          <Calendar size={14} />
                          {formatDueDate(task.dueDate)}
                      </div>
                  )}
              </div>
          </div>
      </div>

      {/* Bottom Bar (Glassmorphic) */}
      <div className="h-14 border-t border-black/5 dark:border-white/5 flex items-center justify-between px-4 shrink-0 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl relative z-20 pb-safe">
          <div className="flex items-center gap-1">
              <button onClick={() => setShowThemePicker(!showThemePicker)} className={`p-3 rounded-full transition-colors ${showThemePicker ? 'bg-black/10 dark:bg-white/10 text-blue-500' : iconColorClass} hover:bg-black/5 dark:hover:bg-white/5`}>
                  <Palette size={20} />
              </button>
              <div className="relative">
                  <button className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${iconColorClass}`}>
                      <ImageIcon size={20} />
                  </button>
                  <input type="file" accept="image/*" onChange={handleFileUpload} className="absolute inset-0 opacity-0 cursor-pointer" />
              </div>
              <button onClick={() => setShowDrawing(true)} className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${iconColorClass}`}>
                   <PenTool size={20} />
              </button>
              <button className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${iconColorClass}`}>
                   <Mic size={20} />
              </button>
          </div>
          
          <div className="text-[10px] font-bold text-slate-400 select-none uppercase tracking-widest hidden sm:block">
              Edited {editedDateStr}
          </div>

          <div className="flex items-center gap-1">
              <button onClick={() => setShowOptions(!showOptions)} className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${iconColorClass}`}>
                  <MoreVertical size={20} />
              </button>
          </div>
      </div>

      {/* Share Modal */}
      {showShareModal && (
          <ShareModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} collaborators={task.collaborators || []} onUpdateCollaborators={(emails) => handleSave({ collaborators: emails })} />
      )}

      {/* Theme & Color Picker (Sliding Panel) */}
      {showThemePicker && (
          <div className="absolute bottom-[60px] left-2 right-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-white/20 dark:border-slate-800 rounded-3xl p-5 z-30 animate-in slide-in-from-bottom-5 shadow-2xl flex flex-col gap-5">
              <div className="flex flex-col gap-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Color</span>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {KEEP_COLORS.map(c => (
                        <button key={c.color} onClick={() => { setNoteColor(c.color); handleSave({ color: c.color }); }} className={`w-10 h-10 rounded-full shrink-0 border-2 transition-transform shadow-sm ${noteColor === c.color ? 'border-blue-500 scale-110' : 'border-slate-200 dark:border-slate-700'}`} style={{ backgroundColor: c.color }} />
                    ))}
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Theme</span>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {NOTE_THEMES.map(t => (
                        <button key={t.id} onClick={() => { setNoteTheme(t.id); handleSave({ backgroundImage: t.id }); }} className={`flex flex-col items-center gap-1.5 shrink-0 group`}>
                            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-xl border-2 transition-all overflow-hidden relative ${noteTheme === t.id ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'}`}>
                                {t.id === 'none' ? <X size={20} className="text-slate-400" /> : (
                                    <>
                                        <NoteBackground themeId={t.id} isDark={isDarkMode} className="scale-[0.5]" />
                                        <span className="relative z-10 drop-shadow-sm group-hover:scale-110 transition-transform">{t.icon}</span>
                                    </>
                                )}
                            </div>
                            <span className="text-[9px] font-bold text-slate-500 uppercase">{t.name}</span>
                        </button>
                    ))}
                </div>
              </div>
          </div>
      )}

      {/* Options Menu (Bottom Sheet Style) */}
      {showOptions && (
          <div className="fixed inset-0 z-[110] bg-black/20 backdrop-blur-[2px] flex flex-col justify-end" onClick={() => setShowOptions(false)}>
              <div className="bg-white dark:bg-slate-900 rounded-t-[2rem] p-4 space-y-2 animate-in slide-in-from-bottom duration-300 shadow-2xl" onClick={e => e.stopPropagation()}>
                  <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-4" />
                  
                  {onStartFocus && (
                      <button onClick={() => { onStartFocus(task.id); onClose(); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors">
                          <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full"><Clock size={20} /></div> Start Focus
                      </button>
                  )}

                  <button onClick={() => { onDeleteTask(task.id); onClose(); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-red-500 font-bold transition-colors">
                      <div className="p-2 bg-red-50 dark:bg-red-900/20 rounded-full"><Trash2 size={20} /></div> Delete
                  </button>
                  <button onClick={() => { 
                      const newCopy = { ...task, id: Date.now().toString(), title: task.title + ' (Copy)', createdAt: new Date() };
                      if(onAddTask) onAddTask(newCopy); 
                      onClose(); 
                  }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors">
                      <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full"><Archive size={20} /></div> Make a copy
                  </button>
                  
                  <button onClick={() => {
                        if (!task.isNote && !task.subtasks) {
                            // Convert to Note if not already
                            handleSave({ isNote: true });
                        }
                        onClose();
                  }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors">
                      <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-full"><CheckSquare size={20} /></div> 
                      {task.subtasks && task.subtasks.length > 0 ? "Hide Checkboxes" : "Show Checkboxes"}
                  </button>
              </div>
          </div>
      )}

      {showDrawing && (
          <DrawingCanvas onSave={handleSaveDrawing} onCancel={() => setShowDrawing(false)} />
      )}
    </div>
  );
};

export default TaskDetailView;
