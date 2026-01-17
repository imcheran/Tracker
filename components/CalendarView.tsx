
import React, { useState, useEffect } from 'react';
import { Task, List, Habit, Priority } from '../types';
import { 
  format, eachDayOfInterval, 
  isSameMonth, isSameDay, addMonths, getDay, isBefore, 
  isAfter, addDays, endOfWeek 
} from 'date-fns';
import { 
  Menu, ChevronLeft, ChevronRight, RefreshCw, CheckCircle2, Circle, 
  Clock, Target, MapPin, Calendar as CalendarIcon, MoreHorizontal, Loader2
} from 'lucide-react';

// Helper functions for date-fns members reported as missing
const startOfDay = (date: Date) => {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
};
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const startOfWeek = (date: Date, options?: { weekStartsOn?: number }) => {
    const day = getDay(date);
    const startDay = options?.weekStartsOn || 0;
    const diff = (day < startDay ? 7 : 0) + day - startDay;
    return addDays(date, -diff);
};
const subMonths = (date: Date, n: number) => addMonths(date, -n);

interface CalendarViewProps {
  tasks: Task[];
  lists: List[];
  habits: Habit[];
  accessToken: string | null;
  onToggleTask: (id: string) => void;
  onSelectTask: (id: string) => void;
  onUpdateTask: (task: Task) => void;
  onMenuClick: () => void;
  onConnectGCal: () => void;
  onTokenExpired: () => void;
  isSyncing?: boolean;
  user?: any;
}

