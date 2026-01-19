
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Play, Pause, RotateCcw, Briefcase, Book, Dumbbell, Code, Coffee, Music, 
  Zap, Brain, Plus, X, CheckSquare, Menu, TrendingUp, Clock, CalendarDays, 
  Target, Edit2, Volume2, CloudRain, Wind, Waves, Trees, Flame, ChevronLeft,
  Sprout, Flower2, TreePine, TreeDeciduous, PalmTree, Umbrella, Ghost, Lock, Store, LayoutGrid, Leaf
} from 'lucide-react';
import { FocusCategory, TimerMode, Task, FocusSession } from '../types';
import { getProductivityTips } from '../services/geminiService';
import { format, isSameDay, addDays, startOfWeek, endOfWeek, eachDayOfInterval, startOfMonth, endOfMonth, isSameMonth } from 'date-fns';
import { WheelPicker } from './WheelPicker';
import { loadFromStorage, saveToStorage } from '../services/storageService';

interface FocusViewProps {
  categories: FocusCategory[];
  onAddCategory: (category: FocusCategory) => void;
  activeTask?: Task;
  onFocusComplete: (session: FocusSession) => void;
  onMenuClick?: () => void;
  focusSessions: FocusSession[];
  unlockedTrees?: string[];
  onUnlockTree?: (treeId: string) => void;
}

type FocusTab = 'timer' | 'forest' | 'store';

const TREES = [
  { id: 'sprout', name: 'Sprout', price: 0, icon: Sprout, color: '#4ade80' },
  { id: 'pine', name: 'Pine', price: 0, icon: TreePine, color: '#059669' },
  { id: 'deciduous', name: 'Oak', price: 200, icon: TreeDeciduous, color: '#16a34a' },
  { id: 'palm', name: 'Palm', price: 400, icon: PalmTree, color: '#0d9488' },
  { id: 'flower', name: 'Flower', price: 600, icon: Flower2, color: '#db2777' },
  { id: 'willow', name: 'Willow', price: 800, icon: Umbrella, color: '#0891b2' }, // Umbrella as shape proxy
];

const BACKGROUND_SOUNDS = [
    { id: 'none', name: 'Silent', icon: <Volume2 size={24}/> },
    { id: 'rain', name: 'Rain', icon: <CloudRain size={24}/> },
    { id: 'forest', name: 'Forest', icon: <Trees size={24}/> },
    { id: 'ocean', name: 'Ocean', icon: <Waves size={24}/> },
    { id: 'fire', name: 'Fire', icon: <Flame size={24}/> },
    { id: 'cafe', name: 'Cafe', icon: <Coffee size={24}/> },
];

