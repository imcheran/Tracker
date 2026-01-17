
import React, { useState, useMemo, useEffect } from 'react';
import { Transaction } from '../types';
import { 
  Menu, Plus, Wallet, X, TrendingUp, TrendingDown,
  ShoppingBag, Utensils, Car, Zap, FileText, Smartphone,
  MoreHorizontal, ChevronLeft, ChevronRight, Sparkles, Loader2,
  Calendar as CalendarIcon, CreditCard, Banknote, Landmark, CheckCircle2,
  Lock, ArrowUpRight, Search, Map, MapPin, MessageSquare, BarChart3,
  Filter, AlertCircle, IndianRupee, RefreshCw
} from 'lucide-react';
import { 
  format, startOfMonth as dfStartOfMonth, endOfMonth as dfEndOfMonth, 
  isWithinInterval, isToday, parseISO, subWeeks, eachDayOfInterval, 
  getDay, isSameMonth, isSameDay, addMonths, subMonths
} from 'date-fns';
import { getFinancialInsights } from '../services/aiService';
import { loadFromStorage, saveToStorage } from '../services/storageService';
import { readRecentSms, parseBankingSms, checkSmsPermission } from '../services/smsService';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, BarChart, Bar, XAxis } from 'recharts';
import { Capacitor } from '@capacitor/core';

// Safe date helpers
const startOfMonth = (date: Date) => {
    try { return dfStartOfMonth(date); } catch (e) { return new Date(date.getFullYear(), date.getMonth(), 1); }
};
const endOfMonth = (date: Date) => {
    try { return dfEndOfMonth(date); } catch (e) { return new Date(date.getFullYear(), date.getMonth() + 1, 0); }
};

