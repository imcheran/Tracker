
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Play, Pause, RotateCcw, Menu, TrendingUp, Clock, 
  Target, Volume2, CloudRain, Wind, Waves, Trees, Flame, 
  Sprout, Flower2, TreePine, TreeDeciduous, Umbrella, Ghost, Lock, Store, LayoutGrid, CheckCircle2, AlertTriangle, Coffee, Leaf
} from 'lucide-react';
import { FocusCategory, Task, FocusSession } from '../types';
import { getProductivityTips } from '../services/geminiService';
import { format } from 'date-fns';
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
  { id: 'palm', name: 'Jungle', price: 400, icon: Trees, color: '#0d9488' }, 
  { id: 'flower', name: 'Flower', price: 600, icon: Flower2, color: '#db2777' },
  { id: 'willow', name: 'Willow', price: 800, icon: Umbrella, color: '#0891b2' },
  { id: 'money', name: 'Money Tree', price: 1000, icon: Leaf, color: '#eab308' },
];

const BACKGROUND_SOUNDS = [
    { id: 'none', name: 'Silent', icon: <Volume2 size={20}/> },
    { id: 'rain', name: 'Rain', icon: <CloudRain size={20}/> },
    { id: 'forest', name: 'Forest', icon: <Trees size={20}/> },
    { id: 'ocean', name: 'Ocean', icon: <Waves size={20}/> },
    { id: 'fire', name: 'Bonfire', icon: <Flame size={20}/> },
    { id: 'cafe', name: 'Cafe', icon: <Coffee size={20}/> },
];

