import React, { useState, useMemo, useEffect } from 'react';
import { Transaction, Debtor, Debt, SavingsGoal } from '../types';
import { 
  Menu, Plus, Wallet, X, TrendingUp, TrendingDown,
  ChevronLeft, ChevronRight, Sparkles, Loader2,
  Search, Filter, AlertCircle, RefreshCw, Settings, Check,
  UtensilsCrossed, Bus, Gamepad2, Bandage, ShoppingBag, Plane, Wifi, 
  Notebook, Gift, CircleDot, CreditCard, User, Banknote, Landmark, CircleDollarSign,
  ArrowUpCircle, ArrowDownCircle, Trash2, Edit2, Users, Pencil, CheckCircle, Target, PiggyBank, Briefcase, Car, Home
} from 'lucide-react';
import { 
  format, isWithinInterval, isToday, eachDayOfInterval, 
  getDay, addMonths, isSameDay, addDays
} from 'date-fns';
import { getFinancialInsights } from '../services/aiService';
import { loadFromStorage, saveToStorage } from '../services/storageService';
import { readRecentSms, parseBankingSms } from '../services/smsService';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, Tooltip } from 'recharts';
import { Capacitor } from '@capacitor/core';
import { CURRENCIES, DEFAULT_CATEGORIES, DEFAULT_ACCOUNTS } from '../data/financeData';

// Safe date helpers and local polyfills
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const parseISO = (str: string) => new Date(str);
const subDays = (date: Date, n: number) => addDays(date, -n);
const subMonths = (date: Date, n: number) => addMonths(date, -n);

interface FinanceViewProps {
  transactions: Transaction[];
  onAddTransaction: (t: Transaction) => void;
  onUpdateTransaction?: (t: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onMenuClick?: () => void;
  onAddTransactions?: (t: Transaction[]) => void;
  // Debt Props
  debtors?: Debtor[];
  debts?: Debt[];
  onAddDebtor?: (d: Debtor) => void;
  onDeleteDebtor?: (id: string) => void;
  onUpdateDebtor?: (d: Debtor) => void;
  onAddDebt?: (d: Debt) => void;
  onUpdateDebt?: (d: Debt) => void;
  onDeleteDebt?: (id: string) => void;
  // Goal Props
  goals?: SavingsGoal[];
  onAddGoal?: (g: SavingsGoal) => void;
  onUpdateGoal?: (g: SavingsGoal) => void;
  onDeleteGoal?: (id: string) => void;
}

// Icon Mapping
const ICON_MAP: Record<string, any> = {
  'utensils-crossed': UtensilsCrossed,
  'bus': Bus,
  'gamepad-2': Gamepad2,
  'bandaid': Bandage,
  'shopping-bag': ShoppingBag,
  'plane': Plane,
  'wifi': Wifi,
  'notebook': Notebook,
  'gift': Gift,
  'circle-dot': CircleDot,
  'credit-card': CreditCard,
  'user': User,
  'banknote': Banknote,
  'landmark': Landmark,
  'circle-dollar-sign': CircleDollarSign,
  'target': Target,
  'piggy-bank': PiggyBank,
  'briefcase': Briefcase,
  'car': Car,
  'home': Home
};

const GOAL_ICONS = ['target', 'piggy-bank', 'plane', 'car', 'home', 'briefcase', 'gift'];
const GOAL_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

// Normalize categories for consistency
const normalizeCategory = (catName: string) => {
    if (catName === 'Transport') return 'Transportation';
    if (catName === 'Health') return 'Healthcare';
    if (catName === 'Bills') return 'Utilities';
    return catName;
};

const FinanceView: React.FC<FinanceViewProps> = ({ 
    transactions, onAddTransaction, onUpdateTransaction, onDeleteTransaction, onMenuClick, onAddTransactions,
    debtors = [], debts = [], onAddDebtor, onDeleteDebtor, onUpdateDebtor,
    onAddDebt, onUpdateDebt, onDeleteDebt,
    goals = [], onAddGoal, onUpdateGoal, onDeleteGoal
}) => {
  // ... state declarations ...
  const [activeTab, setActiveTab] = useState<'overview' | 'transactions' | 'calendar' | 'budget' | 'debts' | 'goals'>('overview');
  const [showInput, setShowInput] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  // Editing State
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);

  // Settings State
  const [currency, setCurrency] = useState(() => loadFromStorage('finance_currency', { code: 'INR', symbol: '₹' }));
  const [showSettings, setShowSettings] = useState(false);
  const [showBudgetEditor, setShowBudgetEditor] = useState(false);

  // Debt UI State
  const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(null);
  const [showDebtorModal, setShowDebtorModal] = useState(false);
  const [showDebtModal, setShowDebtModal] = useState(false);
  const [debtTypeFilter, setDebtTypeFilter] = useState<'Person' | 'Other'>('Person');
  
  // Goal UI State
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [showGoalDepositModal, setShowGoalDepositModal] = useState(false);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [goalAmountInput, setGoalAmountInput] = useState('');

