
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
import { X, LogOut, WifiOff, Settings, Loader2, Moon, Sun, Cloud } from 'lucide-react';
import { isSameMinute, addMonths } from 'date-fns';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

// Helper functions for missing members
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const subMonths = (date: Date, n: number) => addMonths(date, -n);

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
  const [isAuthReady, setIsAuthReady] = useState(false); // New: prevents flash of logged out content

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

      // Ensure features object is fully populated with defaults if keys are missing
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

  // --- Refs ---
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataSubscriptionRef = useRef<(() => void) | null>(null);
  const isRemoteUpdate = useRef(false);
  
  // State Ref for Event Listeners (Fixes stale closures in back button handler)
  const stateRef = useRef({ 
      selectedTaskId, showSettings, showProfileMenu, isSidebarOpen, currentView 
  });

  useEffect(() => {
      stateRef.current = { selectedTaskId, showSettings, showProfileMenu, isSidebarOpen, currentView };
  }, [selectedTaskId, showSettings, showProfileMenu, isSidebarOpen, currentView]);

  // --- Effects ---
  
  // Handle Back Navigation (Hybrid: Browser History + Native Hardware Button)
  useEffect(() => {
      // 1. Native Hardware Back Button (Android)
      if (Capacitor.isNativePlatform()) {
          CapacitorApp.removeAllListeners(); // Clean up existing to prevent duplicates
          CapacitorApp.addListener('backButton', ({ canGoBack }) => {
              const state = stateRef.current;
              
              if (state.selectedTaskId) {
                  setSelectedTaskId(null);
                  // Also pop history to keep in sync if we pushed it
                  if (window.history.state?.taskId === state.selectedTaskId) {
                      window.history.back();
                  }
              } else if (state.showSettings) {
                  setShowSettings(false);
              } else if (state.showProfileMenu) {
                  setShowProfileMenu(false);
              } else if (state.isSidebarOpen) {
                  setIsSidebarOpen(false);
              } else if (state.currentView !== ViewType.Inbox) {
                  setCurrentView(ViewType.Inbox);
              } else {
                  // If nothing to close, exit app
                  CapacitorApp.exitApp();
              }
          });
      }

      // 2. Browser History API (For Swipe Back on Mobile Web / PWA)
      const handlePopState = (event: PopStateEvent) => {
          // If we popped a state that had a task ID, it means we are going BACK to null
          // But actually, popstate fires when we navigate. 
          // If we are currently viewing a task (selectedTaskId is set), and user swipes back:
          // The URL/History changes. We should close the modal.
          if (stateRef.current.selectedTaskId) {
              setSelectedTaskId(null);
          }
      };

      window.addEventListener('popstate', handlePopState);
      return () => window.removeEventListener('popstate', handlePopState);
  }, []); // Run once on mount

  // Sync selection with History Stack
  useEffect(() => {
      if (selectedTaskId) {
          // Push new state only if we aren't already there (avoids loops)
          if (window.history.state?.taskId !== selectedTaskId) {
              window.history.pushState({ taskId: selectedTaskId }, '');
          }
      }
  }, [selectedTaskId]);

  useEffect(() => {
      if (Capacitor.isNativePlatform()) {
          LiveUpdate.sync({ channel: 'production' }).catch(console.warn);
      }
  }, []);

  useEffect(() => {
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
          window.removeEventListener('online', handleOnline);
          window.removeEventListener('offline', handleOffline);
      };
  }, []);

  // Listen for auth state changes on mount to persist login
  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges(async (u) => {
      setUser(u);
      
      if (u) {
        // User logged in, try to load data from Firestore
        const remoteData = await loadUserDataFromFirestore(u.uid);
        if (remoteData) {
          isRemoteUpdate.current = true;
          processIncomingData(remoteData);
          setLastSynced(new Date());
          setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
        }

        // Setup real-time listener
        const unsubData = subscribeToDataChanges(u.uid, (data) => {
            if (!isRemoteUpdate.current) { // prevent loop if we just saved
                isRemoteUpdate.current = true;
                processIncomingData(data);
                setLastSynced(new Date());
                setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
            }
        });
        dataSubscriptionRef.current = unsubData;
        
        // Refresh calendar if token exists
        if (accessToken) {
            syncWithGoogleCalendar(accessToken);
        }
      } else {
        // User logged out
        if (dataSubscriptionRef.current) {
            dataSubscriptionRef.current();
            dataSubscriptionRef.current = null;
        }
      }
      setIsAuthReady(true);
    });
    
    return () => unsubscribe();
  }, []); // Run once

  useEffect(() => {
      if (!isAuthReady) return; // Don't overwrite storage until auth check completes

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
      saveToStorage('ticktick_clone_theme', theme);

      // Debounce Firestore Save
      if (user && !isRemoteUpdate.current) {
          if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
          saveTimeoutRef.current = setTimeout(() => {
              saveUserDataToFirestore(user.uid, {
                  tasks: JSON.parse(JSON.stringify(tasks)), // Clean undefined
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
              });
              setLastSynced(new Date());
          }, 2000);
      }
  }, [tasks, lists, habits, focusCategories, focusSessions, transactions, debtors, debts, goals, settings, user, theme, isAuthReady]);

  const processIncomingData = (data: any) => {
      if (!data) return;
      if (data.tasks) setTasks(data.tasks.map((t: any) => ({ ...t, dueDate: t.dueDate ? new Date(t.dueDate) : undefined })));
      if (data.lists) setLists(data.lists);
      if (data.habits) setHabits(data.habits);
      if (data.focusCategories) setFocusCategories(data.focusCategories);
      if (data.focusSessions) setFocusSessions(data.focusSessions);
      if (data.transactions) setTransactions(data.transactions);
      if (data.debtors) setDebtors(data.debtors);
      if (data.debts) setDebts(data.debts);
      if (data.goals) setGoals(data.goals);
      if (data.settings) {
          // Merge remote settings with defaults to ensure safety
          const defaultFeatures = { matrix: true, kanban: true, calendar: true, habits: true, focus: true, notes: true, finance: true };
          const mergedFeatures = { ...defaultFeatures, ...(data.settings.features || {}) };
          setSettings({ ...data.settings, features: mergedFeatures });
      }
  };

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
          // 1. Push local non-synced tasks to Google
          const tasksToUpload = tasks.filter(t => !t.isNote && !t.externalId && !t.isDeleted);
          const uploadedMap = new Map<string, string>(); // localId -> externalId

          for (const task of tasksToUpload) {
              try {
                  const gcalEvent = await createCalendarEvent(token, task);
                  uploadedMap.set(task.id, gcalEvent.id);
              } catch (e) {
                  console.error("Sync push failed", e);
              }
          }

          // 2. Fetch remote events
          const now = new Date();
          const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          const end = new Date(now.getFullYear(), now.getMonth() + 3, 0); // Fetch 3 months ahead
          
          const events = await fetchCalendarEvents(token, start, end);
          
          setTasks(prev => {
              // Apply uploads mapping first
              const nextTasks = prev.map(t => {
                  if (uploadedMap.has(t.id)) {
                      return { ...t, externalId: uploadedMap.get(t.id) };
                  }
                  return t;
              });

              // Merge remote events
              const existingIds = new Set(nextTasks.map(t => t.externalId).filter(Boolean));
              const newTasks = events.filter(e => !existingIds.has(e.externalId));
              
              return [...nextTasks, ...newTasks];
          });
          setLastSynced(new Date());
      } catch (error: any) {
          console.error("Sync failed", error);
          if (error.message === "Unauthorized") {
              // Token might be expired
              setAccessToken(null);
              saveToStorage(STORAGE_KEYS.TOKEN, null);
          }
      } finally {
          setIsSyncingCalendar(false);
      }
  };

  const handleSync = () => {
      if (accessToken) {
          syncWithGoogleCalendar(accessToken);
      } else {
          handleLogin();
      }
  };

  const handleAddTask = async (newTask: Task) => {
      // 1. Add locally
      setTasks(prev => [newTask, ...prev]);

      // 2. Sync to Google Calendar if it's not a note
      if (accessToken && !newTask.isNote) {
          try {
              const gcalEvent = await createCalendarEvent(accessToken, newTask);
              // Update local task with externalId
              setTasks(prev => prev.map(t => t.id === newTask.id ? { ...t, externalId: gcalEvent.id } : t));
          } catch (e) {
              console.error("Failed to create GCal event", e);
          }
      }
  };

  const handleUpdateTask = async (updatedTask: Task) => {
      setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
      
      if (accessToken && !updatedTask.isNote) {
          if (updatedTask.externalId) {
              updateCalendarEvent(accessToken, updatedTask).catch(console.error);
          } else {
              // If it lacks externalId but should be on calendar, try creating it
              try {
                  const gcalEvent = await createCalendarEvent(accessToken, updatedTask);
                  setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, externalId: gcalEvent.id } : t));
              } catch (e) {
                  console.error("Failed to push update to GCal", e);
              }
          }
      }
  };

  const handleDeleteTask = async (taskId: string) => {
      const task = tasks.find(t => t.id === taskId);
      setTasks(prev => prev.filter(t => t.id !== taskId));
      
      if (task?.externalId && accessToken) {
          deleteCalendarEvent(accessToken, task.externalId).catch(console.error);
      }
      
      // If closing detail view
      if (selectedTaskId === taskId) setSelectedTaskId(null);
  };

  // --- Render Helpers ---
  const selectedTask = tasks.find(t => t.id === selectedTaskId);

  // Compute enabled features for Sidebar
  // Always include 'tasks' as it is the core module
  const enabledFeatures = [
      'tasks', 
      ...Object.keys(settings.features || {}).filter(k => settings.features?.[k as keyof typeof settings.features])
  ];

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans overflow-hidden">
      {/* Sidebar - Hidden on mobile unless toggled */}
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
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full relative w-full overflow-hidden">
        
        {/* Main Views with Transition Key */}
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
                            if (newHistory[date]?.completed) {
                                delete newHistory[date];
                            } else {
                                newHistory[date] = { completed: true, timestamp: Date.now() };
                            }
                            setHabits(habits.map(h => h.id === id ? { ...h, history: newHistory } : h));
                        }
                    }}
                    onUpdateHabit={(updated) => setHabits(habits.map(h => h.id === updated.id ? updated : h))}
                    onAddHabit={(newHabit) => setHabits([...habits, newHabit])}
                    onDeleteHabit={(id) => setHabits(habits.filter(h => h.id !== id))}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    onOpenStats={() => setCurrentView(ViewType.HabitStats)}
                />
            ) : currentView === ViewType.HabitStats ? (
                <HabitStatsView 
                    habits={habits}
                    onClose={() => setCurrentView(ViewType.Habits)}
                />
            ) : currentView === ViewType.Focus ? (
                <FocusView 
                    categories={focusCategories}
                    onAddCategory={(cat) => setFocusCategories([...focusCategories, cat])}
                    activeTask={tasks.find(t => t.id === focusTaskId)}
                    onFocusComplete={(session) => {
                        setFocusSessions(prev => [...prev, session]);
                        // Update stats in settings for simple persistence logic if needed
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
                    onAddTransaction={(t) => setTransactions(prev => [t, ...prev])}
                    onUpdateTransaction={(updated) => setTransactions(prev => prev.map(t => t.id === updated.id ? updated : t))}
                    onDeleteTransaction={(id) => setTransactions(prev => prev.filter(t => t.id !== id))}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    debtors={debtors}
                    debts={debts}
                    onAddDebtor={(d) => setDebtors(prev => [...prev, d])}
                    onDeleteDebtor={(id) => {
                        setDebtors(prev => prev.filter(d => d.id !== id));
                        setDebts(prev => prev.filter(d => d.debtorId !== id)); // Cascade delete
                    }}
                    onUpdateDebtor={(d) => setDebtors(prev => prev.map(existing => existing.id === d.id ? d : existing))}
                    onAddDebt={(d) => setDebts(prev => [...prev, d])}
                    onUpdateDebt={(d) => setDebts(prev => prev.map(existing => existing.id === d.id ? d : existing))}
                    onDeleteDebt={(id) => setDebts(prev => prev.filter(d => d.id !== id))}
                    goals={goals}
                    onAddGoal={(g) => setGoals(prev => [...prev, g])}
                    onUpdateGoal={(g) => setGoals(prev => prev.map(existing => existing.id === g.id ? g : existing))}
                    onDeleteGoal={(id) => setGoals(prev => prev.filter(g => g.id !== id))}
                />
            ) : (
                <TaskView 
                    tasks={tasks} 
                    lists={lists} 
                    viewType={currentView}
                    searchQuery={searchQuery}
                    onToggleTask={(id) => handleUpdateTask({ ...tasks.find(t => t.id === id)!, isCompleted: !tasks.find(t => t.id === id)!.isCompleted })}
                    onAddTask={handleAddTask}
                    onUpdateTask={handleUpdateTask}
                    onSelectTask={setSelectedTaskId}
                    onDeleteTask={(id) => {
                        // Move to trash
                        const t = tasks.find(task => task.id === id);
                        if (t) handleUpdateTask({ ...t, isDeleted: true });
                    }}
                    onMenuClick={() => setIsSidebarOpen(true)}
                    settings={settings}
                />
            )}
        </div>

        {/* Mobile Navigation Bar */}
        <MobileNavigation 
            currentView={currentView} 
            onChangeView={setCurrentView}
            onMenuClick={() => setShowProfileMenu(true)}
        />

        {/* Detail View Overlay */}
        {selectedTask && (
            <div className="fixed inset-0 z-[100] bg-white dark:bg-slate-900 animate-in slide-in-from-right duration-300">
                <TaskDetailView 
                    task={selectedTask} 
                    tasks={tasks}
                    lists={lists}
                    onClose={() => setSelectedTaskId(null)}
                    onUpdateTask={handleUpdateTask}
                    onAddTask={handleAddTask}
                    onDeleteTask={handleDeleteTask}
                    onStartFocus={(id) => {
                        setFocusTaskId(id);
                        setCurrentView(ViewType.Focus);
                        setSelectedTaskId(null);
                    }}
                    settings={settings}
                />
            </div>
        )}

        {/* Settings Overlay */}
        {showSettings && (
            <SettingsView 
                onClose={() => setShowSettings(false)}
                settings={settings}
                onUpdateSettings={setSettings}
                theme={theme}
                onThemeToggle={() => setTheme(prev => prev === 'light' ? 'dark' : 'light')}
                onOpenCompletedTasks={() => {
                    setShowSettings(false);
                    setCurrentView(ViewType.Completed);
                }}
                user={user}
                onLogin={handleLogin}
                onLogout={handleLogout}
            />
        )}

        {/* Profile Menu Overlay */}
        {showProfileMenu && (
            <ProfileMenu 
                user={user}
                onClose={() => setShowProfileMenu(false)}
                onLogout={() => { handleLogout(); setShowProfileMenu(false); }}
                onLogin={() => { handleLogin(); setShowProfileMenu(false); }}
                onSettings={() => { setShowProfileMenu(false); setShowSettings(true); }}
            />
        )}

      </div>
    </div>
  );
};

export default App;
