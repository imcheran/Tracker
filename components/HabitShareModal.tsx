
import React from 'react';
import { X, Share2, Flame, CheckCircle2, Sparkles, Zap } from 'lucide-react';
import { Habit } from '../types';
import { format } from 'date-fns';

interface HabitShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  habit: Habit;
}

const HabitShareModal: React.FC<HabitShareModalProps> = ({ isOpen, onClose, habit }) => {
  if (!isOpen) return null;

  const calculateStats = () => {
      const dates = Object.keys(habit.history)
          .filter(d => habit.history[d].completed)
          .sort();
      
      const totalDays = dates.length;
      let currentStreak = 0;

      if (dates.length > 0) {
          const todayStr = format(new Date(), 'yyyy-MM-dd');
          let d = new Date();
          
          // Allow for today to be skipped if checking yesterday's streak
          if (!habit.history[todayStr]?.completed) {
              d.setDate(d.getDate() - 1);
          }
          
          while (true) {
              const dStr = format(d, 'yyyy-MM-dd');
              if (habit.history[dStr]?.completed) {
                  currentStreak++;
                  d.setDate(d.getDate() - 1);
              } else {
                  break;
              }
          }
      }
      return { currentStreak, totalDays };
  };

  const { currentStreak, totalDays } = calculateStats();

  const handleShare = async () => {
      const text = `I'm on a ${currentStreak} day streak for ${habit.name} with Tracker!`;
      if (navigator.share) {
          try {
              await navigator.share({
                  title: habit.name,
                  text: text,
              });
          } catch (err) {
              console.error('Share failed', err);
          }
      } else {
          // Fallback to clipboard or just the screenshot alert
          alert("Ready to capture! Take a screenshot to share.");
      }
  };

  // Vibrant, high-contrast gradients for the "Wrapped" look
  const getGradient = (color: string) => {
      const gradients: Record<string, string> = {
          '#3b82f6': 'from-blue-600 via-indigo-600 to-violet-600', // Blue
          '#10b981': 'from-emerald-500 via-teal-500 to-cyan-600', // Green
          '#f59e0b': 'from-yellow-400 via-orange-500 to-red-500', // Orange
          '#ef4444': 'from-red-500 via-rose-500 to-pink-600', // Red
          '#8b5cf6': 'from-violet-600 via-purple-600 to-fuchsia-600', // Purple
          '#ec4899': 'from-pink-500 via-rose-500 to-red-500', // Pink
          '#6366f1': 'from-indigo-500 via-violet-500 to-purple-600', // Indigo
          '#14b8a6': 'from-teal-400 via-cyan-500 to-blue-500', // Teal
      };
      return gradients[color] || 'from-slate-800 via-slate-900 to-black';
  };

  const gradientClass = getGradient(habit.color);

  return (
    <div className="fixed inset-0 z-[200] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-300" onClick={onClose}>
      <div className="relative flex flex-col items-center gap-6" onClick={e => e.stopPropagation()}>
        
        {/* Close Button */}
        <button onClick={onClose} className="absolute -top-16 right-0 p-3 text-white/70 hover:text-white bg-white/10 rounded-full backdrop-blur-md transition-colors">
            <X size={24} />
        </button>

        {/* The Card - 9:16 Aspect Ratio for Story Sharing */}
        <div className={`w-[340px] aspect-[9/16] rounded-[32px] overflow-hidden relative shadow-2xl bg-gradient-to-br ${gradientClass} text-white flex flex-col select-none animate-in zoom-in-95 duration-500 border border-white/10`}>
            
            {/* Background Texture/Effects */}
            <div className="absolute inset-0 opacity-30 pointer-events-none">
                <div className="absolute top-[-20%] left-[-20%] w-[80%] h-[50%] bg-white/20 blur-[80px] rounded-full animate-pulse-slow"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[60%] h-[40%] bg-black/20 blur-[60px] rounded-full"></div>
            </div>

            {/* Main Content */}
            <div className="relative z-10 flex-1 flex flex-col p-8">
                
                {/* Header */}
                <div className="flex justify-between items-start mb-4">
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black tracking-[0.3em] uppercase opacity-70">Tracker</span>
                        <span className="text-[10px] font-bold opacity-50">{format(new Date(), 'MMM d, yyyy')}</span>
                    </div>
                    <div className="bg-white/20 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
                        <span className="text-[10px] font-bold uppercase tracking-wider">#HabitStats</span>
                    </div>
                </div>

                {/* Hero Section */}
                <div className="flex-1 flex flex-col items-center justify-center">
                    
                    {/* Icon with Glow */}
                    <div className="relative mb-8 group">
                        <div className="absolute inset-0 bg-white/30 blur-2xl rounded-full scale-150 animate-pulse"></div>
                        <div className="w-32 h-32 bg-white/10 backdrop-blur-xl rounded-full flex items-center justify-center text-7xl border-2 border-white/30 shadow-[0_0_40px_rgba(255,255,255,0.2)] relative z-10 transform transition-transform group-hover:scale-110 duration-300">
                            {habit.icon}
                        </div>
                        <div className="absolute -top-4 -right-4">
                            <Sparkles className="text-yellow-300 w-10 h-10 drop-shadow-lg animate-bounce" fill="currentColor" />
                        </div>
                    </div>

                    <h1 className="text-4xl font-black text-center leading-tight mb-2 drop-shadow-lg tracking-tight px-2">
                        {habit.name}
                    </h1>
                    
                    <div className="w-16 h-1.5 bg-white/60 rounded-full mb-8"></div>

                    {/* Big Stats Grid */}
                    <div className="grid grid-cols-2 gap-4 w-full">
                        <div className="bg-black/20 backdrop-blur-md rounded-2xl p-5 flex flex-col items-center border border-white/10 transform hover:scale-105 transition-transform duration-300">
                            <Flame size={28} className="mb-2 text-orange-400 fill-orange-400 drop-shadow-md" />
                            <span className="text-4xl font-black font-mono tracking-tighter">{currentStreak}</span>
                            <span className="text-[10px] font-bold uppercase opacity-80 tracking-widest mt-1">Streak</span>
                        </div>
                        <div className="bg-black/20 backdrop-blur-md rounded-2xl p-5 flex flex-col items-center border border-white/10 transform hover:scale-105 transition-transform duration-300">
                            <CheckCircle2 size={28} className="mb-2 text-emerald-400 fill-emerald-400/20 drop-shadow-md" />
                            <span className="text-4xl font-black font-mono tracking-tighter">{totalDays}</span>
                            <span className="text-[10px] font-bold uppercase opacity-80 tracking-widest mt-1">Check-ins</span>
                        </div>
                    </div>
                </div>

                {/* Footer Quote */}
                <div className="mt-8 text-center relative">
                    <p className="text-sm font-bold italic opacity-90 leading-relaxed px-4 py-2 border-y-2 border-white/10 inline-block">
                        "{habit.quote || "Consistency is key."}"
                    </p>
                </div>
            </div>

            {/* Bottom Branding Bar */}
            <div className="h-12 bg-black/20 backdrop-blur-md border-t border-white/10 flex items-center justify-center gap-2">
                <div className="w-6 h-6 bg-white rounded-lg flex items-center justify-center">
                    <Zap size={14} className="text-black fill-black" />
                </div>
                <span className="font-bold text-sm tracking-tight">Tracker App</span>
            </div>
        </div>

        {/* Action Button (Outside the screenshot area) */}
        <div className="flex flex-col items-center gap-3 animate-slide-up">
            <button 
                onClick={handleShare}
                className="bg-white text-black px-8 py-3 rounded-full font-bold text-sm shadow-[0_0_20px_rgba(255,255,255,0.3)] flex items-center gap-2 hover:scale-105 transition-transform active:scale-95"
            >
                <Share2 size={18} />
                Share Stats
            </button>
            <p className="text-white/40 text-xs font-medium">Or take a screenshot of the card!</p>
        </div>

      </div>
    </div>
  );
};

export default HabitShareModal;
