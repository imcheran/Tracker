import React, { useState, useEffect, useRef } from 'react';
import { Task, Priority, List, Subtask, AppSettings } from '../types';
import { 
  X, MoreVertical, Check, Pin, Link as LinkIcon, 
  Archive, Trash2, Users, ListTodo, Lock, Image as ImageIcon,
  Bell, Palette, CheckCircle2, Circle, Search, Plus
} from 'lucide-react';
import { format } from 'date-fns';

interface TaskDetailViewProps {
  task: Task;
  lists: List[];
  tasks?: Task[]; 
  onClose: () => void;
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void; 
  onStartFocus?: (taskId: string) => void;
  onPermanentDelete?: (taskId: string) => void;
  onLinkTask?: (childId: string, parentId: string) => void;
  onSelectTask?: (taskId: string) => void;
  settings?: AppSettings;
}

const NOTE_COLORS = [
  '#ffffff', '#faafa8', '#f39f76', '#fff8b8', '#e2f6d3', '#b4ddd3', 
  '#d4e4ed', '#aeccdc', '#d3bfdb', '#f6e2dd', '#e9e3d4', '#efeff1'
];

const TaskDetailView: React.FC<TaskDetailViewProps> = ({ 
    task, lists, tasks = [], onClose, onUpdateTask, onDeleteTask, onPermanentDelete, onLinkTask, onSelectTask
}) => {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [subtasks, setSubtasks] = useState<Subtask[]>(task.subtasks || []);
  const [noteColor, setNoteColor] = useState(task.color || '#ffffff');
  
  // UI States
  const [showOptions, setShowOptions] = useState(false);
  const [editingSubtaskId, setEditingSubtaskId] = useState<string | null>(null);
  const [subtaskTitleInput, setSubtaskTitleInput] = useState('');
  const [isSubtaskInputFocused, setIsSubtaskInputFocused] = useState(false);
  
  // Link Task State
  const [showLinkSearch, setShowLinkSearch] = useState(false);
  const [linkSearchQuery, setLinkSearchQuery] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subtaskInputRef = useRef<HTMLInputElement>(null);
  
  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description || '');
    setNoteColor(task.color || '#ffffff');
    if (JSON.stringify(task.subtasks) !== JSON.stringify(subtasks)) {
         setSubtasks(task.subtasks || []);
    }
  }, [task]); 

  // Auto-save on unmount or specific actions could be added, but relying on manual field blurs/changes
  const handleSave = (updatedFields: Partial<Task> = {}) => {
    onUpdateTask({
      ...task,
      title,
      description,
      subtasks,
      color: noteColor,
      ...updatedFields
    });
  };

  const handleTitleBlur = () => handleSave({ title });
  const handleDescBlur = () => handleSave({ description });

  // Debounced Subtask Save
  useEffect(() => {
    const handler = setTimeout(() => {
        if (JSON.stringify(subtasks) !== JSON.stringify(task.subtasks)) {
            onUpdateTask({ ...task, subtasks });
        }
    }, 500);
    return () => clearTimeout(handler);
  }, [subtasks]);

  const saveSubtask = () => {
    if (!subtaskTitleInput.trim()) return;
    
    if (editingSubtaskId) {
        const updatedSubtasks = subtasks.map(s => s.id === editingSubtaskId ? { ...s, title: subtaskTitleInput } : s);
        setSubtasks(updatedSubtasks);
        setEditingSubtaskId(null);
        setSubtaskTitleInput('');
    } else {
        const newSubtask: Subtask = {
            id: Date.now().toString(),
            title: subtaskTitleInput,
            isCompleted: false
        };
        const active = subtasks.filter(s => !s.isCompleted);
        const completed = subtasks.filter(s => s.isCompleted);
        setSubtasks([...active, newSubtask, ...completed]);
        setSubtaskTitleInput('');
        // Keep focus for rapid entry
        setTimeout(() => subtaskInputRef.current?.focus(), 0);
    }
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
              onUpdateTask({ ...task, attachments: [...(task.attachments || []), newAttachment] });
          };
          reader.readAsDataURL(file);
      }
  };

  const handleToggleSubtask = (stId: string) => {
      const updated = subtasks.map(s => s.id === stId ? { ...s, isCompleted: !s.isCompleted } : s);
      setSubtasks(updated);
  };

  const handleDeleteSubtask = (stId: string) => {
      setSubtasks(subtasks.filter(s => s.id !== stId));
  };

  const activeSubtasks = (subtasks || []).filter(s => !s.isCompleted);
  const completedSubtasks = (subtasks || []).filter(s => s.isCompleted);

  // Link Task Logic
  const filteredTasksForLink = tasks.filter(t => 
      t.id !== task.id && 
      !task.linkedTasks?.includes(t.id) &&
      t.title.toLowerCase().includes(linkSearchQuery.toLowerCase())
  );

  const handleLinkTaskAction = (targetId: string) => {
      onLinkTask?.(task.id, targetId);
      setShowLinkSearch(false);
  };

  return (
    <div className="h-full flex flex-col relative transition-colors duration-300 dark:bg-slate-950" style={{ backgroundColor: noteColor !== '#ffffff' ? noteColor : undefined }}>
      {/* Header */}
      <div className={`min-h-16 pt-safe flex items-center justify-between px-4 border-b shrink-0 sticky top-0 z-10 ${noteColor !== '#ffffff' ? 'bg-transparent border-black/5' : 'bg-white dark:bg-slate-950 border-slate-100 dark:border-slate-800'}`}>
         <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
             <div className="flex items-center gap-2 bg-black/5 dark:bg-white/10 px-3 py-1.5 rounded-lg border border-black/5 dark:border-white/5 whitespace-nowrap">
                 <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: lists.find(l => l.id === task.listId)?.color || '#ccc' }} />
                 <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wide">{lists.find(l => l.id === task.listId)?.name || 'Inbox'}</span>
             </div>
             
             {/* Header Action Icons for Notes */}
             {task.isNote && (
                 <div className="flex items-center gap-1 pl-2 border-l border-black/10 dark:border-white/10">
                     <button 
                        onClick={() => { setIsSubtaskInputFocused(true); setTimeout(() => subtaskInputRef.current?.focus(), 100); }} 
                        className="p-2 hover:bg-black/10 dark:hover:bg-white/10 rounded-full text-slate-600 dark:text-slate-300 transition-colors" 
                        title="Checklist"
                     >
                         <ListTodo size={20} />
                     </button>
                     <button onClick={() => fileInputRef.current?.click()} className="p-2 hover:bg-black/10 dark:hover:bg-white/10 rounded-full text-slate-600 dark:text-slate-300 transition-colors" title="Image">
                         <ImageIcon size={20} />
                         <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload}/>
                     </button>
                     <div className="relative">
                         <button 
                            onClick={() => setShowLinkSearch(!showLinkSearch)} 
                            className={`p-2 rounded-full transition-colors ${showLinkSearch ? 'bg-black/10 dark:bg-white/10 text-blue-600' : 'hover:bg-black/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300'}`}
                            title="Link"
                         >
                             <LinkIcon size={20} />
                         </button>
                         {/* Link Search Dropdown */}
                         {showLinkSearch && (
                             <>
                                <div className="fixed inset-0 z-20 cursor-default" onClick={() => setShowLinkSearch(false)} />
                                <div className="absolute top-full left-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-xl shadow-xl ring-1 ring-black/5 dark:ring-white/10 z-30 overflow-hidden animate-in slide-in-from-top-2">
                                    <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                                        <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-2 py-1.5 rounded-lg">
                                            <Search size={14} className="text-slate-400"/>
                                            <input 
                                                value={linkSearchQuery}
                                                onChange={e => setLinkSearchQuery(e.target.value)}
                                                placeholder="Link to..."
                                                className="bg-transparent text-sm outline-none w-full text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                                                autoFocus
                                            />
                                        </div>
                                    </div>
                                    <div className="max-h-48 overflow-y-auto custom-scrollbar">
                                        {filteredTasksForLink.length === 0 && (
                                            <div className="p-3 text-xs text-slate-400 text-center">No tasks found</div>
                                        )}
                                        {filteredTasksForLink.map(t => (
                                            <button 
                                                key={t.id}
                                                onClick={() => handleLinkTaskAction(t.id)}
                                                className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm flex items-center gap-2 text-slate-700 dark:text-slate-300"
                                            >
                                                <div className={`w-2 h-2 rounded-full ${t.isCompleted ? 'bg-slate-300' : 'bg-blue-500'}`} />
                                                <span className="truncate">{t.title}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                             </>
                         )}
                     </div>
                 </div>
             )}
         </div>
         
         <div className="flex items-center gap-1">
             {task.isPinned && <Pin size={20} className="text-blue-500 mr-2 rotate-45" fill="currentColor" />}
             {task.isLocked && <Lock size={20} className="text-orange-500 mr-2" />}
             
             <button onClick={() => setShowOptions(!showOptions)} className={`p-2 rounded-full transition-colors ${showOptions ? 'bg-black/10 dark:bg-white/10 text-slate-800 dark:text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5'}`}>
                 <MoreVertical size={22} />
             </button>
             <button onClick={onClose} className="p-2 text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/5 rounded-full transition-colors">
                 <X size={24} />
             </button>
         </div>
      </div>

      {/* Options Menu */}
      {showOptions && (
          <div className="absolute inset-0 z-50 bg-black/20 backdrop-blur-[1px] flex flex-col justify-end animate-in fade-in" onClick={() => setShowOptions(false)}>
              <div className="bg-white dark:bg-slate-900 rounded-t-2xl shadow-2xl p-4 animate-in slide-in-from-bottom" onClick={e => e.stopPropagation()}>
                  <div className="flex justify-center mb-4"><div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full"></div></div>
                  
                  {task.isNote && (
                      <div className="mb-6 overflow-x-auto pb-2">
                          <div className="flex gap-3">
                              {NOTE_COLORS.map(c => (
                                  <button 
                                    key={c} 
                                    onClick={() => { setNoteColor(c); handleSave({ color: c }); }} 
                                    className={`w-10 h-10 rounded-full border-2 shrink-0 transition-transform ${noteColor === c ? 'border-slate-500 scale-110' : 'border-slate-200 dark:border-slate-700'}`} 
                                    style={{ backgroundColor: c }} 
                                  />
                              ))}
                          </div>
                      </div>
                  )}
                  
                  <div className="grid grid-cols-4 gap-2 mb-6 border-b border-slate-100 dark:border-slate-800 pb-6">
                      <button onClick={() => { handleSave({ isPinned: !task.isPinned }); setShowOptions(false); }} className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl ${task.isPinned ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}><Pin size={22} fill={task.isPinned ? "currentColor" : "none"} /></div>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Pin</span>
                      </button>
                      
                      <button onClick={() => { handleSave({ isLocked: !task.isLocked }); setShowOptions(false); }} className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl ${task.isLocked ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}><Lock size={22} /></div>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{task.isLocked ? 'Unlock' : 'Lock'}</span>
                      </button>
                      
                      <button onClick={() => { handleSave({ isArchived: !task.isArchived }); setShowOptions(false); if (!task.isArchived) onClose(); }} className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800">
                          <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl ${task.isArchived ? 'bg-purple-100 text-purple-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}><Archive size={22} /></div>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{task.isArchived ? 'Unarchive' : 'Archive'}</span>
                      </button>
                      
                      <button onClick={() => { if(task.isDeleted) onPermanentDelete?.(task.id); else onDeleteTask(task.id); setShowOptions(false); onClose(); }} className="flex flex-col items-center gap-2 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800">
                          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-red-500 flex items-center justify-center text-xl"><Trash2 size={22} /></div>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">Delete</span>
                      </button>
                  </div>
                  <button onClick={() => setShowOptions(false)} className="w-full py-3 mt-4 text-center font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700">Cancel</button>
              </div>
          </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
          <div className="p-5 space-y-4 pb-24">
              <div className="flex items-start gap-4">
                  {!task.isNote && (
                      <button onClick={() => handleSave({ isCompleted: !task.isCompleted })} className={`mt-1 flex-shrink-0 transition-colors ${task.isCompleted ? 'text-blue-500' : 'text-slate-400'}`}>
                          {task.isCompleted ? <CheckCircle2 size={26} /> : <Circle size={26} strokeWidth={2.5} />}
                      </button>
                  )}
                  <textarea 
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      onBlur={handleTitleBlur}
                      placeholder="Title"
                      rows={1}
                      className={`w-full text-xl font-bold bg-transparent border-none outline-none resize-none placeholder-slate-400/70 ${task.isCompleted ? 'line-through text-slate-400' : noteColor === '#1e293b' ? 'text-white' : 'text-slate-900 dark:text-white'}`}
                      style={{ height: 'auto', minHeight: '32px' }}
                  />
              </div>

              <div className={task.isNote ? "" : "pl-11"}>
                  <textarea 
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      onBlur={handleDescBlur}
                      placeholder={task.isNote ? "Start typing..." : "Add details..."}
                      className={`w-full text-base bg-transparent border-none outline-none resize-none placeholder-slate-400/70 min-h-[120px] ${noteColor === '#1e293b' ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'}`}
                  />
                  
                  {/* Attachments */}
                  {task.attachments && task.attachments.length > 0 && (
                      <div className="flex flex-col gap-3 mt-4">
                          {task.attachments.map(att => (
                              <div key={att.id} className="relative group rounded-xl overflow-hidden border border-black/5 dark:border-white/10 shadow-sm">
                                  {att.type === 'image' && <img src={att.url} alt={att.title} className="w-full max-h-[300px] object-cover" />}
                                  <button onClick={() => { const newAtt = (task.attachments || []).filter(a => a.id !== att.id); onUpdateTask({...task, attachments: newAtt}); }} className="absolute top-2 right-2 p-1.5 bg-black/50 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
                                      <X size={16}/>
                                  </button>
                              </div>
                          ))}
                      </div>
                  )}
                  
                  {/* Linked Tasks Display */}
                  {task.linkedTasks && task.linkedTasks.length > 0 && (
                      <div className="flex flex-col gap-2 mt-4">
                          <span className="text-xs font-bold text-slate-400 uppercase">Linked Tasks</span>
                          {task.linkedTasks.map(linkId => {
                              const linkedTask = tasks.find(t => t.id === linkId);
                              if(!linkedTask) return null;
                              return (
                                  <div key={linkId} onClick={() => onSelectTask?.(linkId)} className="flex items-center gap-2 p-2 bg-slate-100 dark:bg-slate-800 rounded-lg cursor-pointer hover:bg-slate-200 dark:hover:bg-slate-700">
                                      <LinkIcon size={14} className="text-blue-500" />
                                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{linkedTask.title}</span>
                                  </div>
                              );
                          })}
                      </div>
                  )}

                  {/* Checklist Section */}
                  <div className="mt-4">
                      {activeSubtasks.map(st => (
                          <div key={st.id} className="flex items-start gap-3 py-2 -mx-2 px-2 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg group cursor-pointer" onClick={() => { setEditingSubtaskId(st.id); setSubtaskTitleInput(st.title); }}>
                              <button onClick={(e) => { e.stopPropagation(); handleToggleSubtask(st.id); }} className="mt-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                                  <div className="w-5 h-5 border-2 border-slate-300 dark:border-slate-600 rounded-sm hover:border-slate-500 dark:hover:border-slate-400" />
                              </button>
                              {editingSubtaskId === st.id ? (
                                  <input 
                                      value={subtaskTitleInput}
                                      onChange={(e) => setSubtaskTitleInput(e.target.value)}
                                      onKeyDown={(e) => { if(e.key === 'Enter') saveSubtask(); }}
                                      onBlur={saveSubtask}
                                      autoFocus
                                      className="flex-1 bg-transparent text-sm outline-none border-b border-blue-500 dark:text-white"
                                  />
                              ) : (
                                  <span className={`flex-1 text-sm ${noteColor === '#1e293b' ? 'text-slate-300' : 'text-slate-800 dark:text-slate-200'}`}>{st.title}</span>
                              )}
                              <button onClick={(e) => { e.stopPropagation(); handleDeleteSubtask(st.id); }} className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-red-500"><X size={16}/></button>
                          </div>
                      ))}

                      {/* New Subtask Input */}
                      {(isSubtaskInputFocused || activeSubtasks.length > 0) && (
                          <div className="flex items-center gap-3 py-2 -mx-2 px-2">
                              <Plus size={18} className="text-slate-400 ml-0.5" />
                              <input 
                                  ref={subtaskInputRef}
                                  value={!editingSubtaskId ? subtaskTitleInput : ''}
                                  onChange={(e) => { if(!editingSubtaskId) setSubtaskTitleInput(e.target.value); }}
                                  onKeyDown={(e) => { if(e.key === 'Enter') saveSubtask(); }}
                                  placeholder="List item"
                                  className={`flex-1 bg-transparent text-sm outline-none placeholder-slate-400 ${noteColor === '#1e293b' ? 'text-slate-200' : 'text-slate-800 dark:text-slate-200'}`}
                                  onFocus={() => { setIsSubtaskInputFocused(true); setEditingSubtaskId(null); }}
                              />
                          </div>
                      )}

                      {/* Completed Subtasks */}
                      {completedSubtasks.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-black/5 dark:border-white/10">
                              {completedSubtasks.map(st => (
                                  <div key={st.id} className="flex items-start gap-3 py-2 opacity-60">
                                      <button onClick={() => handleToggleSubtask(st.id)} className="mt-0.5 text-slate-500">
                                          <Check size={20} />
                                      </button>
                                      <span className="flex-1 text-sm text-slate-500 line-through dark:text-slate-400">{st.title}</span>
                                      <button onClick={() => handleDeleteSubtask(st.id)} className="p-1 text-slate-400 hover:text-red-500"><X size={16}/></button>
                                  </div>
                              ))}
                          </div>
                      )}
                  </div>
              </div>
          </div>
      </div>
    </div>
  );
};

export default TaskDetailView;