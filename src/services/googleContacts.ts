import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Contact, GoogleContactGroup } from '../types';
import { normalizePhone } from '../utils/smsUtils';

export const SCOPES = ['https://www.googleapis.com/auth/contacts.readonly'];

export const app =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// Access token is strictly kept in memory only (never stored in localStorage/sessionStorage).
let cachedAccessToken: string | null = null;

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthCleared?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthCleared?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthCleared?.();
    }
  });
};

export const signInWithGoogleContacts = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('دسترسی به توکن مخاطبین گوگل دریافت نشد.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getCachedAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const signOutGoogleContacts = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

interface PeopleConnection {
  resourceName?: string;
  names?: Array<{ displayName?: string; givenName?: string; familyName?: string }>;
  phoneNumbers?: Array<{ value?: string; canonicalForm?: string; type?: string }>;
  organizations?: Array<{ name?: string; title?: string }>;
  memberships?: Array<{
    contactGroupMembership?: { contactGroupResourceName?: string };
  }>;
}

interface PeopleContactGroup {
  resourceName?: string;
  name?: string;
  formattedName?: string;
  groupType?: string;
  memberCount?: number;
}

export const fetchGoogleContacts = async (
  accessToken: string
): Promise<{
  contacts: Contact[];
  googleGroups: GoogleContactGroup[];
}> => {
  const headers = { Authorization: `Bearer ${accessToken}` };

  // 1. Fetch Contact Groups for label mapping
  const groupNameMap = new Map<string, string>();
  const groupCountMap = new Map<string, number>();
  const groupsRes = await fetch(
    'https://people.googleapis.com/v1/contactGroups?pageSize=200',
    { headers }
  );

  if (groupsRes.status === 401 || groupsRes.status === 403) {
    cachedAccessToken = null;
    throw new Error('نشست دسترسی به Google Contacts منقضی شده یا مجوز کافی نیست. لطفاً دوباره وارد شوید.');
  }

  if (groupsRes.ok) {
    const groupsData = (await groupsRes.json()) as {
      contactGroups?: PeopleContactGroup[];
    };
    for (const grp of groupsData.contactGroups ?? []) {
      if (
        grp.resourceName &&
        grp.groupType === 'USER_CONTACT_GROUP' &&
        (grp.formattedName || grp.name)
      ) {
        groupNameMap.set(grp.resourceName, grp.formattedName || grp.name || '');
      }
    }
  }

  // 2. Fetch Connections (paginated)
  const contacts: Contact[] = [];
  const seenPhoneKeys = new Set<string>();
  let nextPageToken: string | undefined;
  let pages = 0;

  do {
    const params = new URLSearchParams({
      personFields: 'names,phoneNumbers,organizations,memberships',
      pageSize: '500',
      sortOrder: 'FIRST_NAME_ASCENDING',
    });
    if (nextPageToken) {
      params.set('pageToken', nextPageToken);
    }

    const res = await fetch(
      `https://people.googleapis.com/v1/people/me/connections?${params.toString()}`,
      { headers }
    );

    if (res.status === 401 || res.status === 403) {
      cachedAccessToken = null;
      throw new Error('نیاز به ورود مجدد به حساب گوگل برای خواندن مخاطبین است.');
    }

    if (!res.ok) {
      throw new Error('خطا در دریافت لیست مخاطبین از Google Contacts.');
    }

    const data = (await res.json()) as {
      connections?: PeopleConnection[];
      nextPageToken?: string;
    };

    for (const person of data.connections ?? []) {
      const phones = person.phoneNumbers ?? [];
      if (phones.length === 0) continue;

      const displayName =
        person.names?.[0]?.displayName?.trim() ||
        [person.names?.[0]?.givenName, person.names?.[0]?.familyName]
          .filter(Boolean)
          .join(' ')
          .trim();

      const org = person.organizations?.[0]?.name?.trim();
      const groupNames: string[] = [];

      for (const m of person.memberships ?? []) {
        const resName = m.contactGroupMembership?.contactGroupResourceName;
        if (resName && groupNameMap.has(resName)) {
          const gName = groupNameMap.get(resName)!;
          groupNames.push(gName);
          groupCountMap.set(resName, (groupCountMap.get(resName) ?? 0) + 1);
        }
      }

      for (let i = 0; i < phones.length; i++) {
        const rawPhone = phones[i].canonicalForm || phones[i].value || '';
        const normalized = normalizePhone(rawPhone);
        if (!normalized) continue;

        if (seenPhoneKeys.has(normalized)) continue;
        seenPhoneKeys.add(normalized);

        contacts.push({
          id: `google_${person.resourceName || normalized}_${i}`,
          name: displayName || normalized,
          phone: normalized,
          source: 'google',
          groupNames: groupNames.length > 0 ? groupNames : undefined,
          note: org,
          createdAt: Date.now(),
        });
      }
    }

    nextPageToken = data.nextPageToken;
    pages += 1;
  } while (nextPageToken && pages < 6);

  const googleGroups: GoogleContactGroup[] = Array.from(groupNameMap.entries())
    .map(([resourceName, name]) => ({
      resourceName,
      name,
      count: groupCountMap.get(resourceName) ?? 0,
    }))
    .filter((g) => g.count > 0);

  return { contacts, googleGroups };
};
