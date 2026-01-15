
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
import { MobileNavigation } from './components/MobileNavigation';
import { Task, Priority, ViewType, Habit, FocusCategory, List, AppSettings, FocusSession, Subtask } from './types';
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from './services/storageService';
import { initFirebase, loginWithGoogle, logoutUser, subscribeToAuthChanges, saveUserDataToFirestore, subscribeToDataChanges, loadUserDataFromFirestore } from './services/firebaseService';
import { createCalendarEvent, updateCalendarEvent, fetchCalendarEvents, deleteCalendarEvent } from './services/googleCalendarService';
import { requestNotificationPermission, sendNotification, playAlarmSound } from './services/notificationService';
import { X, LogOut, WifiOff, Settings, Loader2, RefreshCw, Moon, Sun, Shield, Cloud } from 'lucide-react';
import { isSameMinute, startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
import { LiveUpdate } from '@capawesome/capacitor-live-update';

const App: React.FC = () => {
  // --- Main App State ---
  const [currentView, setCurrentView] = useState<ViewType | string>(ViewType.Inbox);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  
  // --- Theme State ---
  const [theme, setTheme] = useState<'light' | 'dark'>(() => 
    loadFromStorage<'light' | 'dark'>('ticktick_clone_theme', 'light')
  );

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    saveToStorage('ticktick_clone_theme', theme);
  }, [theme]);
  
  // --- Loading State ---
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);

  // --- Auth State ---
  const [user, setUser] = useState<any>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => loadFromStorage(STORAGE_KEYS.TOKEN, null));
  const [isFirebaseReady, setIsFirebaseReady] = useState(false);
  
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
      const defaultTasks = [{ 
        id: '1', 
        title: 'Welcome to TickTick Clone!', 
        description: 'This is a sample task. Try clicking the checkbox.',
        isCompleted: false, 
        priority: Priority.High, 
        listId: 'inbox', 
        tags: ['welcome'], 
        dueDate: new Date(),
        isAllDay: false,
        subtasks: [],
        attachments: [],
        createdAt: new Date(),
        updatedAt: new Date()
      }];
      const raw = Array.isArray(loaded) ? loaded : defaultTasks;
      return raw.map((t: any) => ({
          ...t,
          tags: Array.isArray(t.tags) ? t.tags : [],
          subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
          attachments: Array.isArray(t.attachments) ? t.attachments : [],
          dueDate: t.dueDate && !isNaN(new Date(t.dueDate).getTime()) ? new Date(t.dueDate) : undefined,
          endDate: t.endDate && !isNaN(new Date(t.endDate).getTime()) ? new Date(t.endDate) : undefined,
          reminder: t.reminder && !isNaN(new Date(t.reminder).getTime()) ? new Date(t.reminder) : undefined,
          linkedTasks: Array.isArray(t.linkedTasks) ? t.linkedTasks : [],
          updatedAt: t.updatedAt ? new Date(t.updatedAt) : (t.createdAt ? new Date(t.createdAt) : new Date(0)),
          createdAt: t.createdAt ? new Date(t.createdAt) : new Date(0),
      }));
  });

  const [habits, setHabits] = useState<Habit[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.HABITS, []);
      const raw = Array.isArray(loaded) ? loaded : [];
      return raw.map((h: any) => ({
          ...h,
          history: h.history || {},
          frequencyDays: Array.isArray(h.frequencyDays) ? h.frequencyDays : [],
          reminders: Array.isArray(h.reminders) ? h.reminders : [],
          startDate: h.startDate && !isNaN(new Date(h.startDate).getTime()) ? new Date(h.startDate) : undefined,
          endDate: h.endDate && !isNaN(new Date(h.endDate).getTime()) ? new Date(h.endDate) : undefined,
          updatedAt: h.updatedAt ? new Date(h.updatedAt) : new Date(0),
      }));
  });

  const [focusCategories, setFocusCategories] = useState<FocusCategory[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.FOCUS, []);
      return Array.isArray(loaded) ? loaded : [
        { id: 'fc1', name: 'Work', icon: 'briefcase', color: '#3b82f6', mode: 'pomo', defaultDuration: 25, updatedAt: new Date() },
        { id: 'fc2', name: 'Study', icon: 'book', color: '#f59e0b', mode: 'pomo', defaultDuration: 45, updatedAt: new Date() },
      ];
  });

  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.FOCUS_SESSIONS, []);
      return Array.isArray(loaded) ? loaded : [];
  });

  // --- Network State ---
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false); // Default closed for mobile first

  // --- Refs ---
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataSubscriptionRef = useRef<(() => void) | null>(null);
  const isRemoteUpdate = useRef(false);

  // --- Merge Logic for Sync ---
  // Merges two arrays based on ID and updatedAt timestamp
  const mergeArrays = <T extends { id: string; updatedAt?: Date }>(local: T[], remote: T[]): T[] => {
      const mergedMap = new Map<string, T>();
      const remoteIds = new Set<string>();

      // 1. Process Remote Items
      remote.forEach(remoteItem => {
          remoteIds.add(remoteItem.id);
          const localItem = local.find(i => i.id === remoteItem.id);
          
          if (localItem) {
              // Both exist: Keep the one with the later timestamp
              const remoteTime = new Date(remoteItem.updatedAt || 0).getTime();
              const localTime = new Date(localItem.updatedAt || 0).getTime();
              
              if (localTime > remoteTime) {
                  mergedMap.set(localItem.id, localItem);
              } else {
                  mergedMap.set(remoteItem.id, remoteItem);
              }
          } else {
              // Only in remote: Keep it
              mergedMap.set(remoteItem.id, remoteItem);
          }
      });

      // 2. Process Local Items (Handle unsynced creations vs remote deletions)
      local.forEach(localItem => {
          if (!remoteIds.has(localItem.id)) {
              // Item is local but not remote.
              // If it was modified RECENTLY (after last sync), it's a new local item -> Keep it.
              // If it's old, it was likely deleted on another device -> Drop it.
              
              const localTime = new Date(localItem.updatedAt || 0).getTime();
              const lastSyncTime = lastSynced ? lastSynced.getTime() : 0;

              // If lastSynced is null (first load), we generally trust remote, BUT if we have local data with timestamps > 0, we might want to keep it.
              // For simplicity: If local is newer than last successful sync, keep it.
              if (localTime > lastSyncTime) {
                  mergedMap.set(localItem.id, localItem);
              }
          }
      });

      return Array.from(mergedMap.values());
  };

  // --- Helper to process incoming data ---
  const processIncomingData = (data: any) => {
      if (!data) return;
      const toDate = (val: any) => (val && !isNaN(new Date(val).getTime()) ? new Date(val) : undefined);

      if (data.tasks) {
          const remoteTasks = data.tasks.map((t: any) => ({ 
              ...t, 
              dueDate: toDate(t.dueDate), 
              reminder: toDate(t.reminder), 
              endDate: toDate(t.endDate),
              tags: t.tags || [],
              subtasks: t.subtasks || [],
              updatedAt: toDate(t.updatedAt),
              createdAt: toDate(t.createdAt)
          }));
          setTasks(prev => mergeArrays(prev, remoteTasks));
      }
      
      if (data.lists) {
          setLists(prev => mergeArrays(prev, data.lists));
      }
      
      if (data.habits) {
          const remoteHabits = data.habits.map((h: any) => ({ 
              ...h, 
              startDate: toDate(h.startDate), 
              endDate: toDate(h.endDate),
              updatedAt: toDate(h.updatedAt)
          }));
          setHabits(prev => mergeArrays(prev, remoteHabits));
      }
      
      if (data.focusCategories) {
          const remoteCats = data.focusCategories.map((c: any) => ({
              ...c, updatedAt: toDate(c.updatedAt)
          }));
          setFocusCategories(prev => mergeArrays(prev, remoteCats));
      }
      
      if (data.focusSessions) {
          // Focus sessions are usually append-only, but strict merge doesn't hurt
          const remoteSessions = data.focusSessions.map((s: any) => ({ 
              ...s, 
              timestamp: toDate(s.timestamp) || new Date() 
          }));
          setFocusSessions(prev => {
              // Simple dedupe by ID for sessions
              const existingIds = new Set(prev.map(p => p.id));
              const newSessions = remoteSessions.filter((r: any) => !existingIds.has(r.id));
              return [...newSessions, ...prev].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
          });
      }
      
      if (data.settings) setSettings(data.settings);
  };

  // --- Back Button Handling (Hardware Back Button for Android) ---
  useEffect(() => {
      // Logic: Push a hash state when opening a modal. 
      // When back is pressed, popstate fires, and we close the modal.
      const handlePopState = (event: PopStateEvent) => {
          // If we have an open modal, close it
          if (selectedTaskId) {
              setSelectedTaskId(null);
          } else if (showSettings) {
              setShowSettings(false);
          } else if (isSidebarOpen) {
              setIsSidebarOpen(false);
          } else {
              // If nothing is open, we let the browser handle it (exit app in Capacitor usually)
          }
      };

      window.addEventListener('popstate', handlePopState);
      return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedTaskId, showSettings, isSidebarOpen]);

  // Helper to push state when opening modals
  const pushBackState = () => {
      window.history.pushState({ modal: true }, '');
  };

  const openTaskDetail = (id: string) => {
      pushBackState();
      setSelectedTaskId(id);
  };

  const openSettings = () => {
      pushBackState();
      setShowSettings(true);
  };

  const openSidebar = () => {
      pushBackState();
      setIsSidebarOpen(true);
  };

  // --- Initialization Effects ---
  useEffect(() => {
      const success = initFirebase();
      setIsFirebaseReady(success);
      setIsLoading(false);

      const initLiveUpdate = async () => {
          try {
              await LiveUpdate.sync({ channel: 'production' });
          } catch (error) {
              console.warn('Live Update failed:', error);
          }
      };
      initLiveUpdate();

      const unsubscribeAuth = subscribeToAuthChanges(async (authUser) => {
          if (authUser) {
              setUser(authUser);
              setIsLoading(true);
              if (dataSubscriptionRef.current) dataSubscriptionRef.current();

              const unsubData = subscribeToDataChanges(authUser.uid, (data) => {
                  isRemoteUpdate.current = true;
                  
                  if (data) {
                      processIncomingData(data);
                  }
                  
                  // Only update lastSynced after processing to correctly handle "new local vs old remote" logic inside processIncomingData
                  setLastSynced(new Date());
                  
                  setIsLoading(false);
                  setTimeout(() => { isRemoteUpdate.current = false; }, 2000);
              });
              
              dataSubscriptionRef.current = unsubData;
              if (accessToken && isOnline) syncWithGoogleCalendar(accessToken);
          } else {
              setUser(null);
              setIsLoading(false);
              if (dataSubscriptionRef.current) {
                  dataSubscriptionRef.current();
                  dataSubscriptionRef.current = null;
              }
              const localTasks = loadFromStorage(STORAGE_KEYS.TASKS, []);
              setTasks(Array.isArray(localTasks) ? localTasks.map((t: any) => ({...t, dueDate: t.dueDate ? new Date(t.dueDate) : undefined})) : []);
          }
      });

      return () => {
          unsubscribeAuth();
          if (dataSubscriptionRef.current) dataSubscriptionRef.current();
      };
  }, []);

  // --- Auto-Refresh on Visibility Change ---
  useEffect(() => {
      const handleVisibilityChange = async () => {
          if (document.visibilityState === 'visible' && user) {
              console.log("App visible, checking for updates...");
              // Manually fetch latest data to ensure sync when bringing app to foreground
              const data = await loadUserDataFromFirestore(user.uid);
              if (data) {
                  isRemoteUpdate.current = true;
                  processIncomingData(data);
                  setLastSynced(new Date());
                  setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
              }
          }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user]);

  // --- Persistence Strategy ---
  useEffect(() => {
      saveToStorage(STORAGE_KEYS.TASKS, tasks);
      saveToStorage(STORAGE_KEYS.LISTS, lists);
      saveToStorage(STORAGE_KEYS.HABITS, habits);
      saveToStorage(STORAGE_KEYS.FOCUS, focusCategories);
      saveToStorage(STORAGE_KEYS.FOCUS_SESSIONS, focusSessions);
      saveToStorage(STORAGE_KEYS.SETTINGS, settings);
      saveToStorage(STORAGE_KEYS.TOKEN, accessToken);

      if (user && isFirebaseReady && !isRemoteUpdate.current) {
          if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
          saveTimeoutRef.current = setTimeout(() => {
              const fullData = { tasks, lists, habits, focusCategories, focusSessions, settings };
              saveUserDataToFirestore(user.uid, fullData);
              setLastSynced(new Date());
          }, 1000); // Reduce save delay to 1s for better multi-device feel
      }
  }, [tasks, lists, habits, focusCategories, focusSessions, settings, user, isFirebaseReady]);

  // --- Online/Offline Listener ---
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

  // --- Notification System ---
  useEffect(() => {
      requestNotificationPermission();
      const checkReminders = () => {
          const now = new Date();
          tasks.forEach(task => {
              if (task.isCompleted || task.isDeleted) return;
              let triggerDate: Date | undefined;
              if (task.reminder) triggerDate = new Date(task.reminder);
              else if (task.dueDate && !task.isAllDay) triggerDate = new Date(task.dueDate);

              if (triggerDate && !isNaN(triggerDate.getTime()) && isSameMinute(now, triggerDate)) {
                  sendNotification(task.title, task.description || "It's time!");
                  playAlarmSound();
              }
          });
      };
      const intervalId = setInterval(checkReminders, 60000);
      return () => clearInterval(intervalId);
  }, [tasks]);

  // Responsive sidebar
  useEffect(() => {
      const handleResize = () => {
          if (window.innerWidth >= 768) setIsSidebarOpen(true);
          else setIsSidebarOpen(false);
      };
      handleResize();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
  }, []);

  // --- Google Calendar Sync ---
  const syncWithGoogleCalendar = async (token: string) => {
      setIsSyncingCalendar(true);
      try {
          // First, refresh Firestore data to ensure we don't overwrite with stale state
          if (user) {
              const cloudData = await loadUserDataFromFirestore(user.uid);
              if (cloudData) {
                  isRemoteUpdate.current = true;
                  processIncomingData(cloudData);
              }
          }

          const now = new Date();
          const start = subMonths(startOfMonth(now), 1);
          const end = addMonths(endOfMonth(now), 3);
          const gCalEvents = await fetchCalendarEvents(token, start, end);
          
          setTasks(prevTasks => {
              const existingExternalIds = new Set(prevTasks.map(t => t.externalId).filter(Boolean));
              const newTasks = gCalEvents.filter(t => t.externalId && !existingExternalIds.has(t.externalId));
              // Note: We don't merge GCal events with complex timestamp logic as GCal is external, but we could add updatedAt
              if (newTasks.length > 0) {
                  const newTasksWithTime = newTasks.map(t => ({...t, updatedAt: new Date(), createdAt: new Date()}));
                  return [...prevTasks, ...newTasksWithTime];
              }
              return prevTasks;
          });
          
          setLastSynced(new Date());
      } catch (error) {
          console.error("Sync Failed", error);
          if (error instanceof Error && error.message === 'Unauthorized') setAccessToken(null);
      } finally {
          setIsSyncingCalendar(false);
          // Reset remote flag after a short delay
          setTimeout(() => { isRemoteUpdate.current = false; }, 2000);
      }
  };

  const handleSyncAll = async () => {
      if (!user) {
          handleGoogleAuth();
          return;
      }
      setIsLoading(true);
      await handleRefreshFromCloud(); // Cloud
      if (accessToken) await syncWithGoogleCalendar(accessToken); // GCal
      setIsLoading(false);
  };

  // --- Handlers ---
  const handleToggleTask = (taskId: string) => {
    setTasks(tasks.map(t => {
        if (t.id === taskId) {
            if (t.isNote) return t;
            return { ...t, isCompleted: !t.isCompleted, updatedAt: new Date() };
        }
        return t;
    }));
  };

  const handleAddTask = async (task: Task) => {
      const newTask = { ...task, createdAt: new Date(), updatedAt: new Date() };
      setTasks(prev => [newTask, ...prev]);
      if (accessToken && isOnline && !newTask.isNote && newTask.dueDate) {
          try {
              const gcalEvent = await createCalendarEvent(accessToken, newTask);
              if (gcalEvent && gcalEvent.id) {
                  setTasks(prev => prev.map(t => t.id === newTask.id ? { ...t, externalId: gcalEvent.id, updatedAt: new Date() } : t));
              }
          } catch (e) { console.error("GCal Sync Error", e); }
      }
  };
  
  const handleUpdateTask = async (updatedTask: Task) => {
    const taskWithTimestamp = { ...updatedTask, updatedAt: new Date() };
    setTasks(tasks.map(t => t.id === updatedTask.id ? taskWithTimestamp : t));
    
    if (accessToken && isOnline && !updatedTask.isNote) {
        if (updatedTask.externalId) {
            if (!updatedTask.dueDate) {
                try {
                    await deleteCalendarEvent(accessToken, updatedTask.externalId);
                    setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, externalId: undefined, updatedAt: new Date() } : t));
                } catch(e) {}
            } else {
                try { await updateCalendarEvent(accessToken, updatedTask); } catch (e) {}
            }
        } else if (updatedTask.dueDate) {
            try {
                const gcalEvent = await createCalendarEvent(accessToken, updatedTask);
                if (gcalEvent && gcalEvent.id) {
                    setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, externalId: gcalEvent.id, updatedAt: new Date() } : t));
                }
            } catch (e) {}
        }
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const taskToDelete = tasks.find(t => t.id === taskId);
    setTasks(tasks.map(t => t.id === taskId ? { ...t, isDeleted: true, updatedAt: new Date() } : t));
    if (selectedTaskId === taskId) setSelectedTaskId(null);
    if (accessToken && isOnline && taskToDelete?.externalId) {
        try { await deleteCalendarEvent(accessToken, taskToDelete.externalId); } catch (e) {}
    }
  };

  const handlePermanentDeleteTask = async (taskId: string) => {
      const taskToDelete = tasks.find(t => t.id === taskId);
      setTasks(tasks.filter(t => t.id !== taskId));
      if (selectedTaskId === taskId) setSelectedTaskId(null);
      if (accessToken && isOnline && taskToDelete?.externalId) {
          try { await deleteCalendarEvent(accessToken, taskToDelete.externalId); } catch (e) {}
      }
  };

  const handleLinkTask = (id1: string, id2: string) => {
      const now = new Date();
      setTasks(prev => prev.map(t => {
          if (t.id === id1) {
              const links = t.linkedTasks || [];
              if (!links.includes(id2)) return { ...t, linkedTasks: [...links, id2], updatedAt: now };
          }
          if (t.id === id2) {
              const links = t.linkedTasks || [];
              if (!links.includes(id1)) return { ...t, linkedTasks: [...links, id1], updatedAt: now };
          }
          return t;
      }));
  };

  const handleStartFocus = (taskId?: string) => {
    setFocusTaskId(taskId);
    setCurrentView(ViewType.Focus);
    setSelectedTaskId(null);
  };

  const handleFocusComplete = (duration: number, taskId?: string, categoryId?: string) => {
      const newSession: FocusSession = {
          id: Date.now().toString(),
          duration: duration,
          timestamp: new Date(),
          taskId,
          categoryId,
          taskTitle: taskId ? tasks.find(t => t.id === taskId)?.title : undefined
      };
      setFocusSessions(prev => [newSession, ...prev]);
      setSettings(prev => ({
          ...prev,
          stats: {
              ...prev.stats,
              karmaScore: (prev.stats?.karmaScore || 0) + (duration * 2),
              totalFocusMinutes: (prev.stats?.totalFocusMinutes || 0) + duration,
              level: prev.stats?.level || 1,
              completedTaskCount: prev.stats?.completedTaskCount || 0
          }
      }));
  };

  const handleToggleHabit = (habitId: string, dateStr: string) => {
      setHabits(habits.map(h => {
          if (h.id === habitId) {
              const newHistory = { ...h.history };
              if (newHistory[dateStr]?.completed) delete newHistory[dateStr];
              else newHistory[dateStr] = { completed: true, timestamp: Date.now() };
              return { ...h, history: newHistory, updatedAt: new Date() };
          }
          return h;
      }));
  };

  const handleUpdateHabit = (updatedHabit: Habit) => setHabits(habits.map(h => h.id === updatedHabit.id ? { ...updatedHabit, updatedAt: new Date() } : h));
  const handleAddHabit = (habit: Habit) => setHabits([...habits, { ...habit, updatedAt: new Date() }]);
  const handleDeleteHabit = (habitId: string) => setHabits(habits.map(h => h.id === habitId ? { ...h, isArchived: true, updatedAt: new Date() } : h));
  const handleAddCategory = (category: FocusCategory) => setFocusCategories([...focusCategories, { ...category, updatedAt: new Date() }]);
  const handleSearch = (query: string) => { setSearchQuery(query); if (query) setCurrentView(ViewType.Search); };
  const handleAddList = (name: string, color: string) => setLists([...lists, { id: Date.now().toString(), name, color, updatedAt: new Date() }]);
  const handleDeleteList = (id: string) => {
      setLists(lists.filter(l => l.id !== id));
      setTasks(tasks.map(t => t.listId === id ? { ...t, listId: 'inbox', updatedAt: new Date() } : t));
      if (currentView === id) setCurrentView(ViewType.Inbox);
  };

  const handleGoogleAuth = async () => {
    if (!isOnline) return;
    try {
        const result = await loginWithGoogle();
        if (result.accessToken) {
            setAccessToken(result.accessToken);
            syncWithGoogleCalendar(result.accessToken);
        }
    } catch (e) { console.error("Login failed", e); }
  };

  const handleLogout = async () => {
      await logoutUser();
      setAccessToken(null);
      setShowSettings(false);
  };

  const handleSaveToCloud = () => {
      if (user) {
          saveUserDataToFirestore(user.uid, { tasks, lists, habits, focusCategories, focusSessions, settings });
          setLastSynced(new Date());
      }
  };

  const handleRefreshFromCloud = async () => {
      if (!user) return;
      // setIsLoading(true); // Don't block UI if doing bg sync
      const data = await loadUserDataFromFirestore(user.uid);
      if (data) {
          isRemoteUpdate.current = true;
          processIncomingData(data);
          setLastSynced(new Date());
          setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
      }
      // setIsLoading(false);
  };

  const handleSetPin = (pin: string) => {
      setSettings(prev => ({
          ...prev,
          security: { pin }
      }));
  };

  // --- Render Logic ---
  const renderMainContent = () => {
      if (isLoading) {
          return (
              <div className="flex-1 flex items-center justify-center bg-slate-50 dark:bg-black">
                  <div className="flex flex-col items-center gap-3">
                      <Loader2 size={40} className="text-blue-500 animate-spin" />
                      <p className="text-slate-400 font-medium">Syncing data...</p>
                  </div>
              </div>
          );
      }

      if (currentView === ViewType.Habits) {
           return <HabitView 
              habits={habits}
              onToggleHabit={handleToggleHabit}
              onUpdateHabit={handleUpdateHabit}
              onAddHabit={handleAddHabit}
              onDeleteHabit={handleDeleteHabit}
              onMenuClick={openSidebar}
              onOpenStats={() => setCurrentView(ViewType.HabitStats)}
           />;
      }
      if (currentView === ViewType.HabitStats) {
          return <HabitStatsView habits={habits} onClose={() => setCurrentView(ViewType.Habits)} />;
      }
      if (currentView === ViewType.Focus) {
          return <FocusView 
              categories={focusCategories} 
              onAddCategory={handleAddCategory}
              activeTask={focusTaskId ? tasks.find(t => t.id === focusTaskId) : undefined}
              onFocusComplete={handleFocusComplete}
              onMenuClick={openSidebar}
              focusSessions={focusSessions}
          />;
      }
      if (currentView === ViewType.Matrix) {
          return <MatrixView 
              tasks={tasks} 
              lists={lists} 
              onMenuClick={openSidebar}
              onUpdateTask={handleUpdateTask}
              onAddTask={handleAddTask}
          />;
      }
      if (currentView === ViewType.Calendar) {
          return <CalendarView 
              tasks={tasks} 
              lists={lists}
              habits={habits}
              accessToken={accessToken}
              onToggleTask={handleToggleTask} 
              onSelectTask={openTaskDetail}
              onUpdateTask={handleUpdateTask}
              onMenuClick={openSidebar}
              onConnectGCal={handleGoogleAuth}
              onTokenExpired={() => setAccessToken(null)}
          />;
      }
      if (currentView === ViewType.Kanban) {
          return <KanbanView 
              tasks={tasks} 
              lists={lists}
              onToggleTask={handleToggleTask}
              onSelectTask={openTaskDetail}
              onMenuClick={openSidebar}
              onAddTask={handleAddTask}
          />;
      }
      if (currentView === ViewType.Tags) {
          return <TagsView 
              tasks={tasks}
              onToggleTask={handleToggleTask}
              onSelectTask={openTaskDetail}
              onMenuClick={openSidebar}
          />;
      }

      return <TaskView 
          tasks={tasks} 
          lists={lists} 
          viewType={currentView} 
          searchQuery={searchQuery}
          onToggleTask={handleToggleTask}
          onAddTask={handleAddTask}
          onUpdateTask={handleUpdateTask}
          onSelectTask={openTaskDetail}
          onDeleteTask={currentView === ViewType.Trash ? handlePermanentDeleteTask : handleDeleteTask}
          onMenuClick={openSidebar}
          onChangeView={setCurrentView} 
          settings={settings}
      />;
  };

  const isNoteSelected = selectedTaskId && tasks.find(t => t.id === selectedTaskId)?.isNote;

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-slate-100 overflow-hidden font-sans selection:bg-blue-100 selection:text-blue-700">
      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed top-0 left-0 right-0 z-[100] bg-slate-800 text-white text-xs py-1.5 px-4 text-center font-bold flex items-center justify-center gap-2 shadow-md">
            <WifiOff size={12} />
            <span>You are offline. Changes will be saved locally.</span>
        </div>
      )}
      
      {/* Syncing Indicator */}
      {isSyncingCalendar && isOnline && (
        <div className="fixed top-0 left-0 right-0 z-[90] bg-blue-600 text-white text-xs py-1 px-4 text-center font-bold flex items-center justify-center gap-2">
            <Loader2 size={12} className="animate-spin" />
            <span>Syncing...</span>
        </div>
      )}

      {/* Settings Modal - Full Screen Mobile Logic */}
      {showSettings && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-6" onClick={() => setShowSettings(false)}>
              <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md overflow-hidden animate-in zoom-in-95 shadow-2xl" onClick={e => e.stopPropagation()}>
                  <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/50">
                      <h3 className="font-bold text-xl text-slate-800 dark:text-white flex items-center gap-2"><Settings className="text-blue-500" /> Settings</h3>
                      <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-full text-slate-400 transition-colors"><X size={20}/></button>
                  </div>
                  <div className="p-6 space-y-6">
                      <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-5 rounded-2xl flex items-center gap-4 shadow-sm">
                          {user ? (
                             <>
                                <img src={user.photoURL || 'https://via.placeholder.com/40'} className="w-12 h-12 rounded-full border-2 border-white dark:border-slate-700 shadow-md" alt="User" />
                                <div className="flex-1 overflow-hidden">
                                    <div className="font-bold text-lg text-slate-800 dark:text-white truncate">{user.displayName}</div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-medium">{user.email}</div>
                                    {lastSynced && <div className="text-[10px] text-green-600 dark:text-green-400 mt-1">Last synced {isSameMinute(lastSynced, new Date()) ? 'just now' : lastSynced.toLocaleTimeString()}</div>}
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={handleSyncAll} className="p-2.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors" title="Sync All">
                                        <Cloud size={18}/>
                                    </button>
                                    <button onClick={handleLogout} className="p-2.5 bg-red-50 dark:bg-red-900/30 text-red-500 dark:text-red-400 rounded-xl hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors" title="Log Out">
                                        <LogOut size={18}/>
                                    </button>
                                </div>
                             </>
                          ) : (
                              <div className="flex-1 text-center py-2">
                                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-4">Sign in to sync your tasks</p>
                                  <button 
                                    onClick={handleGoogleAuth}
                                    disabled={!isOnline}
                                    className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-6 py-3 rounded-xl font-bold text-sm shadow-lg hover:bg-slate-800 dark:hover:bg-slate-200 transition-all active:scale-95 flex items-center justify-center gap-2 w-full disabled:opacity-50"
                                  >
                                      <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="G" />
                                      Continue with Google
                                  </button>
                              </div>
                          )}
                      </div>
                      
                      <div className="space-y-3">
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">Preferences</h4>
                          <div 
                              className="bg-slate-50 dark:bg-slate-800 p-4 rounded-xl flex justify-between items-center cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                          >
                              <span className="font-medium text-slate-700 dark:text-slate-200">Theme</span>
                              <div className="flex items-center gap-2">
                                  {theme === 'dark' ? <Moon size={16} className="text-purple-400" /> : <Sun size={16} className="text-orange-400" />}
                                  <span className="text-sm font-bold text-blue-600 dark:text-blue-400 capitalize">{theme}</span>
                              </div>
                          </div>
                          
                          <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-xl flex flex-col gap-3">
                              <div className="flex justify-between items-center">
                                  <div className="flex items-center gap-2">
                                      <Shield size={16} className="text-slate-500" />
                                      <span className="font-medium text-slate-700 dark:text-slate-200">App Lock PIN</span>
                                  </div>
                                  <span className="text-xs font-bold text-slate-400">{settings.security?.pin ? 'Enabled' : 'Disabled'}</span>
                              </div>
                              <input 
                                type="text"
                                maxLength={4}
                                placeholder="Set 4-digit PIN"
                                value={settings.security?.pin || ''}
                                onChange={(e) => handleSetPin(e.target.value.replace(/\D/g, ''))}
                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-center tracking-widest font-mono outline-none focus:border-blue-500 transition-colors"
                              />
                          </div>
                      </div>

                      <div className="text-center pt-2">
                          <p className="text-xs font-medium text-slate-300 dark:text-slate-600">Version 2.1.0 • Premium Edition</p>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* Main Layout Container */}
      <div className="flex flex-1 overflow-hidden h-full w-full">
          {/* Sidebar - Desktop Only */}
          <div className="hidden md:block h-full">
              <Sidebar 
                  currentView={currentView as any} 
                  onChangeView={setCurrentView}
                  lists={lists}
                  onOpenSettings={openSettings}
                  isOpen={true}
                  onClose={() => {}}
                  onAddList={handleAddList}
                  onDeleteList={handleDeleteList}
                  onSearch={handleSearch}
              />
          </div>

          {/* Mobile Sidebar (Drawer) */}
          <div className="md:hidden">
              <Sidebar 
                  currentView={currentView as any} 
                  onChangeView={(v) => { setCurrentView(v); setIsSidebarOpen(false); }}
                  lists={lists}
                  onOpenSettings={() => { openSettings(); setIsSidebarOpen(false); }}
                  isOpen={isSidebarOpen}
                  onClose={() => setIsSidebarOpen(false)}
                  onAddList={handleAddList}
                  onDeleteList={handleDeleteList}
                  onSearch={handleSearch}
              />
          </div>

          {/* Main Content Area */}
          <div className="flex-1 flex flex-col relative w-full h-full pb-20 md:pb-0 bg-slate-50 dark:bg-black">
              {renderMainContent()}
          </div>
      </div>

      {/* Mobile Bottom Navigation - Increased padding to ensure it sits on top */}
      <MobileNavigation 
          currentView={currentView} 
          onChangeView={setCurrentView} 
          onMenuClick={openSidebar}
      />

      {/* Task Details Modal */}
      {selectedTaskId && (
          <div className={`fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex ${isNoteSelected ? 'items-center justify-center' : 'justify-end'}`}>
             <div 
                className={`
                    ${isNoteSelected ? 'w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl h-[85vh] m-4 animate-in zoom-in-95' : 'w-full md:w-[480px] bg-white dark:bg-slate-900 h-full shadow-2xl animate-in slide-in-from-right duration-300 md:rounded-l-3xl border-l border-white/20'} 
                    overflow-hidden relative
                `}
                onClick={(e) => e.stopPropagation()}
             >
                 {tasks.find(t => t.id === selectedTaskId) ? (
                     <TaskDetailView 
                        task={tasks.find(t => t.id === selectedTaskId)!}
                        lists={lists}
                        tasks={tasks}
                        onClose={() => setSelectedTaskId(null)}
                        onUpdateTask={handleUpdateTask}
                        onDeleteTask={currentView === ViewType.Trash ? handlePermanentDeleteTask : handleDeleteTask}
                        onStartFocus={handleStartFocus}
                        onPermanentDelete={handlePermanentDeleteTask}
                        onLinkTask={handleLinkTask}
                        onSelectTask={openTaskDetail}
                        settings={settings}
                     />
                 ) : null}
             </div>
             {/* Note Modal Backdrop Click Handler */}
             {isNoteSelected && <div className="absolute inset-0 -z-10" onClick={() => setSelectedTaskId(null)} />}
          </div>
      )}
    </div>
  );
};

export default App;
