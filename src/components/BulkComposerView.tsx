import { useMemo, useRef, useState } from 'react';
import {
  BellPlus,
  BookmarkPlus,
  FolderOpen,
  Plus,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  Contact,
  ListCategory,
  MessageTemplate,
  Recipient,
  SavedList,
} from '../types';
import {
  analyzeRecipients,
  calculateSmsMetrics,
  formatStandardPhone,
  normalizePhone,
  phoneComparisonKey,
  pickContactsFromDevice,
  renderPersonalizedMessage,
  supportsNativeContactPicker,
} from '../utils/smsUtils';
import { BottomSheet } from './BottomSheet';
import { SaveListModal } from './SaveListModal';

interface BulkComposerViewProps {
  recipients: Recipient[];
  onSetRecipients: (items: Recipient[]) => void;
  onAddRecipients: (items: Recipient[]) => void;
  onRemoveRecipient: (id: string) => void;
  onClearRecipients: () => void;
  message: string;
  onMessageChange: (msg: string) => void;
  contacts: Contact[];
  onAddContacts: (newContacts: Contact[]) => number;
  savedLists: SavedList[];
  templates: MessageTemplate[];
  onSaveAsList: (data: {
    name: string;
    category: ListCategory;
    description: string;
  }) => void;
  onSaveTemplate: (title: string, content: string) => void;
  onDeleteTemplate: (id: string) => void;
  onScheduleReminder: (data: {
    title: string;
    scheduledAt: number;
    message: string;
    recipients: Recipient[];
  }) => void;
  onOpenDispatch: () => void;
  onGoToContacts: () => void;
  onNotify: (msg: string) => void;
}

export function BulkComposerView({
  recipients,
  onSetRecipients,
  onAddRecipients,
  onRemoveRecipient,
  onClearRecipients,
  message,
  onMessageChange,
  contacts,
  onAddContacts,
  savedLists,
  templates,
  onSaveAsList,
  onSaveTemplate,
  onDeleteTemplate,
  onScheduleReminder,
  onOpenDispatch,
  onGoToContacts,
  onNotify,
}: BulkComposerViewProps) {
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickError, setQuickError] = useState('');
  const [recipientSearch, setRecipientSearch] = useState('');
  const [previewRecipientId, setPreviewRecipientId] = useState<string | null>(
    null
  );

  const [showContactPicker, setShowContactPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedContactIds, setSelectedContactIds] = useState<Set<string>>(
    new Set()
  );
  const [showListPicker, setShowListPicker] = useState(false);
  const [showSaveListModal, setShowSaveListModal] = useState(false);
  const [showCleanupSheet, setShowCleanupSheet] = useState(false);
  const [showReminderSheet, setShowReminderSheet] = useState(false);
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderDateTime, setReminderDateTime] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate()
    )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [reminderError, setReminderError] = useState('');

  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [templateTitle, setTemplateTitle] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const canUseDevicePicker = supportsNativeContactPicker();

  const cleanupReport = useMemo(
    () => analyzeRecipients(recipients),
    [recipients]
  );
  const hasCleanupIssues =
    cleanupReport.duplicatesRemoved > 0 ||
    cleanupReport.landlineCount > 0 ||
    cleanupReport.invalidCount > 0;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone =
      formatStandardPhone(quickPhone) || normalizePhone(quickPhone);
    if (!cleanPhone) {
      setQuickError('شماره معتبر وارد کنید.');
      return;
    }

    onAddRecipients([
      {
        id: `rec_${phoneComparisonKey(cleanPhone)}_${Date.now()}`,
        name: quickName.trim() || cleanPhone,
        phone: cleanPhone,
      },
    ]);
    setQuickName('');
    setQuickPhone('');
    setQuickError('');
  };

  const handleDirectDevicePick = async () => {
    if (!canUseDevicePicker) {
      onGoToContacts();
      return;
    }
    try {
      const picked = await pickContactsFromDevice();
      if (picked.length === 0) return;
      onAddContacts(picked);
      onAddRecipients(
        picked.map((c) => ({
          id: `rec_${phoneComparisonKey(c.phone)}_${c.id}`,
          name: c.name,
          phone: c.phone,
          contactId: c.id,
        }))
      );
      onNotify(`${picked.length} مخاطب از گوشی اضافه شد.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'خطا در دسترسی به مخاطبین گوشی.'
      );
    }
  };

  const insertToken = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      onMessageChange(message + token);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const next = message.slice(0, start) + token + message.slice(end);
    onMessageChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleConfirmContactPick = () => {
    const picked: Recipient[] = contacts
      .filter((c) => selectedContactIds.has(c.id))
      .map((c) => ({
        id: `rec_${phoneComparisonKey(c.phone)}_${c.id}`,
        name: c.name,
        phone: c.phone,
        contactId: c.id,
      }));
    onAddRecipients(picked);
    setSelectedContactIds(new Set());
    setShowContactPicker(false);
    setPickerSearch('');
  };

  const handleTogglePickerContact = (id: string) => {
    setSelectedContactIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSaveTemplateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!templateTitle.trim() || !message.trim()) return;
    onSaveTemplate(templateTitle.trim(), message.trim());
    setTemplateTitle('');
    setShowTemplateForm(false);
  };

  const handleApplyCleanup = (removeLandlinesAndInvalid: boolean) => {
    let next = cleanupReport.cleaned;
    if (removeLandlinesAndInvalid) {
      next = next.filter(
        (r) =>
          !cleanupReport.landlineIds.has(r.id) &&
          !cleanupReport.invalidIds.has(r.id)
      );
    }
    onSetRecipients(next);
    setShowCleanupSheet(false);
  };

  const handleCreateReminderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ts = new Date(reminderDateTime).getTime();
    if (!reminderTitle.trim()) {
      setReminderError('عنوان یادآور را وارد کنید.');
      return;
    }
    if (Number.isNaN(ts) || ts <= Date.now() - 60000) {
      setReminderError('زمان معتبری در آینده انتخاب کنید.');
      return;
    }

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore
      }
    }

    onScheduleReminder({
      title: reminderTitle.trim(),
      scheduledAt: ts,
      message,
      recipients,
    });
    setReminderTitle('');
    setReminderError('');
    setShowReminderSheet(false);
  };

  const filteredRecipients = recipientSearch.trim()
    ? recipients.filter(
        (r) =>
          r.name.toLowerCase().includes(recipientSearch.toLowerCase()) ||
          r.phone.includes(recipientSearch)
      )
    : recipients;

  const previewTarget =
    recipients.find((r) => r.id === previewRecipientId) ||
    recipients[0] || {
      id: 'sample',
      name: 'مهدی',
      phone: '09123456789',
    };

  const renderedPreview = message.trim()
    ? renderPersonalizedMessage(message, previewTarget)
    : '';
  const metrics = calculateSmsMetrics(renderedPreview || message);
  const totalSmsCount = metrics.segments * recipients.length;

  const pickerContacts = pickerSearch.trim()
    ? contacts.filter(
        (c) =>
          c.name.toLowerCase().includes(pickerSearch.toLowerCase()) ||
          c.phone.includes(pickerSearch) ||
          c.groupNames?.some((g) =>
            g.toLowerCase().includes(pickerSearch.toLowerCase())
          )
      )
    : contacts;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Recipients Panel */}
      <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            گیرندگان ({recipients.length})
          </h1>
          {recipients.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowSaveListModal(true)}
                className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>ذخیره لیست</span>
              </button>
              <button
                type="button"
                onClick={onClearRecipients}
                className="min-h-[38px] px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
              >
                پاک
              </button>
            </div>
          )}
        </div>

        <form
          onSubmit={handleQuickAdd}
          className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="نام گیرنده"
              className="sm:col-span-5 min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg focus:outline-none focus:border-teal-700"
            />
            <input
              type="tel"
              dir="ltr"
              value={quickPhone}
              onChange={(e) => {
                setQuickPhone(e.target.value);
                setQuickError('');
              }}
              placeholder="09123456789"
              className="sm:col-span-5 min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-left focus:outline-none focus:border-teal-700"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-600 rounded-xl sm:rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="sm:hidden">افزودن</span>
            </button>
          </div>
          {quickError && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {quickError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {canUseDevicePicker && (
              <button
                type="button"
                onClick={handleDirectDevicePick}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>مخاطبین گوشی</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowContactPicker(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>مخاطبین ({contacts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowListPicker(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>لیست‌ها ({savedLists.length})</span>
            </button>
            {hasCleanupIssues && (
              <button
                type="button"
                onClick={() => setShowCleanupSheet(true)}
                className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>پاک‌سازی</span>
              </button>
            )}
          </div>
        </form>

        {recipients.length > 5 && (
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              value={recipientSearch}
              onChange={(e) => setRecipientSearch(e.target.value)}
              placeholder="جستجو..."
              className="w-full text-xs bg-transparent focus:outline-none text-slate-700 dark:text-slate-200"
            />
          </div>
        )}

        {recipients.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            گیرنده‌ای انتخاب نشده است
          </div>
        ) : (
          <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRecipients.map((r, idx) => {
              const isSelectedPreview = previewTarget.id === r.id;
              const isLandline = cleanupReport.landlineIds.has(r.id);
              const isInvalid = cleanupReport.invalidIds.has(r.id);
              return (
                <div
                  key={r.id}
                  onClick={() => setPreviewRecipientId(r.id)}
                  className={`px-4 min-h-[48px] py-2 flex items-center justify-between gap-3 text-xs cursor-pointer ${
                    isSelectedPreview
                      ? 'bg-teal-50/50 dark:bg-teal-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-slate-400 dark:text-slate-500 tabular-nums w-5 shrink-0">
                      {idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {r.name}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className="font-mono text-slate-500 dark:text-slate-400 tabular-nums"
                          dir="ltr"
                        >
                          {r.phone}
                        </span>
                        {(isLandline || isInvalid) && (
                          <span className="text-[11px] text-amber-700 dark:text-amber-400">
                            · {isLandline ? 'ثابت' : 'نامعتبر'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveRecipient(r.id);
                    }}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg cursor-pointer"
                    aria-label={`حذف ${r.name}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Message Composer */}
      <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            متن پیامک
          </h2>
          {message.trim().length > 0 && (
            <button
              type="button"
              onClick={() => setShowTemplateForm((v) => !v)}
              className="min-h-[36px] px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              ذخیره الگو
            </button>
          )}
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {showTemplateForm && (
            <form
              onSubmit={handleSaveTemplateSubmit}
              className="p-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center gap-2"
            >
              <input
                type="text"
                value={templateTitle}
                onChange={(e) => setTemplateTitle(e.target.value)}
                placeholder="نام الگو"
                className="flex-1 min-h-[38px] px-3 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-700"
              />
              <button
                type="submit"
                className="min-h-[38px] px-3 text-xs font-semibold text-white bg-teal-700 rounded-lg cursor-pointer"
              >
                ثبت
              </button>
              <button
                type="button"
                onClick={() => setShowTemplateForm(false)}
                className="min-h-[38px] px-2 text-xs text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                لغو
              </button>
            </form>
          )}

          {templates.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="inline-flex items-center border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 rounded-lg overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onMessageChange(tpl.content)}
                    className="min-h-[34px] px-2.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {tpl.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTemplate(tpl.id)}
                    className="min-h-[34px] px-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 border-r border-slate-200 dark:border-slate-700 cursor-pointer"
                    aria-label="حذف الگو"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => insertToken('{نام_کوچک}')}
              className="min-h-[34px] px-2.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg cursor-pointer"
            >
              + نام کوچک
            </button>
            <button
              type="button"
              onClick={() => insertToken('{نام}')}
              className="min-h-[34px] px-2.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg cursor-pointer"
            >
              + نام کامل
            </button>
            <button
              type="button"
              onClick={() => insertToken('{شماره}')}
              className="min-h-[34px] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              + شماره
            </button>
          </div>

          <div>
            <textarea
              ref={textareaRef}
              rows={5}
              value={message}
              onChange={(e) => onMessageChange(e.target.value)}
              placeholder="متن پیامک..."
              className="w-full p-3.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                {metrics.charCount} کاراکتر · {metrics.segments} صفحه
              </span>
              <span>مجموع: {totalSmsCount} پیامک</span>
            </div>
          </div>

          {message.trim().length > 0 && (
            <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-2xl">
              <div className="bg-teal-700 text-white rounded-2xl rounded-tr-sm px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed">
                {renderedPreview}
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={recipients.length === 0 || !message.trim()}
              onClick={() => setShowReminderSheet(true)}
              className="min-h-[46px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <BellPlus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>یادآور</span>
            </button>

            <button
              type="button"
              disabled={recipients.length === 0 || !message.trim()}
              onClick={onOpenDispatch}
              className="flex-1 sm:flex-none min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-xl cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="tabular-nums">
                ارسال پیامک ({recipients.length})
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Contact Picker BottomSheet */}
      <BottomSheet
        isOpen={showContactPicker}
        onClose={() => setShowContactPicker(false)}
        title="انتخاب از مخاطبین"
        subtitle={`${contacts.length} مخاطب`}
        footer={
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                if (selectedContactIds.size === pickerContacts.length) {
                  setSelectedContactIds(new Set());
                } else {
                  setSelectedContactIds(
                    new Set(pickerContacts.map((c) => c.id))
                  );
                }
              }}
              className="min-h-[44px] px-2 text-xs font-medium text-teal-800 dark:text-teal-400 cursor-pointer"
            >
              {selectedContactIds.size === pickerContacts.length &&
              pickerContacts.length > 0
                ? 'لغو همه'
                : 'انتخاب همه'}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowContactPicker(false)}
                className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                بستن
              </button>
              <button
                type="button"
                disabled={selectedContactIds.size === 0}
                onClick={handleConfirmContactPick}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-xl cursor-pointer tabular-nums"
              >
                افزودن ({selectedContactIds.size})
              </button>
            </div>
          </div>
        }
      >
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 sticky top-0 bg-white dark:bg-slate-900">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={pickerSearch}
            onChange={(e) => setPickerSearch(e.target.value)}
            placeholder="جستجو..."
            className="w-full min-h-[40px] text-sm text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none"
          />
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {pickerContacts.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                مخاطبی یافت نشد.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowContactPicker(false);
                  onGoToContacts();
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 rounded-xl cursor-pointer"
              >
                ورود به بخش مخاطبین
              </button>
            </div>
          ) : (
            pickerContacts.map((c) => {
              const checked = selectedContactIds.has(c.id);
              return (
                <label
                  key={c.id}
                  className={`px-5 min-h-[52px] py-2.5 flex items-center justify-between gap-3 cursor-pointer ${
                    checked
                      ? 'bg-teal-50/60 dark:bg-teal-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleTogglePickerContact(c.id)}
                      className="accent-teal-700 w-5 h-5 shrink-0"
                    />
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {c.name}
                    </span>
                  </div>
                  <span
                    className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0"
                    dir="ltr"
                  >
                    {c.phone}
                  </span>
                </label>
              );
            })
          )}
        </div>
      </BottomSheet>

      {/* Saved List Picker BottomSheet */}
      <BottomSheet
        isOpen={showListPicker}
        onClose={() => setShowListPicker(false)}
        title="لیست‌های ذخیره‌شده"
        maxWidthClass="sm:max-w-md"
      >
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {savedLists.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              لیستی ذخیره نشده است.
            </div>
          ) : (
            savedLists.map((list) => (
              <button
                key={list.id}
                type="button"
                onClick={() => {
                  onAddRecipients(list.recipients);
                  setShowListPicker(false);
                }}
                className="w-full min-h-[56px] text-right px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {list.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {list.category} · {list.recipients.length} نفر
                  </div>
                </div>
                <span className="text-xs font-medium text-teal-800 dark:text-teal-400 shrink-0">
                  افزودن
                </span>
              </button>
            ))
          )}
        </div>
      </BottomSheet>

      {/* Cleanup BottomSheet */}
      <BottomSheet
        isOpen={showCleanupSheet}
        onClose={() => setShowCleanupSheet(false)}
        title="پاک‌سازی شماره‌ها"
        maxWidthClass="sm:max-w-md"
      >
        <div className="p-5 space-y-4">
          <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
            <div>تکراری: {cleanupReport.duplicatesRemoved}</div>
            <div>شماره ثابت: {cleanupReport.landlineCount}</div>
            <div>نامعتبر: {cleanupReport.invalidCount}</div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleApplyCleanup(true)}
              className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl cursor-pointer"
            >
              استانداردسازی و حذف شماره‌های غیرموبایل
            </button>
            <button
              type="button"
              onClick={() => handleApplyCleanup(false)}
              className="w-full min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
            >
              فقط حذف تکراری‌ها
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Reminder BottomSheet */}
      <BottomSheet
        isOpen={showReminderSheet}
        onClose={() => setShowReminderSheet(false)}
        title="یادآور ارسال"
        maxWidthClass="sm:max-w-md"
      >
        <form onSubmit={handleCreateReminderSubmit} className="p-5 space-y-3.5">
          <input
            type="text"
            value={reminderTitle}
            onChange={(e) => {
              setReminderTitle(e.target.value);
              setReminderError('');
            }}
            placeholder="عنوان یادآور"
            className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-teal-700"
          />
          <input
            type="datetime-local"
            dir="ltr"
            value={reminderDateTime}
            onChange={(e) => {
              setReminderDateTime(e.target.value);
              setReminderError('');
            }}
            className="w-full min-h-[44px] px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-teal-700"
          />
          {reminderError && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {reminderError}
            </p>
          )}
          <button
            type="submit"
            className="w-full min-h-[46px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-xl cursor-pointer"
          >
            ثبت یادآور
          </button>
        </form>
      </BottomSheet>

      <SaveListModal
        isOpen={showSaveListModal}
        onClose={() => setShowSaveListModal(false)}
        recipients={recipients}
        onSave={onSaveAsList}
      />
    </div>
  );
}
