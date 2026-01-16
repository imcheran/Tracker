
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Task, Priority, List, Subtask, AppSettings } from '../types';
import { 
  X, MoreVertical, Pin, Archive, Trash2, Lock, Image as ImageIcon,
  Palette, CheckCircle2, Circle, Plus, ChevronDown, ChevronUp,
  Bold, Italic, Underline, Type as TypeIcon, Heading1, Heading2, 
  RotateCcw, RotateCw, Trash, Eraser, ListTodo, Hash, Clock, Search,
  ChevronLeft, ChevronRight, Tag as TagIcon, Check, PenTool, Users, UserPlus
} from 'lucide-react';
import { format } from 'date-fns';
import DrawingCanvas from './DrawingCanvas';
import ShareModal from './ShareModal';
import { NoteBackground, NOTE_THEMES } from './NoteBackgrounds';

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
    task, lists, tasks = [], onClose, onUpdateTask, onDeleteTask
}) => {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description || '');
  const [subtasks, setSubtasks] = useState<Subtask[]>(task.subtasks || []);
  const [noteColor, setNoteColor] = useState(task.color || '#ffffff');
  const [noteTheme, setNoteTheme] = useState(task.backgroundImage || 'none');
  const [isGraveyardExpanded, setIsGraveyardExpanded] = useState(false);
  
  const [showOptions, setShowOptions] = useState(false);
  const [showFormatting, setShowFormatting] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showFindBar, setShowFindBar] = useState(false);
  const [showLabelPicker, setShowLabelPicker] = useState(false);
  const [showDrawing, setShowDrawing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  
  const [fullScreenImage, setFullScreenImage] = useState<string | null>(null);
  const [findText, setFindText] = useState('');
  const [labelSearch, setLabelSearch] = useState('');
  const [subtaskTitleInput, setSubtaskTitleInput] = useState('');
  
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subtaskInputRef = useRef<HTMLInputElement>(null);
  
  const isDarkMode = document.documentElement.classList.contains('dark');

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description || '');
    setNoteColor(task.color || (isDarkMode ? '#0f172a' : '#ffffff'));
    setNoteTheme(task.backgroundImage || 'none');
    setSubtasks(task.subtasks || []);
  }, [task.id, isDarkMode]);

  const allUniqueTags = useMemo(() => {
    const tagSet = new Set<string>();
    tasks.forEach(t => t.tags?.forEach(tag => tagSet.add(tag)));
    return Array.from(tagSet).sort();
  }, [tasks]);

  const filteredTags = useMemo(() => {
    return allUniqueTags.filter(t => t.toLowerCase().includes(labelSearch.toLowerCase()));
  }, [allUniqueTags, labelSearch]);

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
        const content = editorRef.current.innerHTML;
        setDescription(content);
        handleSave({ description: content });
    }
  };

  const execFormatting = (command: string, value: string | undefined = undefined) => {
    document.execCommand(command, false, value);
    editorRef.current?.focus();
  };

  const saveSubtask = () => {
    if (!subtaskTitleInput.trim()) return;
    const newSubtask: Subtask = { id: Date.now().toString(), title: subtaskTitleInput, isCompleted: false };
    const updated = [...subtasks, newSubtask];
    setSubtasks(updated);
    setSubtaskTitleInput('');
    handleSave({ subtasks: updated });
    setTimeout(() => subtaskInputRef.current?.focus(), 0);
  };

  const toggleSubtask = (id: string) => {
    const updated = subtasks.map(s => s.id === id ? { ...s, isCompleted: !s.isCompleted } : s);
    setSubtasks(updated);
    handleSave({ subtasks: updated });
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

  const toggleTag = (tagName: string) => {
    const currentTags = task.tags || [];
    const newTags = currentTags.includes(tagName) ? currentTags.filter(t => t !== tagName) : [...currentTags, tagName];
    handleSave({ tags: newTags });
  };

  const activeSubtasks = subtasks.filter(s => !s.isCompleted);
  const completedSubtasks = subtasks.filter(s => s.isCompleted);

  return (
    <div className="h-full flex flex-col relative transition-all duration-500 animate-slide-in-right md:animate-scale-in" style={{ backgroundColor: noteColor }}>
      <NoteBackground themeId={noteTheme} isDark={isDarkMode} />
      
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

      {showFindBar && (
          <div className="absolute top-0 left-0 right-0 z-[100] bg-white dark:bg-slate-900 border-b border-black/5 p-2 flex items-center gap-2 animate-slide-down shadow-md">
              <div className="flex-1 bg-slate-100 dark:bg-slate-800 rounded-full px-3 py-2 flex items-center gap-2">
                  <Search size={18} className="text-slate-400" />
                  <input autoFocus value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Find in note" className="flex-1 bg-transparent border-none outline-none text-sm text-slate-800 dark:text-slate-100 font-medium" />
              </div>
              <div className="flex items-center gap-0.5 text-slate-500">
                  <button className="p-2 hover:bg-black/5 rounded-full"><ChevronUp size={20}/></button>
                  <button className="p-2 hover:bg-black/5 rounded-full"><ChevronDown size={20}/></button>
                  <button onClick={() => setShowFindBar(false)} className="p-2 hover:bg-black/5 rounded-full"><X size={20}/></button>
              </div>
          </div>
      )}

      <div className="h-16 flex items-center justify-between px-4 shrink-0 z-10 sticky top-0 bg-transparent border-b border-black/5">
         <div className="flex items-center gap-2">
             <button onClick={onClose} className="p-2 -ml-2 text-slate-500 hover:bg-black/5 rounded-full dark:text-slate-300"><ChevronLeft size={24} /></button>
             <div className="px-3 py-1 bg-black/5 dark:bg-white/10 rounded-full text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-300">
                {lists.find(l => l.id === task.listId)?.name || 'Inbox'}
             </div>
         </div>
         <div className="flex items-center gap-1">
             <button onClick={() => handleSave({ isPinned: !task.isPinned })} className={`p-2 rounded-full transition-all ${task.isPinned ? 'text-blue-500' : 'text-slate-400'}`}>
                 <Pin size={20} fill={task.isPinned ? 'currentColor' : 'none'} className={task.isPinned ? 'rotate-45' : ''} />
             </button>
             <button onClick={() => setShowShareModal(true)} className="p-2 text-slate-500 dark:text-slate-400 hover:bg-black/5 rounded-full">
                 <UserPlus size={20} />
             </button>
             <button onClick={() => setShowOptions(true)} className="p-2 text-slate-500 dark:text-slate-400 hover:bg-black/5 rounded-full"><MoreVertical size={24} /></button>
         </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar relative z-10">
          {task.attachments?.length > 0 && (
              <div className={`grid gap-1 mb-4 ${task.attachments.length === 1 ? 'grid-cols-1' : task.attachments.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
                  {task.attachments.map(att => (
                      <div key={att.id} onClick={() => setFullScreenImage(att.url)} className="relative aspect-video sm:aspect-square bg-black/5 overflow-hidden group cursor-zoom-in">
                          <img src={att.url} alt={att.title} className="w-full h-full object-cover" />
                          <button onClick={(e) => { e.stopPropagation(); const newAtt = task.attachments.filter(a => a.id !== att.id); onUpdateTask({...task, attachments: newAtt}); }} className="absolute top-2 right-2 p-1.5 bg-black/50 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"><Trash size={14}/></button>
                      </div>
                  ))}
              </div>
          )}

          <div className="px-6 py-4 space-y-4">
              <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => handleSave()} placeholder="Title" className="w-full text-2xl font-bold bg-transparent border-none outline-none placeholder-slate-400/50 text-slate-900 dark:text-white" />
              <div ref={editorRef} contentEditable onBlur={handleEditorBlur} dangerouslySetInnerHTML={{ __html: description }} className="w-full text-base bg-transparent border-none outline-none min-h-[200px] text-slate-700 dark:text-slate-200 prose prose-slate dark:prose-invert max-w-none" />

              {(task.tags?.length > 0 || task.reminder || (task.collaborators && task.collaborators.length > 0)) && (
                  <div className="flex flex-wrap gap-2 pt-2">
                      {task.reminder && (
                          <div className="flex items-center gap-1.5 px-3 py-1 bg-black/5 dark:bg-white/10 border border-black/5 rounded-full text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-300">
                              <Clock size={14} /> {format(new Date(task.reminder), 'MMM d, h:mm a')}
                          </div>
                      )}
                      {task.collaborators?.map(email => (
                          <div key={email} className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 dark:bg-blue-900/30 border border-blue-100 dark:border-blue-900 rounded-full text-[10px] font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400">
                              <Users size={14} /> {email.split('@')[0]}
                          </div>
                      ))}
                      {task.tags?.map(tag => (
                          <div key={tag} onClick={() => setShowLabelPicker(true)} className="flex items-center gap-1 px-3 py-1 bg-black/5 dark:bg-white/10 border border-black/5 rounded-full text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-300 cursor-pointer hover:bg-black/10 transition-colors">
                              <Hash size={12} /> {tag}
                          </div>
                      ))}
                  </div>
              )}
              
              <div className="space-y-1 pt-6 border-t border-black/5">
                  {activeSubtasks.map(st => (
                      <div key={st.id} className="flex items-center gap-3 py-1 group">
                          <button onClick={() => toggleSubtask(st.id)} className="text-slate-400 hover:text-blue-500 transition-colors"><Circle size={20} /></button>
                          <input value={st.title} onChange={(e) => { const updated = subtasks.map(s => s.id === st.id ? { ...s, title: e.target.value } : s); setSubtasks(updated); }} onBlur={() => handleSave()} className="flex-1 bg-transparent text-sm outline-none text-slate-800 dark:text-white" />
                          <button onClick={() => { const updated = subtasks.filter(s => s.id !== st.id); setSubtasks(updated); handleSave({ subtasks: updated }); }} className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500"><X size={16}/></button>
                      </div>
                  ))}
                  <div className="flex items-center gap-3 py-1 mt-2">
                      <Plus size={20} className="text-slate-300 dark:text-slate-600" />
                      <input ref={subtaskInputRef} value={subtaskTitleInput} onChange={(e) => setSubtaskTitleInput(e.target.value)} onKeyDown={(e) => { if(e.key === 'Enter') saveSubtask(); }} placeholder="List item" className="flex-1 bg-transparent text-sm outline-none placeholder-slate-400 text-slate-800 dark:text-white font-medium" />
                  </div>
                  {completedSubtasks.length > 0 && (
                    <div className="pt-4 mt-2">
                         <button onClick={() => setIsGraveyardExpanded(!isGraveyardExpanded)} className="flex items-center gap-3 py-2 w-full text-left group hover:bg-black/5 rounded-lg transition-colors border-t border-black/5">
                            <div className="text-slate-400">{isGraveyardExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</div>
                            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{completedSubtasks.length} checked items</span>
                         </button>
                         {isGraveyardExpanded && (
                             <div className="mt-2 space-y-1 animate-fade-in">
                                 {completedSubtasks.map(st => (
                                    <div key={st.id} className="flex items-center gap-3 py-1 opacity-50 group">
                                        <button onClick={() => toggleSubtask(st.id)} className="text-blue-500"><CheckCircle2 size={20} /></button>
                                        <span className="flex-1 text-sm text-slate-600 dark:text-slate-300 line-through">{st.title}</span>
                                        <button onClick={() => { const updated = subtasks.filter(s => s.id !== st.id); setSubtasks(updated); handleSave({ subtasks: updated }); }} className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500"><X size={16}/></button>
                                    </div>
                                 ))}
                             </div>
                         )}
                    </div>
                  )}
              </div>
          </div>
      </div>

      <div className="h-16 border-t border-black/5 flex items-center justify-between px-4 shrink-0 bg-transparent relative z-10">
          <div className="flex items-center gap-0.5">
              <button onClick={() => setShowThemePicker(!showThemePicker)} className={`p-2 rounded-lg transition-colors ${showThemePicker ? 'bg-black/10' : 'text-slate-500 dark:text-slate-400 hover:bg-black/5'}`}><Palette size={20} /></button>
              <button onClick={() => setShowFormatting(!showFormatting)} className={`p-2 rounded-lg transition-colors ${showFormatting ? 'bg-black/10' : 'text-slate-500 dark:text-slate-400 hover:bg-black/5'}`}><TypeIcon size={20} /></button>
              <button onClick={() => fileInputRef.current?.click()} className="p-2 text-slate-500 dark:text-slate-400 hover:bg-black/5 rounded-lg"><ImageIcon size={20} /><input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileUpload}/></button>
              <button onClick={() => setShowDrawing(true)} className="p-2 text-slate-500 dark:text-slate-400 hover:bg-black/5 rounded-lg"><PenTool size={20} /></button>
          </div>
          <div className="flex items-center gap-0.5">
              <button onClick={() => document.execCommand('undo')} className="p-2 text-slate-500 dark:text-slate-400 hover:bg-black/5 rounded-lg"><RotateCcw size={20} /></button>
              <button onClick={() => document.execCommand('redo')} className="p-2 text-slate-500 dark:text-slate-400 hover:bg-black/5 rounded-lg"><RotateCw size={20} /></button>
          </div>
      </div>

      {showShareModal && (
          <ShareModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} collaborators={task.collaborators || []} onUpdateCollaborators={(emails) => handleSave({ collaborators: emails })} />
      )}

      {/* Theme & Color Picker combined - inspired by Keep GM3 layouts */}
      {showThemePicker && (
          <div className="absolute bottom-[64px] left-0 right-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-100 dark:border-slate-800 p-4 z-20 animate-slide-up shadow-xl flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Colors</span>
                </div>
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {KEEP_COLORS.map(c => (
                        <button key={c.color} onClick={() => { setNoteColor(c.color); handleSave({ color: c.color }); }} className={`w-10 h-10 rounded-full shrink-0 border-2 transition-transform ${noteColor === c.color ? 'border-blue-500 scale-110' : 'border-slate-100 dark:border-slate-800'}`} style={{ backgroundColor: c.color }} />
                    ))}
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">Themes</span>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                    {NOTE_THEMES.map(t => (
                        <button key={t.id} onClick={() => { setNoteTheme(t.id); handleSave({ backgroundImage: t.id }); }} className={`flex flex-col items-center gap-1.5 shrink-0`}>
                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl border-2 transition-all overflow-hidden relative ${noteTheme === t.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30' : 'border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800'}`}>
                                {t.id === 'none' ? <X size={20} className="text-slate-400" /> : (
                                    <>
                                        <NoteBackground themeId={t.id} isDark={isDarkMode} className="scale-[0.3]" />
                                        <span className="relative z-10">{t.icon}</span>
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

      {showOptions && (
          <div className="fixed inset-0 z-[110] bg-black/20 backdrop-blur-[1px] flex flex-col justify-end" onClick={() => setShowOptions(false)}>
              <div className="bg-white dark:bg-slate-900 rounded-t-3xl p-6 space-y-2 animate-slide-up shadow-2xl" onClick={e => e.stopPropagation()}>
                  <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mb-6" />
                  <button onClick={() => { setShowLabelPicker(true); setShowOptions(false); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors"><TagIcon size={20} className="text-slate-400" /> Labels</button>
                  <button onClick={() => { setShowShareModal(true); setShowOptions(false); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors"><Users size={20} className="text-slate-400" /> Collaborators</button>
                  <button onClick={() => { handleSave({ isArchived: !task.isArchived }); onClose(); }} className="w-full text-left p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-2xl flex items-center gap-4 text-slate-700 dark:text-slate-200 font-bold transition-colors"><Archive size={20} className="text-slate-400" /> {task.isArchived ? 'Unarchive' : 'Archive'}</button>
                  <button onClick={() => { onDeleteTask(task.id); onClose(); }} className="w-full text-left p-4 hover:bg-red-50 dark:hover:bg-red-900/10 rounded-2xl flex items-center gap-4 text-red-600 font-bold transition-colors"><Trash2 size={20} className="text-red-400" /> Delete Note</button>
                  <div className="pt-4"><button onClick={() => setShowOptions(false)} className="w-full py-4 text-center font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 rounded-2xl transition-colors">Cancel</button></div>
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
