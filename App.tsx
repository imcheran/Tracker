
import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import TaskView from './components/TaskView';
import TaskDetailView from './components/TaskDetailView';
import HabitView, { HabitStatsView } from './components/HabitView';
import FocusView from './components/FocusView';
import MatrixView from './components/MatrixView';
import CalendarView from './components/CalendarView';
import KanbanView from './components/KanbanView';
import TagsView from './components/TagsView';
import FinanceView from './components/FinanceView';
import SettingsView from './components/SettingsView';
import ProfileMenu from './components/ProfileMenu';
import { MobileNavigation } from './components/MobileNavigation';
import { Task, Priority, ViewType, Habit, FocusCategory, List, AppSettings, FocusSession, Transaction, Debt, Debtor, SavingsGoal } from './types';
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from './services/storageService';
import { loginWithGoogle, logoutUser, subscribeToAuthChanges, saveUserDataToFirestore, subscribeToDataChanges, loadUserDataFromFirestore } from './services/firebaseService';
import { createCalendarEvent, updateCalendarEvent, fetchCalendarEvents, deleteCalendarEvent } from './services/googleCalendarService';
import { requestNotificationPermission, sendNotification, playAlarmSound } from './services/notificationService';
import { updateWidgetData } from './services/widgetService';
import { X, LogOut, WifiOff, Settings, Loader2, Moon, Sun, Cloud } from 'lucide-react';
import { isSameMinute, addMonths } from 'date-fns';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

// Helper functions for missing members
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const subMonths = (date: Date, n: number) => addMonths(date, -n);