  // Debt Form State
  const [debtorName, setDebtorName] = useState('');
  const [debtorType, setDebtorType] = useState('Person');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDesc, setDebtDesc] = useState('');
  const [debtActionType, setDebtActionType] = useState<'Borrow' | 'Lend'>('Borrow');
  
  // Goal Form State
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalIcon, setGoalIcon] = useState(GOAL_ICONS[0]);
  const [goalColor, setGoalColor] = useState(GOAL_COLORS[0]);
  const [goalDeadline, setGoalDeadline] = useState('');

  // Budget State
  const [overallBudget, setOverallBudget] = useState<number>(() => loadFromStorage('finance_overall_budget', 50000));
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>(() => loadFromStorage('finance_category_budgets', {
      'Food': 15000, 'Transportation': 5000, 'Shopping': 10000, 'Utilities': 8000
  }));

  // Sync State
  const [isSyncingSms, setIsSyncingSms] = useState(false);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);
  const [insight, setInsight] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');

  // Manual Entry States
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [type, setType] = useState<'credit'|'debit'>('debit');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0].name);
  const [paymentMethod, setPaymentMethod] = useState(DEFAULT_ACCOUNTS[0].name);
  const [notes, setNotes] = useState('');
  const [entryDate, setEntryDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  useEffect(() => { saveToStorage('finance_overall_budget', overallBudget); }, [overallBudget]);
  useEffect(() => { saveToStorage('finance_category_budgets', categoryBudgets); }, [categoryBudgets]);
  useEffect(() => { saveToStorage('finance_currency', currency); }, [currency]);

  // Populate forms
  useEffect(() => {
      if (editingTransaction) {
          setAmount(editingTransaction.amount.toString());
          setMerchant(editingTransaction.merchant);
          setType(editingTransaction.type);
          setCategory(editingTransaction.category);
          setPaymentMethod(editingTransaction.payment_method);
          setNotes(editingTransaction.notes || '');
          setEntryDate(editingTransaction.date);
          setShowInput(true);
      }
  }, [editingTransaction]);

  useEffect(() => {
      if (editingDebt) {
          setDebtAmount(editingDebt.amount.toString());
          setDebtDesc(editingDebt.description);
          setDebtActionType(editingDebt.type);
          setShowDebtModal(true);
      }
  }, [editingDebt]);

  useEffect(() => {
      if (editingGoal) {
          setGoalName(editingGoal.name);
          setGoalTarget(editingGoal.targetAmount.toString());
          setGoalCurrent(editingGoal.currentAmount.toString());
          setGoalIcon(editingGoal.icon);
          setGoalColor(editingGoal.color);
          setGoalDeadline(editingGoal.deadline || '');
          setShowGoalModal(true);
      }
  }, [editingGoal]);

  const resetForm = () => {
      setAmount('');
      setMerchant('');
      setNotes('');
      setEntryDate(format(new Date(), 'yyyy-MM-dd'));
      setEditingTransaction(null);
  };

  const resetDebtForm = () => {
      setDebtAmount('');
      setDebtDesc('');
      setEditingDebt(null);
  };

  const resetGoalForm = () => {
      setGoalName('');
      setGoalTarget('');
      setGoalCurrent('0');
      setGoalIcon(GOAL_ICONS[0]);
      setGoalColor(GOAL_COLORS[0]);
      setGoalDeadline('');
      setEditingGoal(null);
  };

  // Format Helpers
  const formatCurrency = (val: number) => {
      return val.toLocaleString('en-US', { style: 'currency', currency: currency.code, maximumFractionDigits: 0 });
  };

  const formatCompactCurrency = (val: number) => {
      if (val >= 1000000) return `${currency.symbol}${(val/1000000).toFixed(1)}M`;
      if (val >= 1000) return `${currency.symbol}${(val/1000).toFixed(1)}k`;
      return `${currency.symbol}${val}`;
  };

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
          const cat = normalizeCategory(t.category) || 'Other';
          data[cat] = (data[cat] || 0) + t.amount;
          total += t.amount;
      });
      
      return Object.entries(data)
          .map(([name, value]) => {
              const catData = DEFAULT_CATEGORIES.find(c => c.name === name) || { color: '#94a3b8' };
              return { 
                  name, 
                  value, 
                  percentage: total > 0 ? Math.round((value / total) * 100) : 0,
                  color: catData.color
              };
          })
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

  const last7DaysData = useMemo(() => {
      const end = new Date();
      const start = subDays(end, 6);
      const days = eachDayOfInterval({ start, end });
      
      return days.map(day => {
          const dateStr = format(day, 'yyyy-MM-dd');
          const dayTxns = transactions.filter(t => t.date === dateStr && t.type === 'debit' && !t.exclude_from_budget);
          return {
              day: format(day, 'EEE'),
              date: dateStr,
              amount: dayTxns.reduce((sum, t) => sum + t.amount, 0)
          };
      });
  }, [transactions]);

  // Debt Stats
  const debtStats = useMemo(() => {
      let totalBorrowed = 0;
      let totalLent = 0;
      debts.forEach(d => {
          if (d.type === 'Borrow') totalBorrowed += d.amount;
          else totalLent += d.amount;
      });
      return {
          totalNet: totalBorrowed - totalLent,
          totalBorrowed,
          totalLent
      };
  }, [debts]);

  // Actions
  const handleSyncSms = async (silent = false) => {
      if (!Capacitor.isNativePlatform()) {
          if (!silent) alert("SMS Sync available on mobile only.");
          return;
      }
      setIsSyncingSms(true);
      try {
          const messages = await readRecentSms(100);
          let newTxns: Transaction[] = [];
          if (messages && messages.length > 0) {
              messages.forEach(msg => {
                  const parsed = parseBankingSms(msg);
                  if (parsed) {
                      const exists = transactions.some(t => 
                          (t.raw_sms && t.raw_sms === parsed.raw_sms) ||
                          (t.amount === parsed.amount && t.date === parsed.date && t.merchant === parsed.merchant)
                      );
                      if (!exists) {
                          newTxns.push({ ...parsed, id: `sms-${msg.id}-${Date.now()}`, createdAt: new Date() } as Transaction);
                      }
                  }
              });
              
              if (newTxns.length > 0) {
                  if (onAddTransactions) onAddTransactions(newTxns);
                  else newTxns.forEach(t => onAddTransaction(t));
                  if (!silent) alert(`Synced ${newTxns.length} new transactions.`);
              } else if (!silent) {
                  alert("No new transactions found in recent SMS.");
              }
          } else if (!silent) alert("No recent SMS found.");
      } catch (e) { 
          console.error(e); 
          if(!silent) alert("Sync failed. Please check app permissions."); 
      }
      finally { setIsSyncingSms(false); }
  };

  const handleManualSubmit = () => {
      if (!amount || !merchant) return;
      
      const txData: Transaction = {
          id: editingTransaction ? editingTransaction.id : Date.now().toString(),
          is_transaction: true,
          amount: parseFloat(amount),
          merchant,
          type,
          category,
          date: entryDate,
          payment_method: paymentMethod,
          notes,
          raw_sms: editingTransaction?.raw_sms || '',
          createdAt: editingTransaction?.createdAt || new Date()
      };

      if (editingTransaction && onUpdateTransaction) {
          onUpdateTransaction(txData);
      } else {
          onAddTransaction(txData);
      }
      
      setShowInput(false);
      resetForm();
  };

  const handleAddDebtor = () => {
      if (!debtorName || !onAddDebtor) return;
      const accountType = DEFAULT_ACCOUNTS.find(a => a.name === debtorType);
      onAddDebtor({
          id: Date.now().toString(),
          name: debtorName,
          type: debtorType,
          icon: accountType?.icon,
          color: accountType?.color,
          createdAt: new Date()
      });
      setShowDebtorModal(false);
      setDebtorName('');
  };

  const handleSaveDebt = () => {
      if (!selectedDebtorId || !debtAmount) return;
      
      const debtData: Debt = {
          id: editingDebt ? editingDebt.id : Date.now().toString(),
          debtorId: selectedDebtorId,
          amount: parseFloat(debtAmount),
          description: debtDesc || (debtActionType === 'Borrow' ? 'Borrowed' : 'Lent'),
          date: format(new Date(), 'yyyy-MM-dd'),
          type: debtActionType,
          createdAt: editingDebt?.createdAt || new Date()
      };

      if (editingDebt && onUpdateDebt) {
          onUpdateDebt(debtData);
      } else if (onAddDebt) {
          onAddDebt(debtData);
      }

      setShowDebtModal(false);
      resetDebtForm();
  };

  const handleSettleUp = () => {
      if (!selectedDebtorId || !onDeleteDebt) return;
      if (confirm("Are you sure you want to settle all debts with this contact? This will delete the transaction history.")) {
          debts.filter(d => d.debtorId === selectedDebtorId).forEach(d => onDeleteDebt(d.id));
      }
  };

  const handleSaveGoal = () => {
      if (!goalName || !goalTarget || !onAddGoal) return;
      
      const goalData: SavingsGoal = {
          id: editingGoal ? editingGoal.id : Date.now().toString(),
          name: goalName,
          targetAmount: parseFloat(goalTarget),
          currentAmount: parseFloat(goalCurrent),
          color: goalColor,
          icon: goalIcon,
          deadline: goalDeadline || undefined,
          createdAt: editingGoal?.createdAt || new Date()
      };

      if (editingGoal && onUpdateGoal) {
          onUpdateGoal(goalData);
      } else if (onAddGoal) {
          onAddGoal(goalData);
      }

      setShowGoalModal(false);
      resetGoalForm();
  };

  const handleDepositToGoal = () => {
      if (!selectedGoalId || !goalAmountInput || !onUpdateGoal) return;
      const goal = goals.find(g => g.id === selectedGoalId);
      if (goal) {
          const amount = parseFloat(goalAmountInput);
          onUpdateGoal({
              ...goal,
              currentAmount: goal.currentAmount + amount
          });
      }
      setShowGoalDepositModal(false);
      setGoalAmountInput('');
      setSelectedGoalId(null);
  };

  const getCategoryIcon = (catName: string) => {
      const normalized = normalizeCategory(catName);
      const cat = DEFAULT_CATEGORIES.find(c => c.name === normalized);
      const Icon = cat && ICON_MAP[cat.icon] ? ICON_MAP[cat.icon] : CircleDot;
      return <Icon size={18} color={cat ? cat.color : '#94a3b8'} />;
  };

  const getAccountIcon = (accName: string) => {
      const acc = DEFAULT_ACCOUNTS.find(a => a.name === accName);
      const Icon = acc && ICON_MAP[acc.icon] ? ICON_MAP[acc.icon] : CircleDollarSign;
      return <Icon size={16} />;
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

          {/* Daily Trend Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-800">
              <h3 className="font-bold text-slate-800 dark:text-white text-sm mb-4">Last 7 Days Spending</h3>
              <div className="h-[150px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={last7DaysData}>
                          <XAxis 
                            dataKey="day" 
                            axisLine={false} 
                            tickLine={false} 
                            tick={{ fontSize: 10, fill: '#94a3b8' }} 
                            dy={10}
                          />
                          <Tooltip 
                            cursor={{ fill: 'transparent' }}
                            content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                    return (
                                        <div className="bg-slate-900 text-white text-xs px-2 py-1 rounded-lg">
                                            {currency.symbol}{payload[0].value}
                                        </div>
                                    );
                                }
                                return null;
                            }}
                          />
                          <Bar dataKey="amount" fill="#3b82f6" radius={[4, 4, 4, 4]} barSize={24} />
                      </BarChart>
                  </ResponsiveContainer>
              </div>
          </div>

          {/* Monthly Spending Chart */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-slate-800 dark:text-white text-sm">Monthly Breakdown</h3>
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
              <div className="flex gap-2 mb-2 sticky top-0 bg-slate-50 dark:bg-slate-950 pt-2 pb-2 z-10">
                  <div className="flex-1 relative">
                      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
                      <input 
                          value={searchTerm} 
                          onChange={(e) => setSearchTerm(e.target.value)} 
                          placeholder="Search transactions" 
                          className="w-full bg-white dark:bg-slate-900 pl-9 pr-4 py-2.5 rounded-xl text-sm outline-none border border-slate-200 dark:border-slate-800 focus:border-blue-500 shadow-sm"
                      />
                  </div>
                  <button className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 shadow-sm"><Filter size={18}/></button>
              </div>

              {Object.entries(groups).map(([date, txns]: [string, Transaction[]]) => (
                  <div key={date}>
                      <div className="flex items-center justify-between px-1 mb-2 sticky top-14 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-sm z-10 py-1">
                          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{format(parseISO(date), 'EEE, d MMM')}</span>
                          <span className="text-xs font-bold text-slate-400">{currency.symbol}{txns.reduce((sum, t) => sum + (t.type === 'debit' ? t.amount : 0), 0)}</span>
                      </div>
                      <div className="space-y-2">
                          {txns.map(t => (
                              <div key={t.id} onClick={() => setEditingTransaction(t)} className="bg-white dark:bg-slate-900 p-3 rounded-2xl flex items-center justify-between shadow-sm border border-slate-100 dark:border-slate-800 cursor-pointer hover:shadow-md transition-all group">
                                  <div className="flex items-center gap-3">
                                      <div className={`w-10 h-10 rounded-full flex items-center justify-center bg-slate-50 dark:bg-slate-800`}>
                                          {getCategoryIcon(t.category)}
                                      </div>
                                      <div>
                                          <div className="text-sm font-bold text-slate-800 dark:text-white truncate max-w-[150px]">{t.merchant}</div>
                                          <div className="text-[10px] text-slate-400 font-medium">{t.category} • {t.payment_method}</div>
                                      </div>
                                  </div>
                                  <div className="text-right">
                                      <div className={`font-mono font-bold text-sm ${t.type === 'credit' ? 'text-emerald-600' : 'text-slate-800 dark:text-slate-200'}`}>
                                          {t.type === 'credit' ? '+' : '-'} {formatCompactCurrency(t.amount)}
                                      </div>
                                      <div className="flex items-center justify-end gap-2">
                                          {t.time && <div className="text-[9px] text-slate-300">{t.time}</div>}
                                          <button 
                                            onClick={(e) => { e.stopPropagation(); onDeleteTransaction(t.id); }}
                                            className="p-1 rounded-full text-slate-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 opacity-0 group-hover:opacity-100 transition-all"
                                          >
                                              <Trash2 size={12}/>
                                          </button>
                                      </div>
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
                  <button onClick={() => setShowBudgetEditor(true)} className="text-[10px] font-bold text-blue-600 uppercase">Edit</button>
              </div>
              {Object.entries(categoryBudgets).map(([cat, limit]: [string, number]) => {
                  const spent = categoryStats.find(c => c.name === cat)?.value || 0;
                  const percent = Math.min((spent / limit) * 100, 100);
                  const isOver = spent > limit;
                  const categoryData = DEFAULT_CATEGORIES.find(c => c.name === cat);
                  const categoryColor = categoryData?.color || '#94a3b8';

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

  const renderCalendar = () => {
      const start = startOfMonth(currentMonth);
      const end = endOfMonth(currentMonth);
      const days = eachDayOfInterval({ start, end });
      const startDay = getDay(start); 
      const padding = Array(startDay).fill(null);

      const txnsByDate: Record<string, { income: number; expense: number }> = {};
      monthTransactions.forEach(t => {
          if (!txnsByDate[t.date]) txnsByDate[t.date] = { income: 0, expense: 0 };
          if (t.type === 'credit') txnsByDate[t.date].income += t.amount;
          else txnsByDate[t.date].expense += t.amount;
      });

      return (
          <div className="space-y-4 animate-in fade-in">
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 shadow-sm border border-slate-100 dark:border-slate-800">
                  <div className="grid grid-cols-7 mb-2 text-center">
                      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => (
                          <div key={d} className="text-xs font-bold text-slate-400 py-2">{d}</div>
                      ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                      {padding.map((_, i) => <div key={`pad-${i}`} />)}
                      {days.map(day => {
                          const dateStr = format(day, 'yyyy-MM-dd');
                          const dayData = txnsByDate[dateStr];
                          const isTodayDate = isToday(day);
                          
                          return (
                              <div key={dateStr} className={`aspect-square rounded-xl flex flex-col items-center justify-center relative border transition-colors ${isTodayDate ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-transparent bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                                  <span className={`text-xs font-bold ${isTodayDate ? 'text-blue-600 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300'}`}>{format(day, 'd')}</span>
                                  {dayData && (
                                      <div className="flex gap-0.5 mt-1">
                                          {dayData.expense > 0 && <div className="w-1.5 h-1.5 rounded-full bg-red-400" />}
                                          {dayData.income > 0 && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                                      </div>
                                  )}
                              </div>
                          );
                      })}
                  </div>
              </div>

              <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-2xl flex items-start gap-3 border border-blue-100 dark:border-blue-800">
                  <div className="p-2 bg-blue-100 dark:bg-blue-800 rounded-full text-blue-600 dark:text-blue-300">
                      <Sparkles size={18} />
                  </div>
                  <div>
                      <h4 className="font-bold text-blue-900 dark:text-blue-100 text-sm">Financial Calendar</h4>
                      <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                          Review your daily spending habits. Days with transactions are marked with dots (Red for expense, Green for income).
                      </p>
                  </div>
              </div>
          </div>
      );
  };

  const renderDebts = () => {
      const filteredDebtors = debtors.filter(d => {
          if (debtTypeFilter === 'Person') return d.type === 'Person';
          return d.type !== 'Person';
      });

      return (
          <div className="space-y-6 animate-in fade-in">
              {/* Dashboard */}
              <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col items-center">
                      <span className={`text-xs font-bold uppercase mb-1 ${debtStats.totalNet > 0 ? 'text-orange-500' : 'text-emerald-500'}`}>Net Position</span>
                      <span className={`text-lg font-bold ${debtStats.totalNet > 0 ? 'text-orange-500' : 'text-emerald-500'}`}>
                          {debtStats.totalNet > 0 ? '-' : '+'}{formatCompactCurrency(Math.abs(debtStats.totalNet))}
                      </span>
                  </div>
                  <div className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col items-center">
                      <span className="text-xs font-bold uppercase mb-1 text-slate-400">Borrowed</span>
                      <span className="text-lg font-bold text-slate-800 dark:text-white">
                          {formatCompactCurrency(debtStats.totalBorrowed)}
                      </span>
                  </div>
                  <div className="flex-1 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col items-center">
                      <span className="text-xs font-bold uppercase mb-1 text-slate-400">Lent</span>
                      <span className="text-lg font-bold text-slate-800 dark:text-white">
                          {formatCompactCurrency(debtStats.totalLent)}
                      </span>
                  </div>
              </div>

              {/* Filter Tabs */}
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                  <button onClick={() => setDebtTypeFilter('Person')} className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${debtTypeFilter === 'Person' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white' : 'text-slate-500'}`}>People</button>
                  <button onClick={() => setDebtTypeFilter('Other')} className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${debtTypeFilter === 'Other' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white' : 'text-slate-500'}`}>Accounts</button>
              </div>

              {/* Debtors List */}
              <div className="grid grid-cols-2 gap-4">
                  {filteredDebtors.map(debtor => {
                      const debtorDebts = debts.filter(d => d.debtorId === debtor.id);
                      let balance = 0;
                      debtorDebts.forEach(d => {
                          if (d.type === 'Borrow') balance -= d.amount;
                          else balance += d.amount;
                      });

                      const Icon = getAccountIcon(debtor.type);

                      return (
                          <div 
                            key={debtor.id} 
                            onClick={() => setSelectedDebtorId(debtor.id)}
                            className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-all cursor-pointer group"
                          >
                              <div className="flex items-center justify-between mb-3">
                                  <div className="w-10 h-10 rounded-full flex items-center justify-center bg-slate-50 dark:bg-slate-800 text-slate-500 group-hover:bg-blue-50 dark:group-hover:bg-blue-900/20 group-hover:text-blue-500 transition-colors">
                                      {Icon}
                                  </div>
                                  <div className={`text-xs font-bold px-2 py-1 rounded-full ${balance < 0 ? 'bg-orange-50 text-orange-600' : balance > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-500'}`}>
                                      {balance === 0 ? 'Settled' : formatCompactCurrency(Math.abs(balance))}
                                  </div>
                              </div>
                              <div className="font-bold text-slate-800 dark:text-white truncate">{debtor.name}</div>
                              <div className="text-xs text-slate-400">{debtor.type}</div>
                          </div>
                      );
                  })}
                  
                  <button 
                    onClick={() => { setDebtorType(debtTypeFilter); setShowDebtorModal(true); }}
                    className="bg-slate-50 dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-800 p-4 rounded-2xl flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-blue-500 hover:border-blue-200 hover:bg-blue-50/50 transition-all min-h-[120px]"
                  >
                      <Plus size={24} />
                      <span className="text-xs font-bold">Add New</span>
                  </button>
              </div>
          </div>
      );
  };

  const renderGoals = () => {
      return (
          <div className="space-y-6 animate-in fade-in">
              <div className="grid grid-cols-2 gap-4">
                  {goals.map(goal => {
                      const percent = Math.min(100, (goal.currentAmount / goal.targetAmount) * 100);
                      const Icon = ICON_MAP[goal.icon] || Target;
                      
                      return (
                          <div key={goal.id} className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-all relative overflow-hidden group">
                              <div className="relative z-10">
                                  <div className="flex justify-between items-start mb-3">
                                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: goal.color }}>
                                          <Icon size={20} />
                                      </div>
                                      <button onClick={() => setEditingGoal(goal)} className="p-1.5 bg-slate-50 dark:bg-slate-800 rounded-lg text-slate-400 hover:text-blue-500 transition-colors opacity-0 group-hover:opacity-100">
                                          <Edit2 size={14} />
                                      </button>
                                  </div>
                                  <div className="font-bold text-slate-800 dark:text-white truncate">{goal.name}</div>
                                  <div className="text-xs text-slate-400 mb-3">{formatCompactCurrency(goal.currentAmount)} / {formatCompactCurrency(goal.targetAmount)}</div>
                                  
                                  <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-3">
                                      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${percent}%`, backgroundColor: goal.color }} />
                                  </div>
                                  
                                  <button 
                                    onClick={() => { setSelectedGoalId(goal.id); setShowGoalDepositModal(true); }}
                                    className="w-full py-2 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-xl transition-colors"
                                  >
                                      Add Money
                                  </button>
                              </div>
                          </div>
                      );
                  })}
                  
                  <button 
                    onClick={() => { resetGoalForm(); setShowGoalModal(true); }}
                    className="bg-slate-50 dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-800 p-4 rounded-2xl flex flex-col items-center justify-center gap-2 text-slate-400 hover:text-blue-500 hover:border-blue-200 hover:bg-blue-50/50 transition-all min-h-[160px]"
                  >
                      <Plus size={24} />
                      <span className="text-xs font-bold">New Goal</span>
                  </button>
              </div>
          </div>
      );
  };

  const renderDebtorDetail = () => {
      const debtor = debtors.find(d => d.id === selectedDebtorId);
      if (!debtor) return null;

      const debtorDebts = debts.filter(d => d.debtorId === debtor.id).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      
      let balance = 0;
      debtorDebts.forEach(d => {
          if (d.type === 'Borrow') balance -= d.amount;
          else balance += d.amount;
      });

      return (
          <div className="absolute inset-0 bg-slate-50 dark:bg-slate-950 z-20 flex flex-col animate-in slide-in-from-right">
              {/* Header */}
              <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 p-4 flex items-center gap-3">
                  <button onClick={() => setSelectedDebtorId(null)} className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"><ChevronLeft size={24}/></button>
                  <div className="flex-1">
                      <div className="text-lg font-bold text-slate-800 dark:text-white">{debtor.name}</div>
                      <div className="text-xs text-slate-400">{debtor.type}</div>
                  </div>
                  <button 
                    onClick={() => onDeleteDebtor?.(debtor.id)}
                    className="p-2 rounded-full hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 transition-colors"
                  >
                      <Trash2 size={20}/>
                  </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
                  {/* Balance Summary */}
                  <div className={`p-6 rounded-3xl flex flex-col items-center justify-center gap-1 ${balance < 0 ? 'bg-orange-50 dark:bg-orange-900/20 text-orange-600' : balance > 0 ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600' : 'bg-slate-200 dark:bg-slate-800 text-slate-600'}`}>
                      <span className="text-xs font-bold uppercase opacity-70">{balance < 0 ? 'You Owe' : balance > 0 ? 'Owes You' : 'Settled'}</span>
                      <span className="text-4xl font-bold">{formatCurrency(Math.abs(balance))}</span>
                      {balance !== 0 && (
                          <button onClick={handleSettleUp} className="mt-2 px-4 py-1.5 bg-white/50 dark:bg-black/20 hover:bg-white/80 dark:hover:bg-black/30 rounded-full text-xs font-bold flex items-center gap-1 transition-colors">
                              <CheckCircle size={14}/> Settle Up
                          </button>
                      )}
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-2 gap-3">
                      <button 
                        onClick={() => { setDebtActionType('Borrow'); setShowDebtModal(true); }}
                        className="p-3 bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-orange-200 transition-colors"
                      >
                          <ArrowDownCircle size={18}/> Borrow
                      </button>
                      <button 
                        onClick={() => { setDebtActionType('Lend'); setShowDebtModal(true); }}
                        className="p-3 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-200 transition-colors"
                      >
                          <ArrowUpCircle size={18}/> Lend
                      </button>
                  </div>

                  {/* History */}
                  <div className="space-y-3 pt-2">
                      <h3 className="text-xs font-bold text-slate-400 uppercase ml-1">History</h3>
                      {debtorDebts.map(d => (
                          <div 
                            key={d.id} 
                            className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between shadow-sm group hover:shadow-md transition-all cursor-pointer"
                          >
                              <div onClick={() => setEditingDebt(d)}>
                                  <div className="font-bold text-sm text-slate-800 dark:text-white">{d.description}</div>
                                  <div className="text-xs text-slate-400">{format(parseISO(d.date), 'MMM d, yyyy')}</div>
                              </div>
                              <div className="text-right">
                                  <div className={`font-mono font-bold ${d.type === 'Borrow' ? 'text-orange-500' : 'text-emerald-500'}`}>
                                      {d.type === 'Borrow' ? '-' : '+'}{formatCurrency(d.amount)}
                                  </div>
                                  <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button onClick={() => setEditingDebt(d)} className="text-[10px] text-blue-500 hover:underline">Edit</button>
                                      <button onClick={() => onDeleteDebt?.(d.id)} className="text-[10px] text-red-500 hover:underline">Delete</button>
                                  </div>
                              </div>
                          </div>
                      ))}
                      {debtorDebts.length === 0 && (
                          <div className="text-center py-10 text-slate-400 text-sm">No transaction history.</div>
                      )}
                  </div>
              </div>
          </div>
      );
  };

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
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => setShowSettings(true)}
                        className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"
                    >
                        <Settings size={20} />
                    </button>
                    <button 
                        onClick={() => handleSyncSms(false)}
                        disabled={isSyncingSms}
                        className={`p-2 text-blue-600 bg-blue-50 dark:bg-blue-900/20 rounded-full hover:bg-blue-100 transition-colors ${isSyncingSms ? 'opacity-80' : ''}`}
                    >
                        {isSyncingSms ? <Loader2 size={20} className="animate-spin" /> : <RefreshCw size={20} />}
                    </button>
                </div>
            </div>
            
            {/* Tabs */}
            <div className="flex px-4 gap-6 text-sm font-bold border-t border-slate-50 dark:border-slate-800/50 overflow-x-auto no-scrollbar">
                {['overview', 'transactions', 'calendar', 'budget', 'debts', 'goals'].map((tab) => (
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
            {activeTab === 'debts' && renderDebts()}
            {activeTab === 'goals' && renderGoals()}
        </div>

        {activeTab !== 'debts' && activeTab !== 'goals' && (
            <div className="fixed bottom-6 right-6 z-30 mb-safe">
                <button onClick={() => { resetForm(); setShowInput(true); }} className="w-14 h-14 bg-blue-600 text-white rounded-2xl shadow-xl shadow-blue-600/30 flex items-center justify-center hover:bg-blue-700 hover:scale-105 transition-all active:scale-95">
                    <Plus size={28} />
                </button>
            </div>
        )}

        {/* Overlays */}
        {selectedDebtorId && renderDebtorDetail()}

        {/* Currency Settings Modal */}
        {showSettings && (
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={() => setShowSettings(false)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-2xl p-6 shadow-2xl animate-in scale-in zoom-in-95 max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-4 shrink-0">
                        <h3 className="font-bold text-lg text-slate-800 dark:text-white">Select Currency</h3>
                        <button onClick={() => setShowSettings(false)} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X size={20}/></button>
                    </div>
                    <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1">
                        {CURRENCIES.map(curr => (
                            <button
                                key={curr.code}
                                onClick={() => { setCurrency(curr); setShowSettings(false); }}
                                className={`w-full flex items-center justify-between p-3 rounded-xl transition-colors ${currency.code === curr.code ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <span className="font-bold text-lg w-8 text-center">{curr.symbol}</span>
                                    <div className="flex flex-col items-start">
                                        <span className="text-sm font-bold">{curr.code}</span>
                                        <span className="text-xs opacity-70">{curr.name}</span>
                                    </div>
                                </div>
                                {currency.code === curr.code && <Check size={18} />}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        )}

        {/* Add Goal Modal */}
        {showGoalModal && (
            <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={() => setShowGoalModal(false)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in scale-in zoom-in-95" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-lg text-slate-800 dark:text-white">{editingGoal ? 'Edit Goal' : 'New Goal'}</h3>
                        <div className="flex items-center gap-2">
                            {editingGoal && <button onClick={() => { if(onDeleteGoal) { onDeleteGoal(editingGoal.id); setShowGoalModal(false); } }} className="p-2 rounded-full text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"><Trash2 size={20}/></button>}
                            <button onClick={() => setShowGoalModal(false)} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X size={20}/></button>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase">Goal Name</label>
                            <input 
                                value={goalName} 
                                onChange={(e) => setGoalName(e.target.value)} 
                                placeholder="E.g. New Car" 
                                className="w-full mt-1 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none font-bold text-slate-800 dark:text-white"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-xs font-bold text-slate-500 uppercase">Target</label>
                                <div className="relative mt-1">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">{currency.symbol}</span>
                                    <input 
                                        type="number" 
                                        value={goalTarget} 
                                        onChange={(e) => setGoalTarget(e.target.value)} 
                                        placeholder="0" 
                                        className="w-full pl-8 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none font-bold text-slate-800 dark:text-white"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-slate-500 uppercase">Current</label>
                                <div className="relative mt-1">
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">{currency.symbol}</span>
                                    <input 
                                        type="number" 
                                        value={goalCurrent} 
                                        onChange={(e) => setGoalCurrent(e.target.value)} 
                                        placeholder="0" 
                                        className="w-full pl-8 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none font-bold text-slate-800 dark:text-white"
                                    />
                                </div>
                            </div>
                        </div>
                        
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase">Icon & Color</label>
                            <div className="flex gap-2 mt-1 overflow-x-auto no-scrollbar pb-2">
                                {GOAL_ICONS.map(icon => {
                                    const I = ICON_MAP[icon] || Target;
                                    return (
                                        <button key={icon} onClick={() => setGoalIcon(icon)} className={`p-2 rounded-lg border ${goalIcon === icon ? 'bg-blue-50 border-blue-500 text-blue-600' : 'border-slate-100 dark:border-slate-800 text-slate-400'}`}>
                                            <I size={20} />
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex gap-2 mt-2 overflow-x-auto no-scrollbar pb-1">
                                {GOAL_COLORS.map(color => (
                                    <button key={color} onClick={() => setGoalColor(color)} className={`w-8 h-8 rounded-full border-2 transition-transform ${goalColor === color ? 'scale-110 border-slate-400' : 'border-transparent'}`} style={{ backgroundColor: color }} />
                                ))}
                            </div>
                        </div>

                        <button onClick={handleSaveGoal} disabled={!goalName || !goalTarget} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors">
                            Save Goal
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* Deposit Modal */}
        {showGoalDepositModal && (
            <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={() => setShowGoalDepositModal(false)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in scale-in zoom-in-95" onClick={e => e.stopPropagation()}>
                    <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white">Add Money</h3>
                    <div className="space-y-4">
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-2xl text-slate-400">{currency.symbol}</span>
                            <input 
                                type="number" 
                                value={goalAmountInput} 
                                onChange={(e) => setGoalAmountInput(e.target.value)} 
                                className="w-full pl-10 p-4 text-3xl font-bold bg-slate-50 dark:bg-slate-800 rounded-2xl outline-none text-slate-800 dark:text-white"
                                placeholder="0"
                                autoFocus
                            />
                        </div>
                        <button onClick={handleDepositToGoal} disabled={!goalAmountInput} className="w-full py-3 bg-emerald-500 text-white font-bold rounded-xl hover:bg-emerald-600 disabled:opacity-50 transition-colors">
                            Deposit
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* Budget Editor Modal */}
        {showBudgetEditor && (
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={() => setShowBudgetEditor(false)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-2xl p-6 shadow-2xl animate-in scale-in zoom-in-95 max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-4 shrink-0">
                        <h3 className="font-bold text-lg text-slate-800 dark:text-white">Edit Budget</h3>
                        <button onClick={() => setShowBudgetEditor(false)} className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X size={20}/></button>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto custom-scrollbar space-y-4">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-500 uppercase">Monthly Total</label>
                            <div className="flex items-center bg-slate-50 dark:bg-slate-800 rounded-xl px-3 py-2 border border-slate-200 dark:border-slate-700">
                                <span className="text-slate-400 font-bold mr-2">{currency.symbol}</span>
                                <input 
                                    type="number" 
                                    value={overallBudget} 
                                    onChange={(e) => setOverallBudget(Number(e.target.value))} 
                                    className="flex-1 bg-transparent outline-none font-bold text-slate-800 dark:text-white"
                                />
                            </div>
                        </div>

                        <div className="h-px bg-slate-100 dark:bg-slate-800" />

                        <div className="space-y-3">
                            <label className="text-xs font-bold text-slate-500 uppercase">Category Limits</label>
                            {Object.entries(categoryBudgets).map(([cat, limit]) => (
                                <div key={cat} className="flex items-center gap-3">
                                    <div className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-50 dark:bg-slate-800" style={{ color: DEFAULT_CATEGORIES.find(c => c.name === cat)?.color }}>
                                        {getCategoryIcon(cat)}
                                    </div>
                                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300 flex-1 truncate">{cat}</span>
                                    <div className="flex items-center bg-slate-50 dark:bg-slate-800 rounded-lg px-2 py-1 w-24 border border-slate-200 dark:border-slate-700">
                                        <span className="text-slate-400 text-xs mr-1">{currency.symbol}</span>
                                        <input 
                                            type="number" 
                                            value={limit} 
                                            onChange={(e) => setCategoryBudgets(prev => ({ ...prev, [cat]: Number(e.target.value) }))}
                                            className="flex-1 bg-transparent outline-none text-sm font-bold text-slate-800 dark:text-white text-right"
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    
                    <button onClick={() => setShowBudgetEditor(false)} className="mt-4 w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors">
                        Save Changes
                    </button>
                </div>
            </div>
        )}

        {/* Add Debtor Modal */}
        {showDebtorModal && (
            <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={() => setShowDebtorModal(false)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in scale-in zoom-in-95" onClick={e => e.stopPropagation()}>
                    <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white">Add Debtor</h3>
                    <div className="space-y-4">
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase">Type</label>
                            <div className="grid grid-cols-3 gap-2 mt-1">
                                {DEFAULT_ACCOUNTS.map(acc => (
                                    <button
                                        key={acc.name}
                                        onClick={() => setDebtorType(acc.name)}
                                        className={`p-2 rounded-xl text-xs font-bold border transition-all flex flex-col items-center gap-1 ${debtorType === acc.name ? 'bg-blue-50 border-blue-500 text-blue-600' : 'bg-slate-50 border-transparent text-slate-500'}`}
                                    >
                                        {getAccountIcon(acc.name)}
                                        {acc.name}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase">Name</label>
                            <input 
                                value={debtorName}
                                onChange={(e) => setDebtorName(e.target.value)}
                                placeholder="E.g. John Doe"
                                className="w-full mt-1 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none font-bold text-slate-800 dark:text-white"
                                autoFocus
                            />
                        </div>
                        <button onClick={handleAddDebtor} disabled={!debtorName} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors">
                            Add Debtor
                        </button>
                    </div>
                </div>
            </div>
        )}

        {/* Add/Edit Debt Modal */}
        {showDebtModal && (
            <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in" onClick={() => setShowDebtModal(false)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-in scale-in zoom-in-95" onClick={e => e.stopPropagation()}>
                    <h3 className="font-bold text-lg mb-4 text-slate-800 dark:text-white">{editingDebt ? 'Edit Debt' : debtActionType}</h3>
                    <div className="space-y-4">
                        <div className="flex gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                            <button onClick={() => setDebtActionType('Borrow')} className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${debtActionType === 'Borrow' ? 'bg-white dark:bg-slate-700 shadow text-orange-500' : 'text-slate-500'}`}>Borrow</button>
                            <button onClick={() => setDebtActionType('Lend')} className={`flex-1 py-2 rounded-lg text-sm font-bold transition-all ${debtActionType === 'Lend' ? 'bg-white dark:bg-slate-700 shadow text-emerald-500' : 'text-slate-500'}`}>Lend</button>
                        </div>
                        
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase">Amount</label>
                            <div className="relative mt-1">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">{currency.symbol}</span>
                                <input 
                                    type="number"
                                    value={debtAmount}
                                    onChange={(e) => setDebtAmount(e.target.value)}
                                    placeholder="0"
                                    className="w-full pl-8 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none font-bold text-slate-800 dark:text-white"
                                    autoFocus
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase">Note</label>
                            <input 
                                value={debtDesc}
                                onChange={(e) => setDebtDesc(e.target.value)}
                                placeholder="What is this for?"
                                className="w-full mt-1 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none font-medium text-slate-800 dark:text-white text-sm"
                            />
                        </div>

                        <button onClick={handleSaveDebt} disabled={!debtAmount} className={`w-full py-3 text-white font-bold rounded-xl transition-colors ${debtActionType === 'Borrow' ? 'bg-orange-500 hover:bg-orange-600' : 'bg-emerald-500 hover:bg-emerald-600'} disabled:opacity-50`}>
                            {editingDebt ? 'Update' : 'Save'}
                        </button>
                    </div>
                </div>
            </div>
        )}

        {showInput && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowInput(false)}>
                <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl animate-slide-up" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-xl text-slate-800 dark:text-white">{editingTransaction ? 'Edit Transaction' : 'Add Transaction'}</h3>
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
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">{currency.symbol}</span>
                                <input 
                                    type="number" 
                                    placeholder="0" 
                                    value={amount} 
                                    onChange={e => setAmount(e.target.value)} 
                                    className="w-full pl-8 pr-3 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 text-lg font-bold text-slate-800 dark:text-white placeholder:text-slate-300" 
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

                        <div className="flex gap-4">
                            <input 
                                type="date"
                                value={entryDate}
                                onChange={(e) => setEntryDate(e.target.value)}
                                className="flex-1 px-4 py-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none text-slate-700 dark:text-slate-200 text-sm font-medium"
                            />
                        </div>

                        <div>
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider ml-1 mb-2 block">Category</label>
                            <div className="grid grid-cols-4 gap-2">
                                {DEFAULT_CATEGORIES.map(cat => (
                                    <button 
                                        key={cat.name}
                                        onClick={() => setCategory(cat.name)}
                                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border-2 transition-all ${category === cat.name ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                                    >
                                        <div className="text-slate-500" style={{ color: category === cat.name ? cat.color : undefined }}>
                                            {getCategoryIcon(cat.name)}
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
                                    {DEFAULT_ACCOUNTS.map(pm => (
                                        <button 
                                            key={pm.name}
                                            onClick={() => setPaymentMethod(pm.name)}
                                            className={`flex-1 py-2 rounded-lg flex items-center justify-center transition-all ${paymentMethod === pm.name ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600' : 'text-slate-400'}`}
                                            title={pm.name}
                                        >
                                            {getAccountIcon(pm.name)}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <button onClick={handleManualSubmit} disabled={!amount || !merchant} className="w-full py-4 bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold rounded-xl text-lg shadow-lg hover:shadow-xl transition-all active:scale-95">
                            {editingTransaction ? 'Update Transaction' : 'Add Transaction'}
                        </button>
                    </div>
                </div>
            </div>
        )}
    </div>
  );
};

export default FinanceView;