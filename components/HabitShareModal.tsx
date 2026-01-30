
import React, { useRef } from 'react';
import { X, Share2, Flame, Trophy, Calendar, CheckCircle2, Download } from 'lucide-react';
import { Habit } from '../types';
import { format, parseISO } from 'date-fns';

interface HabitShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  habit: Habit;
}

const HabitShareModal: React.FC<HabitShareModalProps> = ({ isOpen, onClose, habit }) => {
  if (!isOpen) return null;

  // Calculate stats freshly for the card
  const calculateStats = () => {
      const dates = Object.keys(habit.history)
          .filter(d => habit.history[d].completed)
          .sort();
      
      const totalDays = dates.length;
      let currentStreak = 0;

      if (dates.length > 0) {
          const todayStr = format(new Date(), 'yyyy-MM-dd');
          let d = new Date();
          
          // Allow for today to be skipped if checking yesterday's streak, 
          // but if we want current active streak including today:
          if (!habit.history[todayStr]?.completed) {
              d.setDate(d.getDate() - 1);
          }
          
          let streak = 0;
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
      }
      return { currentStreak, totalDays };
  };

  const { currentStreak, totalDays } = calculateStats();

  // Determine gradient based on habit color
  const getGradient = (color: string) => {
      // Simple mapping or fallback
      const gradients: Record<string, string> = {
          '#3b82f6': 'from-blue-500 to-indigo-600', // Blue
          '#10b981': 'from-emerald-400 to-teal-600', // Green
          '#f59e0b': 'from-amber-400 to-orange-600', // Orange
          '#ef4444': 'from-rose-400 to-red-600', // Red
          '#8b5cf6': 'from-violet-400 to-purple-600', // Purple
          '#ec4899': 'from-pink-400 to-rose-600', // Pink
          '#6366f1': 'from-indigo-400 to-blue-600', // Indigo
          '#14b8a6': 'from-teal-400 to-emerald-600', // Teal
      };
      return gradients[color] || 'from-slate-700 to-slate-900';
  };

  const gradientClass = getGradient(habit.color);

  return (
    <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={onClose}>
      <div className="relative flex flex-col items-center gap-4" onClick={e => e.stopPropagation()}>
        
        {/* Close Button */}
        <button onClick={onClose} className="absolute -top-12 right-0 p-2 text-white/70 hover:text-white bg-white/10 rounded-full backdrop-blur-md transition-colors">
            <X size={24} />
        </button>

        {/* The Card - Designed for Screenshot (Aspect Ratio 9:16 approx) */}
        <div className={`w-[320px] aspect-[9/16] rounded-3xl overflow-hidden relative shadow-2xl bg-gradient-to-br ${gradientClass} text-white flex flex-col p-8 select-none animate-in zoom-in-95 duration-300`}>
            
            {/* Background Texture/Noise (Optional CSS trick) */}
            <div className="absolute inset-0 opacity-10 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] mix-blend-overlay"></div>
            
            {/* Top Branding */}
            <div className="flex justify-between items-center opacity-80 mb-8">
                <span className="text-xs font-bold tracking-[0.2em] uppercase">Tracker 2025</span>
                <span className="text-xs font-bold">{format(new Date(), 'MMM d')}</span>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col items-center text-center">
                
                {/* Icon Halo */}
                <div className="relative mb-6">
                    <div className="absolute inset-0 bg-white/20 blur-xl rounded-full scale-150 animate-pulse-slow"></div>
                    <div className="w-24 h-24 bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center text-6xl border border-white/20 shadow-lg relative z-10">
                        {habit.icon}
                    </div>
                </div>

                <h2 className="text-3xl font-black mb-2 leading-tight drop-shadow-md">{habit.name}</h2>
                <div className="h-1 w-12 bg-white/50 rounded-full mb-8"></div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-4 w-full">
                    <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-4 flex flex-col items-center border border-white/10">
                        <Flame size={24} className="mb-2 text-orange-300 fill-orange-300/20" />
                        <span className="text-3xl font-bold font-mono">{currentStreak}</span>
                        <span className="text-[10px] font-bold uppercase opacity-70 tracking-wider">Current Streak</span>
                    </div>
                    <div className="bg-black/20 backdrop-blur-sm rounded-2xl p-4 flex flex-col items-center border border-white/10">
                        <CheckCircle2 size={24} className="mb-2 text-emerald-300 fill-emerald-300/20" />
                        <span className="text-3xl font-bold font-mono">{totalDays}</span>
                        <span className="text-[10px] font-bold uppercase opacity-70 tracking-wider">Total Days</span>
                    </div>
                </div>

                {/* Quote Area */}
                <div className="mt-8 relative">
                    <div className="text-4xl absolute -top-4 -left-2 opacity-20">"</div>
                    <p className="text-sm font-medium italic opacity-90 leading-relaxed px-4">
                        {habit.quote || "Consistency is the key to achieving your goals."}
                    </p>
                    <div className="text-4xl absolute -bottom-6 -right-2 opacity-20">"</div>
                </div>
            </div>

            {/* Footer */}
            <div className="mt-auto pt-6 border-t border-white/10 flex flex-col items-center gap-1">
                <div className="text-[10px] font-bold uppercase tracking-widest opacity-60">My Habit Journey</div>
                <div className="h-1 w-full bg-white/20 rounded-full overflow-hidden mt-2">
                    <div className="h-full bg-white w-2/3 rounded-full animate-[shimmer_2s_infinite]"></div>
                </div>
            </div>
        </div>

        {/* Action Button */}
        <div className="flex gap-4">
            <button className="bg-white text-slate-900 px-6 py-3 rounded-full font-bold text-sm shadow-lg flex items-center gap-2 hover:scale-105 transition-transform active:scale-95" onClick={() => alert("Take a screenshot to share!")}>
                <Share2 size={18} />
                Share
            </button>
        </div>
        <p className="text-white/50 text-xs font-medium">Take a screenshot to share</p>

      </div>
    </div>
  );
};

export default HabitShareModal;
