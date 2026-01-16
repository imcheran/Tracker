
import React, { useState, useEffect, useRef } from 'react';
import { Task, List, Habit, Priority } from '../types';
import { 
  format, eachDayOfInterval, 
  isSameMonth, isSameDay, addMonths, getDay, isBefore, 
  isAfter, addDays, endOfWeek, startOfWeek as dfStartOfWeek, startOfMonth as dfStartOfMonth, endOfMonth as dfEndOfMonth, 
  setHours, setMinutes, getHours, getMinutes, differenceInMinutes, isWithinInterval
} from 'date-fns';
import { 
  Menu, ChevronLeft, ChevronRight, RefreshCw, CheckCircle2, Circle, 
  Clock, Target, MapPin, Calendar as CalendarIcon, MoreHorizontal, Loader2, Plus
} from 'lucide-react';

// Helper functions 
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
  const timelineRef = useRef<HTMLDivElement>(null);

  const monthStart = startOfMonth(currentMonthDate);
  const monthEnd = endOfMonth(currentMonthDate);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = eachDayOfInterval({ start: startDate, end: endDate });

  // Scroll to current time on mount/date change
  useEffect(() => {
    if (timelineRef.current) {
        const now = new Date();
        // Scroll to around 8 AM or current time - 2 hours
        const hour = now.getHours();
        const scrollHour = Math.max(0, hour - 2);
        const scrollPosition = scrollHour * 60; // Assuming 60px per hour
        timelineRef.current.scrollTop = scrollPosition;
    }
  }, [selectedDate]);

  const getHabitsForDay = (date: Date) => {
      const dateStr = format(date, 'yyyy-MM-dd');
      const d = startOfDay(date);
      
      return habits.filter(h => {
          if (h.isArchived) return false;
          
          const start = h.startDate ? startOfDay(new Date(h.startDate)) : null;
          const end = h.endDate ? startOfDay(new Date(h.endDate)) : null;
          
          if (start && isBefore(d, start)) return false;
          if (end && isAfter(d, end)) return false;

          // If explicitly completed
          if (h.history[dateStr]?.completed) return true;

          // If Daily schedule matches
          if (h.frequencyType === 'daily') {
              const dayOfWeek = getDay(date); // 0=Sun
              return h.frequencyDays?.includes(dayOfWeek);
          }
          
          return false;
      });
  };

  const getTasksForDay = (date: Date) => {
      return tasks.filter(t => t.dueDate && isSameDay(new Date(t.dueDate), date) && !t.isDeleted);
  };

  const selectedDayTasks = getTasksForDay(selectedDate);
  const selectedDayHabits = getHabitsForDay(selectedDate);

  // Filter tasks for timeline (tasks with specific time) vs all-day/habits
  const timelineEvents = selectedDayTasks.filter(t => !t.isAllDay && t.dueDate);
  const allDayEvents = [...selectedDayTasks.filter(t => t.isAllDay), ...selectedDayHabits.map(h => ({ ...h, isHabit: true, title: h.name, id: h.id } as any))];

  const currentTime = new Date();
  const isTodaySelected = isSameDay(selectedDate, currentTime);
  const currentMinutes = getHours(currentTime) * 60 + getMinutes(currentTime);

  // Position helper for timeline events
  const getEventStyle = (task: Task) => {
      if (!task.dueDate) return {};
      const start = getHours(task.dueDate) * 60 + getMinutes(task.dueDate);
      const duration = task.duration || 60; // Default 60 mins
      const height = Math.max(duration, 30); // Min height 30px (30mins)

      // Simple overlap handling: offset by index if needed (basic implementation)
      // A robust implementation would calculate overlapping groups.
      // For now, we just use left/width.
      
      return {
          top: `${start}px`,
          height: `${height}px`,
          left: '60px', // Space for time labels
          right: '10px'
      };
  };

  return (
    <div className="h-full flex flex-col bg-zinc-950 text-zinc-100 flex-1 overflow-hidden transition-colors font-sans">
      {/* Calendar Header */}
      <div className="min-h-16 pt-safe px-4 pb-2 border-b border-zinc-800 flex items-center justify-between shrink-0 bg-zinc-950 z-20">
         <div className="flex items-center gap-3">
            <button onClick={onMenuClick} className="md:hidden text-zinc-400 hover:bg-zinc-800 p-2 rounded-full transition-colors"><Menu size={20}/></button>
            <div className="flex items-center gap-2 cursor-pointer hover:bg-zinc-900 px-2 py-1 rounded-lg transition-colors">
                <h1 className="text-xl font-bold text-zinc-100">{format(currentMonthDate, 'MMMM')}</h1>
                <ChevronRight size={16} className="text-zinc-500 rotate-90" />
            </div>
            
         </div>
         <div className="flex gap-3 items-center">
             <button onClick={() => { const now = new Date(); setCurrentMonthDate(now); setSelectedDate(now); }} className="p-2 hover:bg-zinc-800 rounded-full text-zinc-400 transition-colors" title="Go to Today">
                 <CalendarIcon size={20} />
             </button>
             <button onClick={() => setCurrentMonthDate(subMonths(currentMonthDate, 1))} className="p-2 hover:bg-zinc-800 rounded-full text-zinc-400 transition-colors"><ChevronLeft size={20}/></button>
             <button onClick={() => setCurrentMonthDate(addMonths(currentMonthDate, 1))} className="p-2 hover:bg-zinc-800 rounded-full text-zinc-400 transition-colors"><ChevronRight size={20}/></button>
             
             {user ? (
                 <button onClick={onConnectGCal} disabled={isSyncing} className="w-8 h-8 flex items-center justify-center bg-zinc-800 rounded-full text-zinc-400 hover:bg-zinc-700 transition-colors">
                     {isSyncing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16}/>}
                 </button>
             ) : null}

             <div className="w-8 h-8 rounded-full overflow-hidden border border-zinc-700">
                {user?.photoURL ? <img src={user.photoURL} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-zinc-800 flex items-center justify-center text-zinc-500 text-xs font-bold">You</div>}
             </div>
         </div>
      </div>

      {/* Weekday Header */}
      <div className="grid grid-cols-7 border-b border-zinc-800 bg-zinc-950 shrink-0">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} className="py-3 text-center text-[10px] font-medium text-zinc-500 uppercase tracking-wider">{d}</div>
          ))}
      </div>

      {/* Month Grid */}
      <div className="grid grid-cols-7 auto-rows-fr bg-zinc-950 gap-[1px] border-b border-zinc-800 overflow-y-auto custom-scrollbar" style={{ maxHeight: '45%' }}>
          {days.map(day => {
              const dayTasks = getTasksForDay(day);
              const dayHabits = getHabitsForDay(day);
              const isCurrentMonth = isSameMonth(day, monthStart);
              const isToday = isSameDay(day, new Date());
              const isSelected = isSameDay(day, selectedDate);
              const totalItems = dayTasks.length + dayHabits.length;

              return (
                  <div 
                    key={day.toString()} 
                    onClick={() => setSelectedDate(day)}
                    className={`
                        flex flex-col p-1 min-h-[90px] cursor-pointer transition-colors relative border-r border-b border-zinc-900
                        ${isSelected ? 'bg-blue-900/10' : 'bg-zinc-950 hover:bg-zinc-900'}
                    `}
                  >
                      <div className="flex justify-center mb-1 mt-1">
                          <div className={`
                              text-xs font-semibold w-7 h-7 flex items-center justify-center rounded-full transition-all
                              ${isToday ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/50' : isSelected ? 'bg-zinc-800 text-zinc-100' : isCurrentMonth ? 'text-zinc-300' : 'text-zinc-600'}
                          `}>
                              {format(day, 'd')}
                          </div>
                      </div>
                      
                      {/* Compact Chips for Grid */}
                      <div className="flex flex-col gap-1 px-0.5 overflow-hidden">
                          {/* Limit shown items */}
                          {[...dayTasks, ...dayHabits].slice(0, 4).map((item: any) => {
                               const isHabit = !item.dueDate; // Rough check
                               const isEvent = item.isEvent;
                               return (
                                  <div 
                                    key={item.id} 
                                    className={`
                                        h-1.5 rounded-full w-full mb-0.5
                                        ${isEvent 
                                            ? 'bg-sky-500' 
                                            : isHabit 
                                                ? 'bg-emerald-500' 
                                                : item.isCompleted ? 'bg-zinc-700' : 'bg-blue-500'}
                                    `}
                                  />
                               );
                          })}
                          {/* Text labels if enough space or few items */}
                          {[...dayTasks, ...dayHabits].slice(0, 3).map((item: any) => (
                              <div key={`txt-${item.id}`} className={`text-[9px] px-1.5 py-0.5 rounded-sm truncate ${item.isEvent ? 'bg-sky-900/50 text-sky-200' : item.priority ? 'bg-blue-900/30 text-blue-300' : 'bg-zinc-800 text-zinc-400'}`}>
                                  {item.title || item.name}
                              </div>
                          ))}
                      </div>
                  </div>
              );
          })}
      </div>

      {/* Selected Day Timeline View */}
      <div className="flex-1 flex flex-col min-h-0 bg-black relative">
          {/* Timeline Header (Selected Date) */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800 bg-zinc-950 z-10 sticky top-0">
               <div className="flex flex-col">
                   <span className="text-xs font-bold text-blue-500 uppercase">{format(selectedDate, 'EEE')}</span>
                   <div className="flex items-baseline gap-2">
                       <span className="text-2xl font-bold text-white">{format(selectedDate, 'd')}</span>
                       {isSameDay(selectedDate, new Date()) && <span className="text-xs text-zinc-500 font-medium">Today</span>}
                   </div>
               </div>
               
               <div className="flex gap-2">
                   {allDayEvents.length > 0 && (
                       <div className="flex gap-1">
                           {allDayEvents.map(e => (
                               <div key={e.id} className="px-2 py-1 bg-emerald-900/30 border border-emerald-800 text-emerald-400 text-xs rounded font-medium">
                                   {e.title}
                               </div>
                           ))}
                       </div>
                   )}
               </div>
          </div>

          {/* Timeline Body */}
          <div ref={timelineRef} className="flex-1 overflow-y-auto custom-scrollbar relative bg-black">
               {/* Current Time Indicator */}
               {isTodaySelected && (
                   <div 
                      className="absolute left-0 right-0 border-t-2 border-red-500 z-30 pointer-events-none flex items-center"
                      style={{ top: `${currentMinutes}px` }}
                   >
                       <div className="w-2.5 h-2.5 bg-red-500 rounded-full -ml-1.5 -mt-[1px]"></div>
                   </div>
               )}

               {/* Hour Grid */}
               {Array.from({ length: 24 }).map((_, i) => (
                   <div key={i} className="h-[60px] border-b border-zinc-900 flex relative group">
                       <div className="w-[50px] text-right pr-3 text-[10px] text-zinc-600 font-medium pt-1 -mt-2 shrink-0">
                           {i === 0 ? '' : format(setHours(new Date(), i), 'HH:mm')}
                       </div>
                       <div className="flex-1 relative">
                           {/* Add button placeholder on hover */}
                           <div className="hidden group-hover:flex absolute inset-0 items-center justify-center bg-zinc-900/30 cursor-pointer">
                                <Plus size={16} className="text-zinc-600"/>
                           </div>
                       </div>
                   </div>
               ))}

               {/* Timeline Events */}
               {timelineEvents.map(task => {
                   const style = getEventStyle(task);
                   return (
                       <div 
                           key={task.id}
                           onClick={() => onSelectTask(task.id)}
                           className={`
                               absolute rounded-lg p-2 border-l-4 text-xs font-medium cursor-pointer shadow-lg hover:brightness-110 transition-all overflow-hidden z-10
                               ${task.isEvent ? 'bg-sky-800/80 border-sky-500 text-white' : 'bg-zinc-800/90 border-blue-500 text-zinc-200'}
                           `}
                           style={style as any}
                       >
                           <div className="font-bold truncate">{task.title}</div>
                           {task.description && <div className="text-white/60 truncate text-[10px]">{task.description}</div>}
                           {task.location && <div className="text-white/50 truncate text-[9px] flex items-center gap-1 mt-0.5"><MapPin size={8}/> {task.location.name}</div>}
                       </div>
                   )
               })}
          </div>

          {/* FAB for quick add on timeline */}
          <div className="absolute bottom-6 right-6 z-40">
              <button 
                onClick={() => { /* Trigger add task with selected date */ }}
                className="w-14 h-14 bg-zinc-300 hover:bg-white text-black rounded-xl shadow-xl flex items-center justify-center transition-all"
              >
                  <Plus size={28} />
              </button>
          </div>
      </div>
    </div>
  );
};

export default CalendarView;
