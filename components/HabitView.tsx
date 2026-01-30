
import React, { useState, useEffect } from 'react';
import { Habit, HabitFrequencyType, HabitSection, HabitLog } from '../types';
import { 
  Plus, Settings, Check, Clock, BookOpen, Sliders, Menu, ChevronRight, PieChart,
  ArrowLeft, MoreVertical, ChevronLeft, CheckCircle2, X, RefreshCw, Sun, Moon,
  Layout, Target, Quote, ArrowRight, Trash2, ExternalLink, Share2, Flame, CalendarCheck, Award
} from 'lucide-react';
import { 
  format, eachDayOfInterval, isSameDay, addDays, 
  endOfWeek, getDay, isSameMonth, addMonths, addWeeks, isAfter, isBefore 
} from 'date-fns';
import HabitFormSheet from './HabitFormSheet';
import HabitShareModal from './HabitShareModal';

// Helper functions for date-fns members reported as missing
const startOfWeek = (date: Date, options?: { weekStartsOn?: number }) => {
    const day = getDay(date);
    const startDay = options?.weekStartsOn || 0;
    const diff = (day < startDay ? 7 : 0) + day - startDay;
    const result = addDays(date, -diff);
    result.setHours(0, 0, 0, 0);
    return result;
};
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const subDays = (date: Date, n: number) => addDays(date, -n);
const subMonths = (date: Date, n: number) => addMonths(date, -n);
const subWeeks = (date: Date, n: number) => addWeeks(date, -n);

// --- Sub-Component: HabitDetailView ---

interface HabitDetailViewProps {
  habit: Habit;
  onClose: () => void;
  onToggleCheck: (dateStr: string) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (habitId: string) => void;
}

const HabitDetailView: React.FC<HabitDetailViewProps> = ({ habit, onClose, onToggleCheck, onDelete, onEdit }) => {
  const [currentMonth, setCurrentMonth] = useState(new Date());

  const currentMonthStr = format(currentMonth, 'yyyy-MM');
  const history = habit.history || {};
  const monthLogs = (Object.entries(history) as [string, HabitLog][]).filter(([date, log]) => date.startsWith(currentMonthStr) && log.completed);
  const totalCheckins = Object.values(history).filter((h: HabitLog) => h.completed).length;
  const monthlyCheckins = monthLogs.length;
  
  // -- Updated Monthly Target Logic with Date Constraints --
  const getMonthlyTarget = () => {
      let start = startOfMonth(currentMonth);
      let end = endOfMonth(currentMonth);
      
      // Clamp start/end based on habit duration
      if (habit.startDate && isAfter(new Date(habit.startDate), start)) {
          start = new Date(habit.startDate);
      }
      if (habit.endDate && isBefore(new Date(habit.endDate), end)) {
          end = new Date(habit.endDate);
      }
      
      // If valid range doesn't overlap with current month at all, return 0
      if (isAfter(start, end)) return 0;

      if (habit.frequencyType === 'weekly') {
          // Approx weeks
          const weeks = Math.ceil((end.getDate() - start.getDate() + 1) / 7);
          return (habit.frequencyCount || 1) * weeks;
      }
      
      if (habit.frequencyType === 'interval') {
          const days = eachDayOfInterval({ start, end }).length;
          return Math.floor(days / (habit.frequencyCount || 1));
      }
      
      // Daily
      const days = eachDayOfInterval({ start, end });
      const freqDays = habit.frequencyDays || [0,1,2,3,4,5,6];
      return days.filter(d => freqDays.includes(getDay(d))).length;
  };

  const monthlyTarget = getMonthlyTarget();
  const completionRate = monthlyTarget > 0 ? Math.round((monthlyCheckins / monthlyTarget) * 100) : 0;

  const calculateStreak = () => {
    let streak = 0;
    const today = new Date();
    // Limit loop
    for (let i = 0; i < 365; i++) {
        const date = subDays(today, i);
        // Stop if before start date
        if (habit.startDate && isBefore(date, new Date(habit.startDate))) break;

        const dateStr = format(date, 'yyyy-MM-dd');
        const log = history[dateStr] as HabitLog | undefined;
        
        if (log?.completed) {
            streak++;
        } else {
            if (i === 0) continue; // Today doesn't break streak
            break;
        }
    }
    return streak;
  };
  const streak = calculateStreak();

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calendarDays = eachDayOfInterval({ start: startOfWeek(monthStart, {weekStartsOn:0}), end: endOfWeek(monthEnd, {weekStartsOn:0}) });
  const logsSorted = (Object.entries(history) as [string, HabitLog][])
    .filter(([date, log]) => date.startsWith(currentMonthStr) && log.completed)
    .sort((a, b) => b[0].localeCompare(a[0]));
    
  const [showEditSheet, setShowEditSheet] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  return (
    <div className="h-full flex flex-col bg-white text-slate-900 animate-in slide-in-from-right duration-300 font-sans z-40 relative">
      <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-4 shrink-0 border-b border-slate-100 bg-white z-10">
          <div className="flex items-center gap-4">
              <button onClick={onClose} className="text-slate-500 hover:text-slate-800 p-2 -ml-2 rounded-full hover:bg-slate-50"><ArrowLeft size={24} /></button>
              <h1 className="text-xl font-bold text-slate-800">{habit.name}</h1>
          </div>
          <div className="relative">
              <button onClick={() => setShowMenu(!showMenu)} className="text-slate-500 hover:text-slate-800 p-2 -mr-2 rounded-full hover:bg-slate-50"><MoreVertical size={24} /></button>
              {showMenu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)}/>
                    <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-100 z-20 py-1 animate-in zoom-in-95">
                        <button 
                            onClick={() => { setShowShareModal(true); setShowMenu(false); }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm font-medium text-slate-700 flex items-center gap-3"
                        >
                            <Share2 size={16} /> Share Progress
                        </button>
                        <button 
                            onClick={() => { setShowEditSheet(true); setShowMenu(false); }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm font-medium text-slate-700 flex items-center gap-3"
                        >
                            <Settings size={16} /> Edit Habit
                        </button>
                        <button 
                            onClick={() => { onDelete(habit.id); onClose(); }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm font-medium text-red-600 flex items-center gap-3"
                        >
                            <Trash2 size={16} /> Delete Habit
                        </button>
                    </div>
                  </>
              )}
          </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-6 bg-slate-50">
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-4 px-2">
                <span className="text-slate-800 font-bold text-lg">{format(currentMonth, 'MMMM yyyy')}</span>
                <div className="flex gap-4 text-slate-400">
                    <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="hover:text-slate-600"><ChevronLeft size={20}/></button>
                    <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="hover:text-slate-600"><ChevronRight size={20}/></button>
                </div>
            </div>
            <div className="grid grid-cols-7 mb-2">
                {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d => <div key={d} className="text-center text-[11px] font-bold text-slate-400 uppercase">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-y-2">
                {calendarDays.map((day, i) => {
                    const dateStr = format(day, 'yyyy-MM-dd');
                    const isCompleted = history[dateStr]?.completed;
                    const isCurrentMonth = isSameMonth(day, currentMonth);
                    
                    // Check validity range
                    let isValid = true;
                    if (habit.startDate && isBefore(day, new Date(habit.startDate)) && !isSameDay(day, new Date(habit.startDate))) isValid = false;
                    if (habit.endDate && isAfter(day, new Date(habit.endDate))) isValid = false;

                    return (
                        <div key={i} className="flex justify-center items-center h-10">
                            <button
                                onClick={() => isValid && onToggleCheck(dateStr)}
                                disabled={!isCurrentMonth || !isValid}
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all 
                                    ${!isCurrentMonth || !isValid ? 'text-slate-200 cursor-default' : 'text-slate-600 hover:bg-slate-100'} 
                                    ${isCompleted ? 'bg-blue-600 text-white shadow-md' : ''} 
                                    ${isCurrentMonth && !isCompleted && isValid ? 'bg-slate-50' : ''}`
                                }
                                style={isCompleted ? { backgroundColor: habit.color, boxShadow: `0 2px 6px ${habit.color}60` } : undefined}
                            >
                                {format(day, 'd')}
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>

        <div>
            <h3 className="text-slate-700 font-bold mb-3 px-1">Check-ins Statistics</h3>
            <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-xl p-4 flex flex-col gap-1 shadow-sm border border-slate-200">
                    <div className="flex items-center gap-2 mb-1"><Target size={16} className="text-emerald-500" /><span className="text-slate-500 text-xs font-medium">Monthly Goal</span></div>
                    <div className="text-2xl font-bold text-slate-800 flex items-baseline gap-1">
                        {monthlyCheckins} <span className="text-sm font-normal text-slate-400">/ {monthlyTarget}</span>
                    </div>
                </div>
                <div className="bg-white rounded-xl p-4 flex flex-col gap-1 shadow-sm border border-slate-200">
                    <div className="flex items-center gap-2 mb-1"><CheckCircle2 size={16} className="text-blue-500" /><span className="text-slate-500 text-xs font-medium">Total Check-ins</span></div>
                    <div className="text-2xl font-bold text-slate-800">{totalCheckins} <span className="text-sm font-normal text-slate-400">Days</span></div>
                </div>
                <div className="bg-white rounded-xl p-4 flex flex-col gap-1 shadow-sm border border-slate-200">
                    <div className="flex items-center gap-2 mb-1"><span className="text-orange-500 text-xs font-bold">%</span><span className="text-slate-500 text-xs font-medium">Completion Rate</span></div>
                    <div className="text-2xl font-bold text-slate-800">{completionRate} <span className="text-sm font-normal text-slate-400">%</span></div>
                </div>
                <div className="bg-white rounded-xl p-4 flex flex-col gap-1 shadow-sm border border-slate-200">
                    <div className="flex items-center gap-2 mb-1"><Flame size={16} className="text-red-500" /><span className="text-slate-500 text-xs font-medium">Current Streak</span></div>
                    <div className="text-2xl font-bold text-slate-800">{streak} <span className="text-sm font-normal text-slate-400">Days</span></div>
                </div>
            </div>
        </div>

        <div className="pb-10">
            <div className="flex items-center justify-between mb-3 px-1"><h3 className="text-slate-700 font-bold">Habit Log on {format(currentMonth, 'MMMM')}</h3></div>
            <div className="space-y-4 pl-2">
                {logsSorted.length === 0 && <div className="text-slate-400 text-sm italic py-4">No logs this month.</div>}
                {logsSorted.map(([date, logItem]) => {
                     const log = logItem as HabitLog;
                     return (
                         <div key={date} className="flex gap-3 items-start">
                             <div className="mt-1"><div className="w-5 h-5 rounded flex items-center justify-center text-white" style={{ backgroundColor: habit.color || '#3b82f6' }}><Check size={14} strokeWidth={3} /></div></div>
                             <div className="flex-1 border-b border-slate-100 pb-3">
                                 <div className="flex items-center gap-2"><span className="text-slate-500 text-sm font-medium">{format(new Date(date), 'EEE, MMM d')}</span><span className="text-lg">{log.mood || '😄'}</span></div>
                                 <div className="text-slate-700 text-sm mt-0.5">{log.note || 'Checked in'}</div>
                             </div>
                         </div>
                     )
                })}
            </div>
        </div>
      </div>
      
      {showEditSheet && (
          <HabitFormSheet 
            isOpen={true} 
            onClose={() => setShowEditSheet(false)} 
            onSave={(h) => onEdit(h)} 
            initialData={habit}
          />
      )}

      <HabitShareModal 
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          habit={habit}
      />
    </div>
  );
};

// --- Sub-Component: HabitStatsView ---
type Tab = 'Week' | 'Month' | 'Record';
export const HabitStatsView: React.FC<{ habits: Habit[]; onClose?: () => void }> = ({ habits, onClose }) => {
  const [activeTab, setActiveTab] = useState<Tab>('Month');
  const [currentDate, setCurrentDate] = useState(new Date());
  const activeHabits = habits.filter(h => !h.isArchived);

  const handleShareStats = () => {
      const text = `I'm tracking ${activeHabits.length} habits with Tracker! My top habit has ${Math.max(...activeHabits.map(h => Object.values(h.history).filter(l => l.completed).length), 0)} check-ins.`;
      if (navigator.share) {
          navigator.share({ title: 'My Habit Stats', text }).catch(console.error);
      } else {
          alert(text);
      }
  };

  const renderWeekView = () => {
      const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 });
      const weekEnd = endOfWeek(currentDate, { weekStartsOn: 0 });
      const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd });
      return (
          <div className="p-4 animate-in fade-in">
              <div className="flex items-center justify-between mb-6 px-2">
                  <button onClick={() => setCurrentDate(subWeeks(currentDate, 1))} className="p-1 hover:bg-slate-100 rounded-full text-slate-500"><ChevronLeft size={20}/></button>
                  <span className="text-slate-800 font-bold">This Week</span>
                  <button onClick={() => setCurrentDate(addWeeks(currentDate, 1))} className="p-1 hover:bg-slate-100 rounded-full text-slate-500"><ChevronRight size={20}/></button>
              </div>
              <div className="bg-white rounded-2xl p-4 overflow-x-auto border border-slate-200 shadow-sm">
                  <table className="w-full border-collapse">
                      <thead>
                          <tr>
                              <th className="text-left pb-4 text-slate-500 font-medium text-xs">Habit</th>
                              {weekDays.map(day => <th key={day.toString()} className="pb-4 text-center"><div className="text-slate-400 text-[10px] uppercase font-bold mb-1">{format(day, 'EEE').slice(0, 2)}</div></th>)}
                          </tr>
                      </thead>
                      <tbody className="space-y-4">
                          {activeHabits.map(habit => (
                              <tr key={habit.id} className="group border-b border-slate-50 last:border-0">
                                  <td className="py-3 pr-4"><div className="flex items-center gap-2"><span className="text-lg">{habit.icon}</span><span className="text-slate-700 text-sm font-medium whitespace-nowrap overflow-hidden text-ellipsis max-w-[100px]">{habit.name}</span></div></td>
                                  {weekDays.map(day => {
                                      const dateStr = format(day, 'yyyy-MM-dd');
                                      const completed = (habit.history || {})[dateStr]?.completed;
                                      return <td key={day.toString()} className="py-3 text-center"><div className={`w-6 h-6 rounded mx-auto transition-all ${completed ? '' : 'bg-slate-100'}`} style={{ backgroundColor: completed ? habit.color : undefined }} /></td>
                                  })}
                              </tr>
                          ))}
                      </tbody>
                  </table>
              </div>
          </div>
      );
  };

  const renderMonthView = () => {
      const monthStart = startOfMonth(currentDate);
      const monthEnd = endOfMonth(currentDate);
      const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
      const startDay = getDay(monthStart);
      const paddedDays = Array(startDay).fill(null).concat(daysInMonth);
      return (
          <div className="p-4 animate-in fade-in">
               <div className="flex items-center justify-between mb-6 px-2">
                  <button onClick={() => setCurrentDate(subMonths(currentDate, 1))} className="p-1 hover:bg-slate-100 rounded-full text-slate-500"><ChevronLeft size={20}/></button>
                  <span className="text-slate-800 font-bold text-lg">{format(currentDate, 'MMM')}</span>
                  <button onClick={() => setCurrentDate(addMonths(currentDate, 1))} className="p-1 hover:bg-slate-100 rounded-full text-slate-500"><ChevronRight size={20}/></button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                  {activeHabits.map(habit => (
                      <div key={habit.id} className="bg-white rounded-2xl p-4 flex flex-col gap-3 border border-slate-200 shadow-sm">
                          <div className="flex items-center gap-2 mb-1"><span>{habit.icon}</span><span className="text-slate-800 font-medium text-sm truncate">{habit.name}</span></div>
                          <div className="grid grid-cols-7 gap-1">
                              {paddedDays.map((day, i) => {
                                  if (!day) return <div key={i} className="w-full pt-[100%]" />; 
                                  const dateStr = format(day, 'yyyy-MM-dd');
                                  const completed = (habit.history || {})[dateStr]?.completed;
                                  return <div key={i} className={`w-full pt-[100%] rounded-sm relative ${completed ? '' : 'bg-slate-100'}`} style={{ backgroundColor: completed ? habit.color : undefined }}></div>;
                              })}
                          </div>
                      </div>
                  ))}
              </div>
          </div>
      );
  };

  const renderRecordView = () => {
      const allLogs = activeHabits.flatMap(h => (Object.entries(h.history || {}) as [string, HabitLog][]).map(([date, log]) => ({ habit: h, date, ...log } as HabitLog & { habit: Habit, date: string }))).sort((a, b) => b.date.localeCompare(a.date));
      return (
          <div className="p-4 animate-in fade-in">
              <div className="space-y-4">
                  {allLogs.length === 0 && <div className="text-slate-400 text-center py-10">No records found.</div>}
                  {allLogs.map((log, i) => (
                      <div key={i} className="flex gap-4">
                          <div className="w-12 text-center pt-1"><div className="text-sm font-bold text-slate-400">{format(new Date(log.date), 'MMM')}</div><div className="text-xl font-bold text-slate-800">{format(new Date(log.date), 'dd')}</div></div>
                          <div className="flex-1 bg-white p-3 rounded-xl flex items-center gap-3 border border-slate-200 shadow-sm"><div className="text-2xl">{log.habit.icon}</div><div><div className="font-bold text-slate-800">{log.habit.name}</div><div className="text-xs text-slate-500">{log.completed ? 'Completed' : 'Skipped'}</div></div>{log.mood && <div className="ml-auto text-xl">{log.mood}</div>}</div>
                      </div>
                  ))}
              </div>
          </div>
      );
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 text-slate-900 relative overflow-hidden font-sans">
        <div className="min-h-14 pt-safe pb-2 flex items-center justify-between px-4 shrink-0 bg-white z-10 border-b border-slate-200 shadow-sm">
             {onClose ? <button onClick={onClose} className="p-2 -ml-2 text-slate-500 hover:text-slate-800"><X size={24}/></button> : <div className="w-10"></div>}
             <div className="flex bg-slate-100 rounded-lg p-1">
                  {(['Week', 'Month', 'Record'] as Tab[]).map(tab => (
                      <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-1 text-xs font-bold rounded-md transition-colors ${activeTab === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{tab}</button>
                  ))}
             </div>
             <button onClick={handleShareStats} className="p-2 text-slate-500 hover:text-slate-800"><Share2 size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
            {activeTab === 'Week' && renderWeekView()}
            {activeTab === 'Month' && renderMonthView()}
            {activeTab === 'Record' && renderRecordView()}
        </div>
    </div>
  );
};

// --- Main Component: HabitView ---

interface HabitViewProps {
  habits: Habit[];
  onToggleHabit: (habitId: string, dateStr: string) => void;
  onUpdateHabit: (habit: Habit) => void;
  onAddHabit: (habit: Habit) => void;
  onDeleteHabit: (habitId: string) => void;
  onMenuClick?: () => void;
  onOpenStats?: () => void;
}

const HabitView: React.FC<HabitViewProps> = ({ habits, onToggleHabit, onUpdateHabit, onAddHabit, onDeleteHabit, onMenuClick, onOpenStats }) => {
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  
  // Log Popup State
  const [logPopupData, setLogPopupData] = useState<{ habitId: string, date: string } | null>(null);
  const [logNote, setLogNote] = useState('');
  const [logMood, setLogMood] = useState('😄');

  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 1 });
  const weekDays = eachDayOfInterval({ start: weekStart, end: endOfWeek(selectedDate, { weekStartsOn: 1 }) });
  const activeHabits = habits.filter(h => !h.isArchived);
  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');

  const handleToggle = (habit: Habit, dateStr: string) => {
      onToggleHabit(habit.id, dateStr);
      // Check if we need to show log popup
      // Logic: Only show popup if it was just marked completed (not unchecking) and isAutoLog is true.
      // Since onToggleHabit is async/prop-based, we check current state: if it's currently NOT completed, we assume it's becoming completed.
      const isCurrentlyCompleted = (habit.history || {})[dateStr]?.completed;
      if (!isCurrentlyCompleted && habit.isAutoLog) {
          setLogPopupData({ habitId: habit.id, date: dateStr });
          setLogNote('');
          setLogMood('😄');
      }
  };

  const handleSaveLog = () => {
      if (logPopupData) {
          const habit = habits.find(h => h.id === logPopupData.habitId);
          if (habit) {
              const updatedHistory = { 
                  ...habit.history, 
                  [logPopupData.date]: { 
                      ...habit.history[logPopupData.date], 
                      completed: true, // Ensure it stays completed
                      timestamp: Date.now(),
                      mood: logMood, 
                      note: logNote 
                  } 
              };
              onUpdateHabit({ ...habit, history: updatedHistory });
          }
      }
      setLogPopupData(null);
  };

  const groupedHabits = activeHabits.reduce((acc, habit) => {
      const section = habit.section || 'Others';
      if (!acc[section]) acc[section] = [];
      acc[section].push(habit);
      return acc;
  }, {} as Record<string, Habit[]>);

  const selectedHabit = habits.find(h => h.id === selectedHabitId);

  if (selectedHabit) {
      return (
          <div className="absolute inset-0 z-30 bg-white h-full w-full">
              <HabitDetailView 
                  habit={selectedHabit}
                  onClose={() => setSelectedHabitId(null)}
                  onToggleCheck={(date) => handleToggle(selectedHabit, date)}
                  onEdit={(h) => onUpdateHabit(h)}
                  onDelete={(id) => { onDeleteHabit(id); setSelectedHabitId(null); }}
              />
          </div>
      );
  }

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 text-slate-900 overflow-hidden relative font-sans">
      <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-4 shrink-0 bg-white z-10 border-b border-slate-200 shadow-sm">
        <div className="flex items-center gap-4">
            {onMenuClick && (
                <button onClick={onMenuClick} className="text-slate-500 hover:text-slate-800 p-2 -ml-2 active:bg-slate-100 rounded-full transition-colors"><Menu size={24} /></button>
            )}
            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">Habit</h1>
        </div>
        <div className="flex items-center gap-4 text-slate-500">
            {onOpenStats && (
                <button onClick={onOpenStats} className="hover:text-slate-800 transition-colors p-2 -mr-2 active:bg-slate-100 rounded-full" title="Statistics"><PieChart size={22} /></button>
            )}
            <button onClick={() => setShowAddSheet(true)} className="hover:text-slate-800 transition-colors p-2 -mr-2 active:bg-slate-100 rounded-full"><Plus size={24} /></button>
        </div>
      </div>

      <div className="px-2 py-4 bg-white border-b border-slate-100 shadow-sm z-0">
          <div className="flex justify-between items-center text-center">
              {weekDays.map(day => {
                  const isSelected = isSameDay(day, selectedDate);
                  return (
                      <button key={day.toString()} onClick={() => setSelectedDate(day)} className="flex flex-col items-center gap-2 py-2 flex-1 touch-manipulation">
                          <span className={`text-xs font-medium ${isSelected ? 'text-blue-600' : 'text-slate-400'}`}>{format(day, 'EEE')}</span>
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all ${isSelected ? 'bg-blue-600 text-white shadow-md scale-110' : 'text-slate-700 bg-slate-50'}`}>{format(day, 'd')}</div>
                      </button>
                  );
              })}
          </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-24 custom-scrollbar pt-4 bg-slate-50">
          {(Object.entries(groupedHabits) as [string, Habit[]][]).map(([section, sectionHabits]) => (
              <div key={section} className="mb-6">
                  <div className="flex items-center justify-between mb-3 px-1">
                      <h3 className="text-slate-500 font-bold text-xs uppercase tracking-wider">{section}</h3>
                      <div className="text-xs text-slate-400 font-medium flex items-center gap-1">{sectionHabits.length}</div>
                  </div>
                  <div className="space-y-3">
                      {sectionHabits.map(habit => {
                          const isCompleted = (habit.history || {})[selectedDateStr]?.completed;
                          
                          // Check if habit is active today based on dates
                          let isActiveDate = true;
                          const checkDate = new Date(selectedDateStr);
                          if (habit.startDate && isBefore(checkDate, new Date(habit.startDate)) && !isSameDay(checkDate, new Date(habit.startDate))) isActiveDate = false;
                          if (habit.endDate && isAfter(checkDate, new Date(habit.endDate))) isActiveDate = false;

                          if (!isActiveDate) return null; // Don't show if outside range

                          return (
                              <div key={habit.id} className="group bg-white rounded-2xl p-4 flex items-center justify-between active:scale-[0.98] transition-transform touch-manipulation border border-slate-200 shadow-sm hover:shadow-md">
                                  <div className="flex items-center gap-4 flex-1">
                                      <button onClick={(e) => { e.stopPropagation(); handleToggle(habit, selectedDateStr); }} className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-300 shrink-0 ${isCompleted ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-400'}`} style={{ color: isCompleted ? habit.color : undefined, backgroundColor: isCompleted ? `${habit.color}20` : undefined }}>
                                          <Check size={28} strokeWidth={isCompleted ? 3 : 2} className={isCompleted ? "" : "opacity-30"}/>
                                      </button>
                                      <div className="cursor-pointer flex-1 py-2" onClick={() => setSelectedHabitId(habit.id)}>
                                          <h4 className={`text-base font-bold transition-colors mb-0.5 ${isCompleted ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{habit.name}</h4>
                                          <p className="text-xs text-slate-400 truncate max-w-[150px]">{habit.quote || "Keep going!"}</p>
                                      </div>
                                  </div>
                                  <div className="flex flex-col items-end cursor-pointer pl-4" onClick={() => setSelectedHabitId(habit.id)}>
                                      <div className="w-8 h-8 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-lg mb-1">{habit.icon}</div>
                                  </div>
                              </div>
                          );
                      })}
                  </div>
              </div>
          ))}
          {activeHabits.length === 0 && (
              <div className="text-center py-20 opacity-50">
                  <div className="text-6xl mb-4 grayscale opacity-50">🌱</div>
                  <p className="text-slate-400 font-medium">No habits yet.</p>
                  <p className="text-sm text-slate-500 mt-2">Tap + to start a new journey.</p>
              </div>
          )}
      </div>

      <HabitFormSheet isOpen={showAddSheet} onClose={() => setShowAddSheet(false)} onSave={(h) => onAddHabit(h)} />

      {/* Habit Log Pop-up */}
      {logPopupData && (
          <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in" onClick={() => setLogPopupData(null)}>
              <div className="bg-white w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in scale-in zoom-in-95" onClick={e => e.stopPropagation()}>
                  <div className="text-center mb-6">
                      <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
                          {habits.find(h => h.id === logPopupData.habitId)?.icon}
                      </div>
                      <h3 className="text-xl font-bold text-slate-800">Great job!</h3>
                      <p className="text-slate-500 text-sm">How do you feel today?</p>
                  </div>
                  
                  <div className="flex justify-center gap-4 mb-6">
                      {['😄', '🙂', '😐', '🙁', '😫'].map(emoji => (
                          <button 
                              key={emoji} 
                              onClick={() => setLogMood(emoji)} 
                              className={`text-3xl p-2 rounded-xl transition-transform ${logMood === emoji ? 'bg-blue-50 scale-110 ring-2 ring-blue-500' : 'hover:scale-110'}`}
                          >
                              {emoji}
                          </button>
                      ))}
                  </div>

                  <textarea 
                      value={logNote}
                      onChange={(e) => setLogNote(e.target.value)}
                      placeholder="Add a brief note (optional)..."
                      className="w-full bg-slate-50 p-4 rounded-xl text-slate-800 placeholder:text-slate-400 text-sm outline-none resize-none h-24 mb-6"
                  />

                  <button onClick={handleSaveLog} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors">
                      Save Log
                  </button>
              </div>
          </div>
      )}
    </div>
  );
};

export default HabitView;