// Smart Merge Function: Resolves conflicts by preferring the version with the later updatedAt timestamp.
const mergeArrays = <T extends { id: string; updatedAt?: Date | string }>(local: T[], remote: T[]): T[] => {
    const map = new Map<string, T>();
    local.forEach(item => map.set(item.id, item));
    
    remote.forEach(item => {
        const localItem = map.get(item.id);
        const remoteItem = { ...item }; // Clone to avoid mutation
        
        if (!localItem) {
            // New item from remote -> Add it
            map.set(remoteItem.id, remoteItem);
        } else {
            // Conflict: Compare timestamps
            const localTime = new Date(localItem.updatedAt || 0).getTime();
            const remoteTime = new Date(remoteItem.updatedAt || 0).getTime();
            
            if (remoteTime > localTime) {
                // Remote is newer -> Overwrite local
                map.set(remoteItem.id, remoteItem);
            }
            // Else: Local is newer -> Keep local
        }
    });
    return Array.from(map.values());
};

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
  const [isLoading, setIsLoading] = useState(false);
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
          tasks: true, // IMPORTANT: Tasks must be enabled by default
          matrix: true,
          kanban: true,
          calendar: true,
          habits: true,
          focus: true,
          notes: true,
          finance: true
      };

      // Ensure features object is fully populated with defaults to prevent UI disappearance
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
  const latestDataRef = useRef<any>(null); // Ref to hold latest state for event listeners
  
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
      
      // Tasks: Merge
      if (data.tasks && Array.isArray(data.tasks)) {
          setTasks(prev => mergeArrays(prev, data.tasks.map((t: any) => ({ ...t, dueDate: t.dueDate ? new Date(t.dueDate) : undefined }))));
      }
      
      // Habits: Merge
      if (data.habits && Array.isArray(data.habits)) {
          setHabits(prev => mergeArrays(prev, data.habits));
      }

      // Finance: Merge (Transactions, Goals, Debtors, Debts)
      if (data.transactions) setTransactions(prev => mergeArrays(prev, data.transactions));
      if (data.goals) setGoals(prev => mergeArrays(prev, data.goals));
      if (data.debtors) setDebtors(prev => mergeArrays(prev, data.debtors));
      if (data.debts) setDebts(prev => mergeArrays(prev, data.debts));

      // Others: Overwrite or simple checks (usually settings/lists change less often or are small)
      if (data.lists) setLists(prev => mergeArrays(prev, data.lists));
      if (data.focusCategories) setFocusCategories(prev => mergeArrays(prev, data.focusCategories));
      if (data.focusSessions) setFocusSessions(prev => mergeArrays(prev, data.focusSessions));
      
      if (data.settings) {
          const defaultFeatures = { 
              tasks: true, // Ensure tasks enabled in incoming sync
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
        // Load initial data
        const remoteData = await loadUserDataFromFirestore(u.uid);
        if (remoteData) {
          isRemoteUpdate.current = true;
          processIncomingData(remoteData);
          setLastSynced(new Date());
          setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
        }
        
        // Listen for real-time updates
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

      // Update the reference for emergency save
      latestDataRef.current = currentData;

      // Local storage always happens immediately (synchronous)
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

      // Cloud Sync (Debounced to avoid hot-spotting, but backed by persistence)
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
          }, 1000); // 1 second debounce
      }
  }, [tasks, lists, habits, focusCategories, focusSessions, transactions, debtors, debts, goals, settings, user, isAuthReady]);

  // --- Safety Net: Immediate Flush on Visibility Change ---
  useEffect(() => {
      const handleVisibilityChange = () => {
          if (document.hidden && user && latestDataRef.current) {
              console.log("App backgrounded: Flushing data immediately.");
              // Clear pending timeout to avoid double save
              if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
              
              // Immediate write. Since persistence is enabled, this writes to disk instantly
              // and the SDK queues the network request.
              saveUserDataToFirestore(user.uid, latestDataRef.current);
          }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user]);

  // --- Helpers ---
  const handleAddTask = (task: Task) => setTasks(prev => [...prev, task]);
  const handleUpdateTask = (task: Task) => setTasks(prev => prev.map(t => t.id === task.id ? task : t));
  const handleDeleteTask = (taskId: string) => setTasks(prev => prev.filter(t => t.id !== taskId));
  
  const handleToggleTask = (taskId: string) => {
      const task = tasks.find(t => t.id === taskId);
      if (task) {
          const updated = { ...task, isCompleted: !task.isCompleted, updatedAt: new Date() };
          handleUpdateTask(updated);
          if (updated.isCompleted) playAlarmSound();
      }
  };

  const syncWithGoogleCalendar = async (token: string) => {
      setIsSyncingCalendar(true);
      try {
          const start = new Date();
          const end = addMonths(start, 1);
          const gCalEvents = await fetchCalendarEvents(token, start, end);
          
          const newTasks: Task[] = [];
          gCalEvents.forEach(evt => {
              if (!tasks.some(t => t.externalId === evt.externalId)) {
                  newTasks.push(evt);
              }
          });
          
          if (newTasks.length > 0) setTasks(prev => [...prev, ...newTasks]);
          setLastSynced(new Date());
      } catch (error) {
          console.error("GCal Sync Failed", error);
      } finally {
          setIsSyncingCalendar(false);
      }
  };

  const handleGoogleLogin = async () => {
      try {
          const { user: u, accessToken: token } = await loginWithGoogle();
          setUser(u);
          setAccessToken(token);
          localStorage.setItem('google_access_token', token);
      } catch (e) { 
          console.error("Login failed", e);
          alert("Login failed"); 
      }
  };

  const renderContent = () => {
      if (selectedTaskId) {
          const task = tasks.find(t => t.id === selectedTaskId);
          if (task) return (
              <TaskDetailView 
                  task={task} 
                  lists={lists}
                  tasks={tasks} // Pass full list for subtask linking
                  onClose={() => setSelectedTaskId(null)}
                  onUpdateTask={handleUpdateTask}
                  onDeleteTask={handleDeleteTask}
                  onAddTask={handleAddTask} // Allow subtask creation
                  onSelectTask={setSelectedTaskId}
              />
          );
      }

      switch (currentView) {
          case ViewType.Calendar:
              return <CalendarView 
                  tasks={tasks} 
                  lists={lists} 
                  habits={habits} 
                  accessToken={accessToken} 
                  onToggleTask={handleToggleTask} 
                  onSelectTask={setSelectedTaskId} 
                  onUpdateTask={handleUpdateTask} 
                  onMenuClick={() => setIsSidebarOpen(true)} 
                  onConnectGCal={handleGoogleLogin} 
                  onSync={() => accessToken && syncWithGoogleCalendar(accessToken)} 
                  isSyncing={isSyncingCalendar} 
                  user={user} 
                  onTokenExpired={() => {
                      setAccessToken(null);
                      localStorage.removeItem('google_access_token');
                  }}
              />;
          case ViewType.Matrix:
              return <MatrixView tasks={tasks} lists={lists} onMenuClick={() => setIsSidebarOpen(true)} onUpdateTask={handleUpdateTask} onAddTask={handleAddTask} onSelectTask={setSelectedTaskId} />;
          case ViewType.Kanban:
              return <KanbanView tasks={tasks} lists={lists} onToggleTask={handleToggleTask} onSelectTask={setSelectedTaskId} onMenuClick={() => setIsSidebarOpen(true)} onAddTask={handleAddTask} />;
          case ViewType.Focus:
              return <FocusView categories={focusCategories} onAddCategory={(c) => setFocusCategories([...focusCategories, c])} activeTask={tasks.find(t => t.id === focusTaskId)} onFocusComplete={(session) => setFocusSessions([...focusSessions, session])} onMenuClick={() => setIsSidebarOpen(true)} focusSessions={focusSessions} unlockedTrees={settings.focus?.unlockedTrees} onUnlockTree={(treeId) => setSettings({...settings, focus: { ...settings.focus, unlockedTrees: [...(settings.focus?.unlockedTrees || []), treeId]}})} />;
          case ViewType.Habits:
              return <HabitView habits={habits} onToggleHabit={(id, date) => { const h = habits.find(h => h.id === id); if (h) { const isDone = h.history[date]?.completed; const newHistory = { ...h.history, [date]: { ...h.history[date], completed: !isDone, timestamp: Date.now() } }; setHabits(habits.map(hab => hab.id === id ? { ...hab, history: newHistory } : hab)); updateWidgetData(habits); } }} onUpdateHabit={(h) => setHabits(habits.map(hab => hab.id === h.id ? h : hab))} onAddHabit={(h) => setHabits([...habits, h])} onDeleteHabit={(id) => setHabits(habits.filter(h => h.id !== id))} onMenuClick={() => setIsSidebarOpen(true)} onOpenStats={() => setCurrentView(ViewType.HabitStats)} />;
          case ViewType.HabitStats:
              return <HabitStatsView habits={habits} onClose={() => setCurrentView(ViewType.Habits)} />;
          case ViewType.Tags:
              return <TagsView tasks={tasks} onToggleTask={handleToggleTask} onSelectTask={setSelectedTaskId} onUpdateTask={handleUpdateTask} onMenuClick={() => setIsSidebarOpen(true)} />;
          case ViewType.Finance:
              return <FinanceView transactions={transactions} onAddTransaction={(t) => setTransactions([...transactions, t])} onUpdateTransaction={(t) => setTransactions(transactions.map(tx => tx.id === t.id ? t : tx))} onDeleteTransaction={(id) => setTransactions(transactions.filter(t => t.id !== id))} onMenuClick={() => setIsSidebarOpen(true)} onAddTransactions={(txns) => setTransactions([...transactions, ...txns])} debtors={debtors} debts={debts} onAddDebtor={(d) => setDebtors([...debtors, d])} onDeleteDebtor={(id) => setDebtors(debtors.filter(d => d.id !== id))} onUpdateDebtor={(d) => setDebtors(debtors.map(deb => deb.id === d.id ? d : deb))} onAddDebt={(d) => setDebts([...debts, d])} onUpdateDebt={(d) => setDebts(debts.map(db => db.id === d.id ? d : db))} onDeleteDebt={(id) => setDebts(debts.filter(d => d.id !== id))} goals={goals} onAddGoal={(g) => setGoals([...goals, g])} onUpdateGoal={(g) => setGoals(goals.map(gl => gl.id === g.id ? g : gl))} onDeleteGoal={(id) => setGoals(goals.filter(g => g.id !== id))} />;
          default:
              return <TaskView tasks={tasks} lists={lists} viewType={currentView} searchQuery={searchQuery} onToggleTask={handleToggleTask} onAddTask={handleAddTask} onUpdateTask={handleUpdateTask} onSelectTask={setSelectedTaskId} onDeleteTask={handleDeleteTask} onMenuClick={() => setIsSidebarOpen(true)} onChangeView={setCurrentView} settings={settings} habits={habits} onUpdateHabit={(h) => setHabits(habits.map(hab => hab.id === h.id ? h : hab))} />;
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
            onClose={() => setIsSidebarOpen(false)}
            onAddList={(name, color) => setLists([...lists, { id: Date.now().toString(), name, color, updatedAt: new Date() }])}
            onDeleteList={(id) => setLists(lists.filter(l => l.id !== id))}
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
            onMenuClick={() => setIsSidebarOpen(true)} 
        />

        {showSettings && (
            <SettingsView 
                onClose={() => setShowSettings(false)} 
                settings={settings}
                onUpdateSettings={setSettings}
                theme={theme}
                onThemeToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                user={user}
                onLogin={handleGoogleLogin}
                onLogout={async () => {
                    await logoutUser();
                    setUser(null);
                    setAccessToken(null);
                }}
            />
        )}

        {showProfileMenu && (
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
        )}
    </div>
  );
};

export default App;
