import { useRef, useState } from 'react';
import {
  BookmarkPlus,
  FileUp,
  Plus,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Contact,
  ContactSource,
  GoogleContactGroup,
  ListCategory,
  Recipient,
  SavedList,
} from '../types';
import {
  formatStandardPhone,
  normalizePhone,
  parseBulkContactsText,
  parseVCard,
  phoneComparisonKey,
  pickContactsFromDevice,
  readFileAsText,
  supportsNativeContactPicker,
} from '../utils/smsUtils';
import { BottomSheet } from './BottomSheet';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SaveListModal } from './SaveListModal';

interface ContactsViewProps {
  contacts: Contact[];
  googleGroups: GoogleContactGroup[];
  googleUserEmail: string | null;
  isGoogleSyncing: boolean;
  googleError: string | null;
  onGoogleSync: () => void;
  onAddContacts: (newContacts: Contact[]) => number;
  onDeleteContact: (id: string) => void;
  onSendToRecipients: (recipients: Recipient[]) => void;
  savedLists: SavedList[];
  onCreateSavedList: (
    data: { name: string; category: ListCategory; description: string },
    recipients: Recipient[]
  ) => void;
  onAppendToSavedList: (listId: string, recipients: Recipient[]) => void;
}

const SOURCE_LABELS: Record<ContactSource, string> = {
  google: 'گوگل',
  device: 'گوشی',
  imported: 'فایل',
  manual: 'دستی',
};

