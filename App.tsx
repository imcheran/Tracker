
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
          saveToStorage