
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
  debtors?: Debtor[];
  debts?: Debt[];
  onAddDebtor?: (d: Debtor) => void;
  onDeleteDebtor?: (id: string) => void;
  onUpdateDebtor?: (d: Debtor) => void;
  onAddDebt?: (d: Debt) => void;
  onUpdateDebt?: (d: Debt) => void;
  onDeleteDebt?: (id: string) => void;
  goals?: SavingsGoal[];
  onAddGoal?: (g: SavingsGoal) => void;
  onUpdateGoal?: (g: SavingsGoal) => void;
  onDeleteGoal?: (id: string) => void;
}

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
  const [activeTab, setActiveTab] = useState<'overview' | 'transactions' | 'calendar' | 'budget' | 'debts' | 'goals'>('overview');
  const [showInput, setShowInput] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);

  const [currency, setCurrency] = useState(() => loadFromStorage('finance_currency', { code: 'INR', symbol: '₹' }));
  const [showSettings, setShowSettings] = useState(false);
  const [showBudgetEditor, setShowBudgetEditor] = useState(false);

  const [selectedDebtorId, setSelectedDebtorId] = useState<string | null>(null);
  const [showDebtorModal, setShowDebtorModal] = useState(false);
  const [showDebtModal, setShowDebtModal] = useState(false);
  const [debtTypeFilter, setDebtTypeFilter] = useState<'Person' | 'Other'>('Person');
  
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);

  const [debtorName, setDebtorName] = useState('');
  const [debtorType, setDebtorType] = useState('Person');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDesc, setDebtDesc] = useState('');
  const [debtActionType, setDebtActionType] = useState<'Borrow' | 'Lend'>('Borrow');
  
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('0');
  const [goalIcon, setGoalIcon] = useState(GOAL_ICONS[0]);
  const [goalColor, setGoalColor] = useState(GOAL_COLORS[0]);
  const [goalDeadline, setGoalDeadline] = useState('');

  const [overallBudget, setOverallBudget] = useState<number>(() => loadFromStorage('finance_overall_budget', 50000));
  const [categoryBudgets, setCategoryBudgets] = useState<Record<string, number>>(() => loadFromStorage('finance_category_budgets', {
      'Food': 15000, 'Transportation': 5000, 'Shopping': 10000, 'Utilities': 8000
  }));

  const [isSyncingSms, setIsSyncingSms] = useState(false);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);
  const [insight, setInsight] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');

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

  const formatCurrency = (val: number) => {
      return val.toLocaleString('en-US', { style: 'currency', currency: currency.code, maximumFractionDigits: 0 });
  };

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

  const handleSyncSms = async (silent = false) => {
      if (!Capacitor.isNativePlatform()) {
          if (!silent) alert("SMS Sync is only available on Android devices.");
          return;
      }
      setIsSyncingSms(true);
      try {
          const messages = await readRecentSms(500);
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
                          newTxns.push({ ...parsed, id: `sms-${msg.id}-${Date.now()}-${Math.random()}`, createdAt: new Date() } as Transaction);
                      }
                  }
              });
              
              if (newTxns.length > 0) {
                  if (onAddTransactions) onAddTransactions(newTxns);
                  else newTxns.forEach(t => onAddTransaction(t));
                  alert(`Success! Synced ${newTxns.length} new transactions.`);
              } else if (!silent) {
                  alert(`No new transactions found.`);
              }
          } else if (!silent) {
              alert("No recent SMS messages found.");
          }
      } catch (e: any) { 
          console.error("SMS Sync Error:", e); 
          if(!silent) alert("Sync failed: " + (e.message || "Unknown error")); 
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
      if (!selectedDebtorId || !debtAmount || !onAddDebt || !onUpdateDebt) return;
      const amountVal = parseFloat(debtAmount);
      if (isNaN(amountVal)) return;

      const debtData: Debt = {
          id: editingDebt ? editingDebt.id : Date.now().toString(),
          debtorId: selectedDebtorId,
          amount: amountVal,
          description: debtDesc,
          date: format(new Date(), 'yyyy-MM-dd'),
          type: debtActionType,
          createdAt: editingDebt ? editingDebt.createdAt : new Date(),
          updatedAt: new Date()
      };

      if (editingDebt) onUpdateDebt(debtData);
      else onAddDebt(debtData);

      setShowDebtModal(false);
      resetDebtForm();
  };

  const handleSaveGoal = () => {
      if (!goalName || !goalTarget || !onAddGoal || !onUpdateGoal) return;
      
      const goalData: SavingsGoal = {
          id: editingGoal ? editingGoal.id : Date.now().toString(),
          name: goalName,
          targetAmount: parseFloat(goalTarget),
          currentAmount: parseFloat(goalCurrent) || 0,
          color: goalColor,
          icon: goalIcon,
          deadline: goalDeadline,
          createdAt: editingGoal ? editingGoal.createdAt : new Date(),
          updatedAt: new Date()
      };

      if (editingGoal) onUpdateGoal(goalData);
      else onAddGoal(goalData);

      setShowGoalModal(false);
      resetGoalForm();
  };

  const renderOverview = () => (
      <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
              <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-2xl">
                  <div className="flex items-center gap-2 mb-2">
                      <ArrowDownCircle className="text-emerald-500" size={20}/>
                      <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Income</span>
                  </div>
                  <div className="text-xl font-bold text-slate-800 dark:text-slate-100">{formatCurrency(stats.income)}</div>
              </div>
              <div className="bg-red-50 dark:bg-red-900/20 p-4 rounded-2xl">
                  <div className="flex items-center gap-2 mb-2">
                      <ArrowUpCircle className="text-red-500" size={20}/>
                      <span className="text-xs font-bold text-red-600 dark:text-red-400">Expense</span>
                  </div>
                  <div className="text-xl font-bold text-slate-800 dark:text-slate-100">{formatCurrency(stats.expense)}</div>
              </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-800 dark:text-white mb-4">Spending by Category</h3>
              <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                          <Pie data={categoryStats} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                              {categoryStats.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                          </Pie>
                      </PieChart>
                  </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-4">
                  {categoryStats.slice(0, 4).map(c => (
                      <div key={c.name} className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }}/>
                          <span className="text-xs text-slate-500 dark:text-slate-400 flex-1">{c.name}</span>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{c.percentage}%</span>
                      </div>
                  ))}
              </div>
          </div>
      </div>
  );

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-slate-950">
        {/* Header - Safe Area Wrapper */}
        <div className="pt-safe bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0 sticky top-0 z-20">
            <div className="h-16 flex items-center justify-between px-4">
                <div className="flex items-center gap-3">
                    {onMenuClick && <button onClick={onMenuClick} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full"><Menu size={20}/></button>}
                    <h1 className="text-xl font-bold text-slate-800 dark:text-white">Finance</h1>
                </div>
                <div className="flex items-center gap-2">
                    <button onClick={() => handleSyncSms()} disabled={isSyncingSms} className="p-2 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-full">
                        {isSyncingSms ? <Loader2 size={20} className="animate-spin"/> : <RefreshCw size={20}/>}
                    </button>
                    <button onClick={() => setShowInput(true)} className="p-2 bg-blue-600 text-white rounded-full hover:bg-blue-700 shadow-md">
                        <Plus size={20}/>
                    </button>
                </div>
            </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
            <div className="flex gap-2 mb-6 overflow-x-auto no-scrollbar pb-2">
                {(['overview', 'transactions', 'budget', 'debts', 'goals'] as const).map(tab => (
                    <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 rounded-full text-xs font-bold capitalize whitespace-nowrap transition-colors ${activeTab === tab ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900' : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                        {tab}
                    </button>
                ))}
            </div>

            {activeTab === 'overview' && renderOverview()}
            
            {activeTab === 'transactions' && (
                <div className="space-y-3">
                    {monthTransactions.length === 0 && <div className="text-center py-10 text-slate-400">No transactions this month.</div>}
                    {monthTransactions.map(t => {
                        const CatIcon = ICON_MAP[DEFAULT_CATEGORIES.find(c => c.name === normalizeCategory(t.category))?.icon || 'circle-dot'];
                        return (
                            <div key={t.id} onClick={() => setEditingTransaction(t)} className="bg-white dark:bg-slate-900 p-4 rounded-xl flex items-center justify-between border border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-4">
                                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${t.type === 'credit' ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-600'}`}>
                                        {CatIcon ? <CatIcon size={20} /> : <CircleDot size={20} />}
                                    </div>
                                    <div>
                                        <div className="font-bold text-slate-800 dark:text-white">{t.merchant}</div>
                                        <div className="text-xs text-slate-500">{t.category} • {format(parseISO(t.date), 'MMM d')}</div>
                                    </div>
                                </div>
                                <span className={`font-bold ${t.type === 'credit' ? 'text-emerald-600' : 'text-slate-800 dark:text-slate-200'}`}>
                                    {t.type === 'credit' ? '+' : '-'}{formatCurrency(t.amount)}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}

            {activeTab === 'debts' && (
                <div>
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="font-bold text-slate-800 dark:text-white">Debtors</h3>
                        <button onClick={() => setShowDebtorModal(true)} className="text-xs font-bold text-blue-500 bg-blue-50 dark:bg-blue-900/30 px-3 py-1.5 rounded-full">+ Add</button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        {debtors.map(d => (
                            <div key={d.id} onClick={() => { setSelectedDebtorId(d.id); setShowDebtModal(true); }} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer hover:shadow-md transition-shadow">
                                <div className="flex items-center gap-3 mb-2">
                                    <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-600 flex items-center justify-center font-bold">
                                        {d.name.charAt(0)}
                                    </div>
                                    <div className="font-bold text-sm text-slate-800 dark:text-white truncate">{d.name}</div>
                                </div>
                                <div className="text-xs text-slate-500">{d.type}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {activeTab === 'goals' && (
                <div>
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="font-bold text-slate-800 dark:text-white">Savings Goals</h3>
                        <button onClick={() => setShowGoalModal(true)} className="text-xs font-bold text-blue-500 bg-blue-50 dark:bg-blue-900/30 px-3 py-1.5 rounded-full">+ Add</button>
                    </div>
                    <div className="space-y-4">
                        {goals.map(g => {
                            const progress = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
                            const GIcon = ICON_MAP[g.icon] || Target;
                            return (
                                <div key={g.id} onClick={() => setEditingGoal(g)} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: g.color }}>
                                                <GIcon size={20} />
                                            </div>
                                            <div>
                                                <div className="font-bold text-slate-800 dark:text-white">{g.name}</div>
                                                <div className="text-xs text-slate-500">{formatCurrency(g.currentAmount)} / {formatCurrency(g.targetAmount)}</div>
                                            </div>
                                        </div>
                                        <span className="font-bold text-lg text-slate-800 dark:text-white">{progress}%</span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                        <div className="h-full transition-all duration-500" style={{ width: `${progress}%`, backgroundColor: g.color }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>

        {/* Transaction Input Modal */}
        {showInput && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center" onClick={() => setShowInput(false)}>
                <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-6 shadow-xl animate-slide-up" onClick={e => e.stopPropagation()}>
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-xl font-bold text-slate-800 dark:text-white">{editingTransaction ? 'Edit' : 'New'} Transaction</h2>
                        <button onClick={() => setShowInput(false)}><X size={24} className="text-slate-400"/></button>
                    </div>
                    <div className="space-y-4">
                        <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                            <button onClick={() => setType('debit')} className={`flex-1 py-2 rounded-lg text-sm font-bold transition-colors ${type === 'debit' ? 'bg-white dark:bg-slate-700 shadow-sm text-red-600' : 'text-slate-500'}`}>Expense</button>
                            <button onClick={() => setType('credit')} className={`flex-1 py-2 rounded-lg text-sm font-bold transition-colors ${type === 'credit' ? 'bg-white dark:bg-slate-700 shadow-sm text-emerald-600' : 'text-slate-500'}`}>Income</button>
                        </div>
                        <div className="relative">
                            <span className="absolute left-4 top-3.5 text-slate-400 font-bold">{currency.symbol}</span>
                            <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" className="w-full bg-slate-50 dark:bg-slate-800 pl-8 pr-4 py-3 rounded-xl outline-none font-bold text-lg text-slate-800 dark:text-white"/>
                        </div>
                        <input value={merchant} onChange={e => setMerchant(e.target.value)} placeholder="Merchant / Title" className="w-full bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none font-medium text-slate-800 dark:text-white"/>
                        <div className="grid grid-cols-2 gap-4">
                            <select value={category} onChange={e => setCategory(e.target.value)} className="bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none text-sm font-medium text-slate-600 dark:text-slate-300">
                                {DEFAULT_CATEGORIES.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                            </select>
                            <input type="date" value={entryDate} onChange={e => setEntryDate(e.target.value)} className="bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none text-sm font-medium text-slate-600 dark:text-slate-300"/>
                        </div>
                        <button onClick={handleManualSubmit} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl shadow-lg hover:bg-blue-700 transition-colors">Save Transaction</button>
                        {editingTransaction && (
                            <button onClick={() => { onDeleteTransaction(editingTransaction.id); setShowInput(false); }} className="w-full py-3 text-red-500 font-bold hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-colors">Delete</button>
                        )}
                    </div>
                </div>
            </div>
        )}

        {/* Debtor Modal */}
        {showDebtorModal && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowDebtorModal(false)}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-2xl p-6 shadow-xl" onClick={e => e.stopPropagation()}>
                    <h3 className="text-lg font-bold mb-4 text-slate-800 dark:text-white">Add Debtor</h3>
                    <input autoFocus value={debtorName} onChange={e => setDebtorName(e.target.value)} placeholder="Name" className="w-full bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none mb-4 text-slate-800 dark:text-white"/>
                    <button onClick={handleAddDebtor} disabled={!debtorName} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl">Add</button>
                </div>
            </div>
        )}

        {/* Debt Entry Modal */}
        {showDebtModal && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => { setShowDebtModal(false); resetDebtForm(); }}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-2xl p-6 shadow-xl" onClick={e => e.stopPropagation()}>
                    <h3 className="text-lg font-bold mb-4 text-slate-800 dark:text-white">{editingDebt ? 'Edit' : 'Add'} Record</h3>
                    <div className="flex gap-2 mb-4">
                        <button onClick={() => setDebtActionType('Borrow')} className={`flex-1 py-2 rounded-lg font-bold text-sm ${debtActionType === 'Borrow' ? 'bg-red-50 text-red-600' : 'bg-slate-50 text-slate-500'}`}>I Borrowed</button>
                        <button onClick={() => setDebtActionType('Lend')} className={`flex-1 py-2 rounded-lg font-bold text-sm ${debtActionType === 'Lend' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-500'}`}>I Lent</button>
                    </div>
                    <input type="number" value={debtAmount} onChange={e => setDebtAmount(e.target.value)} placeholder="Amount" className="w-full bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none mb-3 font-bold text-lg"/>
                    <input value={debtDesc} onChange={e => setDebtDesc(e.target.value)} placeholder="Description (optional)" className="w-full bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none mb-4"/>
                    <button onClick={handleSaveDebt} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl mb-2">Save</button>
                    {editingDebt && <button onClick={() => { if(onDeleteDebt) onDeleteDebt(editingDebt.id); setShowDebtModal(false); }} className="w-full py-3 text-red-500 font-bold">Delete</button>}
                </div>
            </div>
        )}

        {/* Goal Modal */}
        {showGoalModal && (
            <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => { setShowGoalModal(false); resetGoalForm(); }}>
                <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-2xl p-6 shadow-xl" onClick={e => e.stopPropagation()}>
                    <h3 className="text-lg font-bold mb-4 text-slate-800 dark:text-white">{editingGoal ? 'Edit Goal' : 'New Goal'}</h3>
                    <input value={goalName} onChange={e => setGoalName(e.target.value)} placeholder="Goal Name" className="w-full bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none mb-3"/>
                    <input type="number" value={goalTarget} onChange={e => setGoalTarget(e.target.value)} placeholder="Target Amount" className="w-full bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none mb-3"/>
                    <input type="number" value={goalCurrent} onChange={e => setGoalCurrent(e.target.value)} placeholder="Current Saved" className="w-full bg-slate-50 dark:bg-slate-800 px-4 py-3 rounded-xl outline-none mb-4"/>
                    
                    <div className="flex gap-2 mb-4 overflow-x-auto no-scrollbar">
                        {GOAL_COLORS.map(c => (
                            <button key={c} onClick={() => setGoalColor(c)} className={`w-8 h-8 rounded-full shrink-0 ${goalColor === c ? 'ring-2 ring-offset-2 ring-slate-400' : ''}`} style={{ backgroundColor: c }} />
                        ))}
                    </div>

                    <button onClick={handleSaveGoal} className="w-full py-3 bg-blue-600 text-white font-bold rounded-xl mb-2">Save Goal</button>
                    {editingGoal && <button onClick={() => { if(onDeleteGoal) onDeleteGoal(editingGoal.id); setShowGoalModal(false); }} className="w-full py-3 text-red-500 font-bold">Delete</button>}
                </div>
            </div>
        )}
    </div>
  );
};

export default FinanceView;
