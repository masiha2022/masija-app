import { useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CampaignRecord, Recipient, SmsReminder } from '../types';

interface HistoryViewProps {
  history: CampaignRecord[];
  reminders: SmsReminder[];
  onReuseCampaign: (recipients: Recipient[], messageTemplate: string) => void;
  onLaunchReminder: (reminder: SmsReminder) => void;
  onUpdateReminderStatus: (
    id: string,
    status: 'completed' | 'dismissed'
  ) => void;
  onDeleteReminder: (id: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearHistory: () => void;
}

export function HistoryView({
  history,
  reminders,
  onReuseCampaign,
  onLaunchReminder,
  onUpdateReminderStatus,
  onDeleteReminder,
  onExportBackup,
  onImportBackup,
  onClearHistory,
}: HistoryViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const formatDateTime = (ts: number) =>
    new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(ts);

  return (
    <div className="space-y-6">
      {/* Reminders Section */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                یادآورها
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {reminders.filter((r) => r.status === 'pending').length} در انتظار
              </p>
            </div>
          </div>
        </div>

        {reminders.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            یادآوری ثبت نشده است
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reminders.map((rem) => {
              const isDue =
                rem.status === 'pending' && rem.scheduledAt <= Date.now();
              return (
                <div
                  key={rem.id}
                  className={`p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 ${
                    isDue ? 'bg-amber-50/60 dark:bg-amber-950/30' : ''
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        {rem.title}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                        {formatDateTime(rem.scheduledAt)}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                        {rem.recipients.length} گیرنده
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`font-medium ${
                          rem.status === 'completed'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : rem.status === 'dismissed'
                            ? 'text-slate-400 dark:text-slate-500'
                            : isDue
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-teal-700 dark:text-teal-400'
                        }`}
                      >
                        {rem.status === 'completed'
                          ? 'انجام‌شده'
                          : rem.status === 'dismissed'
                          ? 'رد شده'
                          : isDue
                          ? 'موعد ارسال رسیده'
                          : 'زمان‌بندی‌شده'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {rem.message}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {rem.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onLaunchReminder(rem)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>ارسال الان</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateReminderStatus(rem.id, 'completed')
                          }
                          className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>انجام شد</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(rem.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                      aria-label="حذف یادآور"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Backup & Restore Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          پشتیبان‌گیری
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
            <span>خروجی پشتیبان</span>
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
            <span>بازیابی</span>
          </button>
        </div>
      </section>

      {/* History Header */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          تاریخچه ارسال ({history.length})
        </h1>

        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>پاک کردن</span>
          </button>
        )}
      </section>

      {history.length === 0 ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-10 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            هنوز ارسالی ثبت نشده است
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {history.map((record) => {
            const isExpanded = expandedId === record.id;
            const sentCount = record.items.filter(
              (i) => i.status === 'sent' || i.status === 'opened'
            ).length;

            return (
              <article
                key={record.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden"
              >
                <div className="p-5 flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>{formatDateTime(record.createdAt)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {record.mode === 'group'
                          ? 'ارسال گروهی'
                          : 'صف هوشمند تک‌به‌تک'}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>
                        {sentCount} از {record.items.length} گیرنده
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{record.totalSegments} صفحه پیامک</span>
                    </div>

                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap line-clamp-2 leading-relaxed">
                      {record.messageTemplate}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onReuseCampaign(
                          record.items.map((i) => i.recipient),
                          record.messageTemplate
                        )
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>ارسال مجدد</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : record.id)
                      }
                      className="min-h-[40px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
                    >
                      <span>جزئیات</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
                    {record.items.map((item, idx) => (
                      <div
                        key={`${item.recipient.id}_${idx}`}
                        className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {item.recipient.name}
                          </span>
                          <span aria-hidden="true" className="mx-2 text-slate-400">
                            ·
                          </span>
                          <span
                            className="font-mono text-slate-600 dark:text-slate-300 tabular-nums"
                            dir="ltr"
                          >
                            {item.recipient.phone}
                          </span>
                        </div>
                        <span
                          className={`font-medium shrink-0 ${
                            item.status === 'sent' || item.status === 'opened'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : item.status === 'skipped'
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {item.status === 'sent'
                            ? 'ارسال‌شده'
                            : item.status === 'opened'
                            ? 'باز شده در پیامک'
                            : item.status === 'skipped'
                            ? 'رد شده'
                            : 'در انتظار'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {confirmClear && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl w-full max-w-sm p-6 space-y-4 shadow-lg">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              پاک کردن تاریخچه
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              تمام تاریخچه ارسال پاک شود؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                پاک کردن همه
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