const CalendarView: React.FC<CalendarViewProps> = ({
  tasks,
  lists,
  habits,
  accessToken,
  onToggleTask,
  onSelectTask,
  onUpdateTask,
  onMenuClick,
  onConnectGCal,
  isSyncing,
  user
}) => {
  const [currentMonthDate, setCurrentMonthDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());

  const monthStart = startOfMonth(currentMonthDate);
  const monthEnd = endOfMonth(currentMonthDate);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = eachDayOfInterval({ start: startDate, end: endDate });

  const getHabitsForDay = (date: Date) => {
      const dateStr = format(date, 'yyyy-MM-dd');
      const d = startOfDay(date);
      const dayOfWeek = getDay(date); // 0 = Sunday
      const isSelectedToday = isSameDay(date, new Date());
      
      return habits.filter(h => {
          if (h.isArchived) return false;
          
          const start = h.startDate ? startOfDay(new Date(h.startDate)) : null;
          const end = h.endDate ? startOfDay(new Date(h.endDate)) : null;
          
          if (start && isBefore(d, start)) return false;
          if (end && isAfter(d, end)) return false;

          // 1. If explicitly completed on this date, ALWAYS show
          if (h.history && h.history[dateStr]?.completed) return true;

          // 2. Daily Habits with specific days assigned
          if (h.frequencyType === 'daily') {
              // Ensure frequencyDays exists and check if today is included
              return h.frequencyDays && h.frequencyDays.includes(dayOfWeek);
          }
          
          // 3. Weekly/Interval Habits (Flexible)
          if (h.frequencyType === 'weekly' || h.frequencyType === 'interval') {
              if (isSelectedToday && isSameDay(date, selectedDate)) {
                  return true; 
              }
              return false;
          }
          
          return false;
      });
  };

  const getTasksForDay = (date: Date) => {
      return tasks.filter(t => t.dueDate && isSameDay(new Date(t.dueDate), date) && !t.isDeleted);
  };

  const selectedDayTasks = getTasksForDay(selectedDate);
  const selectedDayHabits = getHabitsForDay(selectedDate);

  const getPriorityColor = (p: Priority) => {
    switch (p) {
      case Priority.High: return 'text-red-500';
      case Priority.Medium: return 'text-yellow-500';
      case Priority.Low: return 'text-blue-500';
      default: return 'text-slate-300 dark:text-slate-600';
    }
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 flex-1 overflow-hidden transition-colors">
      {/* Calendar Header */}
      <div className="min-h-14 pt-safe px-4 pb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 bg-white dark:bg-slate-900 transition-colors">
         <div className="flex items-center gap-3">
            <button onClick={onMenuClick} className="md:hidden text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 p-2 rounded-md transition-colors"><Menu size={20}/></button>
            {/* Compact Month Year format: Jan 26 */}
            <h1 className="text-xl font-bold text-slate-800 dark:text-white transition-colors">{format(currentMonthDate, 'MMM yy')}</h1>
            <div className="flex items-center gap-1 ml-4 bg-slate-100 dark:bg-slate-800 rounded-lg p-1 transition-colors">
                <button onClick={() => setCurrentMonthDate(subMonths(currentMonthDate, 1))} className="p-1 hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 rounded shadow-sm transition-colors"><ChevronLeft size={16}/></button>
                <button onClick={() => setCurrentMonthDate(addMonths(currentMonthDate, 1))} className="p-1 hover:bg-white dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 rounded shadow-sm transition-colors"><ChevronRight size={16}/></button>
            </div>
         </div>
         <div className="flex gap-2 items-center">
             <button onClick={() => { const now = new Date(); setCurrentMonthDate(now); setSelectedDate(now); }} className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
                 Today
             </button>
             
             {user ? (
                 <button 
                    onClick={onConnectGCal} 
                    disabled={isSyncing}
                    className="text-xs flex items-center gap-1 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-3 py-1.5 rounded-lg font-bold hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors disabled:opacity-50"
                 >
                     {isSyncing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12}/>} 
                     Sync
                 </button>
             ) : (
                <button onClick={onConnectGCal} className="text-xs flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-slate-600 px-3 py-1.5 rounded-lg font-bold hover:bg-slate-200 transition-colors">
                    Login to Sync
                </button>
             )}
         </div>
      </div>

      {/* Weekday Header */}
      <div className="grid grid-cols-7 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shrink-0 transition-colors">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} className="py-1 text-center text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">{d}</div>
          ))}
      </div>

      {/* Month Grid - Increased max height for more legible content space */}
      <div className="grid grid-cols-7 auto-rows-fr bg-slate-200 dark:bg-slate-800 gap-px border-b border-slate-200 dark:border-slate-800 overflow-y-auto custom-scrollbar" style={{ maxHeight: '60%' }}>
          {days.map(day => {
              const dayTasks = getTasksForDay(day);
              const dayHabits = getHabitsForDay(day);
              
              const isCurrentMonth = isSameMonth(day, monthStart);
              const isToday = isSameDay(day, new Date());
              const isSelected = isSameDay(day, selectedDate);

              return (
                  <div 
                    key={day.toString()} 
                    onClick={() => setSelectedDate(day)}
                    className={`
                        flex flex-col p-0.5 min-h-[70px] cursor-pointer transition-colors gap-0.5
                        ${isSelected ? 'bg-blue-50/50 dark:bg-blue-900/20' : isCurrentMonth ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800' : 'bg-slate-50/30 dark:bg-slate-950/30'}
                    `}
                  >
                      <div className="flex justify-center mb-0.5">
                          <div className={`
                              text-[10px] font-medium w-5 h-5 flex items-center justify-center rounded-full transition-colors
                              ${isSelected ? 'bg-blue-600 text-white shadow-md scale-110' : isToday ? 'bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300 font-bold' : isCurrentMonth ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400 dark:text-slate-600'}
                          `}>
                              {format(day, 'd')}
                          </div>
                      </div>
                      
                      {/* Compact Indicators for Grid */}
                      <div className="space-y-0.5 overflow-hidden flex-1">
                          {dayTasks.slice(0, 3).map(t => {
                              const isEvent = t.isEvent;
                              return (
                                  <div 
                                    key={t.id} 
                                    className={`
                                        text-[8px] px-1 rounded-sm truncate leading-tight
                                        ${isEvent 
                                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 border-l-2 border-purple-500' 
                                            : t.isCompleted 
                                                ? 'text-slate-400 dark:text-slate-500 line-through bg-slate-100 dark:bg-slate-800' 
                                                : 'text-slate-700 dark:text-slate-300 bg-blue-50/50 dark:bg-blue-900/30 border-l-2 border-blue-400 dark:border-blue-500'
                                        } pl-1
                                    `}
                                  >
                                      {t.title}
                                  </div>
                              );
                          })}
                          {dayHabits.slice(0, 2).map(h => (
                              <div key={h.id} className="text-[8px] px-1 rounded-sm truncate flex items-center gap-0.5 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 leading-tight" style={{ backgroundColor: `${h.color}15`, color: h.color }}>
                                  <span className="opacity-80 text-[6px]">{h.icon}</span>
                                  <span>{h.name}</span>
                              </div>
                          ))}
                          {(dayTasks.length + dayHabits.length) > 5 && (
                              <div className="text-[8px] text-slate-400 dark:text-slate-500 pl-1 leading-none">+{(dayTasks.length + dayHabits.length) - 5}</div>
                          )}
                      </div>
                  </div>
              );
          })}
      </div>

      {/* Selected Day List - Compact */}
      <div className="flex-1 overflow-y-auto custom-scrollbar bg-slate-50/50 dark:bg-slate-950 flex flex-col">
          <div className="sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-100 dark:border-slate-800 px-4 py-2 z-10 flex justify-between items-center shadow-sm">
              <h2 className="font-bold text-slate-800 dark:text-white flex items-center gap-2 text-sm">
                  <CalendarIcon size={16} className="text-blue-500" />
                  {format(selectedDate, 'EEE, MMM d')}
              </h2>
              <span className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-1.5 py-0.5 rounded-full">
                  {selectedDayTasks.length + selectedDayHabits.length} Items
              </span>
          </div>

          <div className="p-3 space-y-3">
              {/* Events & Tasks Mixed List */}
              {selectedDayTasks.length > 0 && (
                  <div className="space-y-1.5">
                      <h3 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide px-1">Schedule</h3>
                      
                      {/* Events (Classes) first - Compact */}
                      {selectedDayTasks.filter(t => t.isEvent).map(task => (
                          <div 
                            key={task.id}
                            onClick={() => onSelectTask(task.id)}
                            className="bg-white dark:bg-slate-900 p-0 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex overflow-hidden hover:shadow-md transition-all cursor-pointer group mb-1"
                          >
                              {/* Event Left Stripe */}
                              <div className="w-1 bg-purple-500 shrink-0"></div>
                              <div className="p-2 flex-1 flex flex-col gap-0.5">
                                  <div className="flex justify-between items-start">
                                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 line-clamp-1">{task.title}</span>
                                      <span className="text-[9px] font-medium text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-0 rounded-md">Event</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                      <div className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                                          <Clock size={10} className="text-purple-500" />
                                          {task.isAllDay ? 'All Day' : (
                                              <>
                                                {format(new Date(task.dueDate!), 'h:mm a')}
                                                {task.endDate && ` - ${format(new Date(task.endDate), 'h:mm a')}`}
                                              </>
                                          )}
                                      </div>
                                      {task.location && (
                                          <div className="flex items-center gap-1 text-[10px] text-slate-400">
                                              <MapPin size={10} /> {task.location.name}
                                          </div>
                                      )}
                                  </div>
                              </div>
                          </div>
                      ))}

                      {/* Tasks - Compact */}
                      {selectedDayTasks.filter(t => !t.isEvent).map(task => (
                          <div 
                            key={task.id}
                            onClick={() => onSelectTask(task.id)}
                            className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex items-start gap-2 hover:shadow-md transition-all cursor-pointer group"
                          >
                              <button 
                                  onClick={(e) => { e.stopPropagation(); onToggleTask(task.id); }}
                                  className={`mt-0.5 ${getPriorityColor(task.priority)}`}
                              >
                                  {task.isCompleted ? <CheckCircle2 size={16} className="text-slate-300 dark:text-slate-600" /> : <Circle size={16} />}
                              </button>
                              <div className="flex-1 min-w-0">
                                  <div className={`text-xs font-medium ${task.isCompleted ? 'text-slate-400 dark:text-slate-500 line-through' : 'text-slate-800 dark:text-slate-200'}`}>
                                      {task.title}
                                  </div>
                                  <div className="flex items-center gap-2 mt-1">
                                      {!task.isAllDay && (
                                          <div className="flex items-center gap-1 text-[9px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-1 py-0 rounded border border-slate-100 dark:border-slate-700 leading-none">
                                              <Clock size={8} /> {format(new Date(task.dueDate!), 'HH:mm')}
                                          </div>
                                      )}
                                      {task.listId !== 'inbox' && (
                                          <div className="flex items-center gap-1 text-[9px] text-slate-500 dark:text-slate-400 leading-none">
                                              <div className="w-1 h-1 rounded-full" style={{ backgroundColor: lists.find(l => l.id === task.listId)?.color || '#ccc' }} />
                                              {lists.find(l => l.id === task.listId)?.name}
                                          </div>
                                      )}
                                  </div>
                              </div>
                          </div>
                      ))}
                  </div>
              )}

              {/* Habits Section - Compact */}
              {selectedDayHabits.length > 0 && (
                  <div className="space-y-1.5">
                      <h3 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wide px-1">Habits</h3>
                      {selectedDayHabits.map(habit => {
                          const dateStr = format(selectedDate, 'yyyy-MM-dd');
                          const isCompleted = habit.history[dateStr]?.completed;
                          
                          return (
                              <div 
                                key={habit.id}
                                className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between hover:shadow-md transition-all"
                              >
                                  <div className="flex items-center gap-2">
                                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                          {habit.icon}
                                      </div>
                                      <div>
                                          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{habit.name}</div>
                                          <div className="text-[9px] text-slate-400 dark:text-slate-500 font-medium">
                                              {habit.quote || "Daily Goal"}
                                          </div>
                                      </div>
                                  </div>
                                  {isCompleted ? (
                                      <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/30 px-1.5 py-0.5 rounded-lg text-[9px] font-bold">
                                          <CheckCircle2 size={12} /> Done
                                      </div>
                                  ) : (
                                      <div className="text-slate-400 dark:text-slate-500 text-[9px] font-medium bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 rounded-lg">
                                          Pending
                                      </div>
                                  )}
                              </div>
                          )
                      })}
                  </div>
              )}

              {selectedDayTasks.length === 0 && selectedDayHabits.length === 0 && (
                  <div className="text-center py-10 flex flex-col items-center opacity-50">
                      <Target size={40} className="text-slate-300 dark:text-slate-600 mb-2" strokeWidth={1.5} />
                      <p className="text-slate-400 dark:text-slate-500 text-sm">No tasks or habits for this day.</p>
                  </div>
              )}
          </div>
      </div>
    </div>
  );
};

export default CalendarView;
