
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Task, Priority, List, Subtask, AppSettings } from '../types';
import { 
  X, MoreVertical, Pin, Archive, Trash2, Lock, Image as ImageIcon,
  Palette, CheckCircle2, Circle, Plus, ChevronDown, ChevronUp,
  Bold, Italic, Underline, Type as TypeIcon, Heading1, Heading2, 
  RotateCcw, RotateCw, Trash, Eraser, ListTodo, Hash, Clock, Search,
  ChevronLeft, ChevronRight, Tag as TagIcon, Check, PenTool, Users, UserPlus, Bell, Calendar, Flag, CheckSquare
} from 'lucide-react';
import { format } from 'date-fns';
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
  onStartFocus?: (taskId: string) => void;
  onPermanentDelete?: (taskId: string) => void;
  onLinkTask?: (childId: string, parentId: string) => void;
  onSelectTask?: (taskId: string) => void;
  settings?: AppSettings;
}

const KEEP_COLORS = [
  { color: '#ffffff', name: 'Default' },
  { color: '#faafa8', name: 'Coral' },
  { color: '#f39f76', name: 'Peach' },
  { color: '#fff8b8', name: 'Sand' },
  { color: '#e2f6d3', name: 'Mint' },
  { color: '#b4ddd3', name: 'Sage' },
  { color: '#d4e4ed', name: 'Fog' },
  { color: '#aeccdc', name: 'Storm' },
  { color: '#d3bfdb', name: 'Dusk' },
  { color: '#f6e2dd', name: 'Blossom' },
  { color: '#e9e3d4', name: 'Clay' },
  { color: '#efeff1', name: 'Chalk' }
];

