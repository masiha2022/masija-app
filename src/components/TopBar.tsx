import { LogOut, Moon, Sun } from 'lucide-react';
import type { AppTab } from '../types';
import type { ThemeMode } from '../hooks/useTheme';
import { GoogleSignInButton } from './GoogleSignInButton';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  googleUserEmail: string | null;
  isGoogleAuthLoading: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  recipientCount: number;
  contactsCount: number;
  listsCount: number;
  historyCount: number;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'compose', label: 'ارسال' },
  { id: 'contacts', label: 'مخاطبین' },
  { id: 'lists', label: 'لیست‌ها' },
  { id: 'history', label: 'تاریخچه' },
  { id: 'help', label: 'راهنما' },
];

export function TopBar({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  googleUserEmail,
  isGoogleAuthLoading,
  onGoogleSignIn,
  onGoogleSignOut,
  recipientCount,
  contactsCount,
  listsCount,
  historyCount,
}: TopBarProps) {
  const getCount = (id: AppTab) => {
    if (id === 'compose') return recipientCount;
    if (id === 'contacts') return contactsCount;
    if (id === 'lists') return listsCount;
    if (id === 'history') return historyCount;
    return 0;
  };

  return (
    <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onTabChange('compose')}
          className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded"
        >
          مسیجا
        </button>

        {/* Zone 2: Minimal nav links (desktop) */}
        <nav
          aria-label="ناوبری اصلی"
          className="hidden md:flex items-center gap-6 h-full"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const count = getCount(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`relative h-full inline-flex items-center gap-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-teal-800 dark:text-teal-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>{item.label}</span>
                {count > 0 && (
                  <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums font-normal">
                    ({count})
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 inset-x-0 h-0.5 bg-teal-700 dark:bg-teal-400" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme Toggle + PWA Install + Google Auth */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
            aria-label={theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تاریک'}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-700" />
            )}
          </button>

          <PWAInstallButton />

          {googleUserEmail ? (
            <button
              type="button"
              onClick={onGoogleSignOut}
              title={googleUserEmail}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          ) : (
            <GoogleSignInButton
              onClick={onGoogleSignIn}
              loading={isGoogleAuthLoading}
              label="مخاطبین گوگل"
              mobileLabel="گوگل"
            />
          )}
        </div>
      </div>
    </header>
  );
}
