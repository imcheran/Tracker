
import React, { useState, useMemo } from 'react';
import { Habit } from '../types';
import { 
  Plus, ChevronRight, Check, Bell, Clock, User
} from 'lucide-react';
import { format, addDays, startOfWeek, isSameDay, isToday } from 'date-fns';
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
  user?: any;
}

const HabitView: React.FC<HabitViewProps> = React.memo(({ 
    habits, onToggleHabit, onUpdateHabit, onAddHabit, onDeleteHabit, onMenuClick, onOpenStats, user
}) => {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(null);
  const [showAddSheet, setShowAddSheet] = useState(false);

  // Generate 7 days starting from start of this week (or centered around selected)
  const calendarDays = useMemo(() => {
      const start = startOfWeek(selectedDate, { weekStartsOn: 1 }); // Monday start
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selectedDate]);

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');

  // Filter habits active for the selected date
  const todaysHabits = useMemo(() => {
      return habits.filter(h => !h.isArchived);
  }, [habits]);

  // Helper to calculate simple streak for display
  const getStreak = (habit: Habit) => {
      let streak = 0;
      const dates = Object.keys(habit.history || {})
          .filter(d => habit.history[d].completed)
          .sort((a, b) => b.localeCompare(a)); // Descending
      
      if (dates.length === 0) return 0;

      // Simple check: count consecutive days backwards from today/yesterday
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      let currentCheck = new Date();
      if (!habit.history[todayStr]?.completed) {
          currentCheck.setDate(currentCheck.getDate() - 1);
      }
      
      while (true) {
          const dStr = format(currentCheck, 'yyyy-MM-dd');
          if (habit.history[dStr]?.completed) {
              streak++;
              currentCheck.setDate(currentCheck.getDate() - 1);
          } else {
              break;
          }
      }
      return streak;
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

  const getGreeting = () => {
      const hour = new Date().getHours();
      if (hour < 12) return 'Morning';
      if (hour < 18) return 'Afternoon';
      return 'Evening';
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-[#FDFDFC] dark:bg-slate-950 font-sans relative overflow-hidden">
        
        {/* Header Section */}
        <div className="px-6 pt-safe mt-6 pb-2 flex justify-between items-start">
            <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {getGreeting()}, {user?.displayName ? user.displayName.split(' ')[0] : 'Guest'}
                </h1>
                <p className="text-slate-500 dark:text-slate-400 mt-1 font-medium">
                    {format(new Date(), 'EEEE, d MMMM, yyyy')}
                </p>
            </div>
            <div onClick={onMenuClick} className="w-12 h-12 rounded-full overflow-hidden border-2 border-white dark:border-slate-800 shadow-sm bg-slate-200 cursor-pointer">
                {user?.photoURL ? (
                    <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <User size={24} />
                    </div>
                )}
            </div>
        </div>

        {/* Calendar Strip */}
        <div className="px-4 py-6">
            <div className="flex justify-between items-center bg-white dark:bg-slate-900/50 p-1 rounded-[2rem] shadow-sm border border-slate-100 dark:border-slate-800">
                {calendarDays.map(day => {
                    const isSelected = isSameDay(day, selectedDate);
                    return (
                        <button 
                            key={day.toString()}
                            onClick={() => setSelectedDate(day)}
                            className={`
                                flex flex-col items-center justify-center w-11 h-14 rounded-full transition-all duration-300
                                ${isSelected 
                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-lg scale-105' 
                                    : 'text-slate-400 dark:text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }
                            `}
                        >
                            <span className="text-[10px] font-medium mb-0.5">{format(day, 'EEE')}</span>
                            <span className="text-sm font-bold">{format(day, 'd')}</span>
                        </button>
                    );
                })}
            </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar px-6 pb-28">
            
            {/* Reminder Banner */}
            <div className="bg-[#FFE4D6] dark:bg-orange-900/20 rounded-[2rem] p-6 mb-8 relative overflow-hidden group cursor-pointer transition-transform hover:scale-[1.02]">
                <div className="relative z-10 pr-12">
                    <h3 className="text-lg font-bold text-[#4A3B32] dark:text-orange-100 mb-2">Set the reminder</h3>
                    <p className="text-xs text-[#8C7A6E] dark:text-orange-200/70 mb-4 leading-relaxed max-w-[200px]">
                        Never miss your routine! Set a reminder to stay on track.
                    </p>
                    <button className="bg-[#5D4037] dark:bg-orange-800 text-white text-xs font-bold px-5 py-2.5 rounded-full shadow-lg shadow-orange-900/10">
                        Set Now
                    </button>
                </div>
                
                {/* Decorative Bell */}
                <div className="absolute right-[-10px] top-1/2 -translate-y-1/2 rotate-12 group-hover:rotate-0 transition-transform duration-500">
                    <Bell size={80} className="text-orange-500 fill-orange-500 drop-shadow-xl opacity-90" />
                    {/* Sound waves */}
                    <div className="absolute top-0 right-10 w-full h-full animate-pulse-slow opacity-50">
                         <div className="absolute right-full top-2 w-2 h-6 bg-orange-400 rounded-full -rotate-45" />
                         <div className="absolute right-full bottom-6 w-2 h-4 bg-orange-400 rounded-full rotate-45" />
                    </div>
                </div>
            </div>

            {/* Daily Routine Header */}
            <div className="flex justify-between items-end mb-6">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Daily routine</h2>
                <button onClick={onOpenStats} className="text-xs font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors mb-1">
                    See all
                </button>
            </div>

            {/* Timeline List */}
            <div className="relative pl-4">
                {/* Dashed Timeline Line */}
                <div className="absolute left-[23px] top-4 bottom-10 w-px border-l-2 border-dashed border-slate-200 dark:border-slate-800" />

                <div className="space-y-6">
                    {todaysHabits.map((habit) => {
                        const isCompleted = habit.history?.[selectedDateStr]?.completed;
                        const streak = getStreak(habit);
                        
                        return (
                            <div key={habit.id} className="relative flex items-center gap-5 group">
                                {/* Checkbox Connector */}
                                <div className="relative z-10 bg-[#FDFDFC] dark:bg-slate-950 py-2">
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); onToggleHabit(habit.id, selectedDateStr); }}
                                        className={`
                                            w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all duration-300
                                            ${isCompleted 
                                                ? 'bg-orange-500 border-orange-500 text-white shadow-md shadow-orange-500/30' 
                                                : 'border-slate-300 dark:border-slate-600 hover:border-orange-400 bg-white dark:bg-slate-900'
                                            }
                                        `}
                                    >
                                        {isCompleted && <Check size={14} strokeWidth={3} />}
                                    </button>
                                </div>

                                {/* Card */}
                                <div 
                                    onClick={() => setSelectedHabit(habit)}
                                    className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800 flex items-center justify-between cursor-pointer hover:shadow-md transition-all active:scale-[0.98]"
                                >
                                    <div className="flex items-center gap-4">
                                        <div 
                                            className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl transition-colors"
                                            style={{ backgroundColor: `${habit.color}20` }}
                                        >
                                            {habit.icon}
                                        </div>
                                        <div>
                                            <h3 className={`font-bold text-base transition-colors ${isCompleted ? 'text-slate-400 line-through decoration-2 decoration-orange-500/30' : 'text-slate-800 dark:text-white'}`}>
                                                {habit.name}
                                            </h3>
                                            <p className="text-xs text-slate-400 font-medium mt-0.5">
                                                Streak {streak} days
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-col items-end gap-1">
                                        <div className="flex items-center gap-1 text-slate-400">
                                            <Clock size={12} />
                                            <span className="text-xs font-bold">{habit.targetValue ? `${habit.targetValue} ${habit.unit || ''}` : '5 min'}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    
                    {todaysHabits.length === 0 && (
                        <div className="text-center py-8 opacity-50 pl-4">
                            <p className="text-slate-400 text-sm">No habits for today</p>
                        </div>
                    )}
                </div>
            </div>
        </div>

        {/* FAB */}
        <div className="absolute bottom-8 right-6 z-30">
            <button 
                onClick={() => setShowAddSheet(true)}
                className="w-16 h-16 bg-[#5D4037] dark:bg-white text-white dark:text-slate-900 rounded-[24px] shadow-2xl flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
            >
                <Plus size={32} />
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