export function ContactsView({
  contacts,
  googleGroups,
  googleUserEmail,
  isGoogleSyncing,
  googleError,
  onGoogleSync,
  onAddContacts,
  onDeleteContact,
  onSendToRecipients,
  savedLists,
  onCreateSavedList,
  onAppendToSavedList,
}: ContactsViewProps) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | ContactSource>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [showAddForm, setShowAddForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualError, setManualError] = useState('');

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const [showSaveListModal, setShowSaveListModal] = useState(false);
  const [showAppendListModal, setShowAppendListModal] = useState(false);
  const [confirmDeleteContact, setConfirmDeleteContact] =
    useState<Contact | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canUseDevicePicker = supportsNativeContactPicker();

  const filteredContacts = contacts.filter((c) => {
    if (sourceFilter !== 'all' && c.source !== sourceFilter) return false;
    if (
      groupFilter !== 'all' &&
      !(c.groupNames && c.groupNames.includes(groupFilter))
    ) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.groupNames && c.groupNames.some((g) => g.toLowerCase().includes(q)))
      );
    }
    return true;
  });

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleAllFiltered = () => {
    const allFilteredSelected =
      filteredContacts.length > 0 &&
      filteredContacts.every((c) => selectedIds.has(c.id));

    if (allFilteredSelected) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const c of filteredContacts) next.delete(c.id);
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const c of filteredContacts) next.add(c.id);
        return next;
      });
    }
  };

  const selectedRecipients: Recipient[] = contacts
    .filter((c) => selectedIds.has(c.id))
    .map((c) => ({
      id: `rec_${phoneComparisonKey(c.phone)}_${c.id}`,
      name: c.name,
      phone: c.phone,
      contactId: c.id,
    }));

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const phone =
      formatStandardPhone(manualPhone) || normalizePhone(manualPhone);
    if (!phone) {
      setManualError('شماره معتبر نیست.');
      return;
    }
    const added = onAddContacts([
      {
        id: `manual_${phoneComparisonKey(phone)}_${Date.now()}`,
        name: manualName.trim() || phone,
        phone,
        source: 'manual',
        createdAt: Date.now(),
      },
    ]);
    setImportNotice(
      added > 0 ? 'مخاطب اضافه شد.' : 'این شماره تکراری است.'
    );
    setManualName('');
    setManualPhone('');
    setManualError('');
    setShowAddForm(false);
  };

  const handleDevicePicker = async () => {
    if (!canUseDevicePicker) {
      setImportNotice(
        'در این مرورگر، برای دسترسی مستقیم از «مخاطبین گوگل» یا «فایل VCF» استفاده کنید.'
      );
      return;
    }
    try {
      const picked = await pickContactsFromDevice();
      if (picked.length === 0) return;
      const added = onAddContacts(picked);
      setImportNotice(`${added} مخاطب از گوشی اضافه شد.`);
    } catch (err) {
      setImportNotice(
        err instanceof Error ? err.message : 'خطا در دسترسی به مخاطبین گوشی.'
      );
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      const parsed = file.name.toLowerCase().endsWith('.vcf')
        ? parseVCard(text)
        : parseBulkContactsText(text);

      if (parsed.length === 0) {
        setImportNotice('شماره معتبری در فایل یافت نشد.');
      } else {
        const added = onAddContacts(parsed);
        setImportNotice(`${added} مخاطب جدید اضافه شد.`);
      }
    } catch {
      setImportNotice('خطا در خواندن فایل.');
    } finally {
      e.target.value = '';
    }
  };

  const handleBulkPasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseBulkContactsText(bulkText);
    if (parsed.length === 0) {
      setImportNotice('شماره معتبری یافت نشد.');
      return;
    }
    const added = onAddContacts(parsed);
    setImportNotice(`${added} مخاطب اضافه شد.`);
    setBulkText('');
    setShowBulkModal(false);
  };

  return (
    <div className="space-y-4">
      {/* Header & Action Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            مخاطبین ({contacts.length})
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {googleUserEmail ? (
              <button
                type="button"
                onClick={onGoogleSync}
                disabled={isGoogleSyncing}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 rounded-lg cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    isGoogleSyncing ? 'animate-spin' : ''
                  }`}
                />
                <span>
                  {isGoogleSyncing ? 'در حال دریافت...' : 'همگام‌سازی گوگل'}
                </span>
              </button>
            ) : (
              <GoogleSignInButton
                onClick={onGoogleSync}
                loading={isGoogleSyncing}
                label="مخاطبین گوگل"
              />
            )}

            <button
              type="button"
              onClick={handleDevicePicker}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span>مخاطبین گوشی</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".vcf,.csv,.txt,text/vcard,text/x-vcard,text/csv,text/plain"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>فایل VCF/CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBulkModal(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              <span>ورود متنی</span>
            </button>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-600 rounded-lg cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>جدید</span>
            </button>
          </div>
        </div>

        {googleError && (
          <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg text-xs text-red-800 dark:text-red-300">
            {googleError}
          </div>
        )}

        {importNotice && (
          <div className="p-3 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-lg text-xs text-teal-900 dark:text-teal-200 flex items-center justify-between gap-2">
            <span>{importNotice}</span>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="text-teal-700 dark:text-teal-400 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {showAddForm && (
          <form
            onSubmit={handleManualSubmit}
            className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
          >
            <input
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="نام و نام خانوادگی"
              className="sm:col-span-5 min-h-[42px] px-3 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-700"
            />
            <input
              type="tel"
              dir="ltr"
              value={manualPhone}
              onChange={(e) => {
                setManualPhone(e.target.value);
                setManualError('');
              }}
              placeholder="09123456789"
              className="sm:col-span-5 min-h-[42px] px-3 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-left focus:outline-none focus:border-teal-700"
            />
            <div className="sm:col-span-2 flex items-center gap-2">
              <button
                type="submit"
                className="w-full min-h-[42px] px-3 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ثبت
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="min-h-[42px] px-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
              >
                لغو
              </button>
            </div>
            {manualError && (
              <p className="sm:col-span-12 text-xs text-red-600 dark:text-red-400">
                {manualError}
              </p>
            )}
          </form>
        )}
      </section>

      {/* Selection Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-slate-900 dark:bg-slate-800 text-white border border-transparent dark:border-slate-700 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs font-medium tabular-nums">
            {selectedIds.size} انتخاب شده
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSendToRecipients(selectedRecipients);
                setSelectedIds(new Set());
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-lg cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>ارسال پیامک</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSaveListModal(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>ذخیره در لیست</span>
            </button>
            {savedLists.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAppendListModal(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن به لیست</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="min-h-[38px] px-2 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              لغو
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو..."
              className="w-full min-h-[38px] pr-9 pl-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-teal-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'google', label: 'گوگل' },
                  { id: 'device', label: 'گوشی' },
                  { id: 'manual', label: 'دستی' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSourceFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    sourceFilter === tab.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {googleGroups.length > 0 && (
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="min-h-[36px] px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="all">همه گروه‌ها</option>
                {googleGroups.map((grp) => (
                  <option key={grp.resourceName} value={grp.name}>
                    {grp.name} ({grp.count})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {filteredContacts.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            مخاطبی یافت نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        filteredContacts.length > 0 &&
                        filteredContacts.every((c) => selectedIds.has(c.id))
                      }
                      onChange={handleToggleAllFiltered}
                      className="accent-teal-700 w-4 h-4"
                      aria-label="انتخاب همه"
                    />
                  </th>
                  <th className="py-2.5 px-4">نام</th>
                  <th className="py-2.5 px-4">شماره</th>
                  <th className="py-2.5 px-4 hidden sm:table-cell">منبع</th>
                  <th className="py-2.5 px-4 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredContacts.map((contact) => {
                  const isChecked = selectedIds.has(contact.id);
                  return (
                    <tr
                      key={contact.id}
                      className={
                        isChecked
                          ? 'bg-teal-50/40 dark:bg-teal-950/30'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-2.5 px-4">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelect(contact.id)}
                          className="accent-teal-700 w-4 h-4"
                        />
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {contact.name}
                      </td>
                      <td className="py-2.5 px-4">
                        <span
                          className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums"
                          dir="ltr"
                        >
                          {contact.phone}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 hidden sm:table-cell text-xs text-slate-500 dark:text-slate-400">
                        {SOURCE_LABELS[contact.source]}
                        {contact.groupNames && contact.groupNames.length > 0
                          ? ` · ${contact.groupNames.join('، ')}`
                          : ''}
                      </td>
                      <td className="py-2.5 px-4 text-left">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              onSendToRecipients([
                                {
                                  id: `rec_${phoneComparisonKey(contact.phone)}_${contact.id}`,
                                  name: contact.name,
                                  phone: contact.phone,
                                  contactId: contact.id,
                                },
                              ])
                            }
                            className="min-h-[36px] px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 rounded-md cursor-pointer"
                          >
                            ارسال
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteContact(contact)}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md cursor-pointer"
                            aria-label="حذف"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Bulk Paste BottomSheet */}
      <BottomSheet
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        title="ورود گروهی"
      >
        <form onSubmit={handleBulkPasteSubmit} className="p-5 space-y-3.5">
          <textarea
            rows={6}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={'سارا احمدی، 09121112233\nمحمد کریمی، 09354445566'}
            className="w-full p-3 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl leading-relaxed focus:outline-none focus:border-teal-700"
          />
          <button
            type="submit"
            className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-xl cursor-pointer"
          >
            افزودن
          </button>
        </form>
      </BottomSheet>

      <SaveListModal
        isOpen={showSaveListModal}
        onClose={() => setShowSaveListModal(false)}
        recipients={selectedRecipients}
        onSave={(data) => {
          onCreateSavedList(data, selectedRecipients);
          setSelectedIds(new Set());
        }}
      />

      <BottomSheet
        isOpen={showAppendListModal}
        onClose={() => setShowAppendListModal(false)}
        title="افزودن به لیست"
        maxWidthClass="sm:max-w-md"
      >
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {savedLists.map((list) => (
            <button
              key={list.id}
              type="button"
              onClick={() => {
                onAppendToSavedList(list.id, selectedRecipients);
                setShowAppendListModal(false);
                setSelectedIds(new Set());
                setImportNotice(`به لیست «${list.name}» اضافه شد.`);
              }}
              className="w-full min-h-[54px] text-right px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {list.name}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {list.category} · {list.recipients.length} نفر
                </div>
              </div>
              <span className="text-xs font-medium text-teal-800 dark:text-teal-400">
                افزودن
              </span>
            </button>
          ))}
        </div>
      </BottomSheet>

      {confirmDeleteContact && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl w-full max-w-sm p-6 space-y-4 shadow-lg">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              حذف مخاطب
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              آیا <strong>{confirmDeleteContact.name}</strong> حذف شود؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteContact(null)}
                className="min-h-[42px] px-4 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteContact(confirmDeleteContact.id);
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    next.delete(confirmDeleteContact.id);
                    return next;
                  });
                  setConfirmDeleteContact(null);
                }}
                className="min-h-[42px] px-4 text-xs font-semibold text-white bg-red-600 rounded-xl cursor-pointer"
              >
                حذف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
