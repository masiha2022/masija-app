import { useState } from 'react';
import {
  Check,
  Copy,
  HelpCircle,
  MessageSquareText,
  Phone,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { copyTextSafely } from '../utils/smsUtils';

export function HelpView() {
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopyCreatorPhone = async () => {
    const ok = await copyTextSafely('09128357950');
    if (ok) {
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    }
  };

  return (
    <div className="space-y-5">
      {/* Creator & Support Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
            راهنمای مسیجا
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span>سازنده و پشتیبانی:</span>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              کریمی
            </strong>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span
              className="font-mono font-semibold text-teal-800 dark:text-teal-400 tabular-nums"
              dir="ltr"
            >
              09128357950
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="tel:09128357950"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>تماس مستقیم</span>
          </a>
          <button
            type="button"
            onClick={handleCopyCreatorPhone}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
          >
            {copiedPhone ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedPhone ? 'کپی شد' : 'کپی شماره'}</span>
          </button>
        </div>
      </section>

      {/* Quick Start Steps */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Users className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h2>۱. افزودن و همگام‌سازی مخاطبین</h2>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-disc pr-4">
            <li>
              <strong>مخاطبین گوگل:</strong> با زدن «مخاطبین گوگل» در بالای صفحه،
              مخاطبین و گروه‌های حساب گوگل شما مستقیم وارد برنامه می‌شوند.
            </li>
            <li>
              <strong>مخاطبین گوشی:</strong> در مرورگر کروم اندروید ۸ به بالا،
              دکمه «مخاطبین گوشی» دفترچه تلفن دستگاه را برای انتخاب چندتایی باز
              می‌کند.
            </li>
            <li>
              <strong>فایل VCF یا ورود متنی:</strong> در آیفون یا مرورگرهایی که
              انتخاب مستقیم ندارند، خروجی <code>.vcf</code> دفترچه تلفن یا
              کپی‌پیست شماره‌ها را وارد کنید.
            </li>
          </ul>
        </article>

        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <MessageSquareText className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h2>۲. شخصی‌سازی متن و ارسال گروهی</h2>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-disc pr-4">
            <li>
              با دکمه‌های <code>+ نام کوچک</code>، <code>+ نام کامل</code> و{' '}
              <code>+ شماره</code>، متن پیامک برای هر نفر به‌صورت اختصاصی تنظیم
              می‌شود.
            </li>
            <li>
              <strong>ارسال یکجا یا دسته‌ای:</strong> برای پیام‌های عمومی،
              لیست‌های شلوغ به دسته‌های ۱۰ تا ۲۰ نفره تقسیم می‌شوند تا برنامه
              پیامک گوشی بدون خطا باز شود.
            </li>
            <li>
              <strong>صف تک‌به‌تک (کشیدن کارت):</strong> هنگام شخصی‌سازی نام،
              کارت هر نفر آماده می‌شود؛ با کشیدن به راست ارسال و با کشیدن به چپ
              رد می‌شود.
            </li>
          </ul>
        </article>

        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h2>۳. نکات سازگاری با اندروید ۸ و موبایل</h2>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-disc pr-4">
            <li>
              در برخی گوشی‌های اندروید ۸ (مثل سامسونگ یا شیائومی)، برنامه پیامک
              برای چند گیرنده به‌جای کاما از نقطه‌ویرگول (<code>؛</code>) استفاده
              می‌کند؛ در پنجره ارسال می‌توانید جداکننده را تغییر دهید.
            </li>
            <li>
              اگر مرورگر جلوی باز شدن پنجره ورود گوگل را گرفت، گزینه{' '}
              <strong>Allow Pop-ups</strong> را در تنظیمات مرورگر فعال کنید یا
              از کروم به‌روز استفاده کنید.
            </li>
            <li>
              برای عملکرد بهتر و آفلاین، برنامه را از دکمه{' '}
              <strong>نصب برنامه</strong> به صفحه اصلی گوشی اضافه کنید.
            </li>
          </ul>
        </article>

        <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <h2>۴. لیست‌ها، یادآورها و پشتیبان‌گیری</h2>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed list-disc pr-4">
            <li>
              در بخش <strong>لیست‌ها</strong> می‌توانید گروه‌های مشتریان، همکاران
              یا دوستان را ذخیره، ویرایش، ترکیب یا تفریق کنید.
            </li>
            <li>
              با دکمه <strong>یادآور</strong>، زمان ارسال را ثبت کنید تا در
              موعد مقرر اعلان یادآوری روی گوشی نمایش داده شود.
            </li>
            <li>
              در بخش <strong>تاریخچه</strong> می‌توانید از همه مخاطبین و لیست‌ها
              فایل پشتیبان <code>JSON</code> دریافت یا بازیابی کنید.
            </li>
          </ul>
        </article>
      </section>

      <div className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-2">
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        <span>
          تماس با سازنده (کریمی):{' '}
          <a
            href="tel:09128357950"
            dir="ltr"
            className="font-mono font-semibold text-teal-700 dark:text-teal-400 hover:underline tabular-nums"
          >
            09128357950
          </a>
        </span>
      </div>
    </div>
  );
}
