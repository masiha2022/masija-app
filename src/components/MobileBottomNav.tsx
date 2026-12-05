import { Clock, FolderKanban, HelpCircle, Send, Users } from 'lucide-react';
import type { AppTab } from '../types';

interface MobileBottomNavProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  recipientCount: number;
  contactsCount: number;
  listsCount: number;
  pendingRemindersCount: number;
}

const ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: typeof Send;
}> = [
  { id: 'compose', label: 'ارسال', icon: Send },
  { id: 'contacts', label: 'مخاطبین', icon: Users },
  { id: 'lists', label: 'لیست‌ها', icon: FolderKanban },
  { id: 'history', label: 'تاریخچه', icon: Clock },
  { id: 'help', label: 'راهنما', icon: HelpCircle },
];

export function MobileBottomNav({
  activeTab,
  onTabChange,
  recipientCount,
  contactsCount,
  listsCount,
  pendingRemindersCount,
}: MobileBottomNavProps) {
  const getCount = (id: AppTab) => {
    if (id === 'compose') return recipientCount;
    if (id === 'contacts') return contactsCount;
    if (id === 'lists') return listsCount;
    if (id === 'history') return pendingRemindersCount;
    return 0;
  };

  return (
    <nav
      aria-label="ناوبری پایین موبایل"
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-1 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const count = getCount(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isActive
                  ? 'text-teal-700 dark:text-teal-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {count > 0 && (
                  <span className="absolute -top-1.5 -left-2.5 text-[10px] font-bold text-teal-800 dark:text-teal-300 tabular-nums">
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
