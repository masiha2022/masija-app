import type { Contact, Recipient } from '../types';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export function normalizePhone(raw: string): string {
  const ascii = normalizeDigits(raw).trim();
  const hasPlus = ascii.startsWith('+');
  const digitsOnly = ascii.replace(/[^\d]/g, '');
  if (digitsOnly.length < 7) return '';

  if (hasPlus) {
    return `+${digitsOnly}`;
  }
  if (digitsOnly.startsWith('00')) {
    return `+${digitsOnly.slice(2)}`;
  }
  return digitsOnly;
}

export function phoneComparisonKey(phone: string): string {
  const clean = normalizePhone(phone).replace(/^\+/, '');
  if (clean.startsWith('98') && clean.length === 12) {
    return `0${clean.slice(2)}`;
  }
  if (clean.startsWith('9') && clean.length === 10) {
    return `0${clean}`;
  }
  return clean;
}

export type PhoneValidationKind = 'mobile' | 'landline' | 'invalid';

export function classifyPhoneNumber(phone: string): PhoneValidationKind {
  const key = phoneComparisonKey(phone);
  if (!key || key.length < 7) return 'invalid';
  // Iranian mobile pattern (09xxxxxxxxx) or international E.164 mobile
  if (/^09\d{9}$/.test(key)) return 'mobile';
  if (phone.startsWith('+') && !phone.startsWith('+98') && key.length >= 10) {
    return 'mobile';
  }
  // Iranian landline patterns (021, 031, etc.) or short local numbers
  if (/^0[1-8]\d{7,9}$/.test(key)) return 'landline';
  return key.length >= 10 ? 'mobile' : 'invalid';
}

export function formatStandardPhone(phone: string): string {
  const key = phoneComparisonKey(phone);
  if (/^09\d{9}$/.test(key)) return key;
  return normalizePhone(phone);
}

export interface CleanupReport {
  cleaned: Recipient[];
  duplicatesRemoved: number;
  landlineCount: number;
  invalidCount: number;
  landlineIds: Set<string>;
  invalidIds: Set<string>;
}

export function analyzeRecipients(items: Recipient[]): CleanupReport {
  const seen = new Set<string>();
  const cleaned: Recipient[] = [];
  const landlineIds = new Set<string>();
  const invalidIds = new Set<string>();
  let duplicatesRemoved = 0;

  for (const item of items) {
    const formatted = formatStandardPhone(item.phone);
    const key = phoneComparisonKey(formatted || item.phone);
    if (!key) {
      invalidIds.add(item.id);
      cleaned.push(item);
      continue;
    }
    if (seen.has(key)) {
      duplicatesRemoved += 1;
      continue;
    }
    seen.add(key);

    const updatedItem: Recipient = {
      ...item,
      phone: formatted || item.phone,
    };
    const kind = classifyPhoneNumber(updatedItem.phone);
    if (kind === 'landline') landlineIds.add(updatedItem.id);
    if (kind === 'invalid') invalidIds.add(updatedItem.id);
    cleaned.push(updatedItem);
  }

  return {
    cleaned,
    duplicatesRemoved,
    landlineCount: landlineIds.size,
    invalidCount: invalidIds.size,
    landlineIds,
    invalidIds,
  };
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0 || items.length === 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export interface SmsMetrics {
  charCount: number;
  segments: number;
  remainingInSegment: number;
  isUnicode: boolean;
  perSegmentLimit: number;
}

const GSM7_REGEX =
  /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;

export function calculateSmsMetrics(text: string): SmsMetrics {
  const charCount = text.length;
  if (charCount === 0) {
    return {
      charCount: 0,
      segments: 0,
      remainingInSegment: 70,
      isUnicode: false,
      perSegmentLimit: 70,
    };
  }

  const isUnicode = !GSM7_REGEX.test(text);
  const singleLimit = isUnicode ? 70 : 160;
  const multiLimit = isUnicode ? 67 : 153;

  if (charCount <= singleLimit) {
    return {
      charCount,
      segments: 1,
      remainingInSegment: singleLimit - charCount,
      isUnicode,
      perSegmentLimit: singleLimit,
    };
  }

  const segments = Math.ceil(charCount / multiLimit);
  const remainingInSegment = segments * multiLimit - charCount;

  return {
    charCount,
    segments,
    remainingInSegment,
    isUnicode,
    perSegmentLimit: multiLimit,
  };
}

export function hasPersonalizationTokens(template: string): boolean {
  return /\{(نام|نام_کوچک|شماره)\}/.test(template);
}

export function renderPersonalizedMessage(
  template: string,
  recipient: Recipient
): string {
  const fullName = recipient.name.trim() || 'دوست گرامی';
  const firstName = fullName.split(/\s+/)[0] || fullName;

  return template
    .replace(/\{نام\}/g, fullName)
    .replace(/\{نام_کوچک\}/g, firstName)
    .replace(/\{شماره\}/g, recipient.phone);
}

export function isAppleDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export function isLikelyOemSemicolonSms(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  // Samsung, older Android 8 OEM stock SMS apps, or Samsung Internet often expect ';'
  return /Android 8|SamsungBrowser|\bSM-[A-Z0-9]+/i.test(ua);
}

export function isAndroid8OrOlder(): boolean {
  if (typeof navigator === 'undefined') return false;
  const match = navigator.userAgent.match(/Android\s+(\d+)/i);
  if (!match) return false;
  return parseInt(match[1], 10) <= 8;
}

export function buildSmsUri(
  phones: string[],
  body: string,
  separator: ',' | ';' = ','
): string {
  const cleanPhones = phones.map((p) => normalizePhone(p)).filter(Boolean);
  const encodedBody = encodeURIComponent(body);

  if (isAppleDevice()) {
    if (cleanPhones.length <= 1) {
      return `sms:${cleanPhones[0] || ''}&body=${encodedBody}`;
    }
    return `sms://open?addresses=${cleanPhones.join(',')}&body=${encodedBody}`;
  }

  const sep = cleanPhones.length > 1 ? separator : ',';
  return `sms:${cleanPhones.join(sep)}?body=${encodedBody}`;
}

export function launchSmsUri(
  phones: string[],
  body: string,
  separator: ',' | ';' = ','
): void {
  const uri = buildSmsUri(phones, body, separator);
  try {
    const link = document.createElement('a');
    link.href = uri;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      if (link.parentNode) link.parentNode.removeChild(link);
    }, 300);
  } catch {
    window.location.assign(uri);
  }
}

interface CapacitorBridge {
  isNativePlatform?: () => boolean;
  Plugins?: {
    DeviceContacts?: {
      getContacts: () => Promise<{
        contacts?: Array<{ name?: string; phone?: string }>;
      }>;
    };
    DeviceSms?: {
      sendSms: (options: {
        phones: string[];
        message: string;
      }) => Promise<{ sentCount?: number }>;
    };
  };
}

function getCapacitorBridge(): CapacitorBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: CapacitorBridge }).Capacitor;
}

export async function sendSmsDirectOrFallback(
  phones: string[],
  body: string,
  separator: ',' | ';' = ','
): Promise<'direct' | 'app'> {
  const cleanPhones = phones.map((p) => normalizePhone(p)).filter(Boolean);
  if (cleanPhones.length === 0) return 'app';

  const cap = getCapacitorBridge();
  if (cap?.isNativePlatform?.() && cap.Plugins?.DeviceSms) {
    try {
      await cap.Plugins.DeviceSms.sendSms({
        phones: cleanPhones,
        message: body,
      });
      return 'direct';
    } catch {
      launchSmsUri(cleanPhones, body, separator);
      return 'app';
    }
  }

  launchSmsUri(cleanPhones, body, separator);
  return 'app';
}

export function supportsNativeContactPicker(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return false;
  }
  const cap = getCapacitorBridge();
  if (cap?.isNativePlatform?.() && cap.Plugins?.DeviceContacts) {
    return true;
  }
  const hasApi = 'contacts' in navigator && 'ContactsManager' in window;
  if (!hasApi) return false;
  // ContactsManager throws SecurityError inside cross-origin iframes
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: string[],
      options?: { multiple?: boolean }
    ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
  };
  ContactsManager?: unknown;
}

export async function pickContactsFromDevice(): Promise<Contact[]> {
  const cap = getCapacitorBridge();
  if (cap?.isNativePlatform?.() && cap.Plugins?.DeviceContacts) {
    try {
      const res = await cap.Plugins.DeviceContacts.getContacts();
      const parsed: Contact[] = [];
      const seen = new Set<string>();

      for (const row of res.contacts ?? []) {
        const phone = formatStandardPhone(row.phone ?? '');
        const key = phoneComparisonKey(phone);
        if (!phone || !key || seen.has(key)) continue;
        seen.add(key);
        const name = (row.name ?? '').trim();
        parsed.push({
          id: `device_${phone}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: name || phone,
          phone,
          source: 'device',
          createdAt: Date.now(),
        });
      }
      return parsed;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (msg.includes('داده نشد') || msg.toLowerCase().includes('permission')) {
        throw new Error('مجوز دسترسی به مخاطبین گوشی داده نشد.');
      }
      throw new Error(
        msg
          ? `خطا در خواندن مخاطبین گوشی: ${msg}`
          : 'خطا در خواندن مخاطبین گوشی.'
      );
    }
  }

  const nav = navigator as NavigatorWithContacts;
  if (!nav.contacts?.select) {
    throw new Error(
      'انتخاب مستقیم مخاطبین گوشی در این مرورگر پشتیبانی نمی‌شود. از «مخاطبین گوگل» یا «فایل VCF» استفاده کنید.'
    );
  }
  let results: Array<{ name?: string[]; tel?: string[] }> = [];
  try {
    results = await nav.contacts.select(['name', 'tel'], { multiple: true });
  } catch (err) {
    const errName = err instanceof Error ? err.name : '';
    if (errName === 'SecurityError') {
      throw new Error(
        'مرورگر در این حالت اجازه دسترسی مستقیم به مخاطبین را نداد. لطفاً از «مخاطبین گوگل» یا «فایل VCF» استفاده کنید.'
      );
    }
    if (errName === 'AbortError') {
      return [];
    }
    throw new Error(
      'خطا در خواندن مخاطبین گوشی. از اتصال گوگل یا فایل VCF استفاده کنید.'
    );
  }
  const parsed: Contact[] = [];
  const seen = new Set<string>();

  for (const item of results) {
    const name = item.name?.[0]?.trim() || '';
    for (const rawTel of item.tel ?? []) {
      const phone = formatStandardPhone(rawTel);
      if (!phone || seen.has(phoneComparisonKey(phone))) continue;
      seen.add(phoneComparisonKey(phone));
      parsed.push({
        id: `device_${phone}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: name || phone,
        phone,
        source: 'device',
        createdAt: Date.now(),
      });
    }
  }
  return parsed;
}

export function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('خطا در خواندن فایل'));
    reader.readAsText(file, 'utf-8');
  });
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to execCommand fallback for Android 8 WebViews/HTTP
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function showAppNotification(
  title: string,
  body: string
): Promise<void> {
  if (
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return;
  }

  // Android Chrome (including Android 8) requires ServiceWorkerRegistration.showNotification
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
        });
        return;
      }
    } catch {
      // fall through
    }
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
    });
  } catch {
    // Android WebViews disallow Notification constructor
  }
}