const TaskDetailView: React.FC<TaskDetailViewProps> = ({ 
    task, lists, tasks = [], onClose, onUpdateTask, onDeleteTask, onAddTask, onSelectTask
}) => {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [subtasks, setSubtasks] = useState<Subtask[]>(task.subtasks || []); // Keep for legacy/simple lists
  const [noteColor, setNoteColor] = useState(task.color || '#ffffff');
  const [noteTheme, setNoteTheme] = useState(task.backgroundImage || 'none');
  
  const [showOptions, setShowOptions] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showLabelPicker, setShowLabelPicker] = useState(false);
  const [showDrawing, setShowDrawing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  
  // Child Task State
  const [quickSubtaskTitle, setQuickSubtaskTitle] = useState('');
  const [showFullSubtaskCreator, setShowFullSubtaskCreator] = useState(false);
  
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  
  const editorRef = useRef<HTMLDivElement>(null);
  const quickSubtaskInputRef = useRef<HTMLInputElement>(null);
  
  const isDarkMode = document.documentElement.classList.contains('dark');

  // Derive child tasks from global task list
  const childTasks = tasks.filter(t => t.parentId === task.id && !t.isDeleted);

  // Sync state with prop updates
  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description || '');
    setNoteColor(task.color || (isDarkMode ? '#0f172a' : '#ffffff'));
    setNoteTheme(task.backgroundImage || 'none');
    setSubtasks(task.subtasks || []);
  }, [task.id, isDarkMode]);

  const handleSave = (updatedFields: Partial<Task> = {}) => {
    onUpdateTask({
      ...task,
      title,
      description,
      subtasks,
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
      if (!quickSubtaskTitle.trim() || !onAddTask) return;
      
      const newChildTask: Task = {
          id: Date.now().toString(),
          parentId: task.id,
          title: quickSubtaskTitle,
          isCompleted: false,
          priority: Priority.None,
          listId: task.listId, // Inherit list
          tags: [],
          subtasks: [],
          attachments: [],
          createdAt: new Date(),
          updatedAt: new Date()
      };
      
      onAddTask(newChildTask);
      setQuickSubtaskTitle('');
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

  const handleSaveDrawing = (dataUrl: string) => {
      const newAttachment = { id: Date.now().toString(), title: "Drawing", type: 'drawing' as const, url: dataUrl };
      onUpdateTask({ ...task, attachments: [...(task.attachments || []), newAttachment] });
      setShowDrawing(false);
  };

  const editedDateStr = task.updatedAt ? format(new Date(task.updatedAt), 'MMM d, h:mm a') : 'Just now';
  const textColorClass = 'text-slate-900 dark:text-slate-100'; 
  const iconColorClass = 'text-slate-600 dark:text-slate-300';

  const getPriorityColor = (p: Priority) => {
      switch (p) {
          case Priority.High: return 'text-red-500';
          case Priority.Medium: return 'text-yellow-500';
          case Priority.Low: return 'text-blue-500';
          default: return 'text-slate-300';
      }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-white dark:bg-slate-950 animate-in slide-in-from-right sm:slide-in-from-bottom sm:duration-300 duration-200" style={{ backgroundColor: noteColor }}>
      <NoteBackground themeId={noteTheme} isDark={isDarkMode} />
      
      {/* Full Screen Image Preview */}
      {fullScreenImage && (
          <div className="fixed inset-0 z-[200] bg-black flex flex-col animate-fade-in" onClick={() => setFullScreenImage(null)}>
              <div className="h-16 flex items-center justify-between px-4 bg-black/40 backdrop-blur-md shrink-0 absolute top-0 left-0 right-0 z-10">
                  <button className="p-2 text-white rounded-full hover:bg-white/10"><ChevronLeft size={24}/></button>
                  <button className="p-2 text-white rounded-full hover:bg-white/10"><X size={24}/></button>
              </div>
              <div className="flex-1 flex items-center justify-center p-4">
                  <img src={fullScreenImage} className="max-w-full max-h-full object-contain shadow-2xl" alt="Preview" />
              </div>
          </div>
      )}

      {/* Top Bar */}
      <div className="h-14 flex items-center justify-between px-2 shrink-0 z-10 sticky top-0 bg-transparent transition-colors">
         <div className="flex items-center gap-1">
             <button onClick={onClose} className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${iconColorClass}`}>
                 <ChevronLeft size={24} />
             </button>
         </div>
         <div className="flex items-center gap-1">
             <button onClick={() => handleSave({ isPinned: !task.isPinned })} className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${task.isPinned ? 'text-blue-600 dark:text-blue-400' : iconColorClass}`}>
                 <Pin size={22} fill={task.isPinned ? 'currentColor' : 'none'} className={task.isPinned ? 'rotate-45' : ''} />
             </button>
             <button className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${iconColorClass}`}>
                 <Bell size={22} />
             </button>
             <button onClick={() => { handleSave({ isArchived: !task.isArchived }); onClose(); }} className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${iconColorClass}`}>
                 <Archive size={22} />
             </button>
         </div>
      </div>

      {/* Main Content (Scrollable) */}
      <div className="flex-1 overflow-y-auto custom-scrollbar relative z-10 px-4 pb-20">
          {/* Images */}
          {task.attachments?.length > 0 && (
              <div className={`grid gap-2 mb-4 -mx-4 ${task.attachments.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                  {task.attachments.map(att => (
                      <div key={att.id} onClick={() => setFullScreenImage(att.url)} className="relative bg-black/5 overflow-hidden group cursor-zoom-in">
                          <img src={att.url} alt={att.title} className="w-full h-auto object-cover max-h-96" />
                          <button onClick={(e) => { e.stopPropagation(); const newAtt = task.attachments.filter(a => a.id !== att.id); onUpdateTask({...task, attachments: newAtt}); }} className="absolute top-2 right-2 p-2 bg-black/50 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"><Trash size={16}/></button>
                      </div>
                  ))}
              </div>
          )}

          <div className="space-y-4 pt-2">
              <input 
                value={title} 
                onChange={(e) => setTitle(e.target.value)} 
                onBlur={() => handleSave()} 
                placeholder="Title" 
                className={`w-full text-2xl font-bold bg-transparent border-none outline-none placeholder:text-slate-400/70 ${textColorClass}`} 
              />
              
              <div 
                ref={editorRef} 
                contentEditable 
                onBlur={handleEditorBlur} 
                dangerouslySetInnerHTML={{ __html: description }} 
                className={`w-full text-base bg-transparent border-none outline-none min-h-[100px] empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400/70 ${textColorClass}`}
                data-placeholder="Note"
              />

              {/* Child Tasks Section (Real Tasks) */}
              <div className="pt-4 border-t border-black/5 dark:border-white/5">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Subtasks</h3>
                  
                  <div className="space-y-2">
                      {childTasks.map(child => (
                          <div 
                            key={child.id} 
                            onClick={() => onSelectTask && onSelectTask(child.id)}
                            className="flex items-center gap-3 py-2 px-2 -mx-2 hover:bg-black/5 dark:hover:bg-white/5 rounded-lg cursor-pointer group transition-colors"
                          >
                              <button 
                                  onClick={(e) => { e.stopPropagation(); onUpdateTask({...child, isCompleted: !child.isCompleted}); }}
                                  className={`flex-shrink-0 ${child.isCompleted ? 'text-blue-500' : 'text-slate-400'}`}
                              >
                                  {child.isCompleted ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                              </button>
                              
                              <div className="flex-1 min-w-0">
                                  <div className={`text-sm font-medium truncate ${child.isCompleted ? 'line-through text-slate-400' : textColorClass}`}>
                                      {child.title}
                                  </div>
                                  <div className="flex items-center gap-2 mt-0.5">
                                      {child.dueDate && (
                                          <div className="flex items-center gap-1 text-[10px] text-red-500">
                                              <Calendar size={10} /> {format(new Date(child.dueDate), 'MMM d')}
                                          </div>
                                      )}
                                      {child.priority !== Priority.None && (
                                          <Flag size={10} className={getPriorityColor(child.priority)} fill="currentColor" />
                                      )}
                                  </div>
                              </div>
                          </div>
                      ))}
                  </div>

                  {/* Quick Add Subtask Input */}
                  <div className="flex items-center gap-3 py-2 mt-1">
                      <Plus size={20} className="text-slate-400" />
                      <input 
                          ref={quickSubtaskInputRef}
                          value={quickSubtaskTitle}
                          onChange={(e) => setQuickSubtaskTitle(e.target.value)}
                          onKeyDown={(e) => { if(e.key === 'Enter') handleQuickAddSubtask(); }}
                          placeholder="Add subtask" 
                          className={`flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400 font-medium ${textColorClass}`} 
                      />
                      <button 
                          onClick={() => setShowFullSubtaskCreator(true)}
                          className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded transition-colors"
                          title="Detailed Subtask"
                      >
                          <Calendar size={18} />
                      </button>
                  </div>
              </div>
          </div>
      </div>

      {/* Bottom Bar - Keep Style */}
      <div className="h-14 border-t border-black/5 dark:border-white/5 flex items-center justify-between px-2 shrink-0 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md relative z-20">
          <div className="flex items-center gap-1">
              <button className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${iconColorClass}`} onClick={() => {
                  quickSubtaskInputRef.current?.focus();
              }}>
                  <Plus size={22} />
              </button>
              <button onClick={() => setShowThemePicker(!showThemePicker)} className={`p-3 rounded-full transition-colors ${showThemePicker ? 'bg-black/10 dark:bg-white/10' : ''} ${iconColorClass} hover:bg-black/5 dark:hover:bg-white/10`}>
                  <Palette size={20} />
              </button>
          </div>
          
          <div className="text-[10px] font-medium text-slate-400 select-none">
              Edited {editedDateStr}
          </div>

          <div className="flex items-center gap-1">
              <button onClick={() => setShowOptions(!showOptions)} className={`p-3 rounded-full hover:bg-black/5 dark:hover:bg-white/10 ${iconColorClass}`}>
                  <MoreVertical size={20} />
              </button>
          </div>
      </div>

      {/* Share Modal */}
      {showShareModal && (
          <ShareModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} collaborators={task.collaborators || []} onUpdateCollaborators={(emails) => handleSave({ collaborators: emails })} />
      )}

      {/* Full Subtask Creator */}
      <TaskInputSheet 
          isOpen={showFullSubtaskCreator}
          onClose={() => setShowFullSubtaskCreator(false)}
          onAddTask={(t) => { if(onAddTask) onAddTask(t); }}
          lists={lists}
          initialConfig={{ parentId: task.id }}
      />

      {/* Theme & Color Picker */}
      {showThemePicker && (
          <div className="absolute bottom-[56px] left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 z-30 animate-slide-up shadow-xl flex flex-col gap-4 max-h-[300px] overflow-y-auto">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Colors</span>
                </div>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                    {KEEP_COLORS.map(c => (
                        <button key={c.color} onClick={() => { setNoteColor(c.color); handleSave({ color: c.color }); }} className={`w-10 h-10 rounded-full shrink-0 border-2 transition-transform ${noteColor === c.color ? 'border-blue-500 scale-110' : 'border-slate-200 dark:border-slate-700'}`} style={{ backgroundColor: c.color }} />
                    ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Backgrounds</span>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                    {NOTE_THEMES.map(t => (
                        <button key={t.id} onClick={() => { setNoteTheme(t.id); handleSave({ backgroundImage: t.id }); }} className={`flex flex-col items-center gap-1.5 shrink-0`}>
                            <div className={`w-14 h-14 rounded-full flex items-center justify-center text-2xl border-2 transition-all overflow-hidden relative ${noteTheme === t.id ? 'border-blue-500' : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'}`}>
                                {t.id === 'none' ? <X size={20} className="text-slate-400" /> : (
                                    <>
                                        <NoteBackground themeId={t.id} isDark={isDarkMode} className="scale-[0.4]" />
                                        <span className="relative z-10 drop-shadow-sm">{t.icon}</span>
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

      {/* Options Menu */}
      {showOptions && (
          <div className="fixed inset-0 z-[110] bg-black/20 backdrop-blur-[1px] flex flex-col justify-end" onClick={() => setShowOptions(false)}>
              <div className="bg-white dark:bg-slate-900 rounded-t-3xl p-2 space-y-1 animate-slide-up shadow-2xl" onClick={e => e.stopPropagation()}>
                  <button onClick={() => { onDeleteTask(task.id); onClose(); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors">
                      <Trash2 size={20} /> Delete
                  </button>
                  <button onClick={() => { 
                      const newCopy = { ...task, id: Date.now().toString(), title: task.title + ' (Copy)', createdAt: new Date() };
                      if(onAddTask) onAddTask(newCopy); 
                      onClose(); 
                  }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors">
                      <Archive size={20} /> Make a copy
                  </button>
                  <button onClick={() => { setShowShareModal(true); setShowOptions(false); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors">
                      <UserPlus size={20} /> Collaborator
                  </button>
                  <button onClick={() => { setShowLabelPicker(true); setShowOptions(false); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors">
                      <TagIcon size={20} /> Labels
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
