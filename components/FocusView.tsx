import React, { useState, useEffect } from 'react';
import { 
  Play, Pause, RotateCcw, Briefcase, Book, Dumbbell, Code, Coffee, Music, 
  Zap, Brain, Plus, X, CheckSquare, Menu, TrendingUp, Clock, CalendarDays, 
  Target, Edit2, Volume2, CloudRain, Wind, Waves, Trees, Flame, Settings, ChevronRight
} from 'lucide-react';
import { FocusCategory, TimerMode, Task, FocusSession } from '../types';
import { getProductivityTips } from '../services/geminiService';
import { format, isSameDay, subDays, eachDayOfInterval } from 'date-fns';
import { WheelPicker } from './WheelPicker';
import { loadFromStorage, saveToStorage } from '../services/storageService';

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
    { id: 'none', name: 'Silent', icon: <Volume2 size={20}/> },
    { id: 'rain', name: 'Rain', icon: <CloudRain size={20}/> },
    { id: 'forest', name: 'Forest', icon: <Trees size={20}/> },
    { id: 'ocean', name: 'Ocean', icon: <Waves size={20}/> },
    { id: 'wind', name: 'Wind', icon: <Wind size={20}/> },
    { id: 'fire', name: 'Campfire', icon: <Flame size={20}/> },
    { id: 'cafe', name: 'Cafe', icon: <Coffee size={20}/> },
];

