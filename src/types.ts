export type ContactSource = 'google' | 'device' | 'manual' | 'imported';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  source: ContactSource;
  groupNames?: string[];
  note?: string;
  createdAt: number;
}

export interface Recipient {
  id: string;
  name: string;
  phone: string;
  contactId?: string;
}

export type ListCategory =
  | 'مشتریان'
  | 'دوستان و خانواده'
  | 'همکاران'
  | 'اطلاع‌رسانی'
  | 'سفارشی';

export const LIST_CATEGORIES: ListCategory[] = [
  'مشتریان',
  'دوستان و خانواده',
  'همکاران',
  'اطلاع‌رسانی',
  'سفارشی',
];

export interface SavedList {
  id: string;
  name: string;
  category: ListCategory;
  description?: string;
  recipients: Recipient[];
  createdAt: number;
  updatedAt: number;
}

export type DispatchStatus = 'pending' | 'opened' | 'sent' | 'skipped';

export interface DispatchItem {
  recipient: Recipient;
  renderedMessage: string;
  status: DispatchStatus;
  dispatchedAt?: number;
}

export interface CampaignRecord {
  id: string;
  title: string;
  messageTemplate: string;
  mode: 'group' | 'sequential';
  items: DispatchItem[];
  createdAt: number;
  totalSegments: number;
}

export interface MessageTemplate {
  id: string;
  title: string;
  content: string;
  createdAt: number;
}

export type ReminderStatus = 'pending' | 'completed' | 'dismissed';

export interface SmsReminder {
  id: string;
  title: string;
  message: string;
  recipients: Recipient[];
  scheduledAt: number;
  status: ReminderStatus;
  createdAt: number;
}

export interface GoogleContactGroup {
  resourceName: string;
  name: string;
  count: number;
}

export type AppTab = 'compose' | 'contacts' | 'lists' | 'history' | 'help';
