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
import { MobileNavigation } from './components/MobileNavigation';
import { Task, Priority, ViewType, Habit, FocusCategory, List, AppSettings, FocusSession, Transaction } from './types';
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from './services/storageService';
import { loginWithGoogle, logoutUser, subscribeToAuthChanges, saveUserDataToFirestore, subscribeToDataChanges, loadUserDataFromFirestore } from './services/firebaseService';
import { createCalendarEvent, updateCalendarEvent, fetchCalendarEvents, deleteCalendarEvent } from './services/googleCalendarService';
import { requestNotificationPermission, sendNotification, playAlarmSound } from './services/notificationService';
import { X, LogOut, WifiOff, Settings, Loader2, Moon, Sun, Cloud } from 'lucide-react';
import { isSameMinute, startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import { Capacitor } from '@capacitor/core';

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
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
    saveToStorage('ticktick_clone_theme', theme);
  }, [theme]);
  
  // --- Loading State ---
  const [isLoading, setIsLoading] = useState(false); // Instant Guest mode
  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);

  // --- Auth State ---
  const [user, setUser] = useState<any>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => loadFromStorage(STORAGE_KEYS.TOKEN, null));
  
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
        title: 'Welcome!', 
        description: 'Try adding tasks or creating a habit.',
        isCompleted: false, priority: Priority.High, listId: 'inbox', tags: ['welcome'], dueDate: new Date(),
        isAllDay: false, subtasks: [], attachments: [], createdAt: new Date(), updatedAt: new Date()
      }];
      const raw = Array.isArray(loaded) ? loaded : defaultTasks;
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

  useEffect(() => {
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
  }, [tasks, lists, habits, focusCategories, focusSessions, transactions, settings, user]);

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
    if (!isOnline) return;
    try {
        const result = await loginWithGoogle();
        if (result.user) {
            setUser(result.user);
            if (result.accessToken) {
                setAccessToken(result.accessToken);
                syncWithGoogleCalendar(result.accessToken);
            }
            subscribeToAuthChanges((u) => setUser(u));
            const unsubData = subscribeToDataChanges(result.user.uid, (data) => {
                isRemoteUpdate.current = true;
                processIncomingData(data);
                setLastSynced(new Date());
                setTimeout(() => { isRemoteUpdate.current = false; }, 1000);
            });
            dataSubscriptionRef.current = unsubData;
        }
    } catch (e) { console.error("Login failed", e); }
  };

  const handleLogout = async () => {
      await logoutUser();
      setUser(null);
      setAccessToken(null);
      setShowSettings(false);
      if (dataSubscriptionRef.current) {
          dataSubscriptionRef.current();
          dataSubscriptionRef.current = null;
      }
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
          if (error instanceof Error && error.message === 'Unauthorized') setAccessToken(null);
      } finally {
          setIsSyncingCalendar(false);
      }
  };

  // --- Task Handlers ---
  const handleToggleTask = (taskId: string) => setTasks(tasks.map(t => t.id === taskId && !t.isNote ? { ...t, isCompleted: !t.isCompleted, updatedAt: new Date() } : t));
  const handleAddTask = (task: Task) => setTasks(prev => [{ ...task, createdAt: new Date(), updatedAt: new Date() }, ...prev]);
  const handleUpdateTask = (task: Task) => setTasks(tasks.map(t => t.id === task.id ? { ...task, updatedAt: new Date() } : t));
  const handleDeleteTask = (id: string) => setTasks(tasks.map(t => t.id === id ? { ...t, isDeleted: true, updatedAt: new Date() } : t));
  const handlePermanentDeleteTask = (id: string) => setTasks(tasks.filter(t => t.id !== id));
  
  const handleStartFocus = (taskId?: string) => { setFocusTaskId(taskId); setCurrentView(ViewType.Focus); setSelectedTaskId(null); };

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-slate-100 overflow-hidden font-sans">
      {!isOnline && <div className="fixed top-0 left-0 right-0 z-[100] bg-slate-800 text-white text-[10px] py-1 text-center font-bold flex items-center justify-center gap-2"><WifiOff size={10} /> Working Offline</div>}
      
      {showSettings && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-6" onClick={() => setShowSettings(false)}>
              <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in scale-in" onClick={e => e.stopPropagation()}>
                  <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                      <h3 className="font-bold text-xl flex items-center gap-2"><Settings className="text-blue-500" /> Settings</h3>
                      <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full"><X size={20}/></button>
                  </div>
                  <div className="p-6 space-y-6">
                      <div className="bg-slate-50 dark:bg-slate-800 p-5 rounded-2xl flex items-center gap-4">
                          {user ? (
                             <>
                                <img src={user.photoURL || ''} className="w-12 h-12 rounded-full border-2 border-white shadow-sm" alt="User" />
                                <div className="flex-1 overflow-hidden">
                                    <div className="font-bold text-slate-800 dark:text-white truncate">{user.displayName}</div>
                                    <div className="text-xs text-slate-500 truncate">{user.email}</div>
                                </div>
                                <button onClick={handleLogout} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><LogOut size={18}/></button>
                             </>
                          ) : (
                              <button onClick={handleGoogleAuth} disabled={!isOnline} className="bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-6 py-3 rounded-xl font-bold text-sm shadow-lg w-full flex items-center justify-center gap-2">
                                  <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="G" /> Sign in with Google
                              </button>
                          )}
                      </div>
                      <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-xl flex justify-between items-center cursor-pointer" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                          <span className="font-medium">Theme</span>
                          <div className="flex items-center gap-2">{theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}<span className="capitalize">{theme}</span></div>
                      </div>
                  </div>
              </div>
          </div>
      )}

      <div className="flex flex-1 overflow-hidden h-full w-full">
          <div className="hidden md:block h-full"><Sidebar currentView={currentView as any} onChangeView={setCurrentView} lists={lists} onOpenSettings={() => setShowSettings(true)} isOpen={true} onClose={() => {}} onSearch={setSearchQuery} /></div>
          <div className="md:hidden"><Sidebar currentView={currentView as any} onChangeView={(v) => { setCurrentView(v); setIsSidebarOpen(false); }} lists={lists} onOpenSettings={() => { setShowSettings(true); setIsSidebarOpen(false); }} isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} onSearch={setSearchQuery} /></div>
          <div className="flex-1 flex flex-col relative w-full h-full pb-20 md:pb-0">
              {currentView === ViewType.Habits && <HabitView habits={habits} onToggleHabit={(id, d) => setHabits(habits.map(h => h.id === id ? { ...h, history: { ...h.history, [d]: { completed: !h.history[d]?.completed, timestamp: Date.now() } } } : h))} onUpdateHabit={(h) => setHabits(habits.map(x => x.id === h.id ? h : x))} onAddHabit={(h) => setHabits([...habits, h])} onDeleteHabit={(id) => setHabits(habits.map(h => h.id === id ? {...h, isArchived: true} : h))} onMenuClick={() => setIsSidebarOpen(true)} onOpenStats={() => setCurrentView(ViewType.HabitStats)} />}
              {currentView === ViewType.Focus && <FocusView categories={focusCategories} onAddCategory={(c) => setFocusCategories([...focusCategories, c])} activeTask={focusTaskId ? tasks.find(t => t.id === focusTaskId) : undefined} onFocusComplete={(d, tid) => console.log('Focus complete', d)} onMenuClick={() => setIsSidebarOpen(true)} focusSessions={focusSessions} />}
              {currentView === ViewType.Matrix && <MatrixView tasks={tasks} lists={lists} onMenuClick={() => setIsSidebarOpen(true)} onUpdateTask={handleUpdateTask} onAddTask={handleAddTask} />}
              {currentView === ViewType.Calendar && <CalendarView tasks={tasks} lists={lists} habits={habits} accessToken={accessToken} onToggleTask={handleToggleTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onUpdateTask={handleUpdateTask} onMenuClick={() => setIsSidebarOpen(true)} onConnectGCal={handleGoogleAuth} onTokenExpired={() => setAccessToken(null)} />}
              {currentView === ViewType.Kanban && <KanbanView tasks={tasks} lists={lists} onToggleTask={handleToggleTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onMenuClick={() => setIsSidebarOpen(true)} onAddTask={handleAddTask} />}
              {currentView === ViewType.Tags && <TagsView tasks={tasks} onToggleTask={handleToggleTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onMenuClick={() => setIsSidebarOpen(true)} />}
              {currentView === ViewType.Finance && <FinanceView transactions={transactions} onAddTransaction={(t) => setTransactions([...transactions, t])} onDeleteTransaction={(id) => setTransactions(transactions.filter(x => x.id !== id))} onMenuClick={() => setIsSidebarOpen(true)} />}
              {!Object.values(ViewType).includes(currentView as any) || [ViewType.Inbox, ViewType.Today, ViewType.Next7Days, ViewType.Search, ViewType.Notes, ViewType.Trash].includes(currentView as any) ? <TaskView tasks={tasks} lists={lists} viewType={currentView} searchQuery={searchQuery} onToggleTask={handleToggleTask} onAddTask={handleAddTask} onUpdateTask={handleUpdateTask} onSelectTask={(id) => { setSelectedTaskId(id); window.history.pushState({modal: true}, ''); }} onDeleteTask={currentView === ViewType.Trash ? handlePermanentDeleteTask : handleDeleteTask} onMenuClick={() => setIsSidebarOpen(true)} onChangeView={setCurrentView} settings={settings} /> : null}
          </div>
      </div>

      <MobileNavigation currentView={currentView} onChangeView={setCurrentView} onMenuClick={() => setIsSidebarOpen(true)} />

      {selectedTaskId && (
          <div className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex justify-end">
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