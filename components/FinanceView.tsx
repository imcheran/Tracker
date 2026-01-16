
import React, { useState, useMemo, useEffect } from 'react';
import { Transaction } from '../types';
import { 
  Menu, Plus, ArrowUpRight, ArrowDownLeft, Wallet, 
  X, TrendingUp, TrendingDown,
  ShoppingBag, Utensils, Car, Zap, FileText, Smartphone,
  MoreHorizontal, ChevronLeft, ChevronRight, Sparkles, Loader2,
  Calendar, CreditCard, Banknote, Landmark, Target, CheckCircle2,
  Lock, RefreshCw, ChevronDown, Check, Coins, ArrowLeft, Tag,
  Shield, Download, Info, CheckCheck, Edit2, Eye, ShieldCheck,
  BarChart3, Share2, Star, Award, ChevronRightSquare, Map, MapPin
} from 'lucide-react';
import { format, startOfMonth as dfStartOfMonth, endOfMonth as dfEndOfMonth, isWithinInterval, isToday, isYesterday, parseISO, subWeeks, startOfWeek, endOfWeek } from 'date-fns';
import { getFinancialInsights } from '../services/aiService';
import { loadFromStorage, saveToStorage } from '../services/storageService';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

// Helper functions for date-fns members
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

// Mock Data for Credit Tab
const ACTIVE_LOANS = [
    { 
        id: '1', 
        merchant: 'Personal Loan', 
        amount: 500000, 
        emi: 15600, 
        paid: 8, 
        total: 36, 
        status: 'Active', 
        nextDate: '2023-11-05',
        startDate: '2023-03-01',
        interest: 12000,
        processingFee: 2500
    },
];

const formatCurrency = (val: number) => {
    return val.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
};

