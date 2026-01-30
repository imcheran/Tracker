
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Habit } from '../types';
import { 
  Plus, BarChart2, ChevronLeft, ChevronRight, Check, MoreVertical, Calendar as CalendarIcon,
  Filter
} from 'lucide-react';
import { format, addDays, subDays, startOfWeek, endOfWeek, eachDayOfInterval, isSameDay, isToday } from 'date-fns';
import HabitFormSheet from './HabitFormSheet';
import HabitDetailView from './HabitDetailView';

interface HabitViewProps {
  habits: Habit[];
  onToggleHabit: (id: string, date: string) => void;
  onUpdateHabit: (habit: Habit) => void;
  onAddHabit: (habit: Habit) => void;
  onDeleteHabit: (id: string) => void;
  onMenuClick?: () => void;
  onOpenStats: () => void;
}

const HabitView: React.FC<HabitViewProps> = React.memo(({ 
    habits, onToggleHabit, onUpdateHabit, onAddHabit, onDeleteHabit, onMenuClick, onOpenStats 
}) => {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(null);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');

  // Ensure history exists to prevent crashes
  const safeHabits = useMemo(() => habits.map(h => ({
      ...h,
      history: h.history || {}
  })), [habits]);

  const weekStart = startOfWeek(selectedDate, { weekStartsOn: 0 });
  const weekDays = eachDayOfInterval({
      start: weekStart,
      end: endOfWeek(selectedDate, { weekStartsOn: 0 })
  });

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');

  // Filter habits active for the selected date (basic logic: created before or on date)
  // And matches frequency if needed (simple check for now)
  const todaysHabits = safeHabits.filter(h => {
      if (h.isArchived) return false;
      // You could add logic here to hide habits not scheduled for today
      // e.g. if (h.frequencyType === 'daily' && !h.frequencyDays.includes(selectedDate.getDay())) return false;
      return true;
  });

  const handlePrev = () => {
      if (viewMode === 'daily') setSelectedDate(subDays(selectedDate, 1));
      else setSelectedDate(subDays(selectedDate, 7));
  };

  const handleNext = () => {
      if (viewMode === 'daily') setSelectedDate(addDays(selectedDate, 1));
      else setSelectedDate(addDays(selectedDate, 7));
  };

  if (selectedHabit) {
      return (
          <HabitDetailView 
              habit={selectedHabit}
              onClose={() => setSelectedHabit(null)}
              onToggleCheck={(date) => onToggleHabit(selectedHabit.id, date)}
              onEdit={onUpdateHabit}
              onDelete={onDeleteHabit}
          />
      );
  }

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-950 font-sans overflow-hidden">
        {/* Header */}
        <div className="min-h-16 pt-safe flex items-center justify-between px-4 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0 z-10">
            <div className="flex items-center gap-3">
                {onMenuClick && (
                    <button onClick={onMenuClick} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                        <Filter size={20} />
                    </button>
                )}
                <h1 className="text-xl font-bold text-slate-800 dark:text-white">Habits</h1>
            </div>
            <button onClick={onOpenStats} className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
                <BarChart2 size={20} />
            </button>
        </div>

        {/* Calendar Strip */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 pb-2 shadow-sm z-10">
            <div className="flex items-center justify-between px-4 py-2">
                <span className="text-sm font-bold text-slate-800 dark:text-white">{format(selectedDate, 'MMMM yyyy')}</span>
                <div className="flex gap-1">
                    <button onClick={handlePrev} className="p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"><ChevronLeft size={20}/></button>
                    <button onClick={() => setSelectedDate(new Date())} className="text-xs font-bold px-2 text-blue-600">Today</button>
                    <button onClick={handleNext} className="p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"><ChevronRight size={20}/></button>
                </div>
            </div>
            <div className="flex justify-between px-2">
                {weekDays.map(day => {
                    const isSelected = isSameDay(day, selectedDate);
                    const isTodayDate = isToday(day);
                    return (
                        <button 
                            key={day.toString()}
                            onClick={() => setSelectedDate(day)}
                            className={`flex flex-col items-center justify-center w-10 h-14 rounded-2xl transition-all ${isSelected ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-md scale-105' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                        >
                            <span className="text-[10px] font-bold uppercase mb-0.5">{format(day, 'EEE')}</span>
                            <span className={`text-sm font-bold ${isTodayDate && !isSelected ? 'text-blue-500' : ''}`}>{format(day, 'd')}</span>
                            {isTodayDate && !isSelected && <div className="w-1 h-1 bg-blue-500 rounded-full mt-0.5" />}
                        </button>
                    );
                })}
            </div>
        </div>

        {/* Habit List */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3">
            {todaysHabits.length === 0 && (
                <div className="text-center py-10 opacity-50">
                    <div className="w-16 h-16 bg-slate-200 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">🌿</div>
                    <p className="font-bold text-slate-500">No habits yet</p>
                    <button onClick={() => setShowAddSheet(true)} className="text-blue-500 text-sm font-bold mt-2">Create one</button>
                </div>
            )}

            {todaysHabits.map(habit => {
                const isCompleted = habit.history?.[selectedDateStr]?.completed;
                
                return (
                    <div 
                        key={habit.id}
                        onClick={() => setSelectedHabit(habit)}
                        className={`group bg-white dark:bg-slate-900 p-4 rounded-2xl border transition-all cursor-pointer flex items-center gap-4 ${isCompleted ? 'border-transparent shadow-sm opacity-80' : 'border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-md'}`}
                        style={{ backgroundColor: isCompleted ? `${habit.color}10` : undefined }}
                    >
                        <button 
                            onClick={(e) => { e.stopPropagation(); onToggleHabit(habit.id, selectedDateStr); }}
                            className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl transition-transform active:scale-90 ${isCompleted ? 'bg-transparent' : 'bg-slate-50 dark:bg-slate-800'}`}
                            style={{ 
                                backgroundColor: isCompleted ? habit.color : undefined,
                                color: isCompleted ? '#fff' : undefined 
                            }}
                        >
                            {isCompleted ? <Check size={24} strokeWidth={3} /> : habit.icon}
                        </button>
                        
                        <div className="flex-1 min-w-0">
                            <h3 className={`font-bold text-base truncate transition-colors ${isCompleted ? 'text-slate-500 dark:text-slate-400 line-through' : 'text-slate-800 dark:text-slate-100'}`}>
                                {habit.name}
                            </h3>
                            <div className="flex items-center gap-2 mt-1">
                                <span className="text-xs font-medium text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-center min-w-[60px]">
                                    {habit.frequencyType === 'daily' ? 'Daily' : `${habit.frequencyCount}x / week`}
                                </span>
                                {habit.targetValue && (
                                    <span className="text-xs font-medium text-slate-400">
                                        Goal: {habit.targetValue} {habit.unit}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="text-slate-300 dark:text-slate-600 group-hover:text-slate-400 dark:group-hover:text-slate-500">
                            <MoreVertical size={20} />
                        </div>
                    </div>
                );
            })}
        </div>

        {/* FAB */}
        <div className="absolute bottom-6 right-6 z-20">
            <button 
                onClick={() => setShowAddSheet(true)}
                className="w-14 h-14 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl shadow-xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
            >
                <Plus size={28} />
            </button>
        </div>

        <HabitFormSheet 
            isOpen={showAddSheet}
            onClose={() => setShowAddSheet(false)}
            onSave={(habit) => { onAddHabit(habit); setShowAddSheet(false); }}
        />
    </div>
  );
});

export default HabitView;