const FocusView: React.FC<FocusViewProps> = ({ 
    categories, onAddCategory, activeTask, onFocusComplete, onMenuClick, focusSessions = [], 
    unlockedTrees = ['sprout', 'pine'], onUnlockTree 
}) => {
  const [activeTab, setActiveTab] = useState<FocusTab>('timer');
  const [selectedCategory, setSelectedCategory] = useState<FocusCategory | null>(() => categories.length > 0 ? categories[0] : null);
  const [selectedTreeId, setSelectedTreeId] = useState('pine');
  
  // Timer State
  const [initialTime, setInitialTime] = useState(25 * 60); 
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [endTime, setEndTime] = useState<number | null>(null);
  const [isActive, setIsActive] = useState(false);
  
  const [isDeepFocus, setIsDeepFocus] = useState(false);
  const [isWithered, setIsWithered] = useState(false);
  const [giveUpMode, setGiveUpMode] = useState(false);
  
  // Tip State
  const [tip, setTip] = useState<string>('');
  
  // Sound State
  const [backgroundSound, setBackgroundSound] = useState<string>('none');
  const [showSoundPicker, setShowSoundPicker] = useState(false);
  
  // Deep Focus Refs
  const deepFocusTimeout = useRef<any>(null);

  // Restore active session on mount
  useEffect(() => {
      const savedSession = loadFromStorage('focus_active_session', null);
      if (savedSession && savedSession.endTime) {
          const remaining = Math.floor((savedSession.endTime - Date.now()) / 1000);
          if (remaining > 0) {
              setInitialTime(savedSession.initialTime);
              setEndTime(savedSession.endTime);
              setTimeLeft(remaining);
              setIsActive(true);
              setIsDeepFocus(savedSession.isDeepFocus);
              setSelectedTreeId(savedSession.treeId);
          } else {
              // Session expired while away, cleanup
              localStorage.removeItem('focus_active_session');
          }
      }
  }, []);

  // Computed Coins
  const totalCoinsEarned = useMemo(() => 
    focusSessions.reduce((acc, s) => acc + (s.status === 'completed' ? (s.coinsEarned || Math.floor(s.duration)) : 0), 0), 
  [focusSessions]);
  
  const totalCoinsSpent = useMemo(() => 
    TREES.filter(t => unlockedTrees.includes(t.id) && t.price > 0).reduce((acc, t) => acc + t.price, 0),
  [unlockedTrees]);
  
  const currentCoins = totalCoinsEarned - totalCoinsSpent;

  // -- Effects --

  // Category Default
  useEffect(() => {
      if (categories.length > 0 && !selectedCategory) setSelectedCategory(categories[0]);
  }, [categories]);

  // Deep Focus Listener
  useEffect(() => {
      const handleVisibilityChange = () => {
          if (!isActive || !isDeepFocus || isWithered) return;

          if (document.hidden) {
              if (Notification.permission === 'granted') {
                  new Notification("Return to Forest!", { body: "Your tree is withering!", icon: "/favicon.ico" });
              }
              // 10 second grace period
              deepFocusTimeout.current = setTimeout(() => {
                  failSession("Left app");
              }, 10000); 
          } else {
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
  }, [isActive, isDeepFocus, isWithered]);

  // Real-time Timer Logic
  useEffect(() => {
    let interval: any = null;
    if (isActive && !isWithered && endTime) {
      interval = setInterval(() => {
        const now = Date.now();
        const diff = Math.ceil((endTime - now) / 1000);
        
        if (diff <= 0) {
            setTimeLeft(0);
            completeSession();
        } else {
            setTimeLeft(diff);
        }
      }, 500); // Check more frequently to prevent stutter
    }
    return () => clearInterval(interval);
  }, [isActive, isWithered, endTime]);

  // Start Session
  const startSession = () => {
      const end = Date.now() + initialTime * 1000;
      setEndTime(end);
      setIsActive(true);
      setIsWithered(false);
      
      // Persist state
      saveToStorage('focus_active_session', {
          initialTime,
          endTime: end,
          isDeepFocus,
          treeId: selectedTreeId,
          startTime: Date.now()
      });
      
      getProductivityTips(Math.floor(initialTime / 60), 5).then(setTip);
  };

  const completeSession = () => {
      setIsActive(false);
      setIsWithered(false);
      setEndTime(null);
      localStorage.removeItem('focus_active_session');
      
      const durationMins = Math.floor(initialTime / 60);
      const earned = durationMins; 
      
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
      setTimeLeft(initialTime);
  };

  const failSession = (reason: string) => {
      setIsActive(false);
      setIsWithered(true);
      setEndTime(null);
      localStorage.removeItem('focus_active_session');
      
      const session: FocusSession = {
          id: Date.now().toString(),
          duration: Math.floor((initialTime - timeLeft) / 60),
          timestamp: new Date(),
          taskId: activeTask?.id,
          categoryId: selectedCategory?.id,
          status: 'failed',
          treeId: selectedTreeId,
          coinsEarned: 0
      };
      
      onFocusComplete(session);
  };

  const handleGiveUp = () => {
      setGiveUpMode(true);
  };

  const confirmGiveUp = () => {
      failSession("Gave up");
      setGiveUpMode(false);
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
      <div className="flex-1 flex flex-col items-center relative w-full h-full p-4 animate-in fade-in bg-[#fdfdfd] dark:bg-slate-950">
          
          {/* Active Task Pill */}
          {activeTask && (
              <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-white dark:bg-slate-800 shadow-sm border border-slate-200 dark:border-slate-700 rounded-full px-4 py-1.5 flex items-center gap-2 max-w-[80%] z-10">
                  <CheckCircle2 size={14} className="text-emerald-500" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">{activeTask.title}</span>
              </div>
          )}

          {/* Deep Focus Toggle (Only visible when not active) */}
          {!isActive && (
              <button 
                  onClick={() => setIsDeepFocus(!isDeepFocus)}
                  className={`absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold transition-all border ${isDeepFocus ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:border-slate-700'}`}
              >
                  {isDeepFocus ? <Lock size={12} /> : <Lock size={12} className="opacity-50"/>}
                  Deep Focus
              </button>
          )}

          {/* Main Visual Area */}
          <div className="flex-1 flex flex-col items-center justify-center w-full max-h-[60vh]">
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
                  {/* Progress Ring */}
                  <svg className="absolute inset-0 w-full h-full -rotate-90 drop-shadow-md">
                      <circle cx="50%" cy="50%" r="48%" fill="none" stroke="currentColor" strokeWidth="6" className="text-slate-100 dark:text-slate-800" />
                      <circle 
                          cx="50%" cy="50%" r="48%" fill="none" stroke={isActive ? selectedTree.color : '#e2e8f0'} strokeWidth="6" 
                          strokeDasharray={2 * Math.PI * 135} // Approx radius calc
                          strokeDashoffset={2 * Math.PI * 135 * (1 - progress)}
                          strokeLinecap="round"
                          className={`transition-all duration-1000 ease-linear ${!isActive ? 'opacity-0' : ''}`}
                      />
                  </svg>

                  {/* Tree Visualization */}
                  <div className="z-10 flex flex-col items-center justify-center">
                      <div 
                        className={`transition-all duration-1000 ${isActive ? '' : 'hover:scale-110 cursor-pointer'}`} 
                        style={{ transform: isActive ? `scale(${0.4 + 0.6 * progress})` : 'scale(1)' }}
                      >
                          {isWithered ? (
                              <Ghost size={100} className="text-slate-300 dark:text-slate-600" />
                          ) : isActive && progress < 0.15 ? (
                              <Sprout size={60} className="text-emerald-400 animate-pulse" />
                          ) : (
                              <selectedTree.icon size={110} style={{ color: selectedTree.color }} />
                          )}
                      </div>
                      
                      {/* Timer Text */}
                      <div className="mt-6 text-5xl font-bold font-mono text-slate-700 dark:text-slate-200 tracking-tight">
                          {formatTime(timeLeft)}
                      </div>
                      
                      {/* Tip */}
                      <div className="h-8 mt-2 flex items-center justify-center px-4">
                          {isActive ? (
                              <p className="text-xs text-slate-400 text-center italic animate-fade-in">{tip}</p>
                          ) : (
                              <p className="text-xs text-emerald-600 font-bold bg-emerald-50 px-2 py-1 rounded-md dark:bg-emerald-900/20">Ready to plant?</p>
                          )}
                      </div>
                  </div>
              </div>
          </div>

          {/* Controls Area */}
          <div className="w-full max-w-sm flex flex-col gap-5 pb-6">
              {isActive ? (
                  <div className="flex flex-col gap-3">
                      <button 
                          onClick={handleGiveUp}
                          className="w-full py-3.5 rounded-2xl border-2 border-slate-200 dark:border-slate-800 text-slate-500 font-bold hover:border-red-200 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 transition-all"
                      >
                          Give Up
                      </button>
                  </div>
              ) : (
                  <>
                      {/* Tree Selector */}
                      <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                              {TREES.filter(t => unlockedTrees.includes(t.id)).map(tree => (
                                  <button
                                      key={tree.id}
                                      onClick={() => setSelectedTreeId(tree.id)}
                                      className={`p-3 rounded-xl flex flex-col items-center gap-1 min-w-[70px] transition-all border-2 ${selectedTreeId === tree.id ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                  >
                                      <tree.icon size={24} style={{ color: tree.color }} />
                                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400">{tree.name}</span>
                                  </button>
                              ))}
                              <button onClick={() => setActiveTab('store')} className="p-3 rounded-xl flex flex-col items-center justify-center gap-1 min-w-[70px] bg-slate-50 dark:bg-slate-800 border-2 border-transparent text-slate-400 hover:text-orange-500 hover:bg-orange-50 transition-all">
                                  <Store size={20} />
                                  <span className="text-[10px] font-bold">Shop</span>
                              </button>
                          </div>
                      </div>

                      {/* Time Slider */}
                      <div className="px-2">
                          <div className="flex justify-between text-xs font-bold text-slate-400 mb-2">
                              <span>10m</span>
                              <span>{Math.floor(initialTime / 60)} min</span>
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
                              className="w-full h-3 bg-slate-200 dark:bg-slate-800 rounded-full appearance-none cursor-pointer accent-emerald-500"
                          />
                      </div>

                      {/* Tags */}
                      <div className="flex gap-2 justify-center flex-wrap">
                          {categories.map(cat => (
                              <button 
                                  key={cat.id}
                                  onClick={() => setSelectedCategory(cat)}
                                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all border ${selectedCategory?.id === cat.id ? 'bg-slate-800 text-white border-slate-800 dark:bg-white dark:text-slate-900' : 'bg-white text-slate-500 border-slate-200 dark:bg-slate-900 dark:border-slate-800'}`}
                              >
                                  {cat.name}
                              </button>
                          ))}
                      </div>

                      {/* Plant Button */}
                      <button 
                          onClick={startSession}
                          className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-bold text-lg shadow-lg shadow-emerald-500/30 hover:bg-emerald-600 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                      >
                          Plant
                      </button>
                  </>
              )}
          </div>

          {/* Give Up Modal */}
          {giveUpMode && (
              <div className="absolute inset-0 z-50 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in">
                  <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-2xl max-w-xs w-full text-center border border-slate-100 dark:border-slate-700">
                      <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
                          <AlertTriangle size={32} className="text-red-500"/>
                      </div>
                      <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">Give up now?</h3>
                      <p className="text-sm text-slate-500 mb-6">Your tree will wither and die if you stop focusing.</p>
                      <div className="flex gap-3">
                          <button onClick={() => setGiveUpMode(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl">Cancel</button>
                          <button onClick={confirmGiveUp} className="flex-1 py-3 bg-red-500 text-white font-bold rounded-xl shadow-lg shadow-red-500/30">Give Up</button>
                      </div>
                  </div>
              </div>
          )}
      </div>
  );

  const renderForest = () => {
      const validSessions = focusSessions.filter(s => s.status === 'completed' || s.status === 'failed').sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      
      return (
          <div className="flex-1 overflow-y-auto custom-scrollbar p-4 animate-in slide-in-from-right bg-slate-50 dark:bg-slate-950">
              <div className="bg-emerald-900 rounded-3xl p-6 text-white mb-6 relative overflow-hidden shadow-xl">
                  <div className="relative z-10">
                      <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider mb-1">Overview</div>
                      <div className="text-4xl font-bold mb-6">
                          {Math.floor(totalCoinsEarned / 60)}<span className="text-lg text-emerald-300 font-medium">h</span> {totalCoinsEarned % 60}<span className="text-lg text-emerald-300 font-medium">m</span>
                      </div>
                      <div className="flex gap-3">
                          <div className="bg-white/10 rounded-2xl px-4 py-3 flex-1 backdrop-blur-sm">
                              <div className="text-xs text-emerald-200 mb-1">Trees</div>
                              <div className="text-xl font-bold">{validSessions.filter(s => s.status === 'completed').length}</div>
                          </div>
                          <div className="bg-white/10 rounded-2xl px-4 py-3 flex-1 backdrop-blur-sm">
                              <div className="text-xs text-emerald-200 mb-1">Dead</div>
                              <div className="text-xl font-bold">{validSessions.filter(s => s.status === 'failed').length}</div>
                          </div>
                      </div>
                  </div>
                  <Trees size={160} className="absolute -right-8 -bottom-8 text-emerald-800 opacity-40" />
              </div>

              <h3 className="font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2 px-2">
                  <LayoutGrid size={18} className="text-emerald-500"/> Recent Activity
              </h3>

              {validSessions.length === 0 ? (
                  <div className="text-center py-16 text-slate-400">
                      <div className="w-20 h-20 bg-slate-200 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                          <Sprout size={32} className="opacity-50" />
                      </div>
                      <p className="font-bold text-slate-500">Your forest is empty</p>
                      <p className="text-xs mt-1">Start a focus session to plant trees.</p>
                  </div>
              ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
                      {validSessions.map(session => {
                          const tree = TREES.find(t => t.id === session.treeId) || TREES[0];
                          const isDead = session.status === 'failed';
                          return (
                              <div key={session.id} className="aspect-square bg-white dark:bg-slate-900 rounded-2xl flex flex-col items-center justify-center relative shadow-sm border border-slate-100 dark:border-slate-800">
                                  {isDead ? (
                                      <Ghost size={24} className="text-slate-300" />
                                  ) : (
                                      <tree.icon size={28} style={{ color: tree.color }} />
                                  )}
                                  <span className="text-[9px] font-bold text-slate-400 mt-1">{session.duration}m</span>
                              </div>
                          );
                      })}
                  </div>
              )}
          </div>
      );
  };

  const renderStore = () => (
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 animate-in slide-in-from-right bg-slate-50 dark:bg-slate-950">
          <div className="flex justify-between items-center mb-6 px-2 sticky top-0 bg-slate-50 dark:bg-slate-950 z-10 py-2">
              <h2 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                  <Store size={20} className="text-orange-500"/> Tree Store
              </h2>
              <div className="bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400 px-3 py-1.5 rounded-full font-bold text-sm flex items-center gap-1 border border-yellow-200 dark:border-yellow-800">
                  <div className="w-4 h-4 rounded-full bg-yellow-500 flex items-center justify-center text-[10px] text-white">$</div>
                  {currentCoins}
              </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
              {TREES.map(tree => {
                  const isUnlocked = unlockedTrees.includes(tree.id);
                  const canAfford = currentCoins >= tree.price;

                  return (
                      <div key={tree.id} className={`p-4 rounded-3xl border-2 transition-all relative overflow-hidden group ${isUnlocked ? 'bg-white dark:bg-slate-900 border-emerald-100 dark:border-slate-800' : 'bg-slate-100 dark:bg-slate-900 border-transparent'}`}>
                          <div className="flex justify-center mb-6 mt-2 scale-110 group-hover:scale-125 transition-transform duration-300">
                              <tree.icon size={56} style={{ color: isUnlocked ? tree.color : '#94a3b8' }} className={!isUnlocked ? 'grayscale opacity-50' : ''} />
                          </div>
                          
                          <div className="flex justify-between items-end">
                              <div>
                                  <div className="font-bold text-slate-800 dark:text-white text-sm">{tree.name}</div>
                                  <div className="text-xs text-slate-500 font-medium mt-0.5">{tree.price > 0 ? `${tree.price} coins` : 'Free'}</div>
                              </div>
                              {isUnlocked ? (
                                  <div className="bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 p-2 rounded-full">
                                      <CheckCircle2 size={16} />
                                  </div>
                              ) : (
                                  <button 
                                      disabled={!canAfford}
                                      onClick={() => onUnlockTree && onUnlockTree(tree.id)}
                                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${canAfford ? 'bg-orange-500 text-white hover:bg-orange-600 shadow-md shadow-orange-500/20' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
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
    <div className="flex-1 h-full flex flex-col relative overflow-hidden bg-white dark:bg-slate-950 font-sans">
      {/* Header */}
      <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-4 shrink-0 z-10 border-b border-slate-100 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
          <div className="flex items-center gap-3">
               {onMenuClick && (
                   <button onClick={onMenuClick} className="p-2 -ml-2 rounded-full transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400">
                       <Menu size={20} />
                   </button>
               )}
               <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                   {(['timer', 'forest', 'store'] as const).map(tab => (
                       <button 
                           key={tab}
                           onClick={() => setActiveTab(tab)} 
                           className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${activeTab === tab ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'}`}
                       >
                           {tab}
                       </button>
                   ))}
               </div>
          </div>
          
          <div className="flex items-center gap-2">
              {activeTab === 'timer' && (
                  <button onClick={() => setShowSoundPicker(true)} className="w-8 h-8 flex items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                      {BACKGROUND_SOUNDS.find(s => s.id === backgroundSound)?.icon}
                  </button>
              )}
          </div>
      </div>

      {activeTab === 'timer' && renderTimer()}
      {activeTab === 'forest' && renderForest()}
      {activeTab === 'store' && renderStore()}

      {/* Sound Picker Overlay */}
      {showSoundPicker && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-4 backdrop-blur-sm animate-in fade-in" onClick={() => setShowSoundPicker(false)}>
              <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-10" onClick={e => e.stopPropagation()}>
                  <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white">Soundscapes</h3>
                  <div className="grid grid-cols-3 gap-3 mb-6">
                      {BACKGROUND_SOUNDS.map(sound => (
                          <button
                              key={sound.id}
                              onClick={() => setBackgroundSound(sound.id)}
                              className={`flex flex-col items-center gap-2 p-3 rounded-2xl border-2 transition-all ${backgroundSound === sound.id ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400' : 'border-transparent bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}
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
