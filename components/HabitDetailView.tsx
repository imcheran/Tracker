
import React, { useState } from 'react';
import { Habit } from '../types';
import { 
  X, Calendar as CalendarIcon, MoreVertical, Edit2, Trash2, 
  ChevronLeft, ChevronRight, CheckCircle2, Trophy, Flame, CalendarDays, Share2, Medal
} from 'lucide-react';
import { 
  format, eachDayOfInterval, 
  isSameMonth, isSameDay, addMonths 
} from 'date-fns';
import HabitFormSheet from './HabitFormSheet';
import HabitShareModal from './HabitShareModal';

// Helper functions for date-fns members reported as missing
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const subMonths = (date: Date, n: number) => addMonths(date, -n);
const parseISO = (dateStr: string) => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
};

interface HabitDetailViewProps {
  habit: Habit;
  onClose: () => void;
  onToggleCheck: (dateStr: string) => void;
  onEdit: (habit: Habit) => void;
  onDelete: (habitId: string) => void;
}

const HabitDetailView: React.FC<HabitDetailViewProps> = ({ 
    habit, onClose, onToggleCheck, onEdit, onDelete 
}) => {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showMenu, setShowMenu] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  const calculateStats = () => {
      // Get all completed dates sorted
      const dates = Object.keys(habit.history)
          .filter(d => habit.history[d].completed)
          .sort()
          .map(d => ({ str: d, date: parseISO(d) }));
      
      let currentStreak = 0;
      let bestStreak = 0;
      let totalDays = dates.length;

      if (dates.length > 0) {
          // Current Streak Logic
          const today = new Date();
          const todayStr = format(today, 'yyyy-MM-dd');
          
          let d = new Date();
          let streak = 0;
          
          // Check if today is completed or not checked yet (allow 1 day gap if today not checked?)
          if (!habit.history[todayStr]?.completed) {
              d.setDate(d.getDate() - 1);
          }
          
          while (true) {
              const dStr = format(d, 'yyyy-MM-dd');
              if (habit.history[dStr]?.completed) {
                  streak++;
                  d.setDate(d.getDate() - 1);
              } else {
                  break;
              }
          }
          currentStreak = streak;

          // Best Streak Logic
          let tempStreak = 0;
          let prevTime = 0;
          
          // Iterate sorted dates
          dates.forEach((item, index) => {
              const itemTime = item.date.getTime();
              
              if (index === 0) {
                  tempStreak = 1;
              } else {
                  // Check if this date is 1 day after prevTime
                  const diff = itemTime - prevTime;
                  // 1 day in ms approx 86400000, allowing slight variance for DST
                  const oneDay = 24 * 60 * 60 * 1000; 
                  
                  if (diff <= oneDay + 3600000 && diff >= oneDay - 3600000) {
                      tempStreak++;
                  } else {
                      tempStreak = 1;
                  }
              }
              if (tempStreak > bestStreak) bestStreak = tempStreak;
              prevTime = itemTime;
          });
      }

      return { currentStreak, totalDays, bestStreak };
  };

  const { currentStreak, totalDays, bestStreak } = calculateStats();

  const renderCalendar = () => {
      const monthStart = startOfMonth(currentMonth);
      const monthEnd = endOfMonth(currentMonth);
      const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
      
      // Pad start
      const startDay = monthStart.getDay(); // 0 is Sunday
      const padding = Array.from({ length: startDay === 0 ? 6 : startDay - 1 }).map((_, i) => i); // Mon start

      return (
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-slate-100">
              <div className="flex items-center justify-between mb-4">
                  <span className="font-bold text-slate-800 text-lg">{format(currentMonth, 'MMMM yyyy')}</span>
                  <div className="flex gap-1 bg-slate-100 rounded-lg p-0.5">
                      <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="p-1 hover:bg-white rounded-md text-slate-500 shadow-sm transition-all"><ChevronLeft size={20}/></button>
                      <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="p-1 hover:bg-white rounded-md text-slate-500 shadow-sm transition-all"><ChevronRight size={20}/></button>
                  </div>
              </div>
              <div className="grid grid-cols-7 text-center mb-3">
                  {['M','T','W','T','F','S','S'].map(d => (
                      <div key={d} className="text-xs font-black text-slate-300 py-1">{d}</div>
                  ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                  {padding.map(i => <div key={`pad-${i}`} />)}
                  {days.map((day, idx) => {
                      const dateStr = format(day, 'yyyy-MM-dd');
                      const isCompleted = habit.history[dateStr]?.completed;
                      const isToday = isSameDay(day, new Date());
                      
                      return (
                          <button
                              key={dateStr}
                              onClick={() => onToggleCheck(dateStr)}
                              className={`
                                  aspect-square rounded-xl flex items-center justify-center text-sm font-bold transition-all relative
                                  ${isCompleted 
                                    ? 'text-white shadow-md transform scale-105' 
                                    : isToday 
                                        ? 'bg-slate-100 text-slate-900 border-2 border-slate-300' 
                                        : 'text-slate-400 hover:bg-slate-50'
                                  }
                              `}
                              style={{ backgroundColor: isCompleted ? habit.color : undefined }}
                          >
                              {format(day, 'd')}
                              {isToday && !isCompleted && <div className="absolute -bottom-1 w-1 h-1 bg-slate-400 rounded-full"/>}
                          </button>
                      );
                  })}
              </div>
          </div>
      );
  };

  return (
    <div className="h-full flex flex-col bg-slate-50 overflow-hidden">
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-4 bg-white border-b border-slate-100 shrink-0 z-10">
          <button onClick={onClose} className="p-2 -ml-2 text-slate-500 hover:bg-slate-50 rounded-full">
              <ChevronLeft size={24} />
          </button>
          <div className="flex items-center gap-2 overflow-hidden px-2">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-lg shrink-0" style={{ backgroundColor: `${habit.color}20` }}>
                  {habit.icon}
              </div>
              <span className="font-bold text-slate-800 truncate">{habit.name}</span>
          </div>
          <div className="relative shrink-0">
              <button onClick={() => setShowMenu(!showMenu)} className="p-2 -mr-2 text-slate-500 hover:bg-slate-50 rounded-full">
                  <MoreVertical size={24} />
              </button>
              {showMenu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)}/>
                    <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-xl border border-slate-100 z-20 py-1 animate-in zoom-in-95">
                        <button 
                            onClick={() => { setShowShareModal(true); setShowMenu(false); }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm font-medium text-slate-700 flex items-center gap-3"
                        >
                            <Share2 size={16} /> Share Progress
                        </button>
                        <button 
                            onClick={() => { setIsEditing(true); setShowMenu(false); }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm font-medium text-slate-700 flex items-center gap-3"
                        >
                            <Edit2 size={16} /> Edit Habit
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

      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-6">
          {/* Stats Cards Row */}
          <div className="grid grid-cols-3 gap-3">
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-1">
                  <div className="w-8 h-8 rounded-full bg-orange-50 text-orange-500 flex items-center justify-center mb-1">
                      <Flame size={16} fill="currentColor" />
                  </div>
                  <div className="text-xl font-black text-slate-800">{currentStreak}</div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Current</div>
              </div>
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-1">
                  <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mb-1">
                      <Trophy size={16} fill="currentColor" />
                  </div>
                  <div className="text-xl font-black text-slate-800">{totalDays}</div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Total</div>
              </div>
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-1">
                  <div className="w-8 h-8 rounded-full bg-purple-50 text-purple-500 flex items-center justify-center mb-1">
                      <Medal size={16} fill="currentColor" />
                  </div>
                  <div className="text-xl font-black text-slate-800">{bestStreak}</div>
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Best</div>
              </div>
          </div>

          {/* Calendar */}
          <div>
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2 px-1">
                  <CalendarDays size={18} className="text-slate-400"/> Calendar History
              </h3>
              {renderCalendar()}
          </div>

          {/* Quote */}
          {habit.quote && (
              <div className="bg-white p-6 rounded-3xl text-center border border-slate-100 shadow-sm mx-1">
                  <p className="text-slate-500 italic font-medium">"{habit.quote}"</p>
              </div>
          )}
      </div>

      <HabitFormSheet 
          isOpen={isEditing} 
          onClose={() => setIsEditing(false)}
          onSave={(updated) => { onEdit(updated); setIsEditing(false); }}
          initialData={habit}
      />

      <HabitShareModal 
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          habit={habit}
      />
    </div>
  );
};

export default HabitDetailView;
