
export enum Priority {
  None = 0,
  Low = 1,
  Medium = 2,
  High = 3
}

export enum ViewType {
  Inbox = 'inbox',
  Today = 'today',
  Next7Days = 'next7days',
  Calendar = 'calendar',
  Matrix = 'matrix',
  Kanban = 'kanban',
  Focus = 'focus',
  Habits = 'habits',
  HabitStats = 'habitStats',
  Tags = 'tags',
  Completed = 'completed',
  Trash = 'trash',
  Search = 'search',
  Notes = 'notes',
  All = 'all',
  Archive = 'archive',
  Finance = 'finance'
}

export interface Subtask {
  id: string;
  title: string;
  isCompleted: boolean;
  dueDate?: Date;
  isAllDay?: boolean;
  priority?: Priority;
  tags?: string[];
}

export interface TaskLocation {
  name: string;
  lat?: number;
  lng?: number;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  isCompleted: boolean;
  priority: Priority;
  listId: string;
  tags: string[];
  dueDate?: Date;
  endDate?: Date;
  duration?: number; // in minutes
  isAllDay?: boolean;
  subtasks: Subtask[];
  attachments: { id: string; title: string; type: 'image' | 'file' | 'voice' | 'drawing'; url: string; text?: string }[];
  isNote?: boolean;
  isEvent?: boolean; // New: Distinguish GCal events (classes) from tasks
  isDeleted?: boolean;
  isArchived?: boolean; // New: For Archive system
  isLocked?: boolean; // New: For Lock system
  reminder?: Date;
  externalId?: string; // For Google Calendar sync
  createdAt?: Date;
  updatedAt?: Date; // For Sync Conflict Resolution
  isPinned?: boolean;
  isWontDo?: boolean;
  repeat?: string;
  location?: TaskLocation;
  color?: string; // Background color for notes
  collaborators?: string[]; // New: List of avatar URLs or names
  linkedTasks?: string[]; // New: IDs of linked tasks/notes
}

export interface List {
  id: string;
  name: string;
  color: string;
  updatedAt?: Date;
}

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  description?: string;
  quote?: string;
  goal?: number;
  frequencyType?: 'daily' | 'weekly' | 'interval';
  frequencyDays?: number[]; // 0-6
  frequencyCount?: number;
  section?: 'Morning' | 'Afternoon' | 'Night' | 'Others';
  startDate?: Date;
  endDate?: Date;
  reminders?: string[];
  targetValue?: number;
  unit?: string;
  isArchived?: boolean;
  createdDate?: Date;
  updatedAt?: Date;
  history: Record<string, { completed: boolean; timestamp: number; mood?: string; note?: string }>;
}

export type HabitLog = Habit['history'][string];
export type HabitSection = NonNullable<Habit['section']>;
export type HabitFrequencyType = NonNullable<Habit['frequencyType']>;

export type TimerMode = 'pomo' | 'stopwatch';

export interface FocusCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  mode: TimerMode;
  defaultDuration: number;
  updatedAt?: Date;
}

export interface FocusSession {
  id: string;
  duration: number; // minutes
  timestamp: Date;
  taskId?: string;
  taskTitle?: string;
  categoryId?: string;
}

export interface Transaction {
  id: string; // Internal ID
  is_transaction: boolean;
  amount: number;
  type: 'debit' | 'credit';
  merchant: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM
  payment_method: 'UPI' | 'Card' | 'ATM' | 'NEFT' | 'IMPS' | 'RTGS' | 'Other';
  bank?: string;
  category: 'Food' | 'Transport' | 'Shopping' | 'Health' | 'Entertainment' | 'Bills' | 'Transfer' | 'Income' | 'Other';
  transaction_type?: string;
  exclude_from_budget?: boolean;
  account_balance?: number;
  upi_ref?: string;
  sender_upi_id?: string;
  account_last_4?: string;
  notes?: string;
  raw_sms: string;
  createdAt: Date;
}

export interface AppSettings {
  security?: {
      pin?: string;
  };
  stats?: {
      karmaScore?: number;
      totalFocusMinutes?: number;
      level?: number;
      completedTaskCount?: number;
  }
}