interface FinanceViewProps {
  transactions: Transaction[];
  onAddTransaction: (t: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onMenuClick?: () => void;
}

const CATEGORIES = [
    { name: 'Food', icon: Utensils, color: '#f59e0b', bg: '#fef3c7' },
    { name: 'Transport', icon: Car, color: '#3b82f6', bg: '#dbeafe' },
    { name: 'Shopping', icon: ShoppingBag, color: '#ec4899', bg: '#fce7f3' },
    { name: 'Bills', icon: Zap, color: '#ef4444', bg: '#fee2e2' },
    { name: 'Entertainment', icon: Smartphone, color: '#8b5cf6', bg: '#ede9fe' },
    { name: 'Health', icon: FileText, color: '#10b981', bg: '#d1fae5' },
    { name: 'Other', icon: MoreHorizontal, color: '#94a3b8', bg: '#f1f5f9' },
];

const PAYMENT_METHODS = [
    { id: 'UPI', icon: Smartphone },
    { id: 'Card', icon: CreditCard },
    { id: 'Cash', icon: Banknote },
    { id: 'Bank', icon: Landmark },
];

const formatCurrency = (val: number) => {
    return val.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
};

const formatCompactCurrency = (val: number) => {
    if (val >= 100000) return `₹${(val/100000).toFixed(1)}L`;
    if (val >= 1000) return `₹${(val/1000).toFixed(1)}k`;
    return `₹${val}`;
};

const FinanceView: React.FC<FinanceViewProps> = ({ 
    transactions, onAddTransaction, onDeleteTransaction, onMenuClick 
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'transactions' | 'calendar' | 'budget'>('overview');
  const [showInput, setShowInput] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  // Budget State
  const [overallBudget, setOverallBudget] = useState<number>(() => loadFromStorage('finance_overall_budget', 50000));
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>(() => loadFromStorage('finance_category_budgets', {
      'Food': 15000, 'Transport': 5000, 'Shopping': 10000, 'Bills': 8000
  }));

  // Sync State
  const [isSyncingSms, setIsSyncingSms] = useState(false);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);
  const [insight, setInsight] = useState<string | null>(null);
  const [lastSmsSync, setLastSmsSync] = useState<Date | null>(() => {
      const stored = localStorage.getItem('last_sms_sync');
      return stored ? new Date(stored) : null;
  });

  // Filters
  const [searchTerm, setSearchTerm] = useState('');

  // Manual Entry States
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [type, setType] = useState<'credit'|'debit'>('debit');
  const [category, setCategory] = useState('Food');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');

  useEffect(() => { saveToStorage('finance_overall_budget', overallBudget); }, [overallBudget]);
  useEffect(() => { saveToStorage('finance_category_budgets', categoryBudgets); }, [categoryBudgets]);

  // Derived Data
  const monthTransactions = useMemo(() => {
      const start = startOfMonth(currentMonth);
      const end = endOfMonth(currentMonth);
      return transactions.filter(t => t.date && isWithinInterval(parseISO(t.date), { start, end }))
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, currentMonth]);

  const stats = useMemo(() => {
      let income = 0;
      let expense = 0;
      monthTransactions.forEach(t => {
          if (t.exclude_from_budget) return;
          if (t.type === 'credit') income += t.amount;
          else expense += t.amount;
      });
      return { income, expense, balance: income - expense };
  }, [monthTransactions]);

  const categoryStats = useMemo(() => {
      const data: Record<string, number> = {};
      let total = 0;
      monthTransactions.filter(t => t.type === 'debit' && !t.exclude_from_budget).forEach(t => {
          const cat = t.category || 'Other';
          data[cat] = (data[cat] || 0) + t.amount;
          total += t.amount;
      });
      
      return Object.entries(data)
          .map(([name, value]) => ({ 
              name, 
              value, 
              percentage: total > 0 ? Math.round((value / total) * 100) : 0,
              color: CATEGORIES.find(c => c.name === name)?.color || '#94a3b8'
          }))
          .sort((a, b) => b.value - a.value);
  }, [monthTransactions]);

  const dailyStats = useMemo(() => {
      const days = eachDayOfInterval({ start: startOfMonth(currentMonth), end: endOfMonth(currentMonth) });
      const stats: Record<string, { income: number, expense: number }> = {};
      
      monthTransactions.forEach(t => {
          if (!stats[t.date]) stats[t.date] = { income: 0, expense: 0 };
          if (t.type === 'credit') stats[t.date].income += t.amount;
          else stats[t.date].expense += t.amount;
      });

      return days.map(d => {
          const dateStr = format(d, 'yyyy-MM-dd');
          return {
              date: d,
              dateStr,
              income: stats[dateStr]?.income || 0,
              expense: stats[dateStr]?.expense || 0
          };
      });
  }, [monthTransactions, currentMonth]);

  // Actions
  const handleSyncSms = async (silent = false) => {
      if (!Capacitor.isNativePlatform()) {
          if (!silent) alert("SMS Sync available on mobile only.");
          return;
      }
      setIsSyncingSms(true);
      try {
          const messages = await readRecentSms(100);
          let addedCount = 0;
          if (messages && messages.length > 0) {
              messages.forEach(msg => {
                  const parsed = parseBankingSms(msg);
                  if (parsed) {
                      const exists = transactions.some(t => 
                          (t.raw_sms && t.raw_sms === parsed.raw_sms) ||
                          (t.amount === parsed.amount && t.date === parsed.date && t.merchant === parsed.merchant)
                      );
                      if (!exists) {
                          onAddTransaction({ ...parsed, id: `sms-${msg.id}-${Date.now()}`, createdAt: new Date() } as Transaction);
                          addedCount++;
                      }
                  }
              });
              setLastSmsSync(new Date());
              localStorage.setItem('last_sms_sync', new Date().toISOString());
              if (!silent && addedCount > 0) alert(`Synced ${addedCount} new transactions.`);
          } else if (!silent) alert("No banking SMS found.");
      } catch (e) { console.error(e); if(!silent) alert("Sync failed. Check permissions."); }
      finally { setIsSyncingSms(false); }
  };

  const handleManualSubmit = () => {
      if (!amount || !merchant) return;
      onAddTransaction({
          id: Date.now().toString(),
          is_transaction: true,
          amount: parseFloat(amount),
          merchant,
          type,
          category: category as any,
          date: format(new Date(), 'yyyy-MM-dd'),
          payment_method: paymentMethod as any,
          notes,
          raw_sms: '',
          createdAt: new Date()
      });
      setShowInput(false);
      setAmount(''); setMerchant(''); setNotes('');
  };

  const getCategoryIcon = (catName: string) => {
      const cat = CATEGORIES.find(c => c.name === catName);
      const Icon = cat ? cat.icon : MoreHorizontal;
      return <Icon size={18} color={cat ? cat.color : '#94a3b8'} />;
  };

  // --- Views ---

  const renderOverview = () => (
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
          {/* Balance Card */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 dark:from-blue-900 dark:to-slate-900 rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10"><Wallet size={120} /></div>
              <div className="relative z-10">
                  <div className="text-sm text-slate-400 font-medium mb-1">Total Balance</div>
                  <div className="text-3xl font-bold mb-6">{formatCurrency(stats.balance)}</div>
                  <div className="flex gap-4">
                      <div className="flex-1 bg-white/10 rounded-2xl p-3 backdrop-blur-sm">
                          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold mb-1"><TrendingUp size={14}/> Income</div>
                          <div className="text-lg font-bold">{formatCompactCurrency(stats.income)}</div>
                      </div>
                      <div className="flex-1 bg-white/10 rounded-2xl p-3 backdrop-blur-sm">
                          <div className="flex items-center gap-2 text-red-400 text-xs font-bold mb-1"><TrendingDown size={14}/> Expense</div>
                          <div className="text-lg font-bold">{formatCompactCurrency(stats.expense)}</div>
                      </div>
                  </div>
              </div>
          </div>

          {/* Monthly Spending Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-slate-800 dark:text-white">Spending Analysis</h3>
              </div>
              <div className="flex items-center gap-4">
                  <div className="w-[140px] h-[140px] relative">
                      <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                              <Pie
                                  data={categoryStats}
                                  innerRadius={45}
                                  outerRadius={65}
                                  paddingAngle={4}
                                  dataKey="value"
                              >
                                  {categoryStats.map((entry, index) => (
                                      <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
                                  ))}
                              </Pie>
                          </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <div className="text-center">
                              <div className="text-[10px] text-slate-400 uppercase">Total</div>
                              <div className="text-sm font-bold text-slate-800 dark:text-white">{formatCompactCurrency(stats.expense)}</div>
                          </div>
                      </div>
                  </div>
                  <div className="flex-1 space-y-3">
                      {categoryStats.slice(0, 3).map(cat => (
                          <div key={cat.name}>
                              <div className="flex justify-between text-xs mb-1">
                                  <span className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1.5">
                                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }} />
                                      {cat.name}
                                  </span>
                                  <span className="font-bold text-slate-800 dark:text-white">{cat.percentage}%</span>
                              </div>
                              <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                  <div className="h-full rounded-full" style={{ width: `${cat.percentage}%`, backgroundColor: cat.color }} />
                              </div>
                          </div>
                      ))}
                  </div>
              </div>
          </div>

          {/* AI Insight */}
          <div className="bg-indigo-50 dark:bg-indigo-900/20 rounded-2xl p-4 border border-indigo-100 dark:border-indigo-900/50">
              <div className="flex gap-3">
                  <div className="p-2 bg-indigo-100 dark:bg-indigo-800 rounded-xl h-fit text-indigo-600 dark:text-indigo-300">
                      {isGeneratingInsight ? <Loader2 size={20} className="animate-spin" /> : <Sparkles size={20} />}
                  </div>
                  <div className="flex-1">
                      <div className="flex justify-between items-start">
                          <h4 className="font-bold text-indigo-900 dark:text-indigo-100 text-sm mb-1">Smart Insights</h4>
                          {!insight && <button onClick={async () => { setIsGeneratingInsight(true); setInsight(await getFinancialInsights(monthTransactions)); setIsGeneratingInsight(false); }} className="text-[10px] font-bold bg-white dark:bg-indigo-800 px-2 py-1 rounded-md text-indigo-600 dark:text-indigo-200 shadow-sm">GENERATE</button>}
                      </div>
                      <p className="text-xs text-indigo-700 dark:text-indigo-300 leading-relaxed">
                          {insight || "Tap generate to get AI-powered analysis of your spending habits and saving opportunities."}
                      </p>
                  </div>
              </div>
          </div>
      </div>
  );

  const renderCalendar = () => (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 shadow-sm border border-slate-100 dark:border-slate-800 animate-in fade-in">
          <div className="grid grid-cols-7 mb-2">
              {['S','M','T','W','T','F','S'].map(d => <div key={d} className="text-center text-xs font-bold text-slate-300 py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
              {/* Padding for start of month */}
              {Array.from({ length: getDay(startOfMonth(currentMonth)) }).map((_, i) => <div key={`pad-${i}`} />)}
              
              {dailyStats.map((day, i) => {
                  const isTodayDate = isToday(day.date);
                  const hasExpense = day.expense > 0;
                  const hasIncome = day.income > 0;
                  
                  return (
                      <div key={i} className={`aspect-[4/5] rounded-xl flex flex-col items-center justify-between py-1.5 border transition-all ${isTodayDate ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                          <span className={`text-[10px] font-bold ${isTodayDate ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}>{format(day.date, 'd')}</span>
                          <div className="flex flex-col items-center gap-0.5 w-full">
                              {hasExpense && (
                                  <span className="text-[9px] font-bold text-slate-700 dark:text-slate-300 truncate max-w-full px-0.5">
                                      {formatCompactCurrency(day.expense).replace('₹', '')}
                                  </span>
                              )}
                              {hasIncome && <div className="w-1 h-1 bg-emerald-500 rounded-full" />}
                          </div>
                      </div>
                  );
              })}
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs text-slate-500">
              <div className="flex items-center gap-2"><div className="w-2 h-2 bg-emerald-500 rounded-full"/> Income received</div>
              <div className="flex items-center gap-2"><span className="font-bold text-slate-700 dark:text-slate-300">1.2k</span> Daily Total</div>
          </div>
      </div>
  );

  const renderTransactions = () => {
      const filtered = monthTransactions.filter(t => 
          searchTerm ? t.merchant.toLowerCase().includes(searchTerm.toLowerCase()) || t.category.toLowerCase().includes(searchTerm.toLowerCase()) : true
      );
      
      const groups = filtered.reduce((acc, t) => {
          acc[t.date] = acc[t.date] || [];
          acc[t.date].push(t);
          return acc;
      }, {} as Record<string, Transaction[]>);

      return (
          <div className="space-y-4 animate-in fade-in">
              <div className="flex gap-2 mb-2">
                  <div className="flex-1 relative">
                      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
                      <input 
                          value={searchTerm} 
                          onChange={(e) => setSearchTerm(e.target.value)} 
                          placeholder="Search transactions" 
                          className="w-full bg-white dark:bg-slate-900 pl-9 pr-4 py-2.5 rounded-xl text-sm outline-none border border-slate-200 dark:border-slate-800 focus:border-blue-500"
                      />
                  </div>
                  <button className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500"><Filter size={18}/></button>
              </div>

              {Object.entries(groups).map(([date, txns]: [string, Transaction[]]) => (
                  <div key={date}>
                      <div className="flex items-center justify-between px-1 mb-2">
                          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">{format(parseISO(date), 'EEE, d MMM')}</span>
                          <span className="text-xs font-bold text-slate-300">₹{txns.reduce((sum, t) => sum + (t.type === 'debit' ? t.amount : 0), 0)}</span>
                      </div>
                      <div className="space-y-2">
                          {txns.map(t => (
                              <div key={t.id} className="bg-white dark:bg-slate-900 p-3 rounded-2xl flex items-center justify-between shadow-sm border border-slate-100 dark:border-slate-800">
                                  <div className="flex items-center gap-3">
                                      <div className={`w-10 h-10 rounded-full flex items-center justify-center bg-slate-50 dark:bg-slate-800`}>
                                          {getCategoryIcon(t.category)}
                                      </div>
                                      <div>
                                          <div className="text-sm font-bold text-slate-800 dark:text-white truncate max-w-[150px]">{t.merchant}</div>
                                          <div className="text-[10px] text-slate-400 font-medium">{t.category} • {t.payment_method}</div>
                                      </div>
                                  </div>
                                  <div className={`font-mono font-bold text-sm ${t.type === 'credit' ? 'text-emerald-600' : 'text-slate-800 dark:text-slate-200'}`}>
                                      {t.type === 'credit' ? '+' : '-'} {formatCompactCurrency(t.amount)}
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>
              ))}
              {filtered.length === 0 && (
                  <div className="text-center py-10 opacity-50">
                      <Search size={32} className="mx-auto mb-2 text-slate-300"/>
                      <p className="text-slate-400 text-sm">No transactions found</p>
                  </div>
              )}
          </div>
      );
  };

  const renderBudget = () => (
      <div className="space-y-6 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-100 dark:border-slate-800">
              <div className="flex justify-between items-end mb-4">
                  <div>
                      <div className="text-sm text-slate-500 font-medium mb-1">Monthly Budget</div>
                      <div className="text-3xl font-bold text-slate-800 dark:text-white">{formatCurrency(overallBudget)}</div>
                  </div>
                  <div className="text-right">
                      <div className="text-xs text-slate-400 mb-1">Left to spend</div>
                      <div className={`text-xl font-bold ${overallBudget - stats.expense < 0 ? 'text-red-500' : 'text-emerald-600'}`}>
                          {formatCurrency(overallBudget - stats.expense)}
                      </div>
                  </div>
              </div>
              
              <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-2">
                  <div 
                      className={`h-full rounded-full transition-all duration-500 ${stats.expense > overallBudget ? 'bg-red-500' : stats.expense > overallBudget * 0.8 ? 'bg-yellow-500' : 'bg-blue-500'}`} 
                      style={{ width: `${Math.min((stats.expense / overallBudget) * 100, 100)}%` }} 
                  />
              </div>
              <div className="text-xs text-slate-400 text-center font-medium">
                  {Math.round((stats.expense / overallBudget) * 100)}% Used
              </div>
          </div>

          <div className="space-y-3">
              <div className="flex justify-between items-center px-1">
                  <h3 className="font-bold text-slate-700 dark:text-slate-300 text-sm">Category Budgets</h3>
                  <button className="text-[10px] font-bold text-blue-600 uppercase">Edit</button>
              </div>
              {Object.entries(categoryBudgets).map(([cat, limit]: [string, number]) => {
                  const spent = categoryStats.find(c => c.name === cat)?.value || 0;
                  const percent = Math.min((spent / limit) * 100, 100);
                  const isOver = spent > limit;
                  const categoryColor = CATEGORIES.find(c => c.name === cat)?.color || '#94a3b8';

                  return (
                      <div key={cat} className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-3 mb-3">
                              <div className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-50 dark:bg-slate-800" style={{ color: categoryColor }}>
                                  {getCategoryIcon(cat)}
                              </div>
                              <div className="flex-1">
                                  <div className="flex justify-between items-center mb-1">
                                      <span className="font-bold text-sm text-slate-800 dark:text-white">{cat}</span>
                                      <span className={`text-xs font-bold ${isOver ? 'text-red-500' : 'text-slate-500'}`}>
                                          {formatCompactCurrency(spent)} <span className="text-slate-300 font-normal">/ {formatCompactCurrency(limit)}</span>
                                      </span>
                                  </div>
                                  <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                      <div 
                                          className="h-full rounded-full transition-all duration-500" 
                                          style={{ width: `${percent}%`, backgroundColor: isOver ? '#ef4444' : categoryColor }} 
                                      />
                                  </div>
                              </div>
                          </div>
                          {isOver && (
                              <div className="flex items-center gap-1.5 text-[10px] text-red-500 bg-red-50 dark:bg-red-900/20 px-2 py-1 rounded-md w-fit">
                                  <AlertCircle size={10} /> Exceeded by {formatCompactCurrency(spent - limit)}
                              </div>
                          )}
                      </div>
                  );
              })}
          </div>
      </div>
  );

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-950 font-sans relative overflow-hidden">
        {/* Header */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 z-20">
            <div className="pt-safe px-4 pb-2 flex items-center justify-between min-h-16">
                <div className="flex items-center gap-3">
                    <button onClick={onMenuClick} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><Menu size={20} /></button>
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-full px-1 py-0.5">
                        <button onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded-full text-slate-400"><ChevronLeft size={14} /></button>
                        <span className="text-xs font-bold text-slate-800 dark:text-white tabular-nums px-2 w-[80px] text-center">{format(currentMonth, 'MMM yyyy')}</span>
                        <button onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded-full text-slate-400"><ChevronRight size={14} /></button>
                    </div>
                </div>
                <button 
                    onClick={() => handleSyncSms(false)}
                    disabled={isSyncingSms}
                    className={`p-2 text-blue-600 bg-blue-50 dark:bg-blue-900/20 rounded-full hover:bg-blue-100 transition-colors ${isSyncingSms ? 'opacity-80' : ''}`}
                >
                    {isSyncingSms ? <Loader2 size={20} className="animate-spin" /> : <RefreshCw size={20} />}
                </button>
            </div>
            
            {/* Tabs */}
            <div className="flex px-4 gap-6 text-sm font-bold border-t border-slate-50 dark:border-slate-800/50 overflow-x-auto no-scrollbar">
                {['overview', 'transactions', 'calendar', 'budget'].map((tab) => (
                    <button 
                        key={tab}
                        onClick={() => setActiveTab(tab as any)}
                        className={`py-3 relative transition-colors capitalize whitespace-nowrap ${activeTab === tab ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 hover:text-slate-600'}`}
                    >
                        {tab}
                        {activeTab === tab && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t-full"/>}
                    </button>
                ))}
            </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar pb-24">
            {activeTab === 'overview' && renderOverview()}
            {activeTab === 'transactions' && renderTransactions()}
            {activeTab === 'calendar' && renderCalendar()}
            {activeTab === 'budget' && renderBudget()}
        </div>

        <div className="fixed bottom-6 right-6 z-30 mb-safe">
            <button onClick={() => setShowInput(true)} className="w-14 h-14 bg-blue-600 text-white rounded-2xl shadow-xl shadow-blue-600/30 flex items-center justify-center hover:bg-blue-700 hover:scale-105 transition-all active:scale-95">
                <Plus size={28} />
            </button>
        </div>

        {showInput && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowInput(false)}>
                <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl animate-slide-up" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-xl text-slate-800 dark:text-white">Add Transaction</h3>
                        <button onClick={() => setShowInput(false)} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X size={24}/></button>
                    </div>
                    
                    <div className="space-y-5">
                        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                            <button onClick={() => setType('debit')} className={`flex-1 py-2.5 rounded-lg font-bold text-sm transition-all flex items-center justify-center gap-2 ${type === 'debit' ? 'bg-white dark:bg-slate-700 text-red-500 shadow-sm' : 'text-slate-500'}`}>
                                <TrendingDown size={16}/> Expense
                            </button>
                            <button onClick={() => setType('credit')} className={`flex-1 py-2.5 rounded-lg font-bold text-sm transition-all flex items-center justify-center gap-2 ${type === 'credit' ? 'bg-white dark:bg-slate-700 text-emerald-500 shadow-sm' : 'text-slate-500'}`}>
                                <TrendingUp size={16}/> Income
                            </button>
                        </div>

                        <div className="grid grid-cols-5 gap-4">
                            <div className="col-span-2 relative">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                                <input 
                                    type="number" 
                                    placeholder="0" 
                                    value={amount} 
                                    onChange={e => setAmount(e.target.value)} 
                                    className="w-full pl-6 pr-3 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-lg font-bold text-slate-800 dark:text-white placeholder:text-slate-300" 
                                    autoFocus 
                                />
                            </div>
                            <div className="col-span-3">
                                <input 
                                    type="text" 
                                    placeholder="Merchant / Title" 
                                    value={merchant} 
                                    onChange={e => setMerchant(e.target.value)} 
                                    className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-800 dark:text-white text-base" 
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1 mb-2 block">Category</label>
                            <div className="grid grid-cols-4 gap-2">
                                {CATEGORIES.map(cat => (
                                    <button 
                                        key={cat.name}
                                        onClick={() => setCategory(cat.name)}
                                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border-2 transition-all ${category === cat.name ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                    >
                                        <div className="text-slate-500" style={{ color: category === cat.name ? cat.color : undefined }}>
                                            <cat.icon size={20} />
                                        </div>
                                        <span className={`text-[9px] font-bold ${category === cat.name ? 'text-slate-800 dark:text-white' : 'text-slate-400'}`}>{cat.name}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex gap-3">
                            <div className="flex-1">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1 mb-1 block">Pay Via</label>
                                <div className="flex bg-slate-50 dark:bg-slate-800 rounded-xl p-1">
                                    {PAYMENT_METHODS.map(pm => (
                                        <button 
                                            key={pm.id}
                                            onClick={() => setPaymentMethod(pm.id)}
                                            className={`flex-1 py-2 rounded-lg flex items-center justify-center transition-all ${paymentMethod === pm.id ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600' : 'text-slate-400'}`}
                                            title={pm.id}
                                        >
                                            <pm.icon size={16} />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <button onClick={handleManualSubmit} disabled={!amount || !merchant} className="w-full py-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl font-bold hover:opacity-90 shadow-lg transition-all active:scale-95 disabled:opacity-50 mt-2">
                            Save Transaction
                        </button>
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};

export default FinanceView;
