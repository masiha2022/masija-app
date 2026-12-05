import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Send, WifiOff, X } from 'lucide-react';
import {
  auth,
  fetchGoogleContacts,
  getCachedAccessToken,
  initGoogleAuth,
  signInWithGoogleContacts,
  signOutGoogleContacts,
} from './services/googleContacts';
import {
  deleteContactFromCloud,
  deleteListFromCloud,
  deleteReminderFromCloud,
  deleteTemplateFromCloud,
  saveContactToCloud,
  saveListToCloud,
  saveReminderToCloud,
  saveTemplateToCloud,
  subscribeUserContacts,
  subscribeUserLists,
  subscribeUserReminders,
  subscribeUserTemplates,
  testFirestoreConnection,
  updateReminderStatusInCloud,
} from './services/firestoreSync';
import type {
  AppTab,
  CampaignRecord,
  Contact,
  GoogleContactGroup,
  ListCategory,
  MessageTemplate,
  Recipient,
  SavedList,
  SmsReminder,
} from './types';
import {
  phoneComparisonKey,
  readFileAsText,
  showAppNotification,
} from './utils/smsUtils';
import { useOnlineStatus } from './hooks/usePWA';
import { useTheme } from './hooks/useTheme';
import { TopBar } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { BulkComposerView } from './components/BulkComposerView';
import { ContactsView } from './components/ContactsView';
import { SavedListsView } from './components/SavedListsView';
import { HistoryView } from './components/HistoryView';
import { HelpView } from './components/HelpView';
import { DispatchModal } from './components/DispatchModal';

const STORAGE_KEYS = {
  CONTACTS: 'payamakyar_contacts_v1',
  LISTS: 'payamakyar_lists_v1',
  HISTORY: 'payamakyar_history_v1',
  TEMPLATES: 'payamakyar_templates_v1',
  REMINDERS: 'payamakyar_reminders_v1',
};

