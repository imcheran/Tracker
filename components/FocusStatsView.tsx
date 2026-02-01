
import React, { useMemo, useState } from 'react';
import { X, Share2, ChevronLeft, ChevronRight, TrendingUp, Calendar, AlertCircle } from 'lucide-react';
import { FocusSession } from '../types';
import { 
  format, isToday, startOfWeek, endOfWeek, eachDayOfInterval, 
  isSameDay, subDays, startOfYear, endOfYear, getDay, 
  startOfMonth, endOfMonth, eachMonthOfInterval, subMonths, subWeeks, subYears
} from 'date-fns';
import { BarChart, Bar, XAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';

interface FocusStatsViewProps {
  sessions: FocusSession[];
  onClose: () => void;
}

type TimeRange = 'Week' | 'Month' | 'Year';

const FocusStatsView: React.FC<FocusStatsViewProps> = ({ sessions, onClose }) => {
  const [range, setRange] = useState<TimeRange>('Week');
  const [currentDate, setCurrentDate] = useState(new Date());

  // --- Data Calculations ---

  const completedSessions = useMemo(() => 
    sessions.filter(s => s.status === 'completed'), 
  [sessions]);

  // 1. Overview Cards
  const stats = useMemo(() => {
    const today = new Date();
    const todaySessions = completedSessions.filter(s => isToday(new Date(s.timestamp)));
    
    const todayCount = todaySessions.length;
    const todayDuration = todaySessions.reduce((acc, s) => acc + s.duration, 0);
    
    const totalCount = completedSessions.length;
    const totalDuration = completedSessions.reduce((acc, s) => acc + s.duration, 0);

    return { todayCount, todayDuration, totalCount, totalDuration };
  }, [completedSessions]);

  // 2. Trends Data
  const trendsData = useMemo(() => {
    let data: { label: string; value: number; fullDate: Date }[] = [];
    
    if (range === 'Week') {
      const start = startOfWeek(currentDate, { weekStartsOn: 0 });
      const end = endOfWeek(currentDate, { weekStartsOn: 0 });
      const days = eachDayOfInterval({ start, end });
      
      data = days.map(day => {
        const dayTotal = completedSessions
          .filter(s => isSameDay(new Date(s.timestamp), day))
          .reduce((acc, s) => acc + s.duration, 0);
        return { 
          label: format(day, 'EEEEE'), // S, M, T...
          value: dayTotal,
          fullDate: day
        };
      });
    } else if (range === 'Month') {
      const start = startOfMonth(currentDate);
      const end = endOfMonth(currentDate);
      const days = eachDayOfInterval({ start, end });
      
      data = days.filter((_, i) => i % 3 === 0 || i === days.length - 1).map(day => {
         // Aggregate 3 days for cleaner chart? Or just map all. Let's map all but show sparse labels.
         const dayTotal = completedSessions
          .filter(s => isSameDay(new Date(s.timestamp), day))
          .reduce((acc, s) => acc + s.duration, 0);
         return {
             label: format(day, 'd'),
             value: dayTotal,
             fullDate: day
         };
      });
    } else {
        // Year
        const start = startOfYear(currentDate);
        const end = endOfYear(currentDate);
        const months = eachMonthOfInterval({ start, end });
        
        data = months.map(month => {
            const monthTotal = completedSessions
                .filter(s => new Date(s.timestamp).getMonth() === month.getMonth() && new Date(s.timestamp).getFullYear() === month.getFullYear())
                .reduce((acc, s) => acc + s.duration, 0);
            return {
                label: format(month, 'MMM'),
                value: monthTotal,
                fullDate: month
            };
        });
    }
    
    return data;
  }, [completedSessions, range, currentDate]);

  // 3. Most Focused Time (Hourly Distribution)
  const hourlyData = useMemo(() => {
      const hours = Array(24).fill(0);
      completedSessions.forEach(s => {
          const hour = new Date(s.timestamp).getHours();
          hours[hour] += s.duration;
      });
      
      return hours.map((mins, h) => ({
          hour: h,
          label: h % 4 === 0 ? `${h}:00` : '',
          value: mins
      }));
  }, [completedSessions]);

  // 4. Year Grids (Heatmap)
  const heatmapData = useMemo(() => {
      const today = new Date();
      const start = subDays(today, 364); // Last 365 days
      const days = eachDayOfInterval({ start, end: today });
      
      return days.map(day => {
          const minutes = completedSessions
            .filter(s => isSameDay(new Date(s.timestamp), day))
            .reduce((acc, s) => acc + s.duration, 0);
          
          let level = 0;
          if (minutes > 0) level = 1;
          if (minutes > 30) level = 2;
          if (minutes > 60) level = 3;
          if (minutes > 180) level = 4;

          return { date: day, level, minutes };
      });
  }, [completedSessions]);

  // Helpers
  const formatDuration = (mins: number) => {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      if (h > 0) return `${h}h ${m}m`;
      return `${m}m`;
  };

  const handleNav = (dir: 'prev' | 'next') => {
      if (range === 'Week') setCurrentDate(d => dir === 'prev' ? subWeeks(d, 1) : subWeeks(d, -1));
      if (range === 'Month') setCurrentDate(d => dir === 'prev' ? subMonths(d, 1) : subMonths(d, -1));
      if (range === 'Year') setCurrentDate(d => dir === 'prev' ? subYears(d, 1) : subYears(d, -1));
  };

  const rangeLabel = () => {
      if (range === 'Week') {
          const start = startOfWeek(currentDate, { weekStartsOn: 0 });
          const end = endOfWeek(currentDate, { weekStartsOn: 0 });
          if (start.getMonth() === end.getMonth()) return format(start, 'MMMM yyyy');
          return `${format(start, 'MMM')} - ${format(end, 'MMM yyyy')}`;
      }
      if (range === 'Month') return format(currentDate, 'MMMM yyyy');
      return format(currentDate, 'yyyy');
  };

  return (
    <div className="fixed inset-0 z-[100] bg-[#000000] text-white flex flex-col animate-in slide-in-from-bottom duration-300 overflow-hidden">
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-4 shrink-0 bg-[#000000] z-20">
          <button onClick={onClose} className="p-2 -ml-2 text-slate-400 hover:text-white rounded-full">
              <X size={24} />
          </button>
          <span className="font-bold text-lg">Focus Statistics</span>
          <button className="p-2 -mr-2 text-slate-400 hover:text-white rounded-full">
              <Share2 size={24} />
          </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
          
          {/* 1. Overview Cards */}
          <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#1c1c1e] p-4 rounded-2xl">
                  <div className="text-sm font-bold text-slate-300 mb-1">Today's Pomo</div>
                  <div className="text-xs text-slate-500 mb-2">0 from yesterday</div>
                  <div className="text-3xl font-bold text-blue-500">{stats.todayCount}</div>
              </div>
              <div className="bg-[#1c1c1e] p-4 rounded-2xl">
                  <div className="text-sm font-bold text-slate-300 mb-1">Today's Focus (h)</div>
                  <div className="text-xs text-slate-500 mb-2">0h 0m from yesterday</div>
                  <div className="text-3xl font-bold text-blue-500">{formatDuration(stats.todayDuration)}</div>
              </div>
              <div className="bg-[#1c1c1e] p-4 rounded-2xl">
                  <div className="text-sm font-bold text-slate-300 mb-1">Total Pomo</div>
                  <div className="text-3xl font-bold text-blue-500 mt-2">{stats.totalCount}</div>
              </div>
              <div className="bg-[#1c1c1e] p-4 rounded-2xl">
                  <div className="text-sm font-bold text-slate-300 mb-1">Total Focus Duration</div>
                  <div className="text-3xl font-bold text-blue-500 mt-2">{formatDuration(stats.totalDuration)}</div>
              </div>
          </div>

          {/* 2. Trends Chart */}
          <div className="bg-[#1c1c1e] p-5 rounded-3xl">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-lg">Trends</h3>
                  <div className="flex items-center gap-2 text-sm text-blue-500 font-bold cursor-pointer" onClick={() => {}}>
                      <ChevronLeft size={16} onClick={() => handleNav('prev')} />
                      <span>{range === 'Week' ? 'This Week' : range === 'Month' ? 'This Month' : 'This Year'}</span>
                      <ChevronRight size={16} onClick={() => handleNav('next')} />
                  </div>
              </div>

              {/* Range Toggle */}
              <div className="flex justify-center mb-8">
                  <div className="bg-[#2c2c2e] p-1 rounded-xl flex">
                      {(['Week', 'Month', 'Year'] as const).map(r => (
                          <button
                              key={r}
                              onClick={() => setRange(r)}
                              className={`px-6 py-1.5 rounded-lg text-xs font-bold transition-all ${range === r ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                          >
                              {r}
                          </button>
                      ))}
                  </div>
              </div>

              {/* Bar Chart */}
              <div className="h-48 w-full">
                  {trendsData.reduce((a,b) => a + b.value, 0) === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-2">
                          <span className="text-sm">No Data</span>
                      </div>
                  ) : (
                      <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={trendsData}>
                              <XAxis 
                                  dataKey="label" 
                                  axisLine={false} 
                                  tickLine={false} 
                                  tick={{ fill: '#64748b', fontSize: 10 }}
                                  dy={10}
                              />
                              <Tooltip 
                                  cursor={{ fill: '#ffffff10' }}
                                  contentStyle={{ backgroundColor: '#2c2c2e', border: 'none', borderRadius: '12px', fontSize: '12px' }}
                                  labelStyle={{ color: '#94a3b8' }}
                                  itemStyle={{ color: '#fff' }}
                                  formatter={(value: number) => [`${value} mins`, 'Focus']}
                              />
                              <Bar dataKey="value" radius={[4, 4, 4, 4]}>
                                  {trendsData.map((entry, index) => (
                                      <Cell key={`cell-${index}`} fill={entry.value > 0 ? '#3b82f6' : '#2c2c2e'} />
                                  ))}
                              </Bar>
                          </BarChart>
                      </ResponsiveContainer>
                  )}
              </div>
              
              <div className="flex justify-between items-center mt-4 px-2">
                  <span className="text-xs text-slate-500 font-medium">Daily Average</span>
                  <span className="text-xl font-bold">{formatDuration(Math.round(trendsData.reduce((a,b) => a + b.value, 0) / trendsData.length))}</span>
              </div>
          </div>

          {/* 3. Most Focused Time */}
          <div className="bg-[#1c1c1e] p-5 rounded-3xl">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-lg flex items-center gap-2">
                      Most Focused Time <span className="text-amber-400">♛</span>
                  </h3>
                  <div className="text-xs text-blue-500 font-bold flex items-center gap-1">
                      {format(new Date(), 'MMM')} <ChevronRight size={14} />
                  </div>
              </div>

              <div className="h-40 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hourlyData} barCategoryGap={1}>
                          <XAxis 
                              dataKey="label" 
                              axisLine={false} 
                              tickLine={false} 
                              tick={{ fill: '#64748b', fontSize: 10 }}
                              dy={5}
                              interval={0}
                          />
                          <Tooltip 
                              cursor={{ fill: '#ffffff10' }}
                              contentStyle={{ backgroundColor: '#2c2c2e', border: 'none', borderRadius: '8px', fontSize: '12px' }}
                              formatter={(value: number) => [`${value} mins`]}
                          />
                          <Bar dataKey="value" radius={[2, 2, 0, 0]}>
                              {hourlyData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.value > 0 ? '#3b82f6' : '#2c2c2e'} />
                              ))}
                          </Bar>
                      </BarChart>
                  </ResponsiveContainer>
              </div>
              <div className="flex justify-between text-[10px] text-slate-600 mt-1 px-1">
                  <span>00:00</span>
                  <span>04:00</span>
                  <span>08:00</span>
                  <span>12:00</span>
                  <span>16:00</span>
                  <span>20:00</span>
              </div>
          </div>

          {/* 4. Year Grids */}
          <div className="bg-[#1c1c1e] p-5 rounded-3xl mb-8">
              <div className="flex justify-between items-center mb-6">
                  <h3 className="font-bold text-lg flex items-center gap-2">
                      Year Grids <span className="text-amber-400">♛</span>
                  </h3>
                  <div className="text-xs text-blue-500 font-bold flex items-center gap-1">
                      {new Date().getFullYear()} <ChevronRight size={14} />
                  </div>
              </div>

              {/* Heatmap Container - CSS Grid based */}
              <div className="overflow-x-auto pb-2 no-scrollbar">
                  <div 
                    className="grid gap-1 min-w-[600px]" 
                    style={{ 
                        gridTemplateRows: 'repeat(7, 1fr)', 
                        gridAutoFlow: 'column',
                        height: '140px' 
                    }}
                  >
                      {heatmapData.map((day, i) => (
                          <div 
                              key={i}
                              title={`${format(day.date, 'MMM d, yyyy')}: ${day.minutes} mins`}
                              className={`w-2.5 h-2.5 rounded-[2px] ${
                                  day.level === 0 ? 'bg-[#2c2c2e]' :
                                  day.level === 1 ? 'bg-blue-900/40' :
                                  day.level === 2 ? 'bg-blue-700/60' :
                                  day.level === 3 ? 'bg-blue-500' :
                                  'bg-blue-300'
                              }`}
                          />
                      ))}
                  </div>
              </div>

              {/* Legend */}
              <div className="flex items-center gap-4 mt-4 text-[10px] text-slate-500">
                  <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 bg-[#2c2c2e] rounded-[2px]"/> 0m</div>
                  <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 bg-blue-900/40 rounded-[2px]"/> 0-1h</div>
                  <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 bg-blue-700/60 rounded-[2px]"/> 1h-3h</div>
                  <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 bg-blue-500 rounded-[2px]"/> 3h-5h</div>
                  <div className="flex items-center gap-1"><div className="w-2.5 h-2.5 bg-blue-300 rounded-[2px]"/> &gt;5h</div>
              </div>
          </div>

      </div>
    </div>
  );
};

export default FocusStatsView;