const FocusView: React.FC<FocusViewProps> = ({ categories, onAddCategory, activeTask, onFocusComplete, onMenuClick, focusSessions = [] }) => {
  const [activeTab, setActiveTab] = useState<FocusTab>('timer');
  
  // Safe initialization
  const [selectedCategory, setSelectedCategory] = useState<FocusCategory | null>(() => {
      return categories.length > 0 ? categories[0] : null;
  });

  const [timeLeft, setTimeLeft] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [stopwatchTime, setStopwatchTime] = useState(0);
  const [tip, setTip] = useState<string>('');
  
  // Settings
  const [dailyGoal, setDailyGoal] = useState<number>(() => loadFromStorage('ticktick_clone_focus_goal', 60));
  const [backgroundSound, setBackgroundSound] = useState<string>('none');
  
  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTimeEditor, setShowTimeEditor] = useState(false);
  const [showSoundPicker, setShowSoundPicker] = useState(false);
  const [showGoalEditor, setShowGoalEditor] = useState(false);
  
  // Time Editor State
  const [editHours, setEditHours] = useState('00');
  const [editMinutes, setEditMinutes] = useState('25');

  // New Category Form State
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('briefcase');
  const [newColor, setNewColor] = useState('#3b82f6');
  const [newMode, setNewMode] = useState<TimerMode>('pomo');
  const [newDuration, setNewDuration] = useState(25);

  const hours = Array.from({ length: 12 }, (_, i) => i.toString().padStart(2, '0')); // 0-11 hours
  const minutes = Array.from({ length: 60 }, (_, i) => i.toString().padStart(2, '0')); // 0-59 minutes
  const categoryIcons = ['briefcase', 'book', 'dumbbell', 'code', 'coffee', 'music', 'zap', 'brain'];
  const colors = ['#3b82f6', '#f59e0b', '#ef4444', '#10b981', '#8b5cf6', '#ec4899'];

  // Effect to handle category updates or initialization
  useEffect(() => {
      if (categories.length > 0 && !selectedCategory) {
          setSelectedCategory(categories[0]);
      }
  }, [categories, selectedCategory]);

  useEffect(() => {
      saveToStorage('ticktick_clone_focus_goal', dailyGoal);
  }, [dailyGoal]);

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
                    // Automatically complete when timer hits 0
                    if (onFocusComplete) {
                        onFocusComplete(selectedCategory.defaultDuration, activeTask?.id, selectedCategory.id);
                    }
                    return 0;
                }
                return prev - 1;
            });
        } else {
            setStopwatchTime(prev => prev + 1);
        }
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isActive, selectedCategory, activeTask, onFocusComplete]);

  useEffect(() => {
    if (isActive && selectedCategory) {
         getProductivityTips(selectedCategory.defaultDuration, 5).then(setTip);
    }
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
    
    if (h > 0) {
        return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }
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

  const handleEditTime = () => {
      if (isActive) setIsActive(false);
      
      const currentSeconds = selectedCategory?.mode === 'pomo' ? timeLeft : stopwatchTime;
      const h = Math.floor(currentSeconds / 3600).toString().padStart(2, '0');
      const m = Math.floor((currentSeconds % 3600) / 60).toString().padStart(2, '0');
      
      setEditHours(h);
      setEditMinutes(m);
      setShowTimeEditor(true);
  };

  const saveEditedTime = () => {
      const h = parseInt(editHours);
      const m = parseInt(editMinutes);
      const totalSeconds = (h * 3600) + (m * 60);
      
      if (selectedCategory?.mode === 'pomo') {
          setTimeLeft(totalSeconds);
      } else {
          setStopwatchTime(totalSeconds);
      }
      setShowTimeEditor(false);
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

  // --- Stats Logic ---
  const totalMinutes = focusSessions.reduce((acc, curr) => acc + curr.duration, 0);
  const totalHours = (totalMinutes / 60).toFixed(1);
  const totalSessions = focusSessions.length;
  const today = new Date();
  const todaySessions = focusSessions.filter(s => isSameDay(new Date(s.timestamp), today));
  const todayMinutes = todaySessions.reduce((acc, curr) => acc + curr.duration, 0);
  const dailyProgress = Math.min(100, (todayMinutes / dailyGoal) * 100);
  
  const last7Days = eachDayOfInterval({ start: subDays(today, 6), end: today });
  const chartData = last7Days.map(day => {
      const dayMinutes = focusSessions
          .filter(s => isSameDay(new Date(s.timestamp), day))
          .reduce((acc, curr) => acc + curr.duration, 0);
      return {
          label: format(day, 'EEE'),
          value: dayMinutes,
          isToday: isSameDay(day, today)
      };
  });
  const maxMinutes = Math.max(...chartData.map(d => d.value), 60);

  // --- Render Functions ---

  const renderTimerView = () => {
      if (!selectedCategory) {
          return (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50">
                  <div className="w-16 h-16 bg-slate-200 rounded-full flex items-center justify-center mb-4">
                      <Clock size={32} className="text-slate-400" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-700 mb-2">No Categories</h3>
                  <p className="text-slate-500 mb-6">Create a focus category to start tracking your time.</p>
                  <button onClick={() => setShowAddModal(true)} className="bg-blue-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-700">
                      Create Category
                  </button>
              </div>
          );
      }

      return (
        <div className="flex-1 flex flex-col items-center justify-center relative w-full h-full bg-slate-50">
            {/* Active Task Indicator */}
            {activeTask && (
                <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-white/80 backdrop-blur-sm px-6 py-2 rounded-full flex items-center gap-3 animate-in slide-in-from-top-4 border border-slate-200/50 shadow-sm z-20 max-w-[90%]">
                    <div className="bg-blue-500 rounded-full p-1 shrink-0">
                        <CheckSquare size={12} className="text-white"/>
                    </div>
                    <div className="font-medium text-slate-700 text-sm truncate">
                        {activeTask.title}
                    </div>
                </div>
            )}

            {/* Progress Circle / Timer */}
            <div className="relative w-80 h-80 flex items-center justify-center">
                {/* Outer Glow */}
                {isActive && (
                    <div className="absolute inset-0 rounded-full bg-current opacity-5 animate-ping" style={{ color: selectedCategory.color }} />
                )}
                
                {/* SVG Circle */}
                <svg className="absolute inset-0 w-full h-full -rotate-90 drop-shadow-xl">
                    <circle cx="50%" cy="50%" r="145" fill="white" stroke="none" />
                    <circle cx="50%" cy="50%" r="140" fill="none" stroke="#f1f5f9" strokeWidth="8" />
                    <circle 
                        cx="50%" cy="50%" r={140} fill="none" stroke={selectedCategory.color} strokeWidth="8" 
                        strokeDasharray={2 * Math.PI * 140}
                        strokeDashoffset={2 * Math.PI * 140 * (1 - getProgress() / 100)}
                        strokeLinecap="round"
                        className="transition-all duration-1000 ease-linear"
                    />
                </svg>

                <div className="flex flex-col items-center z-10 group">
                    <button 
                        onClick={handleEditTime}
                        className="text-7xl font-bold font-mono tracking-wider tabular-nums text-slate-800 hover:text-slate-600 transition-colors flex items-center gap-2 relative"
                        title="Click to edit time"
                    >
                        {isPomo ? formatTime(timeLeft) : formatTime(stopwatchTime)}
                    </button>
                    <div className={`font-medium mt-3 flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100`}>
                        {getIcon(selectedCategory.icon, 14, selectedCategory.color)} 
                        <span className="text-sm font-bold text-slate-600">{selectedCategory.name}</span>
                    </div>
                </div>
            </div>

            {/* Controls */}
            <div className="mt-16 flex items-center gap-8">
                <button 
                    onClick={() => setShowSoundPicker(true)}
                    className={`p-4 rounded-full transition-all shadow-sm border ${backgroundSound !== 'none' ? 'bg-blue-50 border-blue-200 text-blue-600' : 'bg-white hover:bg-slate-50 text-slate-400 border-slate-200'}`}
                >
                    {BACKGROUND_SOUNDS.find(s => s.id === backgroundSound)?.icon || <Music size={24} />}
                </button>

                <button 
                    onClick={toggleTimer}
                    className={`w-24 h-24 rounded-full flex items-center justify-center text-white shadow-2xl shadow-blue-200/50 transition-all hover:scale-105 active:scale-95`}
                    style={{ backgroundColor: isActive ? '#ef4444' : selectedCategory.color }}
                >
                    {isActive ? <Pause size={36} fill="currentColor" /> : <Play size={36} fill="currentColor" className="ml-1" />}
                </button>

                <button 
                    onClick={resetTimer}
                    className="p-4 rounded-full transition-all shadow-sm border bg-white hover:bg-slate-50 text-slate-400 border-slate-200"
                    disabled={!isActive && (isPomo ? timeLeft === selectedCategory.defaultDuration * 60 : stopwatchTime === 0)}
                >
                    <RotateCcw size={24} />
                </button>
            </div>

            {/* Tip / Sound Info */}
            <div className="absolute bottom-8 left-0 right-0 text-center px-8 h-10 flex items-center justify-center">
                {backgroundSound !== 'none' && isActive ? (
                    <div className="flex items-center gap-2 text-blue-500 bg-blue-50 px-3 py-1 rounded-full animate-pulse">
                        <Volume2 size={14} />
                        <span className="text-xs font-bold">Playing: {BACKGROUND_SOUNDS.find(s => s.id === backgroundSound)?.name}</span>
                    </div>
                ) : (
                    <p className="text-sm font-medium text-slate-400 animate-in fade-in slide-in-from-bottom-2">
                        {tip || "Stay focused. You got this."}
                    </p>
                )}
            </div>
        </div>
      );
  };

  const renderStatsView = () => (
      <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6 w-full max-w-4xl mx-auto bg-slate-50">
          {/* Daily Goal Card */}
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex justify-between items-center mb-3">
                  <div className="flex items-center gap-2">
                      <Target size={20} className="text-blue-500" />
                      <span className="font-bold text-slate-800">Daily Focus Goal</span>
                  </div>
                  <button onClick={() => setShowGoalEditor(true)} className="text-slate-400 hover:text-blue-600 transition-colors">
                      <Edit2 size={16} />
                  </button>
              </div>
              <div className="flex items-end justify-between mb-2">
                  <span className="text-3xl font-bold text-slate-800">{todayMinutes} <span className="text-sm font-medium text-slate-400">/ {dailyGoal} min</span></span>
                  <span className="text-sm font-bold text-blue-600">{Math.round(dailyProgress)}%</span>
              </div>
              <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div 
                      className="h-full bg-blue-500 transition-all duration-1000 ease-out rounded-full" 
                      style={{ width: `${dailyProgress}%` }}
                  />
              </div>
          </div>

          {/* Weekly Chart */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-slate-700 mb-6 flex items-center gap-2">
                  <TrendingUp size={18} className="text-slate-400" /> Focus Trends
              </h3>
              <div className="flex items-end justify-between h-48 gap-3">
                  {chartData.map((d, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-2 group cursor-default">
                          <div className="w-full bg-slate-100 rounded-t-lg relative flex items-end justify-center overflow-hidden group-hover:bg-slate-200 transition-colors" style={{ height: '100%' }}>
                              <div 
                                  className={`w-full transition-all duration-500 ${d.isToday ? 'bg-blue-500' : 'bg-blue-300'}`}
                                  style={{ height: `${Math.max(5, (d.value / maxMinutes) * 100)}%` }}
                              ></div>
                              <div className="absolute -top-10 bg-slate-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity shadow-lg z-10 font-bold whitespace-nowrap">
                                  {d.value} min
                              </div>
                          </div>
                          <span className={`text-[10px] font-bold uppercase ${d.isToday ? 'text-blue-600' : 'text-slate-400'}`}>{d.label}</span>
                      </div>
                  ))}
              </div>
          </div>

          {/* Summary Grid */}
          <div className="grid grid-cols-2 gap-4">
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-center">
                  <div className="text-xs text-slate-500 font-bold uppercase tracking-wide mb-1">Total Hours</div>
                  <div className="text-2xl font-bold text-slate-800">{totalHours} <span className="text-sm font-medium text-slate-400">hr</span></div>
              </div>
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-center">
                  <div className="text-xs text-slate-500 font-bold uppercase tracking-wide mb-1">Total Sessions</div>
                  <div className="text-2xl font-bold text-slate-800">{totalSessions}</div>
              </div>
          </div>

          {/* Recent Sessions */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                  <h3 className="font-bold text-slate-700">Recent Sessions</h3>
                  <Clock size={16} className="text-slate-400" />
              </div>
              <div className="divide-y divide-slate-100">
                  {focusSessions.length === 0 && (
                      <div className="p-8 text-center text-slate-400 text-sm">
                          No sessions yet. Start focusing!
                      </div>
                  )}
                  {focusSessions.slice(0, 5).map(session => (
                      <div key={session.id} className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                          <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-500 flex items-center justify-center font-bold">
                                  {session.duration}
                              </div>
                              <div className="flex flex-col">
                                  <span className="font-bold text-slate-700 text-sm">{session.taskTitle || "Focus Session"}</span>
                                  <span className="text-[10px] text-slate-400">{format(new Date(session.timestamp), 'MMM d, h:mm a')}</span>
                              </div>
                          </div>
                          <span className="text-xs font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded">
                              {session.duration} min
                          </span>
                      </div>
                  ))}
              </div>
          </div>
      </div>
  );

  return (
    <div className="flex-1 h-full flex flex-col relative overflow-hidden transition-colors duration-500 animate-in fade-in bg-slate-50 text-slate-900">
      {/* Header - Safe Area */}
      <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-6 shrink-0 z-10 border-b border-slate-200 bg-white">
          <div className="flex items-center gap-3">
               <button onClick={onMenuClick} className="p-2 -ml-2 rounded-full transition-colors hover:bg-slate-100 text-slate-600">
                   <Menu size={20} />
               </button>
               
               <div className="flex bg-slate-100 rounded-lg p-1 gap-1">
                   <button 
                       onClick={() => setActiveTab('timer')}
                       className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-2 text-xs font-bold ${activeTab === 'timer' ? 'bg-white shadow-sm text-slate-900' : 'hover:bg-slate-200 text-slate-500'}`}
                   >
                       <Clock size={14} /> Timer
                   </button>
                   <button 
                       onClick={() => setActiveTab('stats')}
                       className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-2 text-xs font-bold ${activeTab === 'stats' ? 'bg-white shadow-sm text-slate-900' : 'hover:bg-slate-200 text-slate-500'}`}
                   >
                       <TrendingUp size={14} /> Stats
                   </button>
               </div>
          </div>
          
          {activeTab === 'timer' && (
              <div className="flex items-center gap-2">
                <button onClick={() => setShowAddModal(true)} className="p-2 bg-slate-50 hover:bg-slate-100 rounded-full transition-colors">
                   <Plus size={20} className="text-slate-600" />
                </button>
                <div className="w-px h-6 bg-slate-200 mx-1" />
                <div className="flex gap-1 overflow-x-auto no-scrollbar max-w-[120px] sm:max-w-none">
                    {categories.map(cat => (
                        <button 
                            key={cat.id}
                            onClick={() => setSelectedCategory(cat)}
                            className={`p-2 rounded-full transition-all shrink-0 ${selectedCategory?.id === cat.id ? 'bg-slate-900 text-white shadow-md scale-110' : 'text-slate-400 hover:bg-slate-100'}`}
                            title={cat.name}
                        >
                            {getIcon(cat.icon, 16)}
                        </button>
                    ))}
                </div>
              </div>
          )}
      </div>

      {activeTab === 'timer' && renderTimerView()}
      {activeTab === 'stats' && renderStatsView()}

      {/* Time Editor Modal */}
      {showTimeEditor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white text-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95">
                 <div className="flex justify-between items-center mb-6">
                      <h3 className="font-bold text-lg">Set Duration</h3>
                      <button onClick={() => setShowTimeEditor(false)} className="p-2 hover:bg-slate-100 rounded-full"><X size={20} className="text-slate-400"/></button>
                  </div>
                  <div className="flex items-center justify-center gap-2 h-48 bg-slate-50 rounded-2xl mb-6 border border-slate-100 relative overflow-hidden">
                       <WheelPicker items={hours} selected={editHours} onSelect={setEditHours} />
                       <span className="text-2xl font-bold text-slate-300 pb-2">:</span>
                       <WheelPicker items={minutes} selected={editMinutes} onSelect={setEditMinutes} />
                       
                       {/* Labels */}
                       <div className="absolute bottom-4 left-0 w-full flex justify-center gap-16 pointer-events-none">
                           <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Hours</span>
                           <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-4">Mins</span>
                       </div>
                  </div>
                  <button onClick={saveEditedTime} className="w-full py-4 bg-slate-900 text-white font-bold rounded-2xl hover:bg-slate-800 transition-colors shadow-lg active:scale-95">
                      Confirm
                  </button>
            </div>
        </div>
      )}

      {/* Sound Picker Modal */}
      {showSoundPicker && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4 backdrop-blur-sm" onClick={() => setShowSoundPicker(false)}>
              <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom sm:zoom-in-95" onClick={e => e.stopPropagation()}>
                  <h3 className="font-bold text-lg mb-4 text-slate-800">Background Sound</h3>
                  <div className="grid grid-cols-4 gap-4 mb-6">
                      {BACKGROUND_SOUNDS.map(sound => (
                          <button
                              key={sound.id}
                              onClick={() => setBackgroundSound(sound.id)}
                              className={`flex flex-col items-center gap-2 p-3 rounded-2xl border-2 transition-all ${backgroundSound === sound.id ? 'border-blue-500 bg-blue-50 text-blue-600' : 'border-transparent hover:bg-slate-50 text-slate-500'}`}
                          >
                              <div className={`p-2 rounded-full ${backgroundSound === sound.id ? 'bg-blue-200' : 'bg-slate-100'}`}>
                                  {sound.icon}
                              </div>
                              <span className="text-xs font-bold">{sound.name}</span>
                          </button>
                      ))}
                  </div>
                  <button onClick={() => setShowSoundPicker(false)} className="w-full py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200">
                      Done
                  </button>
              </div>
          </div>
      )}

      {/* Goal Editor Modal */}
      {showGoalEditor && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
              <div className="bg-white w-full max-w-xs rounded-3xl p-6 shadow-2xl animate-in zoom-in-95">
                  <h3 className="font-bold text-lg mb-6 text-slate-800">Set Daily Goal</h3>
                  <div className="mb-8">
                      <div className="text-center text-4xl font-bold text-blue-600 mb-2">{dailyGoal} <span className="text-lg text-slate-400 font-medium">min</span></div>
                      <input 
                          type="range" 
                          min="5" 
                          max="240" 
                          step="5"
                          value={dailyGoal}
                          onChange={(e) => setDailyGoal(Number(e.target.value))}
                          className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                      />
                  </div>
                  <button onClick={() => setShowGoalEditor(false)} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-lg active:scale-95">
                      Save Goal
                  </button>
              </div>
          </div>
      )}

      {/* Add Category Modal */}
      {showAddModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 backdrop-blur-sm">
              <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in zoom-in-95 max-h-[80vh] overflow-y-auto">
                  <div className="flex justify-between items-center mb-6">
                      <h3 className="font-bold text-xl text-slate-800">New Category</h3>
                      <button onClick={() => setShowAddModal(false)} className="p-2 hover:bg-slate-100 rounded-full"><X size={20} className="text-slate-400"/></button>
                  </div>
                  
                  <div className="space-y-4">
                      <div>
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Name</label>
                          <input 
                              value={newName}
                              onChange={(e) => setNewName(e.target.value)}
                              placeholder="e.g. Work, Study..."
                              className="w-full bg-slate-100 border-none rounded-xl px-4 py-3 text-slate-800 font-medium focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                              autoFocus
                          />
                      </div>

                      <div>
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Icon</label>
                          <div className="grid grid-cols-4 gap-2">
                              {categoryIcons.map(icon => (
                                  <button
                                      key={icon}
                                      onClick={() => setNewIcon(icon)}
                                      className={`p-3 rounded-xl flex items-center justify-center transition-all ${newIcon === icon ? 'bg-slate-800 text-white shadow-md' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
                                  >
                                      {getIcon(icon, 20)}
                                  </button>
                              ))}
                          </div>
                      </div>

                      <div>
                          <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Color</label>
                          <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                              {colors.map(color => (
                                  <button
                                      key={color}
                                      onClick={() => setNewColor(color)}
                                      className={`w-10 h-10 rounded-full shrink-0 transition-transform ${newColor === color ? 'scale-110 ring-2 ring-offset-2 ring-slate-300' : 'hover:scale-105'}`}
                                      style={{ backgroundColor: color }}
                                  />
                              ))}
                          </div>
                      </div>

                      <div className="flex gap-4">
                          <div className="flex-1">
                              <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Default Duration</label>
                              <select 
                                  value={newDuration}
                                  onChange={(e) => setNewDuration(Number(e.target.value))}
                                  className="w-full bg-slate-100 border-none rounded-xl px-4 py-3 text-slate-800 font-medium outline-none"
                              >
                                  {[15, 25, 30, 45, 60, 90].map(m => <option key={m} value={m}>{m} min</option>)}
                              </select>
                          </div>
                          <div className="flex-1">
                              <label className="text-xs font-bold text-slate-500 uppercase tracking-wide block mb-2">Mode</label>
                              <select 
                                  value={newMode}
                                  onChange={(e) => setNewMode(e.target.value as TimerMode)}
                                  className="w-full bg-slate-100 border-none rounded-xl px-4 py-3 text-slate-800 font-medium outline-none"
                              >
                                  <option value="pomo">Timer</option>
                                  <option value="stopwatch">Stopwatch</option>
                              </select>
                          </div>
                      </div>
                  </div>

                  <button 
                      onClick={handleSaveCategory}
                      disabled={!newName.trim()}
                      className="w-full mt-8 py-4 bg-slate-900 text-white font-bold rounded-2xl hover:bg-slate-800 transition-colors shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                      Create Category
                  </button>
              </div>
          </div>
      )}
    </div>
  );
};

export default FocusView;