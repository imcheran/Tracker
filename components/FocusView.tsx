
import React, { useState, useEffect } from 'react';
import { 
  Play, Pause, RotateCcw, Briefcase, Book, Dumbbell, Code, Coffee, Music, 
  Zap, Brain, Plus, X, CheckSquare, Menu, TrendingUp, Clock, CalendarDays, 
  Target, Edit2, Volume2, CloudRain, Wind, Waves, Trees, Flame, ChevronLeft
} from 'lucide-react';
import { FocusCategory, TimerMode, Task, FocusSession } from '../types';
import { getProductivityTips } from '../services/geminiService';
import { format, isSameDay, addDays, eachDayOfInterval } from 'date-fns';
import { WheelPicker } from './WheelPicker';
import { loadFromStorage, saveToStorage } from '../services/storageService';

// Implementation of subDays as addDays with negative value
const subDays = (date: Date, n: number) => addDays(date, -n);

interface FocusViewProps {
  categories: FocusCategory[];
  onAddCategory: (category: FocusCategory) => void;
  activeTask?: Task;
  onFocusComplete: (duration: number, taskId?: string, categoryId?: string) => void;
  onMenuClick?: () => void;
  focusSessions: FocusSession[];
}

type FocusTab = 'timer' | 'stats';

const BACKGROUND_SOUNDS = [
    { id: 'none', name: 'Silent', icon: <Volume2 size={24}/> },
    { id: 'rain', name: 'Rain', icon: <CloudRain size={24}/> },
    { id: 'forest', name: 'Forest', icon: <Trees size={24}/> },
    { id: 'ocean', name: 'Ocean', icon: <Waves size={24}/> },
    { id: 'wind', name: 'Wind', icon: <Wind size={24}/> },
    { id: 'fire', name: 'Fire', icon: <Flame size={24}/> },
    { id: 'cafe', name: 'Cafe', icon: <Coffee size={24}/> },
];

