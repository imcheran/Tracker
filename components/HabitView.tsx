
import React, { useState, useMemo } from 'react';
import { Habit } from '../types';
import { 
  Plus, ChevronRight, Check, Bell, Clock, User, Star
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

const LandscapeBackground = () => (
    <div className="absolute top-0 left-0 right-0 h-[300px] pointer-events-none overflow-hidden select-none opacity-40 dark:opacity-60">
        <svg viewBox="0 0 800 300" className="w-full h-full preserve-3d object-cover" preserveAspectRatio="none">
            {/* Hills */}
            <path d="M0 300 Q 200 200 400 250 T 800 220 V 300 H 0 Z" fill="#1a1a1a" />
            <path d="M0 300 Q 150 250 300 280 T 600 240 T 800 280 V 300 H 0 Z" fill="#111111" />
            
            {/* Birds */}
            <g className="animate-pulse-slow">
                <path d="M300 100 Q 310 90 320 100 Q 330 90 340 100" fill="none" stroke="#d4af37" strokeWidth="2" strokeLinecap="round" />
                <path d="M350 130 Q 360 120 370 130 Q 380 120 390 130" fill="none" stroke="#d4af37" strokeWidth="2" strokeLinecap="round" opacity="0.6"/>
            </g>

            {/* Trees */}
            <circle cx="100" cy="240" r="15" fill="#10b981" opacity="0.8" />
            <circle cx="115" cy="230" r="10" fill="#059669" opacity="0.8" />
            <circle cx="650" cy="250" r="12" fill="#10b981" opacity="0.8" />
            <circle cx="780" cy="240" r="18" fill="#10b981" opacity="0.8" />
        </svg>
    </div>
);

const HabitCard: React.FC<{
    habit: Habit;
    dateStr: string;
    onToggle: () => void;
    onClick: () => void;
}> = ({ habit, dateStr, onToggle, onClick }) => {
    const isCompleted = habit.history?.[dateStr]?.completed;
    
    return (
        <div 
            onClick={onClick}
            className="flex-1 bg-[#222222] dark:bg-[#1a1a1a] p-5 rounded-[2rem] shadow-sm border border-transparent hover:border-slate-800 flex items-center justify-between cursor-pointer transition-all active:scale-[0.98] mb-4"
        >
            <div className="flex items-center gap-5 overflow-hidden">
                <div 
                    className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shadow-lg shrink-0"
                    style={{ backgroundColor: `${habit.color}15`, color: habit.color }}
                >
                    {habit.icon}
                </div>
                <div className="min-w-0 flex-1">
                    <h3 className={`font-bold text-lg text-white transition-colors truncate ${isCompleted ? 'opacity-40 line-through' : ''}`}>
                        {habit.name}
                    </h3>
                    <div className="flex items-center gap-1 mt-1 text-xs font-bold text-slate-500 uppercase tracking-widest">
                        <Star size={12} className="text-orange-400 fill-orange-400" />
                        <span>New</span>
                    </div>
                </div>
            </div>

            <button 
                onClick={(e) => { e.stopPropagation(); onToggle(); }}
                className={`
                    w-8 h-8 rounded-full border-2 flex items-center justify-center transition-all duration-300 shrink-0
                    ${isCompleted 
                        ? 'bg-blue-500 border-blue-500 text-white' 
                        : 'border-slate-700 hover:border-blue-400'
                    }
                `}
            >
                {isCompleted && <Check size={16} strokeWidth={4} />}
            </button>
        </div>
    );
};

const HabitView: React.FC<HabitViewProps> = React.memo(({ 
    habits, onToggleHabit, onUpdateHabit, onAddHabit, onDeleteHabit, onMenuClick, onOpenStats, user
}) => {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(null);
  const [showAddSheet, setShowAddSheet] = useState(false);

  const calendarDays = useMemo(() => {
      const start = startOfWeek(selectedDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [selectedDate]);

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');

  const groupedHabits = useMemo(() => {
      const active = habits.filter(h => !h.isArchived);
      return {
          Morning: active.filter(h => h.section === 'Morning'),
          Afternoon: active.filter(h => h.section === 'Afternoon'),
          Night: active.filter(h => h.section === 'Night'),
          Anytime: active.filter(h => !h.section || h.section === 'Others')
      };
  }, [habits]);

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
    <div className="flex-1 h-full flex flex-col bg-[#111111] font-sans relative overflow-hidden text-white">
        <LandscapeBackground />
        
        {/* Header */}
        <div className="px-6 pt-safe mt-6 pb-2 flex justify-center items-center z-20 relative">
            <h1 className="text-2xl font-black tracking-tight text-white">Today</h1>
        </div>

        {/* Calendar Strip - Inspired Tall Pill Style */}
        <div className="px-4 py-4 z-20 relative">
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {calendarDays.map(day => {
                    const isSelected = isSameDay(day, selectedDate);
                    return (
                        <button 
                            key={day.toString()}
                            onClick={() => setSelectedDate(day)}
                            className={`
                                flex flex-col items-center justify-center min-w-[44px] h-[72px] flex-1 rounded-full transition-all duration-300
                                ${isSelected 
                                    ? 'bg-[#222222] text-white shadow-xl ring-1 ring-slate-800 scale-105' 
                                    : 'text-slate-500 hover:bg-white/5'
                                }
                            `}
                        >
                            <span className="text-[9px] font-black mb-1.5 uppercase tracking-tighter opacity-60">{format(day, 'EEE')}</span>
                            <span className="text-sm font-black">{format(day, 'd')}</span>
                            {isToday(day) && !isSelected && <div className="w-1 h-1 bg-blue-500 rounded-full mt-1"></div>}
                        </button>
                    );
                })}
            </div>
        </div>

        {/* Habit List Content */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-6 pb-32 z-10 relative">
            
            {/* Sections */}
            {(Object.entries(groupedHabits) as [string, Habit[]][]).map(([sectionName, sectionHabits]) => {
                if (sectionHabits.length === 0) return null;
                return (
                    <div key={sectionName} className="mt-8">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-widest">{sectionName}</h2>
                            <span className="text-[10px] font-bold text-slate-600">{sectionHabits.length} habits</span>
                        </div>
                        <div className="space-y-4">
                            {sectionHabits.map(habit => (
                                <HabitCard 
                                    key={habit.id}
                                    habit={habit}
                                    dateStr={selectedDateStr}
                                    onToggle={() => onToggleHabit(habit.id, selectedDateStr)}
                                    onClick={() => setSelectedHabit(habit)}
                                />
                            ))}
                        </div>
                    </div>
                );
            })}

            {habits.filter(h => !h.isArchived).length === 0 && (
                <div className="flex flex-col items-center justify-center py-20 opacity-20">
                    <Star size={64} />
                    <p className="font-bold mt-4">Start your journey today</p>
                </div>
            )}
        </div>

        {/* Floating Add Button with special styling */}
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 z-30">
            <button 
                onClick={() => setShowAddSheet(true)}
                className="w-16 h-16 bg-[#3b82f6] text-white rounded-full shadow-[0_10px_30px_rgba(59,130,246,0.5)] flex items-center justify-center hover:scale-110 active:scale-95 transition-all border-4 border-[#111111]"
            >
                <Plus size={36} strokeWidth={3} />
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