// Custom Transaction Card based on list_txn_home_view.xml
const TransactionCard: React.FC<{ transaction: Transaction }> = ({ transaction }) => {
    const cat = CATEGORIES.find(c => c.name === transaction.category);
    return (
        <div className="flex-shrink-0 w-[140px] bg-white dark:bg-slate-800 rounded-lg p-3 shadow-sm border border-slate-100 dark:border-slate-700 relative">
            <div className="flex justify-between items-start mb-2">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center`} style={{ backgroundColor: cat?.bg || '#f1f5f9' }}>
                    {cat ? <cat.icon size={16} color={cat.color} /> : <MoreHorizontal size={16} />}
                </div>
                <div className="text-[10px] font-bold text-slate-400 bg-slate-50 dark:bg-slate-700 px-1.5 py-0.5 rounded">
                    {transaction.payment_method}
                </div>
            </div>
            <div className="flex flex-col items-end mb-2">
                <div className="text-xs font-bold text-slate-800 dark:text-white text-right truncate w-full">
                    {transaction.merchant}
                </div>
                <div className={`text-sm font-bold text-right ${transaction.type === 'credit' ? 'text-emerald-500' : 'text-slate-900 dark:text-slate-100'}`}>
                    {transaction.type === 'credit' ? '+' : ''}{formatCurrency(transaction.amount)}
                </div>
            </div>
            
            {/* Dotted Divider */}
            <div className="w-full border-t border-dashed border-slate-300 dark:border-slate-600 my-2" />
            
            <div className="text-[10px] text-slate-400 truncate text-right">
                {format(parseISO(transaction.date), 'MMM d')}
            </div>
        </div>
    );
};

// Helper for Arc Progress (Budget)
const ArcProgress = ({ value, max, size = 120, strokeWidth = 8, color = "#3b82f6" }: { value: number, max: number, size?: number, strokeWidth?: number, color?: string }) => {
    const radius = (size - strokeWidth) / 2;
    const center = size / 2;
    const startAngle = 135;
    const endAngle = 405;
    const angleRange = endAngle - startAngle;
    
    const percentage = Math.min(Math.max(value / max, 0), 1);
    const progressAngle = startAngle + (angleRange * percentage);

    const polarToCartesian = (centerX: number, centerY: number, radius: number, angleInDegrees: number) => {
        const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
        return {
            x: centerX + (radius * Math.cos(angleInRadians)),
            y: centerY + (radius * Math.sin(angleInRadians))
        };
    };

    const start = polarToCartesian(center, center, radius, endAngle);
    const end = polarToCartesian(center, center, radius, startAngle);
    const progressEnd = polarToCartesian(center, center, radius, progressAngle);

    const largeArcFlag = angleRange <= 180 ? "0" : "1";
    const dBackground = [
        "M", start.x, start.y, 
        "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y
    ].join(" ");

    // Progress path needs correct arc flags based on progress
    const progressLargeArcFlag = (progressAngle - startAngle) <= 180 ? "0" : "1";
    const dProgress = [
        "M", polarToCartesian(center, center, radius, startAngle).x, polarToCartesian(center, center, radius, startAngle).y,
        "A", radius, radius, 0, progressLargeArcFlag, 1, progressEnd.x, progressEnd.y
    ].join(" ");

    return (
        <svg width={size} height={size}>
            <path d={dBackground} fill="none" stroke="#e2e8f0" strokeWidth={strokeWidth} strokeLinecap="round" className="dark:stroke-slate-800"/>
            <path d={dProgress} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
        </svg>
    );
};

// Full Circle Progress for Loan Details
const LoanProgress = ({ value, max, size = 120, strokeWidth = 10, color = "#3b82f6" }: { value: number, max: number, size?: number, strokeWidth?: number, color?: string }) => {
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (value / max) * circumference;
    
    return (
        <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
            <svg className="w-full h-full -rotate-90">
                <circle cx="50%" cy="50%" r={radius} fill="none" stroke="#e2e8f0" strokeWidth={strokeWidth} className="dark:stroke-slate-800" />
                <circle 
                    cx="50%" cy="50%" r={radius} fill="none" stroke={color} strokeWidth={strokeWidth} 
                    strokeDasharray={circumference} 
                    strokeDashoffset={offset} 
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                />
            </svg>
        </div>
    );
};

const FinanceView: React.FC<FinanceViewProps> = ({ 
    transactions, onAddTransaction, onDeleteTransaction, onMenuClick 
}) => {
  const [activeTab, setActiveTab] = useState<'analysis' | 'transactions' | 'budget' | 'credit'>('analysis');
  const [showInput, setShowInput] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [showLoanDetails, setShowLoanDetails] = useState<string | null>(null);
  
  // Budget State
  const [overallBudget, setOverallBudget] = useState<number>(() => loadFromStorage('finance_overall_budget', 50000));
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>(() => loadFromStorage('finance_category_budgets', {}));
  const [editingCategoryBudget, setEditingCategoryBudget] = useState<string | null>(null);
  const [tempBudgetInput, setTempBudgetInput] = useState('');

  // AI State
  const [insight, setInsight] = useState<string | null>(null);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);

  // Manual Entry States
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [type, setType] = useState<'credit'|'debit'>('debit');
  const [category, setCategory] = useState('Food');
  const [paymentMethod, setPaymentMethod] = useState('UPI');
  const [notes, setNotes] = useState('');

  useEffect(() => {
      saveToStorage('finance_overall_budget', overallBudget);
  }, [overallBudget]);

  useEffect(() => {
      saveToStorage('finance_category_budgets', categoryBudgets);
  }, [categoryBudgets]);

  const filteredTransactions = useMemo(() => {
      const start = startOfMonth(currentMonth);
      const end = endOfMonth(currentMonth);
      return transactions.filter(t => t.date && isWithinInterval(parseISO(t.date), { start, end }))
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, currentMonth]);

  const stats = useMemo(() => {
      let income = 0;
      let expense = 0;
      filteredTransactions.forEach(t => {
          if (t.exclude_from_budget) return;
          if (t.type === 'credit') income += t.amount;
          else expense += t.amount;
      });
      return { income, expense, balance: income - expense };
  }, [filteredTransactions]);

  const lastWeekStats = useMemo(() => {
      const end = subWeeks(new Date(), 0); 
      const start = subWeeks(new Date(), 1); 
      const lastWeekTxns = transactions.filter(t => t.date && isWithinInterval(parseISO(t.date), { start, end }));
      const expense = lastWeekTxns.filter(t => t.type === 'debit' && !t.exclude_from_budget).reduce((acc, t) => acc + t.amount, 0);
      return { expense, count: lastWeekTxns.length };
  }, [transactions]);

  const categoryData = useMemo(() => {
      const data: Record<string, number> = {};
      const counts: Record<string, number> = {};
      let total = 0;
      
      filteredTransactions.filter(t => t.type === 'debit' && !t.exclude_from_budget).forEach(t => {
          const cat = t.category || 'Other';
          data[cat] = (data[cat] || 0) + t.amount;
          counts[cat] = (counts[cat] || 0) + 1;
          total += t.amount;
      });
      
      CATEGORIES.forEach(c => {
          if (!data[c.name]) data[c.name] = 0;
      });

      return Object.entries(data)
          .map(([name, value]) => ({ 
              name, 
              value, 
              count: counts[name] || 0,
              percentage: total > 0 ? Math.round((value / total) * 100) : 0,
              budget: categoryBudgets[name] || 0
          }))
          .sort((a, b) => b.value - a.value);
  }, [filteredTransactions, categoryBudgets]);

  const topMerchant = useMemo(() => {
      const merchantCounts: Record<string, { count: number, amount: number }> = {};
      filteredTransactions.filter(t => t.type === 'debit').forEach(t => {
          if (!merchantCounts[t.merchant]) merchantCounts[t.merchant] = { count: 0, amount: 0 };
          merchantCounts[t.merchant].count += 1;
          merchantCounts[t.merchant].amount += t.amount;
      });
      const top = Object.entries(merchantCounts).sort((a, b) => b[1].count - a[1].count)[0];
      return top ? { name: top[0], ...top[1] } : null;
  }, [filteredTransactions]);

  const topCredits = useMemo(() => {
      return filteredTransactions
          .filter(t => t.type === 'credit')
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 3);
  }, [filteredTransactions]);

  const topSpends = useMemo(() => {
      return filteredTransactions
          .filter(t => t.type === 'debit')
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 3);
  }, [filteredTransactions]);

  const groupedTransactions = useMemo(() => {
      const groups: Record<string, Transaction[]> = {};
      filteredTransactions.forEach(t => {
          groups[t.date] = groups[t.date] || [];
          groups[t.date].push(t);
      });
      return Object.entries(groups).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime());
  }, [filteredTransactions]);

  const handleManualSubmit = () => {
      if (!amount || !merchant) return;
      const newTransaction: Transaction = {
          id: Date.now().toString(),
          is_transaction: true,
          amount: parseFloat(amount),
          merchant,
          type,
          category: category as any,
          date: format(new Date(), 'yyyy-MM-dd'),
          payment_method: paymentMethod as any,
          notes: notes,
          raw_sms: '',
          createdAt: new Date()
      };
      onAddTransaction(newTransaction);
      setShowInput(false);
      setAmount('');
      setMerchant('');
      setNotes('');
      setInsight(null);
  };

  const handleGenerateInsight = async () => {
      setIsGeneratingInsight(true);
      const result = await getFinancialInsights(filteredTransactions);
      setInsight(result);
      setIsGeneratingInsight(false);
  };

  const nextMonth = () => {
      setCurrentMonth(new Date(currentMonth.setMonth(currentMonth.getMonth() + 1)));
      setInsight(null);
  };
  const prevMonth = () => {
      setCurrentMonth(new Date(currentMonth.setMonth(currentMonth.getMonth() - 1)));
      setInsight(null);
  };

  const getCategoryIcon = (catName: string) => {
      const cat = CATEGORIES.find(c => c.name === catName);
      return cat ? <cat.icon size={18} color={cat.color} /> : <MoreHorizontal size={18} />;
  };

  const getCategoryBg = (catName: string) => {
      return CATEGORIES.find(c => c.name === catName)?.bg || '#f1f5f9';
  };

  const getCategoryColor = (catName: string) => {
      return CATEGORIES.find(c => c.name === catName)?.color || '#94a3b8';
  }

  const handleSaveCategoryBudget = (catName: string) => {
      const val = parseFloat(tempBudgetInput);
      if (!isNaN(val)) {
          setCategoryBudgets(prev => ({ ...prev, [catName]: val }));
      }
      setEditingCategoryBudget(null);
      setTempBudgetInput('');
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-950 font-sans relative overflow-hidden">
        {/* Header */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 z-20 transition-colors">
            <div className="pt-safe px-4 pb-2 flex items-center justify-between min-h-16">
                <div className="flex items-center gap-3">
                    <button onClick={onMenuClick} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><Menu size={20} /></button>
                    <div className="flex flex-col">
                        <div className="flex items-center gap-1">
                            <button onClick={prevMonth} className="p-0.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400"><ChevronLeft size={16} /></button>
                            <span className="text-lg font-bold text-slate-800 dark:text-white tabular-nums px-1">{format(currentMonth, 'MMMM yyyy')}</span>
                            <button onClick={nextMonth} className="p-0.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400"><ChevronRight size={16} /></button>
                        </div>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button 
                        onClick={handleGenerateInsight} 
                        className="p-2 text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20 rounded-full hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
                        title="Get AI Insights"
                    >
                        {isGeneratingInsight ? <Loader2 size={20} className="animate-spin" /> : <Sparkles size={20} />}
                    </button>
                </div>
            </div>
            
            {/* Tabs */}
            <div className="flex px-4 gap-6 text-sm font-bold border-t border-slate-50 dark:border-slate-800/50 overflow-x-auto no-scrollbar">
                {['analysis', 'transactions', 'budget', 'credit'].map((tab) => (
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

        <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar pb-24">
            
            {activeTab === 'analysis' && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
                    {/* 1. Balance Summary Card */}
                    <div className="bg-[#1e293b] rounded-3xl p-6 shadow-sm relative overflow-hidden text-white">
                        <div className="flex items-stretch divide-x divide-slate-700">
                            <div className="flex-1 px-2 text-center">
                                <div className="text-xs text-slate-400 mb-1">Income</div>
                                <div className="text-lg font-bold truncate">{formatCurrency(stats.income)}</div>
                            </div>
                            <div className="flex-1 px-2 text-center">
                                <div className="text-xs text-slate-400 mb-1">Spends</div>
                                <div className="text-lg font-bold truncate">{formatCurrency(stats.expense)}</div>
                            </div>
                            <div className="flex-1 px-2 text-center relative">
                                <div className="text-xs text-emerald-400 mb-1 font-bold">Available</div>
                                <div className="text-xl font-bold flex items-center justify-center gap-1">
                                    {formatCurrency(stats.balance)}
                                    <Lock size={12} className="text-slate-500" />
                                </div>
                                <div className="text-[10px] text-slate-500 mt-1">Updated Just Now</div>
                            </div>
                        </div>
                    </div>

                    {/* 2. Top Spends with Map (summary_top_txns_card_view.xml) */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-0 shadow-sm border border-slate-100 dark:border-slate-800 overflow-hidden">
                        <div className="px-6 pt-4 pb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">Top Spends</div>
                        
                        {/* Map Placeholder */}
                        <div className="relative h-[150px] bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                            <Map size={48} className="text-slate-300 dark:text-slate-600" />
                            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm px-4 py-1.5 rounded-full shadow-sm text-[10px] font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 uppercase tracking-wide cursor-pointer flex items-center gap-1">
                                <MapPin size={10} /> Show Map
                            </div>
                        </div>

                        <div className="p-2">
                            {topSpends.length > 0 ? (
                                topSpends.map(t => (
                                    <div key={t.id} className="flex items-center gap-3 p-3 border-b border-slate-50 dark:border-slate-800/50 last:border-0">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-slate-500 bg-slate-50 dark:bg-slate-800`}>
                                            {getCategoryIcon(t.category)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="text-sm font-bold text-slate-800 dark:text-white truncate">{t.merchant}</div>
                                            <div className="text-[10px] text-slate-400">{format(parseISO(t.date), 'd MMM')}</div>
                                        </div>
                                        <div className="text-sm font-bold text-slate-800 dark:text-white">{formatCurrency(t.amount)}</div>
                                    </div>
                                ))
                            ) : (
                                <div className="text-center py-6 text-xs text-slate-400 italic">No spends this month</div>
                            )}
                            <button className="w-full py-3 text-center text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                See All
                            </button>
                        </div>
                    </div>

                    {/* 3. Last Week Summary (summary_last_week_card_view.xml) */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between mb-4">
                            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Last Week</span>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-900/30 flex items-center justify-center shrink-0">
                                <BarChart3 size={24} className="text-indigo-500" />
                            </div>
                            <div>
                                <div className="text-xl font-bold text-slate-800 dark:text-white">{formatCurrency(lastWeekStats.expense)}</div>
                                <div className="text-xs text-slate-500">You spent this amount across {lastWeekStats.count} transactions.</div>
                            </div>
                        </div>
                    </div>

                    {/* 4. Top Categories */}
                    <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Top Categories</span>
                        </div>
                        <div className="flex gap-4">
                            {/* Chart Area */}
                            <div className="w-1/2 h-32 relative">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={categoryData.slice(0, 4)}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={30}
                                            outerRadius={50}
                                            paddingAngle={5}
                                            dataKey="value"
                                        >
                                            {categoryData.slice(0, 4).map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={getCategoryColor(entry.name)} stroke="none" />
                                            ))}
                                        </Pie>
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <span className="text-[10px] font-bold text-slate-400">EXP</span>
                                </div>
                            </div>
                            
                            {/* Legend Area */}
                            <div className="w-1/2 flex flex-col justify-center gap-2">
                                {categoryData.slice(0, 3).map((cat, i) => (
                                    <div key={i} className="flex justify-between items-center text-xs">
                                        <div className="flex items-center gap-1.5 truncate">
                                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getCategoryColor(cat.name) }} />
                                            <span className="text-slate-600 dark:text-slate-300 font-medium truncate max-w-[80px]">{cat.name}</span>
                                        </div>
                                        <span className="text-slate-500 font-bold">{Math.round(cat.percentage)}%</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <button className="w-full mt-2 py-2 text-center text-xs font-bold text-blue-600 dark:text-blue-400 border-t border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                            See All Categories
                        </button>
                    </div>

                    {/* AI Insight Card */}
                    {insight && (
                        <div className="bg-gradient-to-r from-indigo-500 to-purple-600 p-5 rounded-2xl shadow-lg text-white relative">
                            <button onClick={() => setInsight(null)} className="absolute top-3 right-3 p-1 hover:bg-white/10 rounded-full"><X size={16}/></button>
                            <div className="flex items-start gap-3">
                                <Sparkles size={20} className="mt-1 shrink-0 text-yellow-300" />
                                <div>
                                    <h3 className="font-bold text-sm uppercase tracking-wide opacity-90 mb-1">Smart Analysis</h3>
                                    <p className="text-sm font-medium leading-relaxed opacity-95">{insight}</p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Other tabs remain similar... just simplified for XML output brevity where not changed */}
            {activeTab === 'transactions' && (
                <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
                    {groupedTransactions.map(([date, txns]) => {
                        const parsedDate = parseISO(date);
                        let dateLabel = format(parsedDate, 'd MMM yyyy');
                        if (isToday(parsedDate)) dateLabel = "Today";
                        if (isYesterday(parsedDate)) dateLabel = "Yesterday";

                        return (
                            <div key={date}>
                                <div className="flex items-center gap-4 mb-3 px-1">
                                    <h4 className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">{dateLabel}</h4>
                                    <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1"></div>
                                </div>
                                <div className="space-y-3">
                                    {txns.map(t => (
                                        <div 
                                            key={t.id} 
                                            onClick={() => setSelectedTransaction(t)}
                                            className="group bg-white dark:bg-slate-900 p-4 rounded-2xl flex items-center justify-between shadow-sm border border-slate-100 dark:border-slate-800 hover:shadow-md transition-all cursor-pointer"
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center`} style={{ backgroundColor: getCategoryBg(t.category) }}>
                                                    {getCategoryIcon(t.category)}
                                                </div>
                                                <div>
                                                    <div className="font-bold text-slate-800 dark:text-white text-sm">{t.merchant}</div>
                                                    <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
                                                        <span>{t.category}</span>
                                                        <span className="w-1 h-1 bg-slate-300 rounded-full"/>
                                                        <span>{t.payment_method}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className={`font-mono font-bold text-base ${t.type === 'credit' ? 'text-emerald-600' : 'text-slate-800 dark:text-slate-200'}`}>
                                                    {t.type === 'credit' ? '+' : '-'} {formatCurrency(t.amount).replace('₹', '₹ ')}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {activeTab === 'budget' && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 space-y-6">
                    {/* Simplified Budget Layout - simplified_budget_txn_list_layout.xml */}
                    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-100 dark:border-slate-800 relative overflow-hidden">
                        <div className="flex items-center gap-6">
                            {/* Arc Progress - Safe To Spend */}
                            <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
                                <ArcProgress 
                                    value={overallBudget - stats.expense} 
                                    max={overallBudget} 
                                    size={120} 
                                    strokeWidth={10} 
                                    color={stats.expense > overallBudget ? '#ef4444' : '#10b981'}
                                />
                                <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
                                    <span className="text-[9px] font-bold text-slate-400 uppercase">Safe to spend</span>
                                    <span className="text-xl font-bold text-slate-800 dark:text-white">{formatCurrency(Math.max(0, (overallBudget - stats.expense) / 30))}</span>
                                    <span className="text-[9px] text-slate-400">per day</span>
                                </div>
                            </div>

                            {/* Stats */}
                            <div className="flex-1 flex flex-col gap-4">
                                <div>
                                    <div className="text-xl font-bold text-slate-900 dark:text-white">{formatCurrency(stats.expense)}</div>
                                    <div className="text-xs text-slate-500">Total Spent</div>
                                </div>
                                <div>
                                    <div className="text-xl font-bold text-emerald-600">{formatCurrency(stats.income)}</div>
                                    <div className="text-xs text-slate-500">Total Income</div>
                                </div>
                            </div>
                        </div>

                        {/* Footer Message */}
                        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <span className="text-xs text-slate-500 italic">Users who set budget save 20% more!</span>
                            <button className="p-2 text-slate-400 hover:text-blue-500"><Edit2 size={16}/></button>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === 'credit' && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 space-y-6">
                    {/* Pay Later Bill - pay_later_bill.xml layout implementation */}
                    <div className="bg-slate-800 rounded-3xl overflow-hidden shadow-lg relative text-white border border-slate-700">
                        <div className="bg-white/5 p-4 flex items-center justify-between">
                            <span className="text-[10px] font-bold text-indigo-300 tracking-widest uppercase">Due in 12 Days</span>
                            <span className="bg-black/20 text-[10px] px-2 py-0.5 rounded text-slate-300">Bill</span>
                        </div>
                        
                        <div className="p-6">
                            <div className="text-lg font-bold font-sans mb-1 text-slate-200">Axio Pay Later</div>
                            <div className="flex items-end gap-2 mb-6">
                                <div className="text-4xl font-bold">₹12,450</div>
                                <div className="mb-2 text-emerald-400"><CheckCheck size={20} /></div>
                            </div>

                            <div className="flex items-center justify-between mt-8">
                                <button className="flex items-center gap-2 text-slate-400 text-xs font-bold hover:text-white transition-colors">
                                    <div className="p-1.5 bg-white/10 rounded-full"><Eye size={12}/></div>
                                    VIEW BILL
                                </button>
                                <button className="bg-white text-slate-900 px-6 py-2.5 rounded-full text-sm font-bold flex items-center gap-2 hover:bg-slate-200 transition-colors shadow-lg">
                                    PAY DUE <ArrowUpRight size={14} />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Active Plans List */}
                    {ACTIVE_LOANS.map(loan => (
                        <div 
                            key={loan.id} 
                            onClick={() => setShowLoanDetails(loan.id)}
                            className="bg-white dark:bg-slate-900 rounded-3xl p-0 shadow-sm border border-slate-100 dark:border-slate-800 relative overflow-hidden cursor-pointer active:scale-95 transition-transform"
                        >
                            {/* Top Section */}
                            <div className="p-6 bg-slate-50 dark:bg-slate-800/50 pb-8">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="text-xs text-slate-400">As of {format(new Date(), 'dd MMM')}</div>
                                    <ShieldCheck size={16} className="text-emerald-500" />
                                </div>
                                
                                <div className="flex justify-center items-baseline gap-1 mb-2">
                                    <span className="text-4xl font-bold text-slate-800 dark:text-white">{loan.paid}</span>
                                    <span className="text-xl text-slate-400">/{loan.total}</span>
                                </div>
                                <div className="text-center text-xs font-bold text-slate-500 uppercase tracking-widest">EMIs Completed</div>
                                
                                {/* Progress Dots */}
                                <div className="flex justify-center gap-1 mt-4">
                                    {Array.from({ length: Math.min(10, loan.total) }).map((_, i) => (
                                        <div key={i} className={`h-1.5 w-1.5 rounded-full ${i < loan.paid ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
                                    ))}
                                </div>
                            </div>

                            {/* Bottom Section - Split */}
                            <div className="flex divide-x divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                                <div className="flex-1 p-4 text-center">
                                    <div className="text-lg font-bold text-slate-800 dark:text-white">{formatCurrency(loan.paid * loan.emi)}</div>
                                    <div className="text-[10px] text-slate-400 uppercase font-bold mt-1">Principal Paid</div>
                                </div>
                                <div className="flex-1 p-4 text-center">
                                    <div className="text-lg font-bold text-slate-800 dark:text-white">{formatCurrency((loan.total - loan.paid) * loan.emi)}</div>
                                    <div className="text-[10px] text-slate-400 uppercase font-bold mt-1">Outstanding</div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>

        <div className="fixed bottom-6 right-6 z-30 mb-safe">
            <button onClick={() => setShowInput(true)} className="w-14 h-14 bg-blue-600 text-white rounded-2xl shadow-xl shadow-blue-600/30 flex items-center justify-center hover:bg-blue-700 hover:scale-105 transition-all active:scale-95">
                <Plus size={28} />
            </button>
        </div>

        {/* Loan Details Modal - tranche_details_card_view.xml implementation */}
        {showLoanDetails && (
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in" onClick={() => setShowLoanDetails(null)}>
                <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md h-[90vh] sm:h-auto overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col animate-slide-up" onClick={e => e.stopPropagation()}>
                    <div className="p-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 sticky top-0 bg-white dark:bg-slate-900 z-10">
                        <button onClick={() => setShowLoanDetails(null)} className="p-2 -ml-2 text-slate-500 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><ChevronDown size={24}/></button>
                        <span className="font-bold text-lg text-slate-800 dark:text-white">Loan Details</span>
                        <div className="w-10"></div>
                    </div>

                    <div className="p-6">
                        {/* Circular Progress Area */}
                        <div className="flex flex-col items-center mb-8">
                            <div className="relative w-32 h-32 flex items-center justify-center mb-4">
                                <LoanProgress 
                                    value={ACTIVE_LOANS[0].paid} 
                                    max={ACTIVE_LOANS[0].total} 
                                    size={128} 
                                    strokeWidth={12} 
                                    color="#10b981" 
                                />
                                <div className="absolute inset-0 flex flex-col items-center justify-center pt-2">
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">Paid</span>
                                    <span className="text-xl font-bold text-slate-800 dark:text-white">{Math.round((ACTIVE_LOANS[0].paid / ACTIVE_LOANS[0].total) * 100)}%</span>
                                </div>
                            </div>
                            <div className="text-center">
                                <div className="text-3xl font-bold text-slate-900 dark:text-white mb-1">
                                    {formatCurrency(ACTIVE_LOANS[0].emi)}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400">/month</div>
                            </div>
                        </div>

                        {/* Paid vs Outstanding Box */}
                        <div className="flex bg-slate-50 dark:bg-slate-800 rounded-2xl p-4 divide-x divide-slate-200 dark:divide-slate-700 mb-8">
                            <div className="flex-1 flex flex-col items-center">
                                <span className="text-xs text-slate-500 mb-1">Paid</span>
                                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(ACTIVE_LOANS[0].paid * ACTIVE_LOANS[0].emi)}</span>
                            </div>
                            <div className="flex-1 flex flex-col items-center">
                                <span className="text-xs text-slate-500 mb-1">Outstanding</span>
                                <span className="text-lg font-bold text-slate-800 dark:text-white">{formatCurrency((ACTIVE_LOANS[0].total - ACTIVE_LOANS[0].paid) * ACTIVE_LOANS[0].emi)}</span>
                            </div>
                        </div>

                        {/* Purchase Details List */}
                        <div className="space-y-6">
                            <h3 className="font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2 mb-4">Purchase Details</h3>
                            
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500 dark:text-slate-400">Purchase Date</span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">{format(parseISO(ACTIVE_LOANS[0].startDate || '2023-01-01'), 'dd MMM yyyy')}</span>
                            </div>
                            
                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500 dark:text-slate-400">Purchase Amount</span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">{formatCurrency(ACTIVE_LOANS[0].amount)}</span>
                            </div>

                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500 dark:text-slate-400">First Payment</span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">{formatCurrency(ACTIVE_LOANS[0].processingFee || 0)}</span>
                            </div>

                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500 dark:text-slate-400">Repayment</span>
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-500">{ACTIVE_LOANS[0].total} Months</span>
                                    <span className="font-medium text-slate-800 dark:text-slate-200">{formatCurrency(ACTIVE_LOANS[0].total * ACTIVE_LOANS[0].emi)}</span>
                                </div>
                            </div>

                            <div className="flex justify-between items-center text-sm">
                                <span className="text-slate-500 dark:text-slate-400">Interest Amount</span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">{formatCurrency(ACTIVE_LOANS[0].interest || 0)}</span>
                            </div>

                            <div className="flex justify-between items-center text-sm pt-4 border-t border-slate-100 dark:border-slate-800">
                                <span className="text-slate-500 dark:text-slate-400">Total Amount Payable</span>
                                <span className="font-bold text-slate-900 dark:text-white text-lg">{formatCurrency((ACTIVE_LOANS[0].total * ACTIVE_LOANS[0].emi) + (ACTIVE_LOANS[0].processingFee || 0))}</span>
                            </div>
                        </div>
                    </div>
                    
                    {/* No Cost Badge */}
                    <div className="absolute top-20 right-0 bg-blue-600 text-white text-[10px] font-bold px-3 py-1 rounded-l-full shadow-md">
                        NO COST EMI
                    </div>
                </div>
            </div>
        )}

        {/* Transaction Detail Modal */}
        {selectedTransaction && (
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in" onClick={() => setSelectedTransaction(null)}>
                <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md h-[90vh] sm:h-auto rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-slide-up" onClick={e => e.stopPropagation()}>
                    <div className="h-16 flex items-center justify-between px-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                        <div className="flex items-center gap-3">
                            <button onClick={() => setSelectedTransaction(null)} className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
                                <ArrowLeft size={24} />
                            </button>
                            <span className="font-bold text-lg text-slate-800 dark:text-white">Transaction Details</span>
                        </div>
                    </div>
                    
                    <div className="p-6 flex flex-col items-center flex-1 overflow-y-auto">
                        <div className="w-16 h-16 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-500 flex items-center justify-center mb-4 ring-8 ring-blue-50/50 dark:ring-blue-900/10">
                            {getCategoryIcon(selectedTransaction.category)}
                        </div>
                        <div className="text-sm font-medium text-slate-500 mb-1">
                            {selectedTransaction.merchant}
                        </div>
                        <div className="text-3xl font-bold text-slate-900 dark:text-white mb-6">
                            {formatCurrency(selectedTransaction.amount)}
                        </div>
                        
                        <div className="w-full bg-slate-50 dark:bg-slate-800/50 rounded-3xl p-6 space-y-5">
                            <div className="flex justify-between items-center py-1">
                                <span className="text-sm font-medium text-slate-500">Status</span>
                                <span className="text-sm font-bold text-emerald-600 bg-emerald-100 dark:bg-emerald-900/30 px-3 py-1 rounded-full flex items-center gap-1.5">
                                    <CheckCircle2 size={14} strokeWidth={2.5}/> Completed
                                </span>
                            </div>
                            <div className="h-px bg-slate-200 dark:bg-slate-700/50" />
                            <div className="flex justify-between items-center py-1">
                                <div className="flex items-center gap-2 text-slate-500">
                                    <Calendar size={16} />
                                    <span className="text-sm font-medium">Date</span>
                                </div>
                                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{format(new Date(selectedTransaction.date), 'dd MMM yyyy')}</span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                                <div className="flex items-center gap-2 text-slate-500">
                                    <Tag size={16} />
                                    <span className="text-sm font-medium">Category</span>
                                </div>
                                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{selectedTransaction.category}</span>
                            </div>
                            <div className="flex justify-between items-center py-1">
                                <div className="flex items-center gap-2 text-slate-500">
                                    <Wallet size={16} />
                                    <span className="text-sm font-medium">Payment</span>
                                </div>
                                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{selectedTransaction.payment_method}</span>
                            </div>
                            {selectedTransaction.notes && (
                                <>
                                    <div className="h-px bg-slate-200 dark:bg-slate-700/50" />
                                    <div className="py-1">
                                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-2">Notes</span>
                                        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700">
                                            {selectedTransaction.notes}
                                        </p>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>

                    <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 shrink-0">
                        <div className="flex gap-4">
                            <button onClick={() => { onDeleteTransaction(selectedTransaction.id); setSelectedTransaction(null); }} className="flex-1 py-3.5 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-2xl font-bold text-sm transition-colors hover:bg-red-100 dark:hover:bg-red-900/30">Delete</button>
                            <button onClick={() => setSelectedTransaction(null)} className="flex-[2] py-3.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-2xl font-bold text-sm shadow-lg shadow-slate-900/20 transition-transform active:scale-95">Done</button>
                        </div>
                    </div>
                </div>
            </div>
        )}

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
                                    placeholder="Title / Merchant" 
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
                            <div className="flex-[1.5]">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1 mb-1 block">Note</label>
                                <input 
                                    type="text" 
                                    placeholder="Optional" 
                                    value={notes} 
                                    onChange={e => setNotes(e.target.value)} 
                                    className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-medium text-slate-800 dark:text-white text-sm h-[42px]" 
                                />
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