const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: 'tpl_welcome',
    title: 'اطلاع‌رسانی عمومی',
    content:
      'سلام {نام_کوچک} عزیز،\nجهت اطلاع‌رسانی به شما پیام می‌دهیم که برنامه جلسه فردا ساعت ۱۰ صبح برگزار خواهد شد.',
    createdAt: 1,
  },
  {
    id: 'tpl_reminder',
    title: 'یادآوری نوبت / پیگیری',
    content:
      'سلام {نام} گرامی،\nیادآوری می‌شود زمان مراجعه یا پیگیری شما نزدیک است. در صورت نیاز پاسخ دهید.',
    createdAt: 2,
  },
  {
    id: 'tpl_greeting',
    title: 'تبریک و قدردانی',
    content:
      'سلام {نام_کوچک} عزیز،\nبا آرزوی بهترین‌ها برای شما و خانواده محترمتان. از همراهی شما سپاسگزاریم.',
    createdAt: 3,
  },
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<AppTab>('compose');

  const [contacts, setContacts] = useState<Contact[]>(() =>
    loadFromStorage<Contact[]>(STORAGE_KEYS.CONTACTS, [])
  );
  const [savedLists, setSavedLists] = useState<SavedList[]>(() =>
    loadFromStorage<SavedList[]>(STORAGE_KEYS.LISTS, [])
  );
  const [history, setHistory] = useState<CampaignRecord[]>(() =>
    loadFromStorage<CampaignRecord[]>(STORAGE_KEYS.HISTORY, [])
  );
  const [templates, setTemplates] = useState<MessageTemplate[]>(() =>
    loadFromStorage<MessageTemplate[]>(STORAGE_KEYS.TEMPLATES, DEFAULT_TEMPLATES)
  );
  const [reminders, setReminders] = useState<SmsReminder[]>(() =>
    loadFromStorage<SmsReminder[]>(STORAGE_KEYS.REMINDERS, [])
  );

  // Composer state
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [message, setMessage] = useState('');
  const [isDispatchOpen, setIsDispatchOpen] = useState(false);

  // Auth & Cloud Sync state
  const [authUid, setAuthUid] = useState<string | null>(null);
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [googleGroups, setGoogleGroups] = useState<GoogleContactGroup[]>([]);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [notifiedReminderIds, setNotifiedReminderIds] = useState<Set<string>>(
    new Set()
  );

  const syncedLocalToCloudRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  // Test Firestore connection on boot
  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  // Persist locally for instant offline access
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CONTACTS, JSON.stringify(contacts));
    } catch {
      // ignore
    }
  }, [contacts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LISTS, JSON.stringify(savedLists));
    } catch {
      // ignore
    }
  }, [savedLists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
    } catch {
      // ignore
    }
  }, [templates]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.REMINDERS, JSON.stringify(reminders));
    } catch {
      // ignore
    }
  }, [reminders]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user) => {
        setAuthUid(user.uid);
        setGoogleUserEmail(user.email || user.displayName || 'حساب گوگل');
      },
      () => {
        setAuthUid(auth.currentUser?.uid || null);
        if (!auth.currentUser) {
          setGoogleUserEmail(null);
        }
      }
    );
    return () => unsubscribe();
  }, []);

  const mergeContacts = useCallback((incoming: Contact[]): number => {
    let addedCount = 0;
    setContacts((prev) => {
      const byPhone = new Map<string, Contact>();
      for (const c of prev) {
        byPhone.set(phoneComparisonKey(c.phone), c);
      }

      for (const item of incoming) {
        const key = phoneComparisonKey(item.phone);
        if (!key) continue;
        const existing = byPhone.get(key);
        if (!existing) {
          byPhone.set(key, item);
          addedCount += 1;
        } else if (item.source === 'google') {
          byPhone.set(key, {
            ...existing,
            name: item.name || existing.name,
            groupNames: item.groupNames ?? existing.groupNames,
            note: item.note ?? existing.note,
          });
        }
      }
      return Array.from(byPhone.values());
    });
    return addedCount;
  }, []);

  // Firestore real-time subscriptions when authenticated
  useEffect(() => {
    if (!authUid) return;

    const unsubLists = subscribeUserLists(
      authUid,
      (cloudLists) => {
        if (
          cloudLists.length === 0 &&
          syncedLocalToCloudRef.current !== authUid
        ) {
          syncedLocalToCloudRef.current = authUid;
          savedLists.forEach((localList) => {
            void saveListToCloud(authUid, localList, true);
          });
        } else {
          syncedLocalToCloudRef.current = authUid;
          setSavedLists(cloudLists);
        }
      },
      (err) => console.error('Cloud lists sync error:', err)
    );

    const unsubTemplates = subscribeUserTemplates(
      authUid,
      (cloudTemplates) => {
        if (cloudTemplates.length > 0) {
          setTemplates(cloudTemplates);
        } else {
          templates.forEach((t) => void saveTemplateToCloud(authUid, t));
        }
      },
      (err) => console.error('Cloud templates sync error:', err)
    );

    const unsubReminders = subscribeUserReminders(
      authUid,
      (cloudReminders) => {
        if (cloudReminders.length > 0) {
          setReminders(cloudReminders);
        } else {
          reminders.forEach((r) => void saveReminderToCloud(authUid, r));
        }
      },
      (err) => console.error('Cloud reminders sync error:', err)
    );

    const unsubContacts = subscribeUserContacts(
      authUid,
      (cloudContacts) => {
        if (cloudContacts.length > 0) {
          mergeContacts(cloudContacts);
        }
      },
      (err) => console.error('Cloud contacts sync error:', err)
    );

    return () => {
      unsubLists();
      unsubTemplates();
      unsubReminders();
      unsubContacts();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUid]);

  // Check due reminders every 15 seconds
  const dueReminders = useMemo(
    () =>
      reminders.filter(
        (r) => r.status === 'pending' && r.scheduledAt <= Date.now()
      ),
    [reminders]
  );

  useEffect(() => {
    const checkDue = () => {
      const now = Date.now();
      const due = reminders.filter(
        (r) =>
          r.status === 'pending' &&
          r.scheduledAt <= now &&
          !notifiedReminderIds.has(r.id)
      );
      if (due.length === 0) return;

      setNotifiedReminderIds((prev) => {
        const next = new Set(prev);
        for (const r of due) next.add(r.id);
        return next;
      });

      if (
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        for (const r of due) {
          void showAppNotification(
            'مسیجا — یادآور ارسال',
            `${r.title} (${r.recipients.length} گیرنده)`
          );
        }
      }
    };

    checkDue();
    const timer = setInterval(checkDue, 15000);
    return () => clearInterval(timer);
  }, [reminders, notifiedReminderIds]);

  const handleGoogleSync = async () => {
    setIsGoogleLoading(true);
    setGoogleError(null);
    try {
      let token = getCachedAccessToken();
      if (!token) {
        const res = await signInWithGoogleContacts();
        token = res.accessToken;
        setAuthUid(res.user.uid);
        setGoogleUserEmail(
          res.user.email || res.user.displayName || 'حساب گوگل'
        );
      }

      const { contacts: googleContacts, googleGroups: groups } =
        await fetchGoogleContacts(token);
      setGoogleGroups(groups);
      mergeContacts(googleContacts);
      showToast(
        `${googleContacts.length} مخاطب از گوگل دریافت شد.`
      );
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      let msg =
        err instanceof Error
          ? err.message
          : 'خطا در اتصال به مخاطبین گوگل.';
      if (code === 'auth/popup-blocked') {
        msg =
          'پنجره ورود مسدود شد. لطفاً مجوز پنجره بازشو (Pop-up) مرورگر را فعال کنید.';
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request'
      ) {
        msg = 'ورود به حساب گوگل تکمیل نشد.';
      } else if (code === 'auth/network-request-failed') {
        msg = 'خطا در اتصال اینترنت. دوباره تلاش کنید.';
      } else if (
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported'
      ) {
        msg =
          'این مرورگر از ورود گوگل پشتیبانی نمی‌کند. صفحه را در کروم باز کنید یا از فایل VCF استفاده کنید.';
      } else if (code === 'auth/unauthorized-domain') {
        msg = 'دامنه فعلی برای ورود گوگل مجاز نیست.';
      }
      setGoogleError(msg);
      showToast(msg);
    } finally {
      setIsGoogleLoading(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleContacts();
    setAuthUid(null);
    setGoogleUserEmail(null);
    setGoogleGroups([]);
    showToast('اتصال حساب گوگل قطع شد.');
  };

  const handleAddContacts = (newContacts: Contact[]): number => {
    const added = mergeContacts(newContacts);
    if (authUid) {
      for (const c of newContacts) {
        if (c.source !== 'google') {
          void saveContactToCloud(authUid, c);
        }
      }
    }
    return added;
  };

  const handleDeleteContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
    if (authUid) {
      void deleteContactFromCloud(authUid, id);
    }
  };

  const handleAddRecipients = (items: Recipient[]) => {
    setRecipients((prev) => {
      const seen = new Set(prev.map((r) => phoneComparisonKey(r.phone)));
      const next = [...prev];
      for (const item of items) {
        const key = phoneComparisonKey(item.phone);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        next.push(item);
      }
      return next;
    });
  };

  const handleRemoveRecipient = (id: string) => {
    setRecipients((prev) => prev.filter((r) => r.id !== id));
  };

  const handleCreateSavedList = (
    data: { name: string; category: ListCategory; description: string },
    listRecipients: Recipient[]
  ) => {
    const newList: SavedList = {
      id: `list_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: data.name,
      category: data.category,
      description: data.description || undefined,
      recipients: listRecipients.map((r) => ({ ...r })),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setSavedLists((prev) => [newList, ...prev]);
    if (authUid) {
      void saveListToCloud(authUid, newList, true);
    }
    showToast(`لیست «${data.name}» ذخیره شد.`);
  };

  const handleAppendToSavedList = (
    listId: string,
    incoming: Recipient[]
  ) => {
    setSavedLists((prev) =>
      prev.map((list) => {
        if (list.id !== listId) return list;
        const seen = new Set(
          list.recipients.map((r) => phoneComparisonKey(r.phone))
        );
        const merged = [...list.recipients];
        for (const r of incoming) {
          const key = phoneComparisonKey(r.phone);
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(r);
          }
        }
        const updated = { ...list, recipients: merged, updatedAt: Date.now() };
        if (authUid) {
          void saveListToCloud(authUid, updated, false);
        }
        return updated;
      })
    );
  };

  const handleUpdateSavedList = (updated: SavedList) => {
    setSavedLists((prev) =>
      prev.map((l) => (l.id === updated.id ? updated : l))
    );
    if (authUid) {
      void saveListToCloud(authUid, updated, false);
    }
  };

  const handleDeleteSavedList = (id: string) => {
    setSavedLists((prev) => prev.filter((l) => l.id !== id));
    if (authUid) {
      void deleteListFromCloud(authUid, id);
    }
    showToast('لیست حذف شد.');
  };

  const handleLoadListToCompose = (list: SavedList) => {
    handleAddRecipients(list.recipients);
    setActiveTab('compose');
    showToast(`لیست «${list.name}» اضافه شد.`);
  };

  const handleSendToRecipientsFromAnyView = (items: Recipient[]) => {
    handleAddRecipients(items);
    setActiveTab('compose');
    showToast(`${items.length} گیرنده اضافه شد.`);
  };

  const handleSaveTemplate = (title: string, content: string) => {
    const newTpl: MessageTemplate = {
      id: `tpl_${Date.now()}`,
      title,
      content,
      createdAt: Date.now(),
    };
    setTemplates((prev) => [newTpl, ...prev]);
    if (authUid) {
      void saveTemplateToCloud(authUid, newTpl);
    }
    showToast(`الگوی «${title}» ذخیره شد.`);
  };

  const handleDeleteTemplate = (id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
    if (authUid) {
      void deleteTemplateFromCloud(authUid, id);
    }
  };

  const handleScheduleReminder = (data: {
    title: string;
    scheduledAt: number;
    message: string;
    recipients: Recipient[];
  }) => {
    const reminder: SmsReminder = {
      id: `rem_${Date.now()}`,
      title: data.title,
      message: data.message,
      recipients: data.recipients.map((r) => ({ ...r })),
      scheduledAt: data.scheduledAt,
      status: 'pending',
      createdAt: Date.now(),
    };
    setReminders((prev) =>
      [...prev, reminder].sort((a, b) => a.scheduledAt - b.scheduledAt)
    );
    if (authUid) {
      void saveReminderToCloud(authUid, reminder);
    }
    showToast(`یادآور «${data.title}» ثبت شد.`);
  };

  const handleUpdateReminderStatus = (
    id: string,
    status: 'completed' | 'dismissed'
  ) => {
    setReminders((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status } : r))
    );
    if (authUid) {
      void updateReminderStatusInCloud(authUid, id, status);
    }
  };

  const handleDeleteReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
    if (authUid) {
      void deleteReminderFromCloud(authUid, id);
    }
  };

  const handleLaunchReminder = (rem: SmsReminder) => {
    setRecipients(rem.recipients);
    setMessage(rem.message);
    handleUpdateReminderStatus(rem.id, 'completed');
    setActiveTab('compose');
    setIsDispatchOpen(true);
  };

  const handleCompleteCampaign = (record: CampaignRecord) => {
    setHistory((prev) => [record, ...prev]);
    showToast('ارسال در تاریخچه ثبت شد.');
  };

  const handleReuseCampaign = (
    pastRecipients: Recipient[],
    pastTemplate: string
  ) => {
    setRecipients(pastRecipients);
    setMessage(pastTemplate);
    setActiveTab('compose');
  };

  const handleExportBackup = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      contacts: contacts.filter((c) => c.source !== 'google'),
      savedLists,
      templates,
      reminders,
      history,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `masija-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 4000);
    showToast('فایل پشتیبان دانلود شد.');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await readFileAsText(file);
      const parsed = JSON.parse(text) as {
        contacts?: Contact[];
        savedLists?: SavedList[];
        templates?: MessageTemplate[];
        reminders?: SmsReminder[];
        history?: CampaignRecord[];
      };
      if (Array.isArray(parsed.contacts)) handleAddContacts(parsed.contacts);
      if (Array.isArray(parsed.savedLists)) {
        setSavedLists((prev) => {
          const ids = new Set(prev.map((l) => l.id));
          const added = parsed.savedLists!.filter((l) => !ids.has(l.id));
          if (authUid) {
            added.forEach((l) => void saveListToCloud(authUid, l, true));
          }
          return [...added, ...prev];
        });
      }
      if (Array.isArray(parsed.templates)) {
        setTemplates((prev) => {
          const ids = new Set(prev.map((t) => t.id));
          const added = parsed.templates!.filter((t) => !ids.has(t.id));
          if (authUid) {
            added.forEach((t) => void saveTemplateToCloud(authUid, t));
          }
          return [...added, ...prev];
        });
      }
      if (Array.isArray(parsed.reminders)) {
        setReminders((prev) => {
          const ids = new Set(prev.map((r) => r.id));
          const added = parsed.reminders!.filter((r) => !ids.has(r.id));
          if (authUid) {
            added.forEach((r) => void saveReminderToCloud(authUid, r));
          }
          return [...prev, ...added];
        });
      }
      if (Array.isArray(parsed.history)) {
        setHistory((prev) => {
          const ids = new Set(prev.map((h) => h.id));
          return [...parsed.history!.filter((h) => !ids.has(h.id)), ...prev];
        });
      }
      showToast('فایل پشتیبان بازیابی شد.');
    } catch {
      showToast('فایل پشتیبان معتبر نیست.');
    }
  };

  const pendingRemindersCount = reminders.filter(
    (r) => r.status === 'pending'
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-0 transition-colors duration-200">
      <TopBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={theme}
        onToggleTheme={toggleTheme}
        googleUserEmail={googleUserEmail}
        isGoogleAuthLoading={isGoogleLoading}
        onGoogleSignIn={handleGoogleSync}
        onGoogleSignOut={handleGoogleSignOut}
        recipientCount={recipients.length}
        contactsCount={contacts.length}
        listsCount={savedLists.length}
        historyCount={history.length}
      />

      {/* Offline Status Banner */}
      {!isOnline && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-4 py-1.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>حالت آفلاین</span>
        </div>
      )}

      {/* Due Reminder Actionable Alert */}
      {dueReminders.length > 0 && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3 space-y-2">
          {dueReminders.slice(0, 2).map((rem) => (
            <div
              key={rem.id}
              className="p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 rounded-xl flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs text-amber-950 dark:text-amber-100">
                <BellRing className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                <span>
                  یادآور: <strong>{rem.title}</strong> (
                  <span className="tabular-nums">{rem.recipients.length}</span>{' '}
                  نفر)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLaunchReminder(rem)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ارسال</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateReminderStatus(rem.id, 'dismissed')}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-lg cursor-pointer"
                >
                  رد
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Transient feedback banner */}
      {toastMessage && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="px-4 py-2.5 bg-slate-900 dark:bg-slate-800 text-white border border-transparent dark:border-slate-700 text-xs font-medium rounded-xl flex items-center justify-between gap-2">
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="p-1 text-slate-300 hover:text-white cursor-pointer shrink-0"
              aria-label="بستن"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6">
        {activeTab === 'compose' && (
          <BulkComposerView
            recipients={recipients}
            onSetRecipients={setRecipients}
            onAddRecipients={handleAddRecipients}
            onRemoveRecipient={handleRemoveRecipient}
            onClearRecipients={() => setRecipients([])}
            message={message}
            onMessageChange={setMessage}
            contacts={contacts}
            onAddContacts={handleAddContacts}
            savedLists={savedLists}
            templates={templates}
            onSaveAsList={(data) => handleCreateSavedList(data, recipients)}
            onSaveTemplate={handleSaveTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onScheduleReminder={handleScheduleReminder}
            onOpenDispatch={() => setIsDispatchOpen(true)}
            onGoToContacts={() => setActiveTab('contacts')}
            onNotify={showToast}
          />
        )}

        {activeTab === 'contacts' && (
          <ContactsView
            contacts={contacts}
            googleGroups={googleGroups}
            googleUserEmail={googleUserEmail}
            isGoogleSyncing={isGoogleLoading}
            googleError={googleError}
            onGoogleSync={handleGoogleSync}
            onAddContacts={handleAddContacts}
            onDeleteContact={handleDeleteContact}
            onSendToRecipients={handleSendToRecipientsFromAnyView}
            savedLists={savedLists}
            onCreateSavedList={handleCreateSavedList}
            onAppendToSavedList={handleAppendToSavedList}
          />
        )}

        {activeTab === 'lists' && (
          <SavedListsView
            savedLists={savedLists}
            contacts={contacts}
            onCreateList={handleCreateSavedList}
            onUpdateList={handleUpdateSavedList}
            onDeleteList={handleDeleteSavedList}
            onLoadListToCompose={handleLoadListToCompose}
            onSendCombinedRecipients={handleSendToRecipientsFromAnyView}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            history={history}
            reminders={reminders}
            onReuseCampaign={handleReuseCampaign}
            onLaunchReminder={handleLaunchReminder}
            onUpdateReminderStatus={handleUpdateReminderStatus}
            onDeleteReminder={handleDeleteReminder}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearHistory={() => setHistory([])}
          />
        )}

        {activeTab === 'help' && <HelpView />}
      </main>

      <MobileBottomNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        recipientCount={recipients.length}
        contactsCount={contacts.length}
        listsCount={savedLists.length}
        pendingRemindersCount={pendingRemindersCount}
      />

      <DispatchModal
        isOpen={isDispatchOpen}
        onClose={() => setIsDispatchOpen(false)}
        recipients={recipients}
        messageTemplate={message}
        onCompleteCampaign={handleCompleteCampaign}
      />
    </div>
  );
}