const FocusView: React.FC<FocusViewProps> = ({ categories, onAddCategory, activeTask, onFocusComplete, onMenuClick, focusSessions = [] }) => {
  const [activeTab, setActiveTab] = useState<FocusTab>('timer');
  const [selectedCategory, setSelectedCategory] = useState<FocusCategory | null>(() => categories.length > 0 ? categories[0] : null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [stopwatchTime, setStopwatchTime] = useState(0);
  const [tip, setTip] = useState<string>('');
  
  const [dailyGoal, setDailyGoal] = useState<number>(() => loadFromStorage('ticktick_clone_focus_goal', 60));
  const [backgroundSound, setBackgroundSound] = useState<string>('none');
  
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTimeEditor, setShowTimeEditor] = useState(false);
  const [showSoundPicker, setShowSoundPicker] = useState(false);
  const [showGoalEditor, setShowGoalEditor] = useState(false);
  
  const [editHours, setEditHours] = useState('00');
  const [editMinutes, setEditMinutes] = useState('25');

  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('briefcase');
  const [newColor, setNewColor] = useState('#3b82f6');
  const [newMode, setNewMode] = useState<TimerMode>('pomo');
  const [newDuration, setNewDuration] = useState(25);

  const hours = Array.from({ length: 12 }, (_, i) => i.toString().padStart(2, '0'));
  const minutes = Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0'));

  useEffect(() => {
      if (categories.length > 0 && !selectedCategory) setSelectedCategory(categories[0]);
  }, [categories, selectedCategory]);

  useEffect(() => { saveToStorage('ticktick_clone_focus_goal', dailyGoal); }, [dailyGoal]);

  useEffect(() => {
    if (!isActive && selectedCategory) {
        setTimeLeft(selectedCategory.defaultDuration * 60);
        setStopwatchTime(0);
    }
  }, [selectedCategory, isActive]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (isActive && selectedCategory) {
      interval = setInterval(() => {
        if (selectedCategory.mode === 'pomo') {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    setIsActive(false);
                    if (onFocusComplete) onFocusComplete(selectedCategory.defaultDuration, activeTask?.id, selectedCategory.id);
                    return 0;
                }
                return prev - 1;
            });
        } else {
            setStopwatchTime(prev => prev + 1);
        }
      }, 1000);
    }
    return () => { if (interval) clearInterval(interval); };
  }, [isActive, selectedCategory, activeTask, onFocusComplete]);

  useEffect(() => {
    if (isActive && selectedCategory) getProductivityTips(selectedCategory.defaultDuration, 5).then(setTip);
  }, [isActive, selectedCategory]);

  const toggleTimer = () => setIsActive(!isActive);
  const resetTimer = () => {
    setIsActive(false);
    if(selectedCategory) setTimeLeft(selectedCategory.defaultDuration * 60);
    setStopwatchTime(0);
  };

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getProgress = () => {
      if (!selectedCategory) return 0;
      if (selectedCategory.mode === 'stopwatch') return 100;
      let total = selectedCategory.defaultDuration * 60;
      if (timeLeft > total) total = timeLeft; 
      if (total === 0) return 0;
      return (timeLeft / total) * 100;
  };

  const getIcon = (iconName: string, size = 20, className = "") => {
      const props = { size, className };
      switch (iconName) {
          case 'briefcase': return <Briefcase {...props} />;
          case 'book': return <Book {...props} />;
          case 'dumbbell': return <Dumbbell {...props} />;
          case 'code': return <Code {...props} />;
          case 'coffee': return <Coffee {...props} />;
          case 'music': return <Music {...props} />;
          case 'zap': return <Zap {...props} />;
          case 'brain': return <Brain {...props} />;
          default: return <Briefcase {...props} />;
      }
  };

  const handleSaveCategory = () => {
      if (!newName.trim()) return;
      const newCat: FocusCategory = {
          id: Date.now().toString(),
          name: newName,
          icon: newIcon,
          color: newColor,
          mode: newMode,
          defaultDuration: newDuration
      };
      onAddCategory(newCat);
      setSelectedCategory(newCat);
      setShowAddModal(false);
      setNewName('');
      setNewMode('pomo');
      setNewDuration(25);
  };

  const isPomo = selectedCategory?.mode === 'pomo';
  const totalMinutes = focusSessions.reduce((acc, curr) => acc + curr.duration, 0);
  const today = new Date();
  const todaySessions = focusSessions.filter(s => isSameDay(new Date(s.timestamp), today));
  const todayMinutes = todaySessions.reduce((acc, curr) => acc + curr.duration, 0);
  const dailyProgress = Math.min(100, (todayMinutes / dailyGoal) * 100);

  const renderTimerView = () => {
      if (!selectedCategory) return null;
      return (
        <div className="flex-1 flex flex-col items-center justify-center relative w-full h-full bg-slate-50 dark:bg-slate-950">
            {activeTask && (
                <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm px-6 py-2.5 rounded-full flex items-center gap-3 animate-slide-up border border-slate-200 dark:border-slate-800 shadow-lg z-20 max-w-[90%]">
                    <div className="bg-blue-500 rounded-full p-1 shrink-0"><CheckSquare size={12} className="text-white"/></div>
                    <div className="font-medium text-slate-700 dark:text-slate-200 text-sm truncate">{activeTask.title}</div>
                </div>
            )}

            <div className={`relative w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center ${isActive ? 'animate-pulse-slow' : ''}`}>
                {/* SVG Ring with Glow */}
                <svg className="absolute inset-0 w-full h-full -rotate-90 drop-shadow-2xl">
                     <defs>
                        <filter id="glow">
                            <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
                            <feMerge>
                                <feMergeNode in="coloredBlur"/>
                                <feMergeNode in="SourceGraphic"/>
                            </feMerge>
                        </filter>
                    </defs>
                    <circle cx="50%" cy="50%" r="140" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-200 dark:text-slate-800" />
                    <circle 
                        cx="50%" cy="50%" r={140} fill="none" stroke={selectedCategory.color} strokeWidth="6" 
                        strokeDasharray={2 * Math.PI * 140}
                        strokeDashoffset={2 * Math.PI * 140 * (1 - getProgress() / 100)}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-linear"
                        filter="url(#glow)"
                    />
                </svg>

                <div className="flex flex-col items-center z-10">
                    <button 
                        onClick={() => { if(!isActive) setShowTimeEditor(true); }}
                        className="text-6xl sm:text-7xl font-bold font-mono tracking-wider tabular-nums text-slate-800 dark:text-white transition-colors"
                    >
                        {isPomo ? formatTime(timeLeft) : formatTime(stopwatchTime)}
                    </button>
                    <div className={`mt-4 flex items-center gap-2 px-4 py-2 rounded-full bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm shadow-sm border border-slate-100 dark:border-slate-700`}>
                        {getIcon(selectedCategory.icon, 16, selectedCategory.color)} 
                        <span className="text-sm font-bold text-slate-600 dark:text-slate-300">{selectedCategory.name}</span>
                    </div>
                </div>
            </div>

            <div className="mt-12 flex items-center gap-8">
                <button 
                    onClick={() => setShowSoundPicker(true)}
                    className={`p-4 rounded-full transition-all shadow-md ${backgroundSound !== 'none' ? 'bg-white dark:bg-slate-800 text-blue-500 ring-2 ring-blue-500' : 'bg-white dark:bg-slate-800 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                >
                    {BACKGROUND_SOUNDS.find(s => s.id === backgroundSound)?.icon || <Music size={24} />}
                </button>

                <button 
                    onClick={toggleTimer}
                    className={`w-20 h-20 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-blue-500/20 transition-all hover:scale-105 active:scale-95`}
                    style={{ backgroundColor: isActive ? '#ef4444' : selectedCategory.color }}
                >
                    {isActive ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" className="ml-1" />}
                </button>

                <button 
                    onClick={resetTimer}
                    className="p-4 rounded-full transition-all shadow-md bg-white dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    disabled={!isActive && (isPomo ? timeLeft === selectedCategory.defaultDuration * 60 : stopwatchTime === 0)}
                >
                    <RotateCcw size={24} />
                </button>
            </div>

            <div className="absolute bottom-8 left-0 right-0 text-center px-8 h-12 flex items-center justify-center">
                 <p className="text-sm font-medium text-slate-400 animate-fade-in max-w-sm">
                    {tip || "Stay focused. You got this."}
                </p>
            </div>
        </div>
      );
  };

  return (
    <div className="flex-1 h-full flex flex-col relative overflow-hidden bg-slate-50 dark:bg-slate-950">
      <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-6 shrink-0 z-10 border-b border-slate-200/50 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
               <button onClick={onMenuClick} className="p-2 -ml-2 rounded-full transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400">
                   <Menu size={20} />
               </button>
               <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-1 gap-1">
                   <button onClick={() => setActiveTab('timer')} className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-2 text-xs font-bold ${activeTab === 'timer' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}><Clock size={14} /> Timer</button>
                   <button onClick={() => setActiveTab('stats')} className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-2 text-xs font-bold ${activeTab === 'stats' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}><TrendingUp size={14} /> Stats</button>
               </div>
          </div>
          {activeTab === 'timer' && (
              <div className="flex items-center gap-2">
                <button onClick={() => setShowAddModal(true)} className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors"><Plus size={20} className="text-slate-600 dark:text-slate-300" /></button>
                <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1" />
                <div className="flex gap-1 overflow-x-auto no-scrollbar max-w-[120px] sm:max-w-none">
                    {categories.map(cat => (
                        <button key={cat.id} onClick={() => setSelectedCategory(cat)} className={`p-2 rounded-full transition-all shrink-0 ${selectedCategory?.id === cat.id ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-md scale-110' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>{getIcon(cat.icon, 16)}</button>
                    ))}
                </div>
              </div>
          )}
      </div>

      {activeTab === 'timer' && renderTimerView()}
      
      {/* Sound Picker */}
      {showSoundPicker && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4 backdrop-blur-sm" onClick={() => setShowSoundPicker(false)}>
              <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-slide-up" onClick={e => e.stopPropagation()}>
                  <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white">Soundscapes</h3>
                  <div className="grid grid-cols-4 gap-3 mb-6">
                      {BACKGROUND_SOUNDS.map(sound => (
                          <button
                              key={sound.id}
                              onClick={() => setBackgroundSound(sound.id)}
                              className={`flex flex-col items-center gap-2 p-3 rounded-2xl border transition-all ${backgroundSound === sound.id ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : 'border-transparent bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}
                          >
                              {sound.icon}
                              <span className="text-[10px] font-bold uppercase">{sound.name}</span>
                          </button>
                      ))}
                  </div>
                  <button onClick={() => setShowSoundPicker(false)} className="w-full py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold rounded-xl">Done</button>
              </div>
          </div>
      )}
      
      {/* Time Editor (Simplified) */}
      {showTimeEditor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
             <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-scale-in">
                 <div className="flex justify-between items-center mb-6">
                      <h3 className="font-bold text-lg text-slate-800 dark:text-white">Set Duration</h3>
                      <button onClick={() => setShowTimeEditor(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400"><X size={20}/></button>
                  </div>
                  <div className="flex items-center justify-center gap-2 h-48 bg-slate-50 dark:bg-slate-800 rounded-2xl mb-6 relative overflow-hidden">
                       <WheelPicker items={hours} selected={editHours} onSelect={setEditHours} />
                       <span className="text-2xl font-bold text-slate-300">:</span>
                       <WheelPicker items={minutes} selected={editMinutes} onSelect={setEditMinutes} />
                  </div>
                  <button onClick={() => { 
                      const h = parseInt(editHours);
                      const m = parseInt(editMinutes);
                      const totalSeconds = (h * 3600) + (m * 60);
                      if (selectedCategory?.mode === 'pomo') setTimeLeft(totalSeconds);
                      else setStopwatchTime(totalSeconds);
                      setShowTimeEditor(false);
                  }} className="w-full py-3 bg-blue-600 text-white font-bold rounded-2xl hover:bg-blue-700 shadow-lg shadow-blue-500/30">Confirm</button>
            </div>
        </div>
      )}
    </div>
  );
};

export default FocusView;
