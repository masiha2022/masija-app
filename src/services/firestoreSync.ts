import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { app, auth } from './googleContacts';
import type {
  Contact,
  MessageTemplate,
  Recipient,
  ReminderStatus,
  SavedList,
  SmsReminder,
} from '../types';

function createDb() {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createDb();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

function toEpochMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function sanitizeDocId(rawId: string): string {
  const clean = rawId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || `id_${Date.now()}`;
}

function sanitizeRecipients(recipients: Recipient[]): Recipient[] {
  return recipients.slice(0, 500).map((r) => ({
    id: sanitizeDocId(r.id),
    name: (r.name || r.phone).slice(0, 120),
    phone: (r.phone || '').slice(0, 32),
    ...(r.contactId ? { contactId: r.contactId.slice(0, 120) } : {}),
  }));
}

// --- Saved Lists ---
export function subscribeUserLists(
  uid: string,
  onData: (lists: SavedList[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/lists`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: SavedList[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          category: data.category,
          description: data.description ? String(data.description) : undefined,
          recipients: Array.isArray(data.recipients) ? data.recipients : [],
          createdAt: toEpochMs(data.createdAt),
          updatedAt: toEpochMs(data.updatedAt),
        };
      });
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export async function saveListToCloud(
  uid: string,
  list: SavedList,
  isNew: boolean
): Promise<void> {
  const docId = sanitizeDocId(list.id);
  const path = `users/${uid}/lists/${docId}`;
  const ref = doc(db, path);
  try {
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        name: list.name.slice(0, 120),
        category: list.category,
        ...(list.description
          ? { description: list.description.slice(0, 500) }
          : {}),
        recipients: sanitizeRecipients(list.recipients),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: list.name.slice(0, 120),
        category: list.category,
        description: (list.description || '').slice(0, 500),
        recipients: sanitizeRecipients(list.recipients),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path
    );
  }
}

export async function deleteListFromCloud(
  uid: string,
  listId: string
): Promise<void> {
  const docId = sanitizeDocId(listId);
  const path = `users/${uid}/lists/${docId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Templates ---
export function subscribeUserTemplates(
  uid: string,
  onData: (templates: MessageTemplate[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/templates`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: MessageTemplate[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ''),
          content: String(data.content || ''),
          createdAt: toEpochMs(data.createdAt),
        };
      });
      items.sort((a, b) => b.createdAt - a.createdAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export async function saveTemplateToCloud(
  uid: string,
  tpl: MessageTemplate
): Promise<void> {
  const docId = sanitizeDocId(tpl.id);
  const path = `users/${uid}/templates/${docId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      title: tpl.title.slice(0, 120),
      content: tpl.content.slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTemplateFromCloud(
  uid: string,
  templateId: string
): Promise<void> {
  const docId = sanitizeDocId(templateId);
  const path = `users/${uid}/templates/${docId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Reminders ---
export function subscribeUserReminders(
  uid: string,
  onData: (reminders: SmsReminder[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/reminders`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: SmsReminder[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ''),
          message: String(data.message || ''),
          recipients: Array.isArray(data.recipients) ? data.recipients : [],
          scheduledAt: Number(data.scheduledAt || Date.now()),
          status: (data.status as ReminderStatus) || 'pending',
          createdAt: toEpochMs(data.createdAt),
        };
      });
      items.sort((a, b) => a.scheduledAt - b.scheduledAt);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export async function saveReminderToCloud(
  uid: string,
  reminder: SmsReminder
): Promise<void> {
  const docId = sanitizeDocId(reminder.id);
  const path = `users/${uid}/reminders/${docId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      title: reminder.title.slice(0, 160),
      message: reminder.message.slice(0, 2000),
      recipients: sanitizeRecipients(reminder.recipients),
      scheduledAt: reminder.scheduledAt,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReminderStatusInCloud(
  uid: string,
  reminderId: string,
  status: 'completed' | 'dismissed'
): Promise<void> {
  const docId = sanitizeDocId(reminderId);
  const path = `users/${uid}/reminders/${docId}`;
  try {
    await updateDoc(doc(db, path), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReminderFromCloud(
  uid: string,
  reminderId: string
): Promise<void> {
  const docId = sanitizeDocId(reminderId);
  const path = `users/${uid}/reminders/${docId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Manual/Imported Contacts Sync ---
export function subscribeUserContacts(
  uid: string,
  onData: (contacts: Contact[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/contacts`;
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: Contact[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          phone: String(data.phone || ''),
          source: data.source || 'manual',
          note: data.note ? String(data.note) : undefined,
          createdAt: toEpochMs(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export async function saveContactToCloud(
  uid: string,
  contact: Contact
): Promise<void> {
  const docId = sanitizeDocId(contact.id);
  const path = `users/${uid}/contacts/${docId}`;
  try {
    await setDoc(doc(db, path), {
      ownerId: uid,
      name: (contact.name || contact.phone).slice(0, 120),
      phone: contact.phone.slice(0, 32),
      source: contact.source,
      ...(contact.note ? { note: contact.note.slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteContactFromCloud(
  uid: string,
  contactId: string
): Promise<void> {
  const docId = sanitizeDocId(contactId);
  const path = `users/${uid}/contacts/${docId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
