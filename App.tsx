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
import { Task, Priority, ViewType, Habit, FocusCategory, List, AppSettings, FocusSession, Subtask } from './types';
import { loadFromStorage, saveToStorage, STORAGE_KEYS } from './services/storageService';
import { initFirebase, loginWithGoogle, logoutUser } from './services/firebaseService';
import { createCalendarEvent, updateCalendarEvent } from './services/googleCalendarService';
import { requestNotificationPermission, sendNotification, playAlarmSound } from './services/notificationService';
import { X, LogOut, WifiOff, Settings } from 'lucide-react';
import { isSameMinute } from 'date-fns';

const App: React.FC = () => {
  // --- Main App State ---
  const [currentView, setCurrentView] = useState<ViewType | string>(ViewType.Inbox);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(() => loadFromStorage(STORAGE_KEYS.SETTINGS, {}));
  
  // --- Network State ---
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  // --- Sidebar State ---
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // --- Data Initialization with Safety Checks ---
  const [lists, setLists] = useState<List[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.LISTS, []);
      return Array.isArray(loaded) ? loaded : [
        { id: 'work', name: 'Work', color: '#3b82f6' },
        { id: 'personal', name: 'Personal', color: '#10b981' }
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
        attachments: []
      }];
      const raw = Array.isArray(loaded) ? loaded : defaultTasks;
      // Sanitize data to prevent crashes
      return raw.map((t: any) => ({
          ...t,
          tags: Array.isArray(t.tags) ? t.tags : [],
          subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
          attachments: Array.isArray(t.attachments) ? t.attachments : [],
          dueDate: t.dueDate && !isNaN(new Date(t.dueDate).getTime()) ? new Date(t.dueDate) : undefined,
          endDate: t.endDate && !isNaN(new Date(t.endDate).getTime()) ? new Date(t.endDate) : undefined,
          reminder: t.reminder && !isNaN(new Date(t.reminder).getTime()) ? new Date(t.reminder) : undefined,
          linkedTasks: Array.isArray(t.linkedTasks) ? t.linkedTasks : [],
      }));
  });

  const [habits, setHabits] = useState<Habit[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.HABITS, []);
      const raw = Array.isArray(loaded) ? loaded : [];
      // Sanitize data
      return raw.map((h: any) => ({
          ...h,
          history: h.history || {},
          frequencyDays: Array.isArray(h.frequencyDays) ? h.frequencyDays : [],
          reminders: Array.isArray(h.reminders) ? h.reminders : [],
          startDate: h.startDate && !isNaN(new Date(h.startDate).getTime()) ? new Date(h.startDate) : undefined,
          endDate: h.endDate && !isNaN(new Date(h.endDate).getTime()) ? new Date(h.endDate) : undefined,
      }));
  });

  const [focusCategories, setFocusCategories] = useState<FocusCategory[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.FOCUS, []);
      return Array.isArray(loaded) ? loaded : [
        { id: 'fc1', name: 'Work', icon: 'briefcase', color: '#3b82f6', mode: 'pomo', defaultDuration: 25 },
        { id: 'fc2', name: 'Study', icon: 'book', color: '#f59e0b', mode: 'pomo', defaultDuration: 45 },
      ];
  });

  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(() => {
      const loaded = loadFromStorage(STORAGE_KEYS.FOCUS_SESSIONS, []);
      return Array.isArray(loaded) ? loaded : [];
  });

  // --- Auth State ---
  const [user, setUser] = useState<any>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => loadFromStorage(STORAGE_KEYS.TOKEN, null));
  const [isFirebaseReady, setIsFirebaseReady] = useState(false);

  // --- Persistence Effects ---
  useEffect(() => saveToStorage(STORAGE_KEYS.TASKS, tasks), [tasks]);
  useEffect(() => saveToStorage(STORAGE_KEYS.LISTS, lists), [lists]);
  useEffect(() => saveToStorage(STORAGE_KEYS.HABITS, habits), [habits]);
  useEffect(() => saveToStorage(STORAGE_KEYS.FOCUS, focusCategories), [focusCategories]);
  useEffect(() => saveToStorage(STORAGE_KEYS.FOCUS_SESSIONS, focusSessions), [focusSessions]);
  useEffect(() => saveToStorage(STORAGE_KEYS.SETTINGS, settings), [settings]);
  useEffect(() => saveToStorage(STORAGE_KEYS.TOKEN, accessToken), [accessToken]);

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

  // --- Firebase Init ---
  useEffect(() => {
      const success = initFirebase();
      setIsFirebaseReady(success);
  }, []);

  // --- Notification & Alarm System ---
  useEffect(() => {
      requestNotificationPermission();

      const checkReminders = () => {
          const now = new Date();
          tasks.forEach(task => {
              if (task.isCompleted || task.isDeleted) return;

              let triggerDate: Date | undefined;
              
              if (task.reminder) {
                  triggerDate = new Date(task.reminder);
              } else if (task.dueDate && !task.isAllDay) {
                  triggerDate = new Date(task.dueDate);
              }

              if (triggerDate && !isNaN(triggerDate.getTime()) && isSameMinute(now, triggerDate)) {
                  sendNotification(task.title, task.description || "It's time!");
                  playAlarmSound();
              }
          });
      };

      const intervalId = setInterval(checkReminders, 60000); // Check every minute
      return () => clearInterval(intervalId);
  }, [tasks]);


  // Responsive sidebar check
  useEffect(() => {
      const handleResize = () => {
          if (window.innerWidth < 768) {
              setIsSidebarOpen(false);
          } else {
              setIsSidebarOpen(true);
          }
      };
      // Initial check
      if (window.innerWidth < 768) setIsSidebarOpen(false);
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
  }, []);

  // --- Handlers ---
  const handleToggleTask = (taskId: string) => {
    setTasks(tasks.map(t => {
        if (t.id === taskId) {
            if (t.isNote) return t;
            return { ...t, isCompleted: !t.isCompleted };
        }
        return t;
    }));
  };

  const handleAddTask = async (task: Task) => {
      setTasks(prev => [task, ...prev]);
      
      if (accessToken && isOnline) {
          try {
              const gcalEvent = await createCalendarEvent(accessToken, task);
              if (gcalEvent && gcalEvent.id) {
                  setTasks(prev => prev.map(t => t.id === task.id ? { ...t, externalId: gcalEvent.id } : t));
              }
          } catch (e) {
              console.error("Failed to sync to GCal", e);
          }
      }
  };
  
  const handleUpdateTask = async (updatedTask: Task) => {
    setTasks(tasks.map(t => t.id === updatedTask.id ? updatedTask : t));
    
    if (accessToken && updatedTask.externalId && isOnline) {
        try {
            await updateCalendarEvent(accessToken, updatedTask);
        } catch (e) {
            console.error("Failed to update GCal event", e);
        }
    }
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks(tasks.map(t => t.id === taskId ? { ...t, isDeleted: true } : t));
    if (selectedTaskId === taskId) setSelectedTaskId(null);
  };

  const handlePermanentDeleteTask = (taskId: string) => {
      setTasks(tasks.filter(t => t.id !== taskId));
      if (selectedTaskId === taskId) setSelectedTaskId(null);
  };

  const handleLinkTask = (id1: string, id2: string) => {
      setTasks(prev => prev.map(t => {
          // Bi-directional linking
          if (t.id === id1) {
              const links = t.linkedTasks || [];
              if (!links.includes(id2)) return { ...t, linkedTasks: [...links, id2] };
          }
          if (t.id === id2) {
              const links = t.linkedTasks || [];
              if (!links.includes(id1)) return { ...t, linkedTasks: [...links, id1] };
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
              if (newHistory[dateStr]?.completed) {
                  delete newHistory[dateStr];
              } else {
                  newHistory[dateStr] = { completed: true, timestamp: Date.now() };
              }
              return { ...h, history: newHistory };
          }
          return h;
      }));
  };

  const handleUpdateHabit = (updatedHabit: Habit) => {
      setHabits(habits.map(h => h.id === updatedHabit.id ? updatedHabit : h));
  };

  const handleAddHabit = (habit: Habit) => {
      setHabits([...habits, habit]);
  };

  const handleDeleteHabit = (habitId: string) => {
      setHabits(habits.map(h => h.id === habitId ? { ...h, isArchived: true } : h));
  };

  const handleAddCategory = (category: FocusCategory) => {
      setFocusCategories([...focusCategories, category]);
  };

  const handleSearch = (query: string) => {
      setSearchQuery(query);
      if (query) setCurrentView(ViewType.Search);
  };

  const handleAddList = (name: string, color: string) => {
      const newList: List = { id: Date.now().toString(), name, color };
      setLists([...lists, newList]);
  };

  const handleDeleteList = (id: string) => {
      setLists(lists.filter(l => l.id !== id));
      setTasks(tasks.map(t => t.listId === id ? { ...t, listId: 'inbox' } : t));
      if (currentView === id) setCurrentView(ViewType.Inbox);
  };

  const handleGoogleAuth = async () => {
    if (!isOnline) return;
    try {
        const result = await loginWithGoogle();
        setUser(result.user);
        setAccessToken(result.accessToken);
    } catch (e) {
        console.error("Login failed", e);
    }
  };

  const handleLogout = async () => {
      await logoutUser();
      setUser(null);
      setAccessToken(null);
      setShowSettings(false);
  };

  // --- Render Logic ---
  const renderMainContent = () => {
      if (currentView === ViewType.Habits) {
           return <HabitView 
              habits={habits}
              onToggleHabit={handleToggleHabit}
              onUpdateHabit={handleUpdateHabit}
              onAddHabit={handleAddHabit}
              onDeleteHabit={handleDeleteHabit}
              onMenuClick={() => setIsSidebarOpen(true)}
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
              onMenuClick={() => setIsSidebarOpen(true)}
              focusSessions={focusSessions}
          />;
      }
      if (currentView === ViewType.Matrix) {
          return <MatrixView 
              tasks={tasks} 
              lists={lists} 
              onMenuClick={() => setIsSidebarOpen(true)}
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
              onSelectTask={setSelectedTaskId}
              onUpdateTask={handleUpdateTask}
              onMenuClick={() => setIsSidebarOpen(true)}
              onConnectGCal={handleGoogleAuth}
              onTokenExpired={() => setAccessToken(null)}
          />;
      }
      if (currentView === ViewType.Kanban) {
          return <KanbanView 
              tasks={tasks} 
              lists={lists}
              onToggleTask={handleToggleTask}
              onSelectTask={setSelectedTaskId}
              onMenuClick={() => setIsSidebarOpen(true)}
              onAddTask={handleAddTask}
          />;
      }
      if (currentView === ViewType.Tags) {
          return <TagsView 
              tasks={tasks}
              onToggleTask={handleToggleTask}
              onSelectTask={setSelectedTaskId}
              onMenuClick={() => setIsSidebarOpen(true)}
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
          onSelectTask={setSelectedTaskId}
          onDeleteTask={currentView === ViewType.Trash ? handlePermanentDeleteTask : handleDeleteTask}
          onMenuClick={() => setIsSidebarOpen(true)}
          onChangeView={setCurrentView} // Passed here
      />;
  };

  const isNoteSelected = selectedTaskId && tasks.find(t => t.id === selectedTaskId)?.isNote;

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans selection:bg-blue-100 selection:text-blue-700">
      {/* Offline Banner */}
      {!isOnline && (
        <div className="fixed top-0 left-0 right-0 z-[100] bg-slate-800 text-white text-xs py-1.5 px-4 text-center font-bold flex items-center justify-center gap-2 shadow-md">
            <WifiOff size={12} />
            <span>You are offline. Changes will be saved locally.</span>
        </div>
      )}

      {/* Settings Modal - Redesigned */}
      {showSettings && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-6" onClick={() => setShowSettings(false)}>
              <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden animate-in zoom-in-95 shadow-2xl" onClick={e => e.stopPropagation()}>
                  <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                      <h3 className="font-bold text-xl text-slate-800 flex items-center gap-2"><Settings className="text-blue-500" /> Settings</h3>
                      <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-slate-200 rounded-full text-slate-400 transition-colors"><X size={20}/></button>
                  </div>
                  <div className="p-6 space-y-6">
                      <div className="bg-white border border-slate-100 p-5 rounded-2xl flex items-center gap-4 shadow-sm">
                          {user ? (
                             <>
                                <img src={user.photoURL || 'https://via.placeholder.com/40'} className="w-12 h-12 rounded-full border-2 border-white shadow-md" alt="User" />
                                <div className="flex-1 overflow-hidden">
                                    <div className="font-bold text-lg text-slate-800 truncate">{user.displayName}</div>
                                    <div className="text-xs text-slate-500 truncate font-medium">{user.email}</div>
                                </div>
                                <button onClick={handleLogout} className="p-2.5 bg-red-50 text-red-500 rounded-xl hover:bg-red-100 transition-colors"><LogOut size={18}/></button>
                             </>
                          ) : (
                              <div className="flex-1 text-center py-2">
                                  <p className="text-sm font-medium text-slate-500 mb-4">Sign in to sync your tasks</p>
                                  <button 
                                    onClick={handleGoogleAuth}
                                    disabled={!isOnline}
                                    className="bg-slate-900 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg hover:bg-slate-800 transition-all active:scale-95 flex items-center justify-center gap-2 w-full disabled:opacity-50"
                                  >
                                      <img src="https://www.google.com/favicon.ico" className="w-4 h-4" alt="G" />
                                      Continue with Google
                                  </button>
                              </div>
                          )}
                      </div>
                      
                      <div className="space-y-3">
                          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider px-1">Preferences</h4>
                          <div className="bg-slate-50 p-4 rounded-xl flex justify-between items-center cursor-pointer hover:bg-slate-100 transition-colors">
                              <span className="font-medium text-slate-700">Theme</span>
                              <span className="text-sm font-bold text-blue-600">Light</span>
                          </div>
                          <div className="bg-slate-50 p-4 rounded-xl flex justify-between items-center cursor-pointer hover:bg-slate-100 transition-colors">
                              <span className="font-medium text-slate-700">Smart Date Parsing</span>
                              <div className="w-10 h-6 bg-blue-500 rounded-full relative"><div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full shadow-sm"></div></div>
                          </div>
                      </div>

                      <div className="text-center pt-2">
                          <p className="text-xs font-medium text-slate-300">Version 2.0.0 • Premium Edition</p>
                      </div>
                  </div>
              </div>
          </div>
      )}

      <Sidebar 
          currentView={currentView as any} 
          onChangeView={(v) => { 
              setCurrentView(v); 
              if (window.innerWidth < 768) {
                  setIsSidebarOpen(false); 
              }
          }}
          lists={lists}
          onOpenSettings={() => setShowSettings(true)}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          onAddList={handleAddList}
          onDeleteList={handleDeleteList}
          onSearch={handleSearch}
      />

      {renderMainContent()}

      {selectedTaskId && (
          <div className={`fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-sm flex ${isNoteSelected ? 'items-center justify-center' : 'justify-end'}`}>
             <div 
                className={`
                    ${isNoteSelected ? 'w-full max-w-2xl bg-white rounded-2xl shadow-2xl h-[85vh] m-4 animate-in zoom-in-95' : 'w-full md:w-[480px] bg-white h-full shadow-2xl animate-in slide-in-from-right duration-300 md:rounded-l-3xl border-l border-white/20'} 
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
                        onSelectTask={setSelectedTaskId} // Pass navigation handler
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