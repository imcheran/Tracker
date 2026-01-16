
import React, { useState, useMemo } from 'react';
import { Transaction } from '../types';
import { 
  Menu, Plus, ArrowUpRight, ArrowDownLeft, Wallet, 
  X, PieChart as PieChartIcon
} from 'lucide-react';
import { format, parseISO, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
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
  const [showInput, setShowInput] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  // Manual Entry States
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [type, setType] = useState<'credit'|'debit'>('debit');
  const [category, setCategory] = useState('Other');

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

  const categoryData = useMemo(() => {
      const data: Record<string, number> = {};
      let total = 0;
      filteredTransactions.filter(t => t.type === 'debit' && !t.exclude_from_budget).forEach(t => {
          const cat = t.category || 'Other';
          data[cat] = (data[cat] || 0) + t.amount;
          total += t.amount;
      });
      return Object.entries(data)
          .map(([name, value]) => ({ name, value, percentage: total > 0 ? Math.round((value / total) * 100) : 0 }))
          .sort((a, b) => b.value - a.value);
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
          payment_method: 'Other',
          raw_sms: '',
          createdAt: new Date()
      };
      
      onAddTransaction(newTransaction);
      setShowInput(false);
      setAmount('');
      setMerchant('');
      setType('debit');
  };

  return (
    <div className="flex-1 h-full flex flex-col bg-slate-50 dark:bg-slate-950 font-sans relative">
        <div className="min-h-16 pt-safe pb-2 flex items-center justify-between px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 sticky top-0 z-20">
            <div className="flex items-center gap-3">
                <button onClick={onMenuClick} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors"><Menu size={20} /></button>
                <h1 className="text-xl font-bold text-slate-800 dark:text-white flex items-center gap-2"><Wallet size={20} className="text-emerald-500" /> Finance</h1>
            </div>
            <div className="text-sm font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full">
                {format(currentMonth, 'MMM yyyy')}
            </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-6">
            <div className="grid grid-cols-2 gap-4">
                <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 p-5 rounded-2xl shadow-lg shadow-emerald-500/20 text-white relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-10"><ArrowDownLeft size={48} /></div>
                    <span className="text-emerald-100 text-xs font-bold uppercase tracking-wide">Income</span>
                    <div className="text-2xl font-bold mt-1">₹{stats.income.toLocaleString('en-IN')}</div>
                </div>
                <div className="bg-gradient-to-br from-red-500 to-red-600 p-5 rounded-2xl shadow-lg shadow-red-500/20 text-white relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-10"><ArrowUpRight size={48} /></div>
                    <span className="text-red-100 text-xs font-bold uppercase tracking-wide">Expense</span>
                    <div className="text-2xl font-bold mt-1">₹{stats.expense.toLocaleString('en-IN')}</div>
                </div>
            </div>

            {categoryData.length > 0 && (
                <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2"><PieChartIcon size={16} /> Insights</h3>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center gap-8">
                        <div className="w-40 h-40 relative shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={categoryData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={5} dataKey="value" stroke="none">
                                        {categoryData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip formatter={(value: number) => `₹${value.toLocaleString()}`} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }} />
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none flex-col">
                                <span className="text-[10px] font-bold text-slate-400 uppercase">Total</span>
                                <span className="text-sm font-bold text-slate-800 dark:text-white">₹{stats.expense.toLocaleString('en-IN', { notation: 'compact' })}</span>
                            </div>
                        </div>
                        <div className="flex-1 w-full space-y-3">
                            {categoryData.slice(0, 4).map((cat, idx) => (
                                <div key={cat.name} className="flex items-center justify-between text-sm">
                                    <div className="flex items-center gap-3">
                                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                                        <span className="text-slate-600 dark:text-slate-300 font-medium">{cat.name}</span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="font-bold text-slate-800 dark:text-white">₹{cat.value.toLocaleString()}</span>
                                        <span className="text-xs text-slate-400 w-8 text-right font-medium">{cat.percentage}%</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* List of Transactions */}
            <div className="space-y-3 pb-20">
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 px-1">Recent</h3>
                {filteredTransactions.length === 0 && (
                    <div className="text-center py-10 text-slate-400 text-sm">No transactions this month</div>
                )}
                {filteredTransactions.map(t => (
                    <div key={t.id} className="bg-white dark:bg-slate-900 p-4 rounded-2xl flex items-center justify-between shadow-sm border border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${t.type === 'credit' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                                {t.type === 'credit' ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}
                            </div>
                            <div>
                                <div className="font-bold text-slate-800 dark:text-white">{t.merchant || t.category}</div>
                                <div className="text-xs text-slate-500">{t.category} • {format(parseISO(t.date), 'd MMM')}</div>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <div className={`font-bold ${t.type === 'credit' ? 'text-emerald-600' : 'text-slate-800 dark:text-slate-200'}`}>
                                {t.type === 'credit' ? '+' : '-'}₹{t.amount.toLocaleString()}
                            </div>
                            <button onClick={() => onDeleteTransaction(t.id)} className="text-slate-400 hover:text-red-500"><X size={16}/></button>
                        </div>
                    </div>
                ))}
            </div>

            {/* Actions */}
            <div className="fixed bottom-6 right-6 z-30 mb-safe">
                <button 
                    onClick={() => setShowInput(true)} 
                    className="w-14 h-14 bg-blue-600 text-white rounded-full shadow-xl flex items-center justify-center hover:bg-blue-700 transition-colors"
                >
                    <Plus size={24} />
                </button>
            </div>

            {/* Input Overlay */}
            {showInput && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6 animate-fade-in" onClick={() => setShowInput(false)}>
                    <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl p-6 shadow-2xl animate-scale-in" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="font-bold text-lg text-slate-800 dark:text-white">Add Transaction</h3>
                            <button onClick={() => setShowInput(false)} className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"><X size={20} className="text-slate-400"/></button>
                        </div>
                        
                        <div className="space-y-4">
                            <div className="flex gap-2">
                                <button onClick={() => setType('debit')} className={`flex-1 py-2 rounded-xl font-bold text-sm transition-colors ${type === 'debit' ? 'bg-red-50 text-red-600' : 'bg-slate-50 text-slate-500'}`}>Expense</button>
                                <button onClick={() => setType('credit')} className={`flex-1 py-2 rounded-xl font-bold text-sm transition-colors ${type === 'credit' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-500'}`}>Income</button>
                            </div>
                            
                            <input 
                                type="number" 
                                placeholder="Amount" 
                                value={amount}
                                onChange={e => setAmount(e.target.value)}
                                className="w-full p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                                autoFocus
                            />
                            
                            <input 
                                type="text" 
                                placeholder="Merchant / Title" 
                                value={merchant}
                                onChange={e => setMerchant(e.target.value)}
                                className="w-full p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
                            />
                            
                            <select 
                                value={category}
                                onChange={e => setCategory(e.target.value)}
                                className="w-full p-3 bg-slate-50 dark:bg-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 dark:text-white appearance-none"
                            >
                                <option>Other</option>
                                <option>Food</option>
                                <option>Transport</option>
                                <option>Shopping</option>
                                <option>Entertainment</option>
                                <option>Bills</option>
                                <option>Health</option>
                            </select>

                            <button onClick={handleManualSubmit} disabled={!amount || !merchant} className="w-full py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 shadow-lg shadow-blue-500/30 transition-all">
                                Add Transaction
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    </div>
  );
};

export default FinanceView;
