import { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  FolderPlus,
  GitMerge,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  LIST_CATEGORIES,
  type Contact,
  type ListCategory,
  type Recipient,
  type SavedList,
} from '../types';
import {
  exportListAsCsv,
  formatStandardPhone,
  normalizePhone,
  phoneComparisonKey,
} from '../utils/smsUtils';
import { BottomSheet } from './BottomSheet';
import { SaveListModal } from './SaveListModal';

interface SavedListsViewProps {
  savedLists: SavedList[];
  contacts: Contact[];
  onCreateList: (
    data: { name: string; category: ListCategory; description: string },
    recipients: Recipient[]
  ) => void;
  onUpdateList: (updated: SavedList) => void;
  onDeleteList: (id: string) => void;
  onLoadListToCompose: (list: SavedList) => void;
  onSendCombinedRecipients: (recipients: Recipient[]) => void;
}

export function SavedListsView({
  savedLists,
  contacts,
  onCreateList,
  onUpdateList,
  onDeleteList,
  onLoadListToCompose,
  onSendCombinedRecipients,
}: SavedListsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | ListCategory>(
    'all'
  );
  const [search, setSearch] = useState('');

  // Create new list
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Combine / Subtract lists modal
  const [showCombineSheet, setShowCombineSheet] = useState(false);
  const [includeListIds, setIncludeListIds] = useState<Set<string>>(new Set());
  const [excludeListIds, setExcludeListIds] = useState<Set<string>>(new Set());
  const [showSaveCombinedModal, setShowSaveCombinedModal] = useState(false);

  // Edit / Manage members modal
  const [editingList, setEditingList] = useState<SavedList | null>(null);
  const [showMetaEditModal, setShowMetaEditModal] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [memberError, setMemberError] = useState('');
  const [contactSearch, setContactSearch] = useState('');

  // Delete confirmation modal
  const [confirmDeleteList, setConfirmDeleteList] = useState<SavedList | null>(
    null
  );

  const filteredLists = savedLists.filter((list) => {
    if (categoryFilter !== 'all' && list.category !== categoryFilter) {
      return false;
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        list.name.toLowerCase().includes(q) ||
        list.category.toLowerCase().includes(q) ||
        (list.description && list.description.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const combinedResultRecipients = useMemo(() => {
    const excludedKeys = new Set<string>();
    for (const l of savedLists) {
      if (excludeListIds.has(l.id)) {
        for (const r of l.recipients) {
          excludedKeys.add(phoneComparisonKey(r.phone));
        }
      }
    }

    const resultMap = new Map<string, Recipient>();
    for (const l of savedLists) {
      if (includeListIds.has(l.id)) {
        for (const r of l.recipients) {
          const key = phoneComparisonKey(r.phone);
          if (!key || excludedKeys.has(key)) continue;
          if (!resultMap.has(key)) {
            resultMap.set(key, r);
          }
        }
      }
    }
    return Array.from(resultMap.values());
  }, [savedLists, includeListIds, excludeListIds]);

  const toggleIdInSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    otherSetter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) => {
    otherSetter((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDuplicate = (list: SavedList) => {
    onCreateList(
      {
        name: `${list.name} (کپی)`,
        category: list.category,
        description: list.description || '',
      },
      list.recipients.map((r) => ({ ...r }))
    );
  };

  const handleAddMemberToEditing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingList) return;
    const cleanPhone =
      formatStandardPhone(newMemberPhone) || normalizePhone(newMemberPhone);
    if (!cleanPhone) {
      setMemberError('شماره تماس معتبر وارد کنید.');
      return;
    }
    const key = phoneComparisonKey(cleanPhone);
    if (
      editingList.recipients.some((r) => phoneComparisonKey(r.phone) === key)
    ) {
      setMemberError('این شماره در لیست وجود دارد.');
      return;
    }

    const updated: SavedList = {
      ...editingList,
      recipients: [
        ...editingList.recipients,
        {
          id: `rec_${key}_${Date.now()}`,
          name: newMemberName.trim() || cleanPhone,
          phone: cleanPhone,
        },
      ],
      updatedAt: Date.now(),
    };
    setEditingList(updated);
    onUpdateList(updated);
    setNewMemberName('');
    setNewMemberPhone('');
    setMemberError('');
  };

  const handleAddContactToEditing = (contact: Contact) => {
    if (!editingList) return;
    const key = phoneComparisonKey(contact.phone);
    if (
      editingList.recipients.some((r) => phoneComparisonKey(r.phone) === key)
    ) {
      return;
    }
    const updated: SavedList = {
      ...editingList,
      recipients: [
        ...editingList.recipients,
        {
          id: `rec_${key}_${contact.id}`,
          name: contact.name,
          phone: contact.phone,
          contactId: contact.id,
        },
      ],
      updatedAt: Date.now(),
    };
    setEditingList(updated);
    onUpdateList(updated);
  };

  const handleRemoveMemberFromEditing = (recipientId: string) => {
    if (!editingList) return;
    const updated: SavedList = {
      ...editingList,
      recipients: editingList.recipients.filter((r) => r.id !== recipientId),
      updatedAt: Date.now(),
    };
    setEditingList(updated);
    onUpdateList(updated);
  };

  const formatDate = (ts: number) => {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(ts);
  };

  return (
    <div className="space-y-5">
      {/* Header & Category Tabs */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            لیست‌ها ({savedLists.length})
          </h1>

          <div className="flex flex-wrap items-center gap-2">
            {savedLists.length >= 2 && (
              <button
                type="button"
                onClick={() => setShowCombineSheet(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>ترکیب لیست‌ها</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>لیست جدید</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              همه انواع
            </button>
            {LIST_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجوی نام لیست..."
              className="w-full min-h-[40px] pr-9 pl-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-slate-800 focus:border-teal-700"
            />
          </div>
        </div>
      </section>

      {/* Lists Grid */}
      {filteredLists.length === 0 ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {savedLists.length === 0
              ? 'لیستی ذخیره نشده است'
              : 'لیستی یافت نشد'}
          </p>
          {savedLists.length === 0 && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
            >
              ساخت لیست
            </button>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredLists.map((list) => (
            <article
              key={list.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{list.category}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{list.recipients.length} عضو</span>
                  <span aria-hidden="true"> · </span>
                  <span>{formatDate(list.updatedAt)}</span>
                </div>

                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {list.name}
                </h2>

                {list.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {list.description}
                  </p>
                )}

                {list.recipients.length > 0 && (
                  <div className="pt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                    اعضا:{' '}
                    {list.recipients
                      .slice(0, 4)
                      .map((r) => r.name)
                      .join('، ')}
                    {list.recipients.length > 4 &&
                      ` و ${list.recipients.length - 4} نفر دیگر`}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <button
                  type="button"
                  disabled={list.recipients.length === 0}
                  onClick={() => onLoadListToCompose(list)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-xl transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ارسال پیامک به این لیست</span>
                </button>

                <div className="flex items-center justify-between gap-1 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingList(list)}
                    className="min-h-[40px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>اعضا و ویرایش</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => exportListAsCsv(list.name, list.recipients)}
                      title="دانلود خروجی CSV"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(list)}
                      title="ایجاد کپی از لیست"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteList(list)}
                      title="حذف لیست"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create New List Modal */}
      <SaveListModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        recipients={[]}
        onSave={(data) => {
          onCreateList(data, []);
        }}
      />

      {/* Combine & Subtract Lists BottomSheet */}
      <BottomSheet
        isOpen={showCombineSheet}
        onClose={() => setShowCombineSheet(false)}
        title="ترکیب لیست‌ها"
        subtitle={`${combinedResultRecipients.length} گیرنده`}
        maxWidthClass="sm:max-w-xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={combinedResultRecipients.length === 0}
              onClick={() => setShowSaveCombinedModal(true)}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 disabled:opacity-50 rounded-xl cursor-pointer"
            >
              ذخیره به‌عنوان لیست جدید
            </button>
            <button
              type="button"
              disabled={combinedResultRecipients.length === 0}
              onClick={() => {
                onSendCombinedRecipients(combinedResultRecipients);
                setShowCombineSheet(false);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-xl cursor-pointer tabular-nums"
            >
              <Send className="w-3.5 h-3.5" />
              <span>ارسال به نتیجه ({combinedResultRecipients.length})</span>
            </button>
          </div>
        }
      >
        <div className="p-5 space-y-5">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              شامل لیست‌ها:
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {savedLists.map((l) => {
                const checked = includeListIds.has(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() =>
                      toggleIdInSet(setIncludeListIds, setExcludeListIds, l.id)
                    }
                    className={`min-h-[48px] text-right px-3.5 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      checked
                        ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-700 text-teal-950 dark:text-teal-100 font-semibold'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="truncate">{l.name}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {l.recipients.length} نفر
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              حذف اعضای لیست‌ها (اختیاری):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {savedLists.map((l) => {
                const excluded = excludeListIds.has(l.id);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() =>
                      toggleIdInSet(setExcludeListIds, setIncludeListIds, l.id)
                    }
                    className={`min-h-[48px] text-right px-3.5 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      excluded
                        ? 'bg-red-50 dark:bg-red-950/50 border-red-600 text-red-900 dark:text-red-200 font-semibold'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="truncate">{l.name}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {l.recipients.length} نفر
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </BottomSheet>

      <SaveListModal
        isOpen={showSaveCombinedModal}
        onClose={() => setShowSaveCombinedModal(false)}
        recipients={combinedResultRecipients}
        onSave={(data) => {
          onCreateList(data, combinedResultRecipients);
          setShowCombineSheet(false);
        }}
      />

      {/* Manage List Members BottomSheet */}
      <BottomSheet
        isOpen={!!editingList}
        onClose={() => setEditingList(null)}
        title={editingList?.name || ''}
        subtitle={
          editingList
            ? `${editingList.category} · ${editingList.recipients.length} عضو`
            : undefined
        }
        maxWidthClass="sm:max-w-2xl"
        footer={
          editingList && (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={editingList.recipients.length === 0}
                onClick={() => {
                  onLoadListToCompose(editingList);
                  setEditingList(null);
                }}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-xl cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>ارسال پیامک به این لیست</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMetaEditModal(true)}
                className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                ویرایش نام و نوع
              </button>
            </div>
          )
        }
      >
        {editingList && (
          <div className="p-5 sm:p-6 space-y-5">
            <form
              onSubmit={handleAddMemberToEditing}
              className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2.5"
            >
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                افزودن عضو جدید به این لیست
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="نام گیرنده"
                  className="sm:col-span-5 min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg focus:outline-none focus:border-teal-700"
                />
                <input
                  type="tel"
                  dir="ltr"
                  value={newMemberPhone}
                  onChange={(e) => {
                    setNewMemberPhone(e.target.value);
                    setMemberError('');
                  }}
                  placeholder="09123456789"
                  className="sm:col-span-5 min-h-[44px] sm:min-h-[38px] px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl sm:rounded-lg text-left focus:outline-none focus:border-teal-700"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[44px] sm:min-h-[38px] inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl sm:rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>افزودن</span>
                </button>
              </div>
              {memberError && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {memberError}
                </p>
              )}
            </form>

            {contacts.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    افزودن سریع از دفترچه مخاطبین
                  </span>
                  <input
                    type="text"
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    placeholder="جستجو در مخاطبین..."
                    className="px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div className="max-h-36 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {contacts
                    .filter(
                      (c) =>
                        !contactSearch.trim() ||
                        c.name
                          .toLowerCase()
                          .includes(contactSearch.toLowerCase()) ||
                        c.phone.includes(contactSearch)
                    )
                    .slice(0, 20)
                    .map((c) => {
                      const alreadyIn = editingList.recipients.some(
                        (r) =>
                          phoneComparisonKey(r.phone) ===
                          phoneComparisonKey(c.phone)
                      );
                      return (
                        <div
                          key={c.id}
                          className="px-3 min-h-[44px] py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {c.name}
                            </span>
                            <span
                              className="font-mono text-slate-500 dark:text-slate-400 tabular-nums"
                              dir="ltr"
                            >
                              {c.phone}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={alreadyIn}
                            onClick={() => handleAddContactToEditing(c)}
                            className="min-h-[36px] px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/60 disabled:text-slate-400 dark:disabled:text-slate-600 disabled:hover:bg-transparent rounded-lg cursor-pointer"
                          >
                            {alreadyIn ? 'عضو است' : '+ افزودن'}
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                اعضای فعلی لیست ({editingList.recipients.length})
              </div>
              {editingList.recipients.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
                  این لیست هنوز عضوی ندارد.
                </p>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {editingList.recipients.map((r) => (
                    <div
                      key={r.id}
                      className="px-4 min-h-[48px] py-2 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {r.name}
                        </span>
                        <span
                          className="font-mono text-slate-500 dark:text-slate-400 tabular-nums"
                          dir="ltr"
                        >
                          {r.phone}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveMemberFromEditing(r.id)}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg cursor-pointer"
                        aria-label={`حذف ${r.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Edit List Metadata Modal */}
      {editingList && (
        <SaveListModal
          isOpen={showMetaEditModal}
          onClose={() => setShowMetaEditModal(false)}
          recipients={editingList.recipients}
          initialName={editingList.name}
          initialCategory={editingList.category}
          initialDescription={editingList.description}
          mode="edit"
          onSave={(data) => {
            const updated: SavedList = {
              ...editingList,
              name: data.name,
              category: data.category,
              description: data.description,
              updatedAt: Date.now(),
            };
            setEditingList(updated);
            onUpdateList(updated);
          }}
        />
      )}

      {/* Delete List Confirmation Dialog */}
      {confirmDeleteList && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl w-full max-w-sm p-6 space-y-4 shadow-lg">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              حذف لیست
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              لیست <strong>{confirmDeleteList.name}</strong> حذف شود؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteList(null)}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteList(confirmDeleteList.id);
                  setConfirmDeleteList(null);
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer"
              >
                حذف لیست
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
