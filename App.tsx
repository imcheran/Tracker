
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
          const defaultFeatures = { matrix: true, kanban: true, calendar: true, habits: true, focus: true, notes: true, finance: true };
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

  // --- Auto-Save Logic ---
  useEffect(() => {
      if (!isAuthReady) return; 

      // Local storage always happens immediately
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

      // Sync data to Native Widget
      if (Capacitor.isNativePlatform()) {
          updateWidgetData(habits);
      }

      // Cloud Sync
      if (user && !isRemoteUpdate.current) {
          setSyncStatus('saving');
          if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
          
          // FAST DEBOUNCE: 500ms to ensure data is pushed "as soon as possible"
          saveTimeoutRef.current = setTimeout(() => {
              saveUserDataToFirestore(user.uid, {
                  tasks: JSON.parse(JSON.stringify(tasks)),
                  lists,
                  habits,
                  focusCategories,
                  focusSessions: JSON.parse(JSON.stringify(focusSessions)),
                  transactions,
                  debtors,
                  debts,
                  goals,
                  settings,
                  updatedAt: new Date().toISOString()
              })
              .then(() => {
                  setLastSynced(new Date());
                  setSyncStatus('saved');
              })
              .catch((err) => {
                  console.error("Save failed", err);
                  setSyncStatus('error');
              });
          }, 500);
      }
  }, [tasks, lists, habits, focusCategories, focusSessions, transactions, debtors, debts, goals, settings, user, theme, isAuthReady]);

  const handleLogin = async () => {
    try {
      const { user: loggedInUser, accessToken: token } = await loginWithGoogle();
      setUser(loggedInUser);
      setAccessToken(token);
      localStorage.setItem('google_access_token', token);
      saveToStorage(STORAGE_KEYS.TOKEN, token);
      syncWithGoogleCalendar(token);
    } catch (error: any) {
      console.error(error);
      alert("Login failed: " + (error.message || JSON.stringify(error)));
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    setUser(null);
    setAccessToken(null);
    setTasks([]); 
    setShowProfileMenu(false);
  };

  const syncWithGoogleCalendar = async (token: string) => {
      setIsSyncingCalendar(true);
      try {
          const tasksToUpload = tasks.filter(t => !t.isNote && !t.externalId && !t.isDeleted);
          const uploadedMap = new Map<string, string>(); 
          for (const task of tasksToUpload) {
              try {
                  const gcalEvent = await createCalendarEvent(token, task);
                  uploadedMap.set(task.id, gcalEvent.id);
              } catch (e) { console.error("Sync push failed", e); }
          }
          const now = new Date();
          const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          const end = new Date(now.getFullYear(), now.getMonth() + 3, 0); 
          const events = await fetchCalendarEvents(token, start, end);
          setTasks(prev => {
              const nextTasks = prev.map(t => uploadedMap.has(t.id) ? { ...t, externalId: uploadedMap.get(t.id), updatedAt: new Date() } : t);
              const existingIds = new Set(nextTasks.map(t => t.externalId).filter(Boolean));
              const newTasks = events.filter(e => !existingIds.has(e.externalId)).map(t => ({...t, updatedAt: new Date()}));
              return [...nextTasks, ...newTasks];
          });
          setLastSynced(new Date());
      } catch (error: any) {
          console.error("Sync failed", error);
          if (error.message === "Unauthorized") {
              setAccessToken(null);
              saveToStorage(STORAGE_KEYS.TOKEN, null);
          }
      } finally { setIsSyncingCalendar(false); }
  };

  const handleSync = () => accessToken ? syncWithGoogleCalendar(accessToken) : handleLogin();

  const handleAddTask = async (newTask: Task) => {
      // Ensure new task has fresh updatedAt
      const taskWithTs = { ...newTask, updatedAt: new Date() };
      setTasks(prev => [taskWithTs, ...prev]);
      if (accessToken && !newTask.isNote) {
          try {
              const gcalEvent = await createCalendarEvent(accessToken, newTask);
              setTasks(prev => prev.map(t => t.id === newTask.id ? { ...t, externalId: gcalEvent.id, updatedAt: new Date() } : t));
          } catch (e) { console.error("Failed to create GCal event", e); }
      }
  };

  const handleUpdateTask = async (updatedTask: Task) => {
      // Force update of timestamp on any modification to trigger merge logic correctly
      const taskWithTs = { ...updatedTask, updatedAt: new Date() };
      setTasks(prev => prev.map(t => t.id === updatedTask.id ? taskWithTs : t));
      
      if (accessToken && !updatedTask.isNote) {
          if (updatedTask.externalId) {
              updateCalendarEvent(accessToken, updatedTask).catch(console.error);
          } else {
              try {
                  const gcalEvent = await createCalendarEvent(accessToken, updatedTask);
                  setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, externalId: gcalEvent.id, updatedAt: new Date() } : t));
              } catch (e) { console.error("Failed to push update to GCal", e); }
          }
      }
  };

  const handleDeleteTask = async (taskId: string) => {
      const task = tasks.find(t => t.id === taskId);
      // Soft delete for sync logic usually, but here we just filter out.
      // To properly sync deletions, we should mark isDeleted=true via handleUpdateTask instead of removing.
      // But existing logic relies on removal. 
      // IMPROVEMENT: Mark as deleted to sync deletion, then filter out in UI.
      if (task) {
          handleUpdateTask({ ...task, isDeleted: true, updatedAt: new Date() });
          // If we want to remove immediately from UI state but keep for sync queue, 
          // we should filter in selectors. But for now, we follow existing pattern but use handleUpdateTask to trigger sync.
          // Note: handleUpdateTask keeps it in state but marked deleted.
      }
      
      if (task?.externalId && accessToken) deleteCalendarEvent(accessToken, task.externalId).catch(console.error);
      if (selectedTaskId === taskId) setSelectedTaskId(null);
  };

  const selectedTask = tasks.find(t => t.id === selectedTaskId);

  // Compute enabled features for Sidebar
  const enabledFeatures = [
      'tasks', 
      ...Object.keys(settings.features || {}).filter(k => !!settings.features?.[k as keyof typeof settings.features])
  ];

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-hidden">
      <Sidebar 
        currentView={currentView}
        onChangeView={(view) => { setCurrentView(view); setIsSidebarOpen(false); }}
        lists={lists}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onOpenSettings={() => setShowSettings(true)}
        onOpenProfile={() => setShowProfileMenu(true)}
        onAddList={(name, color) => setLists([...lists, { id: Date.now().toString(), name, color, updatedAt: new Date() }])}
        onDeleteList={(id) => setLists(lists.filter(l => l.id !== id))}
        onSearch={setSearchQuery}
        user={user}
        enabledFeatures={enabledFeatures}
        syncStatus={syncStatus} // Pass sync status to sidebar
      />

      <div className="flex-1 flex flex-col h-full relative w-full overflow-hidden">
        <div key={currentView.toString()} className="flex-1 h-full overflow-hidden pb-16 md:pb-0 animate-fade-in"> 
            {currentView === ViewType.Calendar ? (
                <CalendarView 
                    tasks={tasks} lists={lists} habits={habits}
                    accessToken={accessToken}
                    onToggleTask={(id) => handleUpdateTask({ ...tasks.find(t => t.id === id)!, isCompleted: !tasks.find(t => t.id === id)!.isCompleted })}
                    onSelectTask={setSelectedTaskId}
                    onUpdateTask={handleUpdateTask}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    onConnectGCal={handleLogin}
                    onSync={handleSync}
                    onTokenExpired={() => setAccessToken(null)}
                    isSyncing={isSyncingCalendar}
                    user={user}
                />
            ) : currentView === ViewType.Matrix ? (
                <MatrixView 
                    tasks={tasks} lists={lists}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    onUpdateTask={handleUpdateTask}
                    onAddTask={handleAddTask}
                    onSelectTask={setSelectedTaskId}
                />
            ) : currentView === ViewType.Kanban ? (
                <KanbanView 
                    tasks={tasks} lists={lists}
                    onToggleTask={(id) => handleUpdateTask({ ...tasks.find(t => t.id === id)!, isCompleted: !tasks.find(t => t.id === id)!.isCompleted })}
                    onSelectTask={setSelectedTaskId}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    onAddTask={handleAddTask}
                />
            ) : currentView === ViewType.Habits ? (
                <HabitView 
                    habits={habits}
                    onToggleHabit={(id, date) => {
                        const habit = habits.find(h => h.id === id);
                        if (habit) {
                            const newHistory = { ...habit.history };
                            if (newHistory[date]?.completed) delete newHistory[date];
                            else newHistory[date] = { completed: true, timestamp: Date.now() };
                            // Directly update habit state with timestamp
                            const updatedHabit = { ...habit, history: newHistory, updatedAt: new Date() };
                            setHabits(habits.map(h => h.id === id ? updatedHabit : h));
                        }
                    }}
                    onUpdateHabit={(updated) => setHabits(habits.map(h => h.id === updated.id ? { ...updated, updatedAt: new Date() } : h))}
                    onAddHabit={(newHabit) => setHabits([...habits, { ...newHabit, updatedAt: new Date() }])}
                    onDeleteHabit={(id) => setHabits(habits.filter(h => h.id !== id))}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    onOpenStats={() => setCurrentView(ViewType.HabitStats)}
                />
            ) : currentView === ViewType.HabitStats ? (
                <HabitStatsView habits={habits} onClose={() => setCurrentView(ViewType.Habits)} />
            ) : currentView === ViewType.Focus ? (
                <FocusView 
                    categories={focusCategories}
                    onAddCategory={(cat) => setFocusCategories([...focusCategories, { ...cat, updatedAt: new Date() }])}
                    activeTask={tasks.find(t => t.id === focusTaskId)}
                    onFocusComplete={(session) => {
                        setFocusSessions(prev => [...prev, session]);
                        const settingsUpdate = { ...settings };
                        if (!settingsUpdate.stats) settingsUpdate.stats = {};
                        settingsUpdate.stats.totalFocusMinutes = (settingsUpdate.stats.totalFocusMinutes || 0) + session.duration;
                        setSettings(settingsUpdate);
                    }}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    focusSessions={focusSessions}
                    unlockedTrees={settings.focus?.unlockedTrees || ['sprout', 'pine']}
                    onUnlockTree={(treeId) => {
                        const newUnlocked = [...(settings.focus?.unlockedTrees || ['sprout', 'pine']), treeId];
                        const newFocusSettings = { ...settings.focus, unlockedTrees: newUnlocked };
                        setSettings({ ...settings, focus: newFocusSettings });
                    }}
                />
            ) : currentView === ViewType.Tags ? (
                <TagsView 
                    tasks={tasks}
                    onToggleTask={(id) => handleUpdateTask({ ...tasks.find(t => t.id === id)!, isCompleted: !tasks.find(t => t.id === id)!.isCompleted })}
                    onSelectTask={setSelectedTaskId}
                    onUpdateTask={handleUpdateTask}
                    onMenuClick={() => setIsSidebarOpen(true)}
                />
            ) : currentView === ViewType.Finance ? (
                <FinanceView 
                    transactions={transactions}
                    onAddTransaction={(t) => setTransactions(prev => [{...t, updatedAt: new Date()}, ...prev])}
                    onUpdateTransaction={(updated) => setTransactions(prev => prev.map(t => t.id === updated.id ? {...updated, updatedAt: new Date()} : t))}
                    onDeleteTransaction={(id) => setTransactions(prev => prev.filter(t => t.id !== id))}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    debtors={debtors}
                    debts={debts}
                    onAddDebtor={(d) => setDebtors(prev => [...prev, {...d, updatedAt: new Date()}])}
                    onDeleteDebtor={(id) => {
                        setDebtors(prev => prev.filter(d => d.id !== id));
                        setDebts(prev => prev.filter(d => d.debtorId !== id)); 
                    }}
                    onUpdateDebtor={(d) => setDebtors(prev => prev.map(existing => existing.id === d.id ? {...d, updatedAt: new Date()} : existing))}
                    onAddDebt={(d) => setDebts(prev => [...prev, {...d, updatedAt: new Date()}])}
                    onUpdateDebt={(d) => setDebts(prev => prev.map(existing => existing.id === d.id ? {...d, updatedAt: new Date()} : existing))}
                    onDeleteDebt={(id) => setDebts(prev => prev.filter(d => d.id !== id))}
                    goals={goals}
                    onAddGoal={(g) => setGoals(prev => [...prev, {...g, updatedAt: new Date()}])}
                    onUpdateGoal={(g) => setGoals(prev => prev.map(existing => existing.id === g.id ? {...g, updatedAt: new Date()} : existing))}
                    onDeleteGoal={(id) => setGoals(prev => prev.filter(g => g.id !== id))}
                />
            ) : (
                <TaskView 
                    tasks={tasks} 
                    lists={lists} 
                    habits={habits}
                    onUpdateHabit={(updated) => setHabits(habits.map(h => h.id === updated.id ? { ...updated, updatedAt: new Date() } : h))}
                    viewType={currentView} 
                    searchQuery={searchQuery}
                    onToggleTask={(id) => handleUpdateTask({ ...tasks.find(t => t.id === id)!, isCompleted: !tasks.find(t => t.id === id)!.isCompleted })}
                    onAddTask={handleAddTask} 
                    onUpdateTask={handleUpdateTask} 
                    onSelectTask={setSelectedTaskId}
                    onDeleteTask={handleDeleteTask} // Use wrapper that syncs deletion
                    onMenuClick={() => setIsSidebarOpen(true)}
                    settings={settings}
                />
            )}
        </div>

        <MobileNavigation currentView={currentView} onChangeView={setCurrentView} onMenuClick={() => setShowProfileMenu(true)} />

        {selectedTask && (
            <div className="fixed inset-0 z-[100] bg-white dark:bg-slate-900 animate-in slide-in-from-right duration-300">
                <TaskDetailView 
                    task={selectedTask} tasks={tasks} lists={lists} onClose={() => setSelectedTaskId(null)}
                    onUpdateTask={handleUpdateTask} onAddTask={handleAddTask} onDeleteTask={handleDeleteTask}
                    onStartFocus={(id) => {
                        setFocusTaskId(id);
                        setCurrentView(ViewType.Focus);
                        setSelectedTaskId(null);
                    }}
                    settings={settings}
                />
            </div>
        )}

        {showSettings && (
            <SettingsView 
                onClose={() => setShowSettings(false)} settings={settings} onUpdateSettings={setSettings}
                theme={theme} onThemeToggle={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
                onOpenCompletedTasks={() => { setShowSettings(false); setCurrentView(ViewType.Completed); }}
                user={user} onLogin={handleLogin} onLogout={handleLogout}
            />
        )}

        {showProfileMenu && (
            <ProfileMenu 
                user={user} onClose={() => setShowProfileMenu(false)} onLogout={() => { handleLogout(); setShowProfileMenu(false); }}
                onLogin={() => { handleLogin(); setShowProfileMenu(false); }}
                onSettings={() => { setShowProfileMenu(false); setShowSettings(true); }}
            />
        )}
      </div>
    </div>
  );
};

export default App;
