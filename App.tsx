
import React, { useState, useEffect, useRef, Suspense, lazy, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import TaskView from './components/TaskView';
// Lazy load heavy components to improve startup speed
const TaskDetailView = lazy(() => import('./components/TaskDetailView'));
const HabitView = lazy(() => import('./components/HabitView'));
const HabitStatsView = lazy(() => import('./components/HabitStatsView'));
const FocusView = lazy(() => import('./components/FocusView'));
const MatrixView = lazy(() => import('./components/MatrixView'));
const CalendarView = lazy(() => import('./components/CalendarView'));
const KanbanView = lazy(() => import('./components/KanbanView'));
const TagsView = lazy(() => import('./components/TagsView'));
const FinanceView = lazy(() => import('./components/FinanceView'));
const SettingsView = lazy(() => import('./components/SettingsView'));
const ProfileMenu = lazy(() => import('./components/ProfileMenu'));

import { MobileNavigation } from './components/MobileNavigation';
import { Task, ViewType, Habit, FocusCategory, List, AppSettings, FocusSession, Transaction, Debt, Debtor, SavingsGoal } from './types';
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from './services/storageService';
import { loginWithGoogle, logoutUser, subscribeToAuthChanges, saveUserDataToFirestore, subscribeToDataChanges, loadUserDataFromFirestore } from './services/firebaseService';
import { fetchCalendarEvents } from './services/googleCalendarService';
import { playAlarmSound } from './services/notificationService';
import { updateWidgetData } from './services/widgetService';
import { Loader2 } from 'lucide-react';
import { addMonths } from 'date-fns';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

// Smart Merge Function
const mergeArrays = <T extends { id: string; updatedAt?: Date | string }>(local: T[], remote: T[]): T[] => {
    const map = new Map<string, T>();
    local.forEach(item => map.set(item.id, item));
    
    remote.forEach(item => {
        const localItem = map.get(item.id);
        const remoteItem = { ...item }; 
        
        if (!localItem) {
            map.set(remoteItem.id, remoteItem);
        } else {
            const localTime = new Date(localItem.updatedAt || 0).getTime();
            const remoteTime = new Date(remoteItem.updatedAt || 0).getTime();
            
            if (remoteTime > localTime) {
                map.set(remoteItem.id, remoteItem);
            }
        }
    });
    return Array.from(map.values());
};

const LoadingFallback = () => (
    <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-slate-950 h-full">
        <Loader2 size={32} className="animate-spin text-blue-500" />
    </div>
);

const App: React.FC = () => {
  // --- Main App State ---
  const [currentView, setCurrentView] = useState<ViewType | string>(ViewType.Inbox);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  
  // --- Theme State ---
  const [theme, setTheme] = useState<'light' | 'dark'>(() => 
    loadFromStorage<'light' | 'dark'>('ticktick_clone_theme', 'light')
  );

  useEffect(() => {
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    saveToStorage('ticktick_clone_theme', theme);
  }, [theme]);
  
  // --- Loading State ---
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'saved' | 'saving' | 'error' | 'offline'>('saved');

  // --- Auth State ---
  const [user, setUser] = useState<any>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => {
    const token = localStorage.getItem('google_access_token');
    return token || loadFromStorage(STORAGE_KEYS.TOKEN, null);
  });
  
  // --- Data States ---
  const [settings, setSettings] = useState<AppSettings>(() => {
      const saved = loadFromStorage<AppSettings>(STORAGE_KEYS.SETTINGS, {});
      const defaultFeatures = {
          tasks: true, 
          matrix: true,
          kanban: true,
          calendar: true,
          habits: true,
          focus: true,
          notes: true,
          finance: true
      };
      const mergedFeatures = { ...defaultFeatures, ...(saved.features || {}) };
      return { ...saved, features: mergedFeatures };
  });

  const [lists, setLists] = useState<List[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.LISTS, []);
      return Array.isArray(loaded) ? loaded : [
        { id: 'work', name: 'Work', color: '#3b82f6', updatedAt: new Date() },
        { id: 'personal', name: 'Personal', color: '#10b981', updatedAt: new Date() }
      ];
  });

  const [tasks, setTasks] = useState<Task[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.TASKS, []);
      const raw = Array.isArray(loaded) ? loaded : [];
      return raw.map((t: any) => ({
          ...t,
          dueDate: t.dueDate && !isNaN(new Date(t.dueDate).getTime()) ? new Date(t.dueDate) : undefined,
          updatedAt: t.updatedAt ? new Date(t.updatedAt) : new Date(),
      }));
  });

  const [habits, setHabits] = useState<Habit[]>(() => loadFromStorage(STORAGE_KEYS.HABITS, []));
  const [focusCategories, setFocusCategories] = useState<FocusCategory[]>(() => loadFromStorage(STORAGE_KEYS.FOCUS, []));
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(() => loadFromStorage(STORAGE_KEYS.FOCUS_SESSIONS, []));
  const [transactions, setTransactions] = useState<Transaction[]>(() => loadFromStorage(STORAGE_KEYS.TRANSACTIONS, []));
  const [debtors, setDebtors] = useState<Debtor[]>(() => loadFromStorage(STORAGE_KEYS.DEBTORS, []));
  const [debts, setDebts] = useState<Debt[]>(() => loadFromStorage(STORAGE_KEYS.DEBTS, []));
  const [goals, setGoals] = useState<SavingsGoal[]>(() => loadFromStorage(STORAGE_KEYS.GOALS, []));

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataSubscriptionRef = useRef<(() => void) | null>(null);
  const isRemoteUpdate = useRef(false);
  const latestDataRef = useRef<any>(null);
  
  const stateRef = useRef({ 
      selectedTaskId, showSettings, showProfileMenu, isSidebarOpen, currentView 
  });

  useEffect(() => {
      stateRef.current = { selectedTaskId, showSettings, showProfileMenu, isSidebarOpen, currentView };
  }, [selectedTaskId, showSettings, showProfileMenu, isSidebarOpen, currentView]);

  useEffect(() => {
      if (Capacitor.isNativePlatform()) {
          CapacitorApp.removeAllListeners(); 
          CapacitorApp.addListener('backButton', ({ canGoBack }) => {
              const state = stateRef.current;
              if (state.selectedTaskId) {
                  setSelectedTaskId(null);
                  if (window.history.state?.taskId === state.selectedTaskId) window.history.back();
              } else if (state.showSettings) {
                  setShowSettings(false);
              } else if (state.showProfileMenu) {
                  setShowProfileMenu(false);
              } else if (state.isSidebarOpen) {
                  setIsSidebarOpen(false);
              } else if (state.currentView !== ViewType.Inbox) {
                  setCurrentView(ViewType.Inbox);
              } else {
                  CapacitorApp.exitApp();
              }
          });
      }

      const handlePopState = (event: PopStateEvent) => {
          if (stateRef.current.selectedTaskId) setSelectedTaskId(null);
      };

      window.addEventListener('popstate', handlePopState);
      return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
      if (Capacitor.isNativePlatform()) {
          LiveUpdate.sync({ channel: 'production' }).catch(console.warn);
      }
  }, []);

  useEffect(() => {
      const handleOnline = () => { setIsOnline(true); setSyncStatus('saved'); };
      const handleOffline = () => { setIsOnline(false); setSyncStatus('offline'); };
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
          window.removeEventListener('online', handleOnline);
          window.removeEventListener('offline', handleOffline);
      };
  }, []);

  // --- Process Incoming Cloud Data with Smart Merge ---
  const processIncomingData = (data: any) => {
      if (!data) return;
      
      if (data.tasks && Array.isArray(data.tasks)) {
          setTasks(prev => mergeArrays(prev, data.tasks.map((t: any) => ({ ...t, dueDate: t.dueDate ? new Date(t.dueDate) : undefined }))));
      }
      
      if (data.habits && Array.isArray(data.habits)) {
          setHabits(prev => mergeArrays(prev, data.habits));
      }

      if (data.transactions) setTransactions(prev => mergeArrays(prev, data.transactions));
      if (data.goals) setGoals(prev => mergeArrays(prev, data.goals));
      if (data.debtors) setDebtors(prev => mergeArrays(prev, data.debtors));
      if (data.debts) setDebts(prev => mergeArrays(prev, data.debts));

      if (data.lists) setLists(prev => mergeArrays(prev, data.lists));
      if (data.focusCategories) setFocusCategories(prev => mergeArrays(prev, data.focusCategories));
      if (data.focusSessions) setFocusSessions(prev => mergeArrays(prev, data.focusSessions));
      
      if (data.settings) {
          const defaultFeatures = { 
              tasks: true,
              matrix: true, 
              kanban: true, 
              calendar: true, 
              habits: true, 
              focus: true, 
              notes: true, 
              finance: true 
          };
          const mergedFeatures = { ...defaultFeatures, ...(data.settings.features || {}) };
          setSettings({ ...data.settings, features: mergedFeatures });
      }
  };

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(async (u) => {
      setUser(u);
      if (u) {
        const remoteData = await loadUserDataFromFirestore(u.uid);
        if (remoteData) {
          isRemoteUpdate.current = true;
          processIncomingData(remoteData);
          setLastSynced(new Date());
          setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
        }
        
        const unsubData = subscribeToDataChanges(u.uid, (data) => {
            if (!isRemoteUpdate.current) {
                isRemoteUpdate.current = true;
                processIncomingData(data);
                setLastSynced(new Date());
                setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
            }
        });
        dataSubscriptionRef.current = unsubData;
        if (accessToken) syncWithGoogleCalendar(accessToken);
      } else {
        if (dataSubscriptionRef.current) {
            dataSubscriptionRef.current();
            dataSubscriptionRef.current = null;
        }
      }
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  // --- Auto-Save Logic with Safety Net ---
  useEffect(() => {
      if (!isAuthReady) return; 

      const currentData = {
          tasks, lists, habits, focusCategories, focusSessions, 
          transactions, debtors, debts, goals, settings
      };

      latestDataRef.current = currentData;

      // Optimistic Update: Save to LocalStorage in the next tick to avoid blocking UI
      setTimeout(() => {
          saveToStorage(STORAGE_KEYS.TASKS, tasks);
          saveToStorage(STORAGE_KEYS.LISTS, lists);
          saveToStorage(STORAGE_KEYS.HABITS, habits);
          saveToStorage(STORAGE_KEYS.FOCUS, focusCategories);
          saveToStorage(STORAGE_KEYS.FOCUS_SESSIONS, focusSessions);
          saveToStorage(STORAGE_KEYS.TRANSACTIONS, transactions);
          saveToStorage(STORAGE_KEYS.DEBTORS, debtors);
          saveToStorage(STORAGE_KEYS.DEBTS, debts);
          saveToStorage(STORAGE_KEYS.GOALS, goals);
          saveToStorage(STORAGE_KEYS.SETTINGS, settings);
      }, 0);

      // Cloud Sync (Debounced)
      if (user && !isRemoteUpdate.current) {
          setSyncStatus('saving');
          if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
          
          saveTimeoutRef.current = setTimeout(() => {
              saveUserDataToFirestore(user.uid, currentData)
                .then(() => {
                    setLastSynced(new Date());
                    setSyncStatus('saved');
                })
                .catch((err) => {
                    console.error("Auto-save error:", err);
                    setSyncStatus('error');
                });
          }, 1000);
      }
  }, [tasks, lists, habits, focusCategories, focusSessions, transactions, debtors, debts, goals, settings, user, isAuthReady]);

  // --- Safety Net: Immediate Flush on Visibility Change ---
  useEffect(() => {
      const handleVisibilityChange = () => {
          if (document.hidden && user && latestDataRef.current) {
              if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
              saveUserDataToFirestore(user.uid, latestDataRef.current);
          }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user]);

  // --- Helpers (Memoized) ---
  const handleAddTask = useCallback((task: Task) => setTasks(prev => [...prev, task]), []);
  const handleUpdateTask = useCallback((task: Task) => setTasks(prev => prev.map(t => t.id === task.id ? task : t)), []);
  const handleDeleteTask = useCallback((taskId: string) => setTasks(prev => prev.filter(t => t.id !== taskId)), []);
  
  const handleToggleTask = useCallback((taskId: string) => {
      setTasks(prev => {
          const task = prev.find(t => t.id === taskId);
          if (task) {
              const updated = { ...task, isCompleted: !task.isCompleted, updatedAt: new Date() };
              // Side effect in callback
              if (updated.isCompleted) playAlarmSound();
              return prev.map(t => t.id === taskId ? updated : t);
          }
          return prev;
      });
  }, []);

  const syncWithGoogleCalendar = useCallback(async (token: string) => {
      setIsSyncingCalendar(true);
      try {
          const start = new Date();
          const end = addMonths(start, 1);
          const gCalEvents = await fetchCalendarEvents(token, start, end);
          
          setTasks(prev => {
              const newTasks: Task[] = [];
              gCalEvents.forEach(evt => {
                  if (!prev.some(t => t.externalId === evt.externalId)) {
                      newTasks.push(evt);
                  }
              });
              return newTasks.length > 0 ? [...prev, ...newTasks] : prev;
          });
          setLastSynced(new Date());
      } catch (error) {
          console.error("GCal Sync Failed", error);
      } finally {
          setIsSyncingCalendar(false);
      }
  }, []);

  const handleGoogleLogin = useCallback(async () => {
      try {
          const { user: u, accessToken: token } = await loginWithGoogle();
          setUser(u);
          setAccessToken(token);
          localStorage.setItem('google_access_token', token);
      } catch (e: any) { 
          console.error("Login failed", e);
          // Show specific error message to help troubleshooting
          alert(`Login failed: ${e.message || JSON.stringify(e)}`); 
      }
  }, []);

  const handleSidebarClose = useCallback(() => setIsSidebarOpen(false), []);
  const handleMenuClick = useCallback(() => setIsSidebarOpen(true), []);
  const handleAddList = useCallback((name: string, color: string) => setLists(prev => [...prev, { id: Date.now().toString(), name, color, updatedAt: new Date() }]), []);
  const handleDeleteList = useCallback((id: string) => setLists(prev => prev.filter(l => l.id !== id)), []);
  
  // Handlers for Finance View to prevent re-renders
  const handleAddTransaction = useCallback((t: Transaction) => setTransactions(prev => [...prev, t]), []);
  const handleUpdateTransaction = useCallback((t: Transaction) => setTransactions(prev => prev.map(tx => tx.id === t.id ? t : tx)), []);
  const handleDeleteTransaction = useCallback((id: string) => setTransactions(prev => prev.filter(t => t.id !== id)), []);
  const handleAddTransactions = useCallback((txns: Transaction[]) => setTransactions(prev => [...prev, ...txns]), []);
  
  const handleAddDebtor = useCallback((d: Debtor) => setDebtors(prev => [...prev, d]), []);
  const handleDeleteDebtor = useCallback((id: string) => setDebtors(prev => prev.filter(d => d.id !== id)), []);
  const handleUpdateDebtor = useCallback((d: Debtor) => setDebtors(prev => prev.map(deb => deb.id === d.id ? d : deb)), []);
  
  const handleAddDebt = useCallback((d: Debt) => setDebts(prev => [...prev, d]), []);
  const handleUpdateDebt = useCallback((d: Debt) => setDebts(prev => prev.map(db => db.id === d.id ? d : db)), []);
  const handleDeleteDebt = useCallback((id: string) => setDebts(prev => prev.filter(d => d.id !== id)), []);
  
  const handleAddGoal = useCallback((g: SavingsGoal) => setGoals(prev => [...prev, g]), []);
  const handleUpdateGoal = useCallback((g: SavingsGoal) => setGoals(prev => prev.map(gl => gl.id === g.id ? g : gl)), []);
  const handleDeleteGoal = useCallback((id: string) => setGoals(prev => prev.filter(g => g.id !== id)), []);

  const handleAddHabit = useCallback((h: Habit) => setHabits(prev => [...prev, h]), []);
  const handleUpdateHabit = useCallback((h: Habit) => setHabits(prev => prev.map(hab => hab.id === h.id ? h : hab)), []);
  const handleDeleteHabit = useCallback((id: string) => setHabits(prev => prev.filter(h => h.id !== id)), []);
  const handleToggleHabit = useCallback((id: string, date: string) => { 
      setHabits(prev => prev.map(hab => {
          if (hab.id !== id) return hab;
          // SAFE ACCESS: Use optional chaining for history
          const isDone = hab.history?.[date]?.completed;
          const newHistory = { 
              ...(hab.history || {}), 
              [date]: { 
                  ...(hab.history?.[date] || {}), 
                  completed: !isDone, 
                  timestamp: Date.now() 
              } 
          };
          return { ...hab, history: newHistory };
      }));
      // We can update widget data as a side effect outside the state update
      setTimeout(() => updateWidgetData(habits), 0);
  }, [habits]);

  const handleUpdateSettings = useCallback((newSettings: AppSettings) => setSettings(newSettings), []);
  const handleThemeToggle = useCallback(() => setTheme(prev => prev === 'light' ? 'dark' : 'light'), []);

  const renderContent = () => {
      if (selectedTaskId) {
          return (
              <Suspense fallback={<LoadingFallback />}>
                  <TaskDetailView 
                      task={tasks.find(t => t.id === selectedTaskId)!} 
                      lists={lists}
                      tasks={tasks}
                      onClose={() => setSelectedTaskId(null)}
                      onUpdateTask={handleUpdateTask}
                      onDeleteTask={handleDeleteTask}
                      onAddTask={handleAddTask}
                      onSelectTask={setSelectedTaskId}
                  />
              </Suspense>
          );
      }

      switch (currentView) {
          case ViewType.Calendar:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <CalendarView 
                          tasks={tasks} 
                          lists={lists} 
                          habits={habits} 
                          accessToken={accessToken} 
                          onToggleTask={handleToggleTask} 
                          onSelectTask={setSelectedTaskId} 
                          onUpdateTask={handleUpdateTask} 
                          onMenuClick={handleMenuClick} 
                          onConnectGCal={handleGoogleLogin} 
                          onSync={() => accessToken && syncWithGoogleCalendar(accessToken)} 
                          isSyncing={isSyncingCalendar} 
                          user={user} 
                          onTokenExpired={() => {
                              setAccessToken(null);
                              localStorage.removeItem('google_access_token');
                          }}
                      />
                  </Suspense>
              );
          case ViewType.Matrix:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <MatrixView tasks={tasks} lists={lists} onMenuClick={handleMenuClick} onUpdateTask={handleUpdateTask} onAddTask={handleAddTask} onSelectTask={setSelectedTaskId} />
                  </Suspense>
              );
          case ViewType.Kanban:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <KanbanView tasks={tasks} lists={lists} onToggleTask={handleToggleTask} onSelectTask={setSelectedTaskId} onMenuClick={handleMenuClick} onAddTask={handleAddTask} />
                  </Suspense>
              );
          case ViewType.Focus:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <FocusView categories={focusCategories} onAddCategory={(c) => setFocusCategories(prev => [...prev, c])} activeTask={tasks.find(t => t.id === focusTaskId)} onFocusComplete={(session) => setFocusSessions(prev => [...prev, session])} onMenuClick={handleMenuClick} focusSessions={focusSessions} unlockedTrees={settings.focus?.unlockedTrees} onUnlockTree={(treeId) => setSettings({...settings, focus: { ...settings.focus, unlockedTrees: [...(settings.focus?.unlockedTrees || []), treeId]}})} />
                  </Suspense>
              );
          case ViewType.Habits:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <HabitView habits={habits} onToggleHabit={handleToggleHabit} onUpdateHabit={handleUpdateHabit} onAddHabit={handleAddHabit} onDeleteHabit={handleDeleteHabit} onMenuClick={handleMenuClick} onOpenStats={() => setCurrentView(ViewType.HabitStats)} />
                  </Suspense>
              );
          case ViewType.HabitStats:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <HabitStatsView habits={habits} onClose={() => setCurrentView(ViewType.Habits)} />
                  </Suspense>
              );
          case ViewType.Tags:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <TagsView tasks={tasks} onToggleTask={handleToggleTask} onSelectTask={setSelectedTaskId} onUpdateTask={handleUpdateTask} onMenuClick={handleMenuClick} />
                  </Suspense>
              );
          case ViewType.Finance:
              return (
                  <Suspense fallback={<LoadingFallback />}>
                      <FinanceView transactions={transactions} onAddTransaction={handleAddTransaction} onUpdateTransaction={handleUpdateTransaction} onDeleteTransaction={handleDeleteTransaction} onMenuClick={handleMenuClick} onAddTransactions={handleAddTransactions} debtors={debtors} debts={debts} onAddDebtor={handleAddDebtor} onDeleteDebtor={handleDeleteDebtor} onUpdateDebtor={handleUpdateDebtor} onAddDebt={handleAddDebt} onUpdateDebt={handleUpdateDebtor} onDeleteDebt={handleDeleteDebt} goals={goals} onAddGoal={handleAddGoal} onUpdateGoal={handleUpdateGoal} onDeleteGoal={handleDeleteGoal} />
                  </Suspense>
              );
          default:
              // TaskView is eager loaded for instant startup
              return <TaskView tasks={tasks} lists={lists} viewType={currentView} searchQuery={searchQuery} onToggleTask={handleToggleTask} onAddTask={handleAddTask} onUpdateTask={handleUpdateTask} onSelectTask={setSelectedTaskId} onDeleteTask={handleDeleteTask} onMenuClick={handleMenuClick} onChangeView={setCurrentView} settings={settings} habits={habits} onUpdateHabit={handleUpdateHabit} />;
      }
  };

  return (
    <div className="flex h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden font-sans">
        <Sidebar 
            currentView={currentView} 
            onChangeView={(view) => { setCurrentView(view); setIsSidebarOpen(false); }} 
            lists={lists} 
            enabledFeatures={Object.keys(settings.features || {}).filter(k => settings.features?.[k as keyof typeof settings.features])}
            onOpenSettings={() => setShowSettings(true)}
            onOpenProfile={() => setShowProfileMenu(true)}
            isOpen={isSidebarOpen}
            onClose={handleSidebarClose}
            onAddList={handleAddList}
            onDeleteList={handleDeleteList}
            onSearch={setSearchQuery}
            user={user}
            syncStatus={syncStatus}
        />
        
        <div className="flex-1 flex flex-col h-full relative overflow-hidden transition-all duration-300">
            {renderContent()}
        </div>

        <MobileNavigation 
            currentView={currentView} 
            onChangeView={setCurrentView} 
            onMenuClick={handleMenuClick} 
        />

        {showSettings && (
            <Suspense fallback={null}>
                <SettingsView 
                    onClose={() => setShowSettings(false)} 
                    settings={settings}
                    onUpdateSettings={handleUpdateSettings}
                    theme={theme}
                    onThemeToggle={handleThemeToggle}
                    user={user}
                    onLogin={handleGoogleLogin}
                    onLogout={async () => {
                        await logoutUser();
                        setUser(null);
                        setAccessToken(null);
                    }}
                />
            </Suspense>
        )}

        {showProfileMenu && (
            <Suspense fallback={null}>
                <ProfileMenu 
                    user={user}
                    onClose={() => setShowProfileMenu(false)}
                    onLogout={async () => { await logoutUser(); setUser(null); setShowProfileMenu(false); }}
                    onLogin={async () => {
                        await handleGoogleLogin();
                        setShowProfileMenu(false);
                    }}
                    onSettings={() => { setShowProfileMenu(false); setShowSettings(true); }}
                />
            </Suspense>
        )}
    </div>
  );
};

export default App;