const FocusView: React.FC<FocusViewProps> = ({ 
    categories, onAddCategory, activeTask, onFocusComplete, onMenuClick, focusSessions = [], 
    unlockedTrees = ['sprout', 'pine'], onUnlockTree 
}) => {
  const [activeTab, setActiveTab] = useState<FocusTab>('timer');
  const [selectedCategory, setSelectedCategory] = useState<FocusCategory | null>(() => categories.length > 0 ? categories[0] : null);
  const [selectedTreeId, setSelectedTreeId] = useState('pine');
  
  // Timer State
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [initialTime, setInitialTime] = useState(25 * 60);
  const [isActive, setIsActive] = useState(false);
  const [isDeepFocus, setIsDeepFocus] = useState(false);
  const [isWithered, setIsWithered] = useState(false);
  
  // Tip State
  const [tip, setTip] = useState<string>('');
  
  // Sound State
  const [backgroundSound, setBackgroundSound] = useState<string>('none');
  const [showSoundPicker, setShowSoundPicker] = useState(false);
  
  // Deep Focus Refs
  const deepFocusTimeout = useRef<any>(null);
  const backgroundAudioRef = useRef<HTMLAudioElement | null>(null);

  // Computed Coins
  const totalCoinsEarned = useMemo(() => 
    focusSessions.reduce((acc, s) => acc + (s.status === 'completed' ? (s.coinsEarned || s.duration) : 0), 0), 
  [focusSessions]);
  
  const totalCoinsSpent = useMemo(() => 
    TREES.filter(t => unlockedTrees.includes(t.id) && t.price > 0).reduce((acc, t) => acc + t.price, 0),
  [unlockedTrees]);
  
  const currentCoins = totalCoinsEarned - totalCoinsSpent;

  // -- Effects --

  // Category Default
  useEffect(() => {
      if (categories.length > 0 && !selectedCategory) setSelectedCategory(categories[0]);
  }, [categories, selectedCategory]);

  // Deep Focus Listener
  useEffect(() => {
      const handleVisibilityChange = () => {
          if (!isActive || !isDeepFocus) return;

          if (document.hidden) {
              // User left the app
              deepFocusTimeout.current = setTimeout(() => {
                  failSession("Left app in Deep Focus mode");
              }, 10000); // 10 seconds grace period
              
              // Try to notify (browser specific)
              if (Notification.permission === 'granted') {
                  new Notification("Come back!", { body: "Your tree is about to wither!", icon: "/favicon.ico" });
              }
          } else {
              // User returned
              if (deepFocusTimeout.current) {
                  clearTimeout(deepFocusTimeout.current);
                  deepFocusTimeout.current = null;
              }
          }
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => {
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          if (deepFocusTimeout.current) clearTimeout(deepFocusTimeout.current);
      };
  }, [isActive, isDeepFocus]);

  // Timer Logic
  useEffect(() => {
    let interval: any = null;
    if (isActive && !isWithered) {
      interval = setInterval(() => {
        setTimeLeft((prev) => {
            if (prev <= 1) {
                completeSession();
                return 0;
            }
            return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isActive, isWithered]);

  // Tips
  useEffect(() => {
    if (isActive && selectedCategory) getProductivityTips(Math.floor(initialTime / 60), 5).then(setTip);
  }, [isActive]);

  const completeSession = () => {
      setIsActive(false);
      setIsWithered(false);
      
      const durationMins = Math.floor(initialTime / 60);
      const earned = durationMins; // 1 coin per minute
      
      const session: FocusSession = {
          id: Date.now().toString(),
          duration: durationMins,
          timestamp: new Date(),
          taskId: activeTask?.id,
          categoryId: selectedCategory?.id,
          status: 'completed',
          treeId: selectedTreeId,
          coinsEarned: earned
      };
      
      onFocusComplete(session);
      alert(`Tree Planted! You earned ${earned} coins.`);
      // Reset
      setTimeLeft(initialTime);
  };

  const failSession = (reason: string) => {
      setIsActive(false);
      setIsWithered(true);
      
      const session: FocusSession = {
          id: Date.now().toString(),
          duration: Math.floor((initialTime - timeLeft) / 60), // Partial duration
          timestamp: new Date(),
          taskId: activeTask?.id,
          categoryId: selectedCategory?.id,
          status: 'failed',
          treeId: selectedTreeId,
          coinsEarned: 0
      };
      
      onFocusComplete(session);
      alert(`Oh no! Your tree withered. Reason: ${reason}`);
  };

  const handleGiveUp = () => {
      if (confirm("Are you sure? Your tree will wither and die if you give up now!")) {
          failSession("Gave up");
      }
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const selectedTree = TREES.find(t => t.id === selectedTreeId) || TREES[0];
  const progress = 1 - (timeLeft / initialTime);

  // --- Renderers ---

  const renderTimer = () => (
      <div className="flex-1 flex flex-col items-center justify-center relative w-full h-full p-6 animate-in fade-in">
          {/* Deep Focus Toggle */}
          {!isActive && (
              <button 
                  onClick={() => setIsDeepFocus(!isDeepFocus)}
                  className={`absolute top-4 right-4 flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${isDeepFocus ? 'bg-red-500 text-white shadow-lg shadow-red-500/30' : 'bg-slate-200 text-slate-500 dark:bg-slate-800'}`}
              >
                  {isDeepFocus ? <Lock size={12} /> : <Lock size={12} className="opacity-50"/>}
                  Deep Focus
              </button>
          )}

          {/* Active Task Badge */}
          {activeTask && (
              <div className="absolute top-4 left-4 bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm px-4 py-2 rounded-xl flex items-center gap-2 border border-slate-200 dark:border-slate-700 shadow-sm max-w-[200px]">
                  <CheckSquare size={14} className="text-blue-500 shrink-0"/>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">{activeTask.title}</span>
              </div>
          )}

          {/* Central Planter */}
          <div className="relative w-72 h-72 flex items-center justify-center mb-8">
              {/* Progress Ring */}
              <svg className="absolute inset-0 w-full h-full -rotate-90 drop-shadow-xl">
                  <circle cx="50%" cy="50%" r="140" fill="none" stroke="currentColor" strokeWidth="4" className="text-slate-100 dark:text-slate-800" />
                  <circle 
                      cx="50%" cy="50%" r="140" fill="none" stroke={selectedTree.color} strokeWidth="8" 
                      strokeDasharray={2 * Math.PI * 140}
                      strokeDashoffset={2 * Math.PI * 140 * (1 - progress)}
                      strokeLinecap="round"
                      className="transition-all duration-1000 ease-linear"
                  />
              </svg>

              {/* Tree Viz */}
              <div className="z-10 flex flex-col items-center">
                  <div className={`transition-all duration-1000 ${isActive ? 'scale-100' : 'hover:scale-110'}`} style={{ transform: isActive ? `scale(${0.3 + 0.7 * progress})` : 'scale(1)' }}>
                      {isWithered ? (
                          <Ghost size={80} className="text-slate-400" />
                      ) : isActive && progress < 0.1 ? (
                          <Sprout size={60} className="text-emerald-400 animate-bounce" />
                      ) : (
                          <selectedTree.icon size={100} style={{ color: selectedTree.color }} />
                      )}
                  </div>
                  {isWithered && <span className="text-slate-400 font-bold mt-2">Withered</span>}
              </div>
          </div>

          {/* Time & Controls */}
          {isActive ? (
              <div className="flex flex-col items-center gap-6">
                  <div className="text-5xl font-bold font-mono text-slate-800 dark:text-white tabular-nums tracking-wider">
                      {formatTime(timeLeft)}
                  </div>
                  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xs text-center h-10 italic">
                      {tip || "Keep growing!"}
                  </p>
                  <button 
                      onClick={handleGiveUp}
                      className="px-8 py-3 rounded-full border-2 border-slate-200 dark:border-slate-700 text-slate-500 font-bold hover:bg-red-50 hover:border-red-200 hover:text-red-500 transition-all"
                  >
                      Give Up
                  </button>
              </div>
          ) : (
              <div className="flex flex-col items-center gap-6 w-full max-w-xs">
                  {/* Tree Selector */}
                  <div className="flex gap-4 overflow-x-auto p-2 no-scrollbar w-full justify-center">
                      {TREES.filter(t => unlockedTrees.includes(t.id)).map(tree => (
                          <button
                              key={tree.id}
                              onClick={() => setSelectedTreeId(tree.id)}
                              className={`p-3 rounded-2xl transition-all flex flex-col items-center gap-1 min-w-[70px] ${selectedTreeId === tree.id ? 'bg-emerald-50 dark:bg-emerald-900/30 ring-2 ring-emerald-500' : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100'}`}
                          >
                              <tree.icon size={24} style={{ color: tree.color }} />
                              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400">{tree.name}</span>
                          </button>
                      ))}
                      <button onClick={() => setActiveTab('store')} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 hover:bg-orange-50 transition-all flex flex-col items-center gap-1 min-w-[70px] group">
                          <Store size={24} className="text-slate-400 group-hover:text-orange-500"/>
                          <span className="text-[10px] font-bold text-slate-400 group-hover:text-orange-500">Shop</span>
                      </button>
                  </div>

                  {/* Time Slider Placeholder (Using WheelPicker logic simplified or just preset buttons) */}
                  <div className="w-full">
                      <div className="flex justify-between text-xs font-bold text-slate-400 uppercase mb-2">
                          <span>10m</span>
                          <span>Duration</span>
                          <span>120m</span>
                      </div>
                      <input 
                          type="range" 
                          min="10" 
                          max="120" 
                          step="5" 
                          value={initialTime / 60} 
                          onChange={(e) => { 
                              const val = Number(e.target.value) * 60;
                              setInitialTime(val);
                              setTimeLeft(val);
                          }}
                          className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                      />
                      <div className="text-center mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                          {Math.floor(initialTime / 60)} min
                      </div>
                  </div>

                  {/* Tags */}
                  <div className="flex gap-2 overflow-x-auto w-full no-scrollbar justify-center">
                      {categories.map(cat => (
                          <button 
                              key={cat.id}
                              onClick={() => setSelectedCategory(cat)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${selectedCategory?.id === cat.id ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900' : 'bg-slate-100 text-slate-500 dark:bg-slate-800'}`}
                          >
                              {cat.name}
                          </button>
                      ))}
                  </div>

                  <button 
                      onClick={() => { setIsActive(true); setIsWithered(false); }}
                      className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-bold text-lg shadow-lg shadow-emerald-600/30 hover:bg-emerald-700 hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                      Plant
                  </button>
              </div>
          )}
      </div>
  );

  const renderForest = () => {
      // Group sessions by day for current month/week
      // For simplicity, just a grid of all sessions
      const validSessions = focusSessions.filter(s => s.status === 'completed' || s.status === 'failed').sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      
      return (
          <div className="flex-1 overflow-y-auto custom-scrollbar p-4 animate-in fade-in">
              <div className="bg-emerald-900 rounded-3xl p-6 text-white mb-6 relative overflow-hidden shadow-lg">
                  <div className="relative z-10">
                      <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider mb-1">Total Focus</div>
                      <div className="text-3xl font-bold mb-4">
                          {Math.floor(totalCoinsEarned / 60)}h {totalCoinsEarned % 60}m
                      </div>
                      <div className="flex gap-4">
                          <div className="bg-white/10 rounded-xl px-4 py-2">
                              <div className="text-xs text-emerald-200">Trees Planted</div>
                              <div className="text-xl font-bold">{validSessions.filter(s => s.status === 'completed').length}</div>
                          </div>
                          <div className="bg-white/10 rounded-xl px-4 py-2">
                              <div className="text-xs text-emerald-200">Withered</div>
                              <div className="text-xl font-bold">{validSessions.filter(s => s.status === 'failed').length}</div>
                          </div>
                      </div>
                  </div>
                  <Trees size={140} className="absolute -right-4 -bottom-4 text-emerald-800 opacity-50" />
              </div>

              <h3 className="font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                  <LayoutGrid size={18}/> Your Forest
              </h3>

              {validSessions.length === 0 ? (
                  <div className="text-center py-10 text-slate-400">
                      <Trees size={48} className="mx-auto mb-2 opacity-50" />
                      <p>No trees yet. Start focusing!</p>
                  </div>
              ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
                      {validSessions.map(session => {
                          const tree = TREES.find(t => t.id === session.treeId) || TREES[0];
                          const isDead = session.status === 'failed';
                          return (
                              <div key={session.id} className="aspect-square bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center relative group cursor-help">
                                  {isDead ? (
                                      <Ghost size={24} className="text-slate-400" />
                                  ) : (
                                      <tree.icon size={28} style={{ color: tree.color }} />
                                  )}
                                  
                                  {/* Tooltip on Hover */}
                                  <div className="absolute bottom-full mb-2 bg-black/80 text-white text-[10px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 pointer-events-none">
                                      {format(new Date(session.timestamp), 'MMM d, HH:mm')} - {session.duration}m
                                  </div>
                              </div>
                          );
                      })}
                  </div>
              )}
          </div>
      );
  };

  const renderStore = () => (
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 animate-in fade-in">
          <div className="flex justify-between items-center mb-6 px-2">
              <h2 className="text-2xl font-bold text-slate-800 dark:text-white">Tree Store</h2>
              <div className="bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 px-3 py-1 rounded-full font-bold text-sm flex items-center gap-1 border border-yellow-200 dark:border-yellow-800">
                  <div className="w-4 h-4 rounded-full bg-yellow-500 flex items-center justify-center text-[10px] text-white">$</div>
                  {currentCoins}
              </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
              {TREES.map(tree => {
                  const isUnlocked = unlockedTrees.includes(tree.id);
                  const canAfford = currentCoins >= tree.price;

                  return (
                      <div key={tree.id} className={`bg-white dark:bg-slate-900 p-4 rounded-3xl border-2 transition-all ${isUnlocked ? 'border-emerald-500/50 bg-emerald-50/50 dark:bg-emerald-900/10' : 'border-slate-100 dark:border-slate-800'}`}>
                          <div className="flex justify-center mb-4">
                              <tree.icon size={48} style={{ color: isUnlocked ? tree.color : '#94a3b8' }} className={!isUnlocked ? 'grayscale opacity-50' : ''} />
                          </div>
                          <div className="flex justify-between items-end">
                              <div>
                                  <div className="font-bold text-slate-800 dark:text-white">{tree.name}</div>
                                  <div className="text-xs text-slate-500">{tree.price > 0 ? `${tree.price} coins` : 'Free'}</div>
                              </div>
                              {isUnlocked ? (
                                  <div className="bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 p-2 rounded-full">
                                      <CheckSquare size={16} />
                                  </div>
                              ) : (
                                  <button 
                                      disabled={!canAfford}
                                      onClick={() => onUnlockTree && onUnlockTree(tree.id)}
                                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${canAfford ? 'bg-orange-500 text-white hover:bg-orange-600' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
                                  >
                                      Unlock
                                  </button>
                              )}
                          </div>
                      </div>
                  );
              })}
          </div>
      </div>
  );

  return (
    <div className="flex-1 h-full flex flex-col relative overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-4 shrink-0 z-10 border-b border-slate-200/50 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <div className="flex items-center gap-3">
               <button onClick={onMenuClick} className="p-2 -ml-2 rounded-full transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400">
                   <Menu size={20} />
               </button>
               <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                   <button onClick={() => setActiveTab('timer')} className={`p-2 rounded-lg transition-all ${activeTab === 'timer' ? 'bg-white dark:bg-slate-700 shadow-sm text-emerald-600' : 'text-slate-400'}`}><Clock size={18}/></button>
                   <button onClick={() => setActiveTab('forest')} className={`p-2 rounded-lg transition-all ${activeTab === 'forest' ? 'bg-white dark:bg-slate-700 shadow-sm text-emerald-600' : 'text-slate-400'}`}><Trees size={18}/></button>
                   <button onClick={() => setActiveTab('store')} className={`p-2 rounded-lg transition-all ${activeTab === 'store' ? 'bg-white dark:bg-slate-700 shadow-sm text-emerald-600' : 'text-slate-400'}`}><Store size={18}/></button>
               </div>
          </div>
          
          <div className="flex items-center gap-2">
              {activeTab === 'timer' && (
                  <button onClick={() => setShowSoundPicker(true)} className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                      {BACKGROUND_SOUNDS.find(s => s.id === backgroundSound)?.icon}
                      <span className="hidden sm:inline">{BACKGROUND_SOUNDS.find(s => s.id === backgroundSound)?.name}</span>
                  </button>
              )}
              <div className="bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 px-3 py-1.5 rounded-full font-bold text-xs flex items-center gap-1">
                  <div className="w-3.5 h-3.5 rounded-full bg-yellow-500 flex items-center justify-center text-[8px] text-white shadow-sm">$</div>
                  {currentCoins}
              </div>
          </div>
      </div>

      {activeTab === 'timer' && renderTimer()}
      {activeTab === 'forest' && renderForest()}
      {activeTab === 'store' && renderStore()}

      {/* Sound Picker Overlay */}
      {showSoundPicker && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-4 backdrop-blur-sm" onClick={() => setShowSoundPicker(false)}>
              <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-slide-up" onClick={e => e.stopPropagation()}>
                  <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white">Soundscapes</h3>
                  <div className="grid grid-cols-3 gap-3 mb-6">
                      {BACKGROUND_SOUNDS.map(sound => (
                          <button
                              key={sound.id}
                              onClick={() => setBackgroundSound(sound.id)}
                              className={`flex flex-col items-center gap-2 p-4 rounded-2xl border transition-all ${backgroundSound === sound.id ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400' : 'border-transparent bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}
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
    </div>
  );
};

export default FocusView;