function decodeQuotedPrintableUtf8(str: string): string {
  const cleaned = str.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(cleaned.charCodeAt(i));
    }
  }
  try {
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  } catch {
    return str;
  }
}

export function parseVCard(vcfText: string): Contact[] {
  const unfolded = vcfText.replace(/\r?\n[ \t]/g, '');
  const cards = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const contacts: Contact[] = [];
  const seen = new Set<string>();

  for (const card of cards) {
    const lines = card.split(/\r?\n/);
    let fullName = '';
    const phones: string[] = [];

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const keyPart = line.slice(0, colonIdx).toUpperCase();
      const valuePart = line.slice(colonIdx + 1).trim();

      if (keyPart === 'FN' || keyPart.startsWith('FN;')) {
        fullName = keyPart.includes('QUOTED-PRINTABLE')
          ? decodeQuotedPrintableUtf8(valuePart)
          : valuePart;
      } else if (
        !fullName &&
        (keyPart === 'N' || keyPart.startsWith('N;'))
      ) {
        const decoded = keyPart.includes('QUOTED-PRINTABLE')
          ? decodeQuotedPrintableUtf8(valuePart)
          : valuePart;
        const parts = decoded
          .split(';')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length > 0) {
          fullName = parts.reverse().join(' ');
        }
      } else if (keyPart === 'TEL' || keyPart.startsWith('TEL;')) {
        const phone = formatStandardPhone(valuePart);
        if (phone) phones.push(phone);
      }
    }

    for (const phone of phones) {
      const key = phoneComparisonKey(phone);
      if (seen.has(key)) continue;
      seen.add(key);
      contacts.push({
        id: `vcf_${key}_${Math.random().toString(36).slice(2, 7)}`,
        name: fullName.trim() || phone,
        phone,
        source: 'imported',
        createdAt: Date.now(),
      });
    }
  }

  return contacts;
}

export function parseBulkContactsText(rawText: string): Contact[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const contacts: Contact[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const parts = line
      .split(/[,،;\t|]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    let name = '';
    let phone = '';

    if (parts.length >= 2) {
      const firstPhone = normalizePhone(parts[0]);
      const secondPhone = normalizePhone(parts[1]);
      if (secondPhone && !firstPhone) {
        name = parts[0];
        phone = formatStandardPhone(secondPhone);
      } else if (firstPhone && !secondPhone) {
        phone = formatStandardPhone(firstPhone);
        name = parts[1];
      } else if (secondPhone) {
        name = parts[0];
        phone = formatStandardPhone(secondPhone);
      }
    } else {
      const match = normalizeDigits(line).match(/(\+?\d[\d\s\-()]{6,}\d)/);
      if (match) {
        phone = formatStandardPhone(match[1]);
        name = line.replace(match[1], '').replace(/[:\-–]/g, ' ').trim();
      }
    }

    if (!phone) continue;
    const key = phoneComparisonKey(phone);
    if (seen.has(key)) continue;
    seen.add(key);

    contacts.push({
      id: `bulk_${key}_${Math.random().toString(36).slice(2, 7)}`,
      name: name || phone,
      phone,
      source: 'imported',
      createdAt: Date.now(),
    });
  }

  return contacts;
}

export function exportListAsCsv(filename: string, recipients: Recipient[]): void {
  const header = 'نام گیرنده,شماره تماس\n';
  const rows = recipients
    .map((r) => {
      const safeName = `"${(r.name || '').replace(/"/g, '""')}"`;
      const safePhone = `"${(r.phone || '').replace(/"/g, '""')}"`;
      return `${safeName},${safePhone}`;
    })
    .join('\n');

  const blob = new Blob(['\uFEFF' + header + rows], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
    URL.revokeObjectURL(url);
  }, 4000);
}
