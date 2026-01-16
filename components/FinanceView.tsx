
import React, { useState, useMemo, useEffect } from 'react';
import { Transaction } from '../types';
import { 
  Menu, Plus, ArrowUpRight, ArrowDownLeft, Wallet, 
  Search, Trash2, Calendar, CreditCard, Tag, Landmark,
  Sparkles, Loader2, X, ClipboardPaste, RefreshCw, Smartphone,
  PieChart as PieChartIcon
} from 'lucide-react';
import { format, parseISO, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
import { parseFinancialSMS } from '../services/aiService';
import { readRecentSms } from '../services/smsService';
import { Capacitor } from '@capacitor/core';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

interface FinanceViewProps {
  transactions: Transaction[];
  onAddTransaction: (t: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onMenuClick?: () => void;
}

const COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#6366f1', '#cbd5e1'];

const FinanceView: React.FC<FinanceViewProps> = ({ 
    transactions, onAddTransaction, onDeleteTransaction, onMenuClick 
}) => {
  const [smsInput, setSmsInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showInput, setShowInput] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  // Auto-sync on mount for Native Devices
  useEffect(() => {
      if (Capacitor.isNativePlatform()) {
          handleSyncSMS(true); // Silent mode
      }
  }, []);

  // Auto-check clipboard when app comes into focus (Web Fallback)
  useEffect(() => {
      const checkClipboard = async () => {
          if (document.visibilityState === 'visible' && !Capacitor.isNativePlatform()) {
              try {
                  const permission = await navigator.permissions.query({ name: 'clipboard-read' as any });
                  if (permission.state === 'granted' || permission.state === 'prompt') {
                      const text = await navigator.clipboard.readText();
                      if (text && text.length > 20 && (text.match(/credited/i) || text.match(/debited/i)) && (text.match(/rs\.?/i) || text.match(/inr/i))) {
                          const isDuplicate = transactions.some(t => t.raw_sms === text);
                          if (!isDuplicate && confirm("Detected a potential transaction in clipboard. Parse it?\n\n" + text.substring(0, 60) + "...")) {
                              setSmsInput(text);
                              setShowInput(true);
                              handleParse(text);
                          }
                      }
                  }
              } catch (e) { /* Ignore */ }
          }
      };

      document.addEventListener('visibilitychange', checkClipboard);
      window.addEventListener('focus', checkClipboard);
      
      return () => {
          document.removeEventListener('visibilitychange', checkClipboard);
          window.removeEventListener('focus', checkClipboard);
      };
  }, [transactions]);

  const handleSyncSMS = async (silent: boolean = false) => {
      setIsSyncing(true);
      try {
          const messages = await readRecentSms(50);
          if (messages.length === 0) {
              if (!silent) {
                  if (Capacitor.isNativePlatform()) {
                      alert("No SMS found or permission denied. Please ensure the SMS plugin is configured.");
                  } else {
                      alert("SMS reading is only available in the native Android app. On web, use 'Auto Paste'.");
                  }
              }
              setIsSyncing(false);
              return;
          }

          let newCount = 0;
          for (const msg of messages) {
              const body = msg.body;
              if (!body || !body.match(/(rs\.|inr|debited|credited|spent|paid)/i)) continue;
              
              const isDuplicate = transactions.some(t => t.raw_sms === body);
              if (isDuplicate) continue;

              const result = await parseFinancialSMS(body);
              if (result && result.is_transaction) {
                  const newTransaction: Transaction = {
                      ...result,
                      id: Date.now().toString() + Math.random().toString(36).substr(2, 5),
                      createdAt: new Date(),
                      date: result.date || format(new Date(msg.date), 'yyyy-MM-dd'),
                      amount: result.amount || 0,
                      type: (result.type as 'debit' | 'credit') || 'debit',
                      merchant: result.merchant || 'Unknown',
                      category: (result.category as any) || 'Other',
                      payment_method: (result.payment_method as any) || 'Other',
                      raw_sms: body
                  };
                  onAddTransaction(newTransaction);
                  newCount++;
              }
          }
          if (!silent) {
              if (newCount > 0) alert(`Synced ${newCount} new transactions.`);
              else alert("No new financial transactions found.");
          }

      } catch (e) {
          console.error("SMS Sync Error", e);
          if (!silent) alert("Failed to sync SMS.");
      } finally {
          setIsSyncing(false);
      }
  };

  const handleParse = async (textToParse: string = smsInput) => {
      if (!textToParse.trim()) return;
      setIsProcessing(true);
      try {
          const result = await parseFinancialSMS(textToParse);
          if (result && result.is_transaction) {
              const newTransaction: Transaction = {
                  ...result,
                  id: Date.now().toString(),
                  createdAt: new Date(),
                  date: result.date || format(new Date(), 'yyyy-MM-dd'),
                  amount: result.amount || 0,
                  type: (result.type as 'debit' | 'credit') || 'debit',
                  merchant: result.merchant || 'Unknown',
                  category: (result.category as any) || 'Other',
                  payment_method: (result.payment_method as any) || 'Other',
                  raw_sms: textToParse
              };
              onAddTransaction(newTransaction);
              setSmsInput('');
              setShowInput(false);
          } else {
              alert("Could not extract a valid transaction. Check the SMS format.");
          }
      } catch (e) {
          console.error(e);
          alert("Error parsing transaction.");
      } finally {
          setIsProcessing(false);
      }
  };

  const handlePaste = async () => {
      try {
          const text = await navigator.clipboard.readText();
          if (text) {
              setSmsInput(text);
              handleParse(text);
          }
      } catch (err) {
          console.error('Clipboard Error', err);
          alert("Please manually paste the SMS.");
      }
  };

  const filteredTransactions = useMemo(() => {
      const start = startOfMonth(currentMonth);
      const end = endOfMonth(currentMonth);
      return transactions.filter(t => {
          if (!t.date) return false;
          return isWithinInterval(parseISO(t.date), { start, end });
      }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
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

  const categoryData = useMemo(() => {
      const data: Record<string, number> = {};
      let total = 0;
      filteredTransactions.filter(t => t.type === 'debit' && !t.exclude_from_budget).forEach(t => {
          const cat = t.category || 'Other';
          data[cat] = (data[cat] || 0) + t.amount;
          total += t.amount;
      });
      
      return Object.entries(data)
          .map(([name, value]) => ({ 
              name, 
              value, 
              percentage: total > 0 ? Math.round((value / total) * 100) : 0 
          }))
          .sort((a, b) => b.value - a.value);
  }, [filteredTransactions]);

  const getCategoryIcon = (cat: string) => {
      switch(cat) {
          case 'Food': return '🍔';
          case 'Transport': return '🚗';
          case 'Shopping': return '🛍️';
          case 'Health': return '💊';
          case 'Entertainment': return '🎬';
          case 'Bills': return '💡';
          case 'Transfer': return '💸';
          case 'Income': return '💰';
          default: return '📝';
      }
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-950 font-sans">
        {/* Header */}
        <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-6 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 shrink-0">
            <div className="flex items-center gap-3">
                <button onClick={onMenuClick} className="p-1 -ml-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors">
                    <Menu size={24} />
                </button>
                <h1 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2">
                    <Wallet size={20} className="text-emerald-500" />
                    Finance
                </h1>
            </div>
            <div className="flex items-center gap-2">
                <button 
                    onClick={() => handleSyncSMS(false)}
                    disabled={isSyncing}
                    className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 dark:text-blue-400 rounded-full transition-colors disabled:opacity-50"
                    title="Sync SMS"
                >
                    <RefreshCw size={18} className={isSyncing ? "animate-spin" : ""} />
                </button>
                <div className="text-sm font-bold text-slate-500 dark:text-slate-400">
                    {format(currentMonth, 'MMM yyyy')}
                </div>
            </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-6">
            
            {/* Stats Cards */}
            <div className="grid grid-cols-2 gap-4">
                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 mb-2 text-emerald-600 dark:text-emerald-400">
                        <div className="p-1.5 bg-emerald-50 dark:bg-emerald-900/30 rounded-full">
                            <ArrowDownLeft size={16} />
                        </div>
                        <span className="text-xs font-bold uppercase tracking-wide">Income</span>
                    </div>
                    <div className="text-xl font-bold text-slate-800 dark:text-white">
                        ₹{stats.income.toLocaleString('en-IN')}
                    </div>
                </div>
                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2 mb-2 text-red-600 dark:text-red-400">
                        <div className="p-1.5 bg-red-50 dark:bg-red-900/30 rounded-full">
                            <ArrowUpRight size={16} />
                        </div>
                        <span className="text-xs font-bold uppercase tracking-wide">Expense</span>
                    </div>
                    <div className="text-xl font-bold text-slate-800 dark:text-white">
                        ₹{stats.expense.toLocaleString('en-IN')}
                    </div>
                </div>
            </div>

            {/* Spending Insights Chart */}
            {categoryData.length > 0 && (
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-4 flex items-center gap-2">
                        <PieChartIcon size={16} /> Spending Insights
                    </h3>
                    <div className="flex flex-col sm:flex-row items-center gap-6">
                        <div className="w-40 h-40 relative">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={categoryData}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={40}
                                        outerRadius={70}
                                        paddingAngle={5}
                                        dataKey="value"
                                        stroke="none"
                                    >
                                        {categoryData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip 
                                        formatter={(value: number) => `₹${value.toLocaleString()}`}
                                        contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                <span className="text-xs font-bold text-slate-400">Total<br/>₹{stats.expense.toLocaleString('en-IN', { maximumFractionDigits: 0, notation: 'compact' })}</span>
                            </div>
                        </div>
                        <div className="flex-1 w-full space-y-2">
                            {categoryData.slice(0, 4).map((cat, idx) => (
                                <div key={cat.name} className="flex items-center justify-between text-sm">
                                    <div className="flex items-center gap-2">
                                        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                                        <span className="text-slate-600 dark:text-slate-300 font-medium truncate max-w-[100px]">{cat.name}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="font-bold text-slate-800 dark:text-white">₹{cat.value.toLocaleString()}</span>
                                        <span className="text-xs text-slate-400 w-8 text-right">{cat.percentage}%</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* AI Input Area */}
            {showInput ? (
                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl shadow-lg border border-indigo-100 dark:border-indigo-900 animate-in slide-in-from-top-2">
                    <div className="flex justify-between items-center mb-2">
                        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                            <Sparkles size={14} className="text-indigo-500" /> AI SMS Parser
                        </h3>
                        <div className="flex items-center gap-2">
                            <button 
                                onClick={handlePaste} 
                                className="text-xs font-bold text-blue-600 hover:text-blue-700 bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded flex items-center gap-1"
                                title="Paste from Clipboard"
                            >
                                <ClipboardPaste size={12} /> Auto Paste
                            </button>
                            <button onClick={() => setShowInput(false)} className="text-slate-400 hover:text-slate-600"><X size={16}/></button>
                        </div>
                    </div>
                    <textarea 
                        value={smsInput}
                        onChange={(e) => setSmsInput(e.target.value)}
                        placeholder="Paste your bank SMS here..."
                        className="w-full h-24 p-3 bg-slate-50 dark:bg-slate-800 border-none rounded-xl text-sm mb-3 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white placeholder:text-slate-400"
                    />
                    <button 
                        onClick={() => handleParse()}
                        disabled={isProcessing || !smsInput.trim()}
                        className="w-full py-2 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {isProcessing ? <Loader2 size={16} className="animate-spin" /> : "Extract & Add"}
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-3">
                    <button 
                        onClick={() => handleSyncSMS(false)}
                        className="w-full py-3 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-2xl text-slate-600 dark:text-slate-400 hover:text-indigo-500 hover:border-indigo-200 transition-all font-bold text-xs flex items-center justify-center gap-2 shadow-sm"
                    >
                        <Smartphone size={16} /> Sync SMS
                    </button>
                    <button 
                        onClick={() => setShowInput(true)}
                        className="w-full py-3 border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-2xl text-slate-400 hover:text-indigo-500 hover:border-indigo-200 hover:bg-indigo-50/50 transition-all font-bold text-xs flex items-center justify-center gap-2"
                    >
                        <Plus size={16} /> Manual Add
                    </button>
                </div>
            )}

            {/* Transactions List */}
            <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wide px-1">Recent Transactions</h3>
                {filteredTransactions.length === 0 ? (
                    <div className="text-center py-10 text-slate-400">
                        <Wallet size={40} className="mx-auto mb-2 opacity-20" />
                        <p className="text-sm">No transactions this month</p>
                    </div>
                ) : (
                    filteredTransactions.map(t => (
                        <div key={t.id} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm flex items-start gap-3 group">
                            <div className="w-10 h-10 rounded-full bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-xl shrink-0">
                                {getCategoryIcon(t.category)}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-start">
                                    <h4 className="font-bold text-slate-800 dark:text-white truncate pr-2">{t.merchant}</h4>
                                    <span className={`font-bold whitespace-nowrap ${t.type === 'credit' ? 'text-emerald-600' : 'text-slate-800 dark:text-white'}`}>
                                        {t.type === 'credit' ? '+' : '-'}₹{t.amount}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                                    <span className="flex items-center gap-1"><Calendar size={10} /> {format(parseISO(t.date), 'MMM d')}</span>
                                    <span>•</span>
                                    <span className="flex items-center gap-1"><CreditCard size={10} /> {t.payment_method}</span>
                                    {t.bank && (
                                        <>
                                            <span>•</span>
                                            <span className="flex items-center gap-1"><Landmark size={10} /> {t.bank}</span>
                                        </>
                                    )}
                                </div>
                                {t.notes && (
                                    <div className="mt-2 text-xs text-slate-400 italic bg-slate-50 dark:bg-slate-800 p-2 rounded-lg">
                                        "{t.notes}"
                                    </div>
                                )}
                            </div>
                            <button 
                                onClick={() => onDeleteTransaction(t.id)}
                                className="opacity-0 group-hover:opacity-100 p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>
                    ))
                )}
            </div>
        </div>
    </div>
  );
};

export default FinanceView;
