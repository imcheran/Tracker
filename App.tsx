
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
import { Task, Priority, ViewType, Habit, FocusCategory, List, AppSettings, FocusSession, Transaction } from './types';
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
  const [settings, setSettings] = useState<AppSettings>(() => loadFromStorage(STORAGE_KEYS.SETTINGS, {}));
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

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // --- Refs ---
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataSubscriptionRef = useRef<(() => void) | null>(null);
  const isRemoteUpdate = useRef(false);

  // --- Effects ---
  
  // Handle Android Hardware Back Button
  useEffect(() => {
      if (Capacitor.isNativePlatform()) {
          CapacitorApp.addListener('backButton', ({ canGoBack }) => {
              if (selectedTaskId) {
                  setSelectedTaskId(null);
                  // Remove history state if present
                  if (window.history.state?.modal) {
                      window.history.back();
                  }
              } else if (showSettings) {
                  setShowSettings(false);
              } else if (showProfileMenu) {
                  setShowProfileMenu(false);
              } else if (isSidebarOpen) {
                  setIsSidebarOpen(false);
              } else if (currentView !== ViewType.Inbox) {
                  setCurrentView(ViewType.Inbox);
              } else {
                  CapacitorApp.exitApp();
              }
          });
      }
      return () => {
          if (Capacitor.isNativePlatform()) {
              CapacitorApp.removeAllListeners();
          }
      }
  }, [selectedTaskId, showSettings, showProfileMenu, isSidebarOpen, currentView]);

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
      saveToStorage(STORAGE_KEYS.SETTINGS, settings);
      saveToStorage(STORAGE_KEYS.TOKEN, accessToken);

      if (user && !isRemoteUpdate.current) {
          if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
          saveTimeoutRef.current = setTimeout(() => {
              const fullData = { tasks, lists, habits, focusCategories, focusSessions, transactions, settings };
              saveUserDataToFirestore(user.uid, fullData);
              setLastSynced(new Date());
          }, 1500);
      }
  }, [tasks, lists, habits, focusCategories, focusSessions, transactions, settings, user, isAuthReady, accessToken]);

  useEffect(() => {
      requestNotificationPermission();
      const intervalId = setInterval(() => {
          const now = new Date();
          tasks.forEach(task => {
              if (task.isCompleted || task.isDeleted) return;
              let triggerDate = task.reminder ? new Date(task.reminder) : (task.dueDate && !task.isAllDay ? new Date(task.dueDate) : null);
              if (triggerDate && !isNaN(triggerDate.getTime()) && isSameMinute(now, triggerDate)) {
                  sendNotification(task.title, task.description || "It's time!");
                  playAlarmSound();
              }
          });
      }, 60000);
      return () => clearInterval(intervalId);
  }, [tasks]);

  // --- Auth & Sync Handlers ---
  const handleGoogleAuth = async () => {
    if (!isOnline) {
        alert("Internet required to log in.");
        return;
    }
    try {
        const result = await loginWithGoogle();
        if (result.user) {
            setUser(result.user);
            if (result.accessToken) {
                setAccessToken(result.accessToken);
                // Trigger sync immediately upon login
                syncWithGoogleCalendar(result.accessToken);
            }
        }
    } catch (e) { console.error("Login failed", e); }
  };

  const handleLogout = async () => {
      await logoutUser();
      setUser(null);
      setAccessToken(null);
      localStorage.removeItem('google_access_token');
      setShowSettings(false);
      setShowProfileMenu(false);
  };

  const processIncomingData = (data: any) => {
      if (!data) return;
      const toDate = (val: any) => (val && !isNaN(new Date(val).getTime()) ? new Date(val) : undefined);
      if (data.tasks) setTasks(data.tasks.map((t: any) => ({ ...t, dueDate: toDate(t.dueDate), updatedAt: toDate(t.updatedAt) })));
      if (data.lists) setLists(data.lists);
      if (data.habits) setHabits(data.habits);
      if (data.settings) setSettings(data.settings);
      if (data.transactions) setTransactions(data.transactions);
  };

  const handleAuthError = (e: any) => {
      if (e.message === "Unauthorized") {
          setAccessToken(null);
          localStorage.removeItem('google_access_token');
          console.log("Session expired. Please sync again.");
      }
  };

  const syncWithGoogleCalendar = async (token: string) => {
      setIsSyncingCalendar(true);
      try {
          const now = new Date();
          const start = subMonths(startOfMonth(now), 1);
          const end = addMonths(endOfMonth(now), 3);
          const gCalEvents = await fetchCalendarEvents(token, start, end);
          
          setTasks(prev => {
              const existingIds = new Set(prev.map(t => t.externalId).filter(Boolean));
              const newTasks = gCalEvents.filter(t => t.externalId && !existingIds.has(t.externalId)).map(t => ({...t, updatedAt: new Date(), createdAt: new Date()}));
              return [...prev, ...newTasks];
          });
          setLastSynced(new Date());
      } catch (error) {
          console.error("Calendar sync failed", error);
          handleAuthError(error);
      } finally {
          setIsSyncingCalendar(false);
      }
  };

  const handleManualSync = () => {
    if (accessToken) {
        syncWithGoogleCalendar(accessToken);
    } else {
        handleGoogleAuth();
    }
  };

  // --- Task Handlers with GCal Sync ---

  const handleToggleTask = (taskId: string) => setTasks(tasks.map(t => t.id === taskId && !t.isNote ? { ...t, isCompleted: !t.isCompleted, updatedAt: new Date() } : t));
  
  const handleAddTask = async (task: Task) => {
      // 1. Update Local State immediately
      setTasks(prev => [{ ...task, createdAt: new Date(), updatedAt: new Date() }, ...prev]);
      
      // 2. Sync to GCal if needed
      if (accessToken && !task.isNote && !task.isDeleted) {
          try {
             // We can check if it's an event worthy task (has due date, etc) inside createCalendarEvent service
             // But usually user wants explicit sync for scheduled items
             if (task.dueDate) {
                 const createdEvent = await createCalendarEvent(accessToken, task);
                 if (createdEvent && createdEvent.id) {
                     // Update the task with externalId
                     setTasks(prev => prev.map(t => t.id === task.id ? { ...t, externalId: createdEvent.id } : t));
                 }
             }
          } catch (e) {
              console.error("Failed to push to GCal", e);
              handleAuthError(e);
          }
      }
  };

  const handleUpdateTask = async (updatedTask: Task) => {
      // 1. Update Local State
      setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...updatedTask, updatedAt: new Date() } : t));
      
      // 2. Sync to GCal
      if (accessToken && !updatedTask.isNote && !updatedTask.isDeleted) {
           try {
               if (updatedTask.externalId) {
                   // If it has an external ID, update it.
                   // If the user removed the due date, we should delete the event from GCal.
                   if (!updatedTask.dueDate) {
                       await deleteCalendarEvent(accessToken, updatedTask.externalId);
                       // Remove externalId locally
                       setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, externalId: undefined } : t));
                   } else {
                       await updateCalendarEvent(accessToken, updatedTask);
                   }
               } else if (updatedTask.dueDate) {
                   // No external ID but has a due date -> Create new event
                   const createdEvent = await createCalendarEvent(accessToken, updatedTask);
                   if (createdEvent && createdEvent.id) {
                       setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, externalId: createdEvent.id } : t));
                   }
               }
           } catch (e: any) {
               console.error("Failed to sync GCal event", e);
               if (e.message === "EntityNotFound") {
                   // Clean up local externalId if it doesn't exist remotely
                   setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, externalId: undefined } : t));
                   // Optionally retry creation? For now, we just clear it so next update tries to create.
               }
               handleAuthError(e);
           }
      }
  };

  const handleDeleteTask = async (id: string) => {
      const taskToDelete = tasks.find(t => t.id === id);
      // 1. Update Local State
      setTasks(prev => prev.map(t => t.id === id ? { ...t, isDeleted: true, updatedAt: new Date() } : t));
      
      // 2. Sync to GCal (Delete event)
      if (accessToken && taskToDelete?.externalId) {
          try {
              await deleteCalendarEvent(accessToken, taskToDelete.externalId);
          } catch (e) {
              console.error("Failed to delete GCal event", e);
              handleAuthError(e);
          }
      }
  };

  const handlePermanentDeleteTask = (id: string) => setTasks(tasks.filter(t => t.id !== id));
  
  const handleStartFocus = (taskId?: string) => { setFocusTaskId(taskId); setCurrentView(ViewType.Focus); setSelectedTaskId(null); };

  // Profile Click Logic
  const handleProfileClick = () => {
    if (user) {
        setShowProfileMenu(true);
    } else {
        // Trigger login flow immediately
        handleGoogleAuth();
    }
  };

  if (!isAuthReady) {
      return (
          <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-black text-slate-500">
              <Loader2 className="animate-spin" size={32} />
          </div>
      );
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-slate-100 overflow-hidden font-sans">
      {!isOnline && <div className="fixed top-0 left-0 right-0 z-[100] bg-slate-800 text-white text-[10px] py-1 text-center font-bold flex items-center justify-center gap-2"><WifiOff size={10} /> Working Offline</div>}
      
      {showSettings && (
          <SettingsView 
            settings={settings}
            onUpdateSettings={setSettings}
            onClose={() => setShowSettings(false)}
            theme={theme}
            onThemeToggle={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          />
      )}

      {showProfileMenu && (
          <ProfileMenu 
            user={user}
            onClose={() => setShowProfileMenu(false)}
            onLogout={handleLogout}
            onSettings={() => { setShowProfileMenu(false); setShowSettings(true); }}
          />
      )}

      <div className="flex flex-1 overflow-hidden h-full w-full">
          <div className="hidden md:block h-full"><Sidebar currentView={currentView} onChangeView={setCurrentView} lists={lists} onOpenSettings={() => setShowSettings(true)} onOpenProfile={handleProfileClick} user={user} isOpen={true} onClose={() => {}} onSearch={setSearchQuery} /></div>
          <div className="md:hidden"><Sidebar currentView={currentView} onChangeView={(v) => { setCurrentView(v); setIsSidebarOpen(false); }} lists={lists} onOpenSettings={() => { setShowSettings(true); setIsSidebarOpen(false); }} onOpenProfile={() => { handleProfileClick(); setIsSidebarOpen(false); }} user={user} isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} onSearch={setSearchQuery} /></div>
          
          {/* Main Content Area with Fade Transition */}
          <div className="flex-1 flex flex-col relative w-full h-full pb-20 md:pb-0">
              {/* Using key to force re-render animation when view changes */}
              <div key={typeof currentView === 'string' ? currentView : 'view'} className="flex-1 h-full w-full animate-fade-in">
                  {currentView === ViewType.Habits && <HabitView habits={habits} onToggleHabit={(id, d) => setHabits(habits.map(h => h.id === id ? { ...h, history: { ...h.history, [d]: { completed: !h.history[d]?.completed, timestamp: Date.now() } } } : h))} onUpdateHabit={(h) => setHabits(habits.map(x => x.id === h.id ? h : x))} onAddHabit={(h) => setHabits([...habits, h])} onDeleteHabit={(id) => setHabits(habits.map(h => h.id === id ? {...h, isArchived: true} : h))} onMenuClick={() => setIsSidebarOpen(true)} onOpenStats={() => setCurrentView(ViewType.HabitStats)} />}
                  {currentView === ViewType.Focus && <FocusView categories={focusCategories} onAddCategory={(c) => setFocusCategories([...focusCategories, c])} activeTask={focusTaskId ? tasks.find(t => t.id === focusTaskId) : undefined} onFocusComplete={(d, tid) => console.log('Focus complete', d)} onMenuClick={() => setIsSidebarOpen(true)} focusSessions={focusSessions} />}
                  {currentView === ViewType.Matrix && <MatrixView tasks={tasks} lists={lists} onMenuClick={() => setIsSidebarOpen(true)} onUpdateTask={handleUpdateTask} onAddTask={handleAddTask} />}
                  {currentView === ViewType.Calendar && <CalendarView tasks={tasks} lists={lists} habits={habits} accessToken={accessToken} onToggleTask={handleToggleTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onUpdateTask={handleUpdateTask} onMenuClick={() => setIsSidebarOpen(true)} onConnectGCal={handleManualSync} onTokenExpired={() => setAccessToken(null)} isSyncing={isSyncingCalendar} user={user} />}
                  {currentView === ViewType.Kanban && <KanbanView tasks={tasks} lists={lists} onToggleTask={handleToggleTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onMenuClick={() => setIsSidebarOpen(true)} onAddTask={handleAddTask} />}
                  {currentView === ViewType.Tags && <TagsView tasks={tasks} onToggleTask={handleToggleTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onUpdateTask={handleUpdateTask} onMenuClick={() => setIsSidebarOpen(true)} />}
                  {currentView === ViewType.Finance && <FinanceView transactions={transactions} onAddTransaction={(t) => setTransactions([...transactions, t])} onDeleteTransaction={(id) => setTransactions(transactions.filter(x => x.id !== id))} onMenuClick={() => setIsSidebarOpen(true)} />}
                  {(!Object.values(ViewType).includes(currentView as any) || [ViewType.Inbox, ViewType.Today, ViewType.Next7Days, ViewType.Search, ViewType.Notes, ViewType.Trash].includes(currentView as any)) && 
                      <TaskView tasks={tasks} lists={lists} viewType={currentView} searchQuery={searchQuery} onToggleTask={handleToggleTask} onAddTask={handleAddTask} onUpdateTask={handleUpdateTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onDeleteTask={currentView === ViewType.Trash ? handlePermanentDeleteTask : handleDeleteTask} onMenuClick={() => setIsSidebarOpen(true)} onChangeView={setCurrentView} settings={settings} />
                  }
              </div>
          </div>
      </div>

      <MobileNavigation currentView={currentView} onChangeView={setCurrentView} onMenuClick={() => setIsSidebarOpen(true)} />

      {selectedTaskId && (
          <div className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex justify-end animate-fade-in">
             <div className="w-full md:w-[480px] bg-white dark:bg-slate-900 h-full shadow-2xl md:rounded-l-3xl overflow-hidden relative" onClick={(e) => e.stopPropagation()}>
                 {tasks.find(t => t.id === selectedTaskId) && (
                     <TaskDetailView 
                        task={tasks.find(t => t.id === selectedTaskId)!} lists={lists} tasks={tasks} 
                        onClose={() => setSelectedTaskId(null)} onUpdateTask={handleUpdateTask} onDeleteTask={handleDeleteTask} 
                        onStartFocus={handleStartFocus} onPermanentDelete={handlePermanentDeleteTask} onSelectTask={setSelectedTaskId} 
                        settings={settings}
                     />
                 )}
             </div>
          </div>
      )}
    </div>
  );
};

export default App;
