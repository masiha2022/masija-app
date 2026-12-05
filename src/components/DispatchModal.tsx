import { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Send,
  Share2,
  SkipForward,
  X,
} from 'lucide-react';
import type { CampaignRecord, DispatchItem, Recipient } from '../types';
import {
  calculateSmsMetrics,
  chunkArray,
  copyTextSafely,
  hasPersonalizationTokens,
  isAndroid8OrOlder,
  isAndroidDevice,
  isLikelyOemSemicolonSms,
  renderPersonalizedMessage,
  sendSmsDirectOrFallback,
} from '../utils/smsUtils';

interface DispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipients: Recipient[];
  messageTemplate: string;
  onCompleteCampaign: (record: CampaignRecord) => void;
}

export function DispatchModal({
  isOpen,
  onClose,
  recipients,
  messageTemplate,
  onCompleteCampaign,
}: DispatchModalProps) {
  const isPersonalized = hasPersonalizationTokens(messageTemplate);
  const isAndroid = isAndroidDevice();
  const [phase, setPhase] = useState<'confirm' | 'batch' | 'queue'>('confirm');
  const [selectedMode, setSelectedMode] = useState<'group' | 'sequential'>(
    isPersonalized ? 'sequential' : 'group'
  );
  const [batchSize, setBatchSize] = useState<number>(() =>
    isAndroid8OrOlder() ? 15 : 20
  );
  const [smsSeparator, setSmsSeparator] = useState<',' | ';'>(() =>
    isLikelyOemSemicolonSms() ? ';' : ','
  );
  const [sentBatchIndices, setSentBatchIndices] = useState<Set<number>>(
    new Set()
  );

  const [queueItems, setQueueItems] = useState<DispatchItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [groupLaunched, setGroupLaunched] = useState(false);

  const touchStartX = useRef<number | null>(null);
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);

  if (!isOpen) return null;

  const canWebShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const sampleRecipient = recipients[0] || {
    id: 'sample',
    name: 'گیرنده',
    phone: '09120000000',
  };
  const sampleMessage = renderPersonalizedMessage(
    messageTemplate,
    sampleRecipient
  );
  const metrics = calculateSmsMetrics(sampleMessage);
  const totalSegments = metrics.segments * recipients.length;

  const effectiveMode = isPersonalized ? 'sequential' : selectedMode;
  const maxPerBatchThreshold = isAndroid8OrOlder() ? 15 : 20;
  const shouldUseBatchChunking =
    effectiveMode === 'group' &&
    recipients.length > maxPerBatchThreshold &&
    batchSize > 0;
  const batches = shouldUseBatchChunking
    ? chunkArray(recipients, batchSize)
    : [recipients];

  const buildInitialItems = (): DispatchItem[] =>
    recipients.map((r) => ({
      recipient: r,
      renderedMessage: renderPersonalizedMessage(messageTemplate, r),
      status: 'pending',
    }));

  const handleConfirmStart = async () => {
    const items = buildInitialItems();

    if (effectiveMode === 'group') {
      if (batches.length > 1) {
        setQueueItems(items);
        setSentBatchIndices(new Set());
        setPhase('batch');
        return;
      }

      const mode = await sendSmsDirectOrFallback(
        recipients.map((r) => r.phone),
        messageTemplate,
        smsSeparator
      );
      setGroupLaunched(true);
      setQueueItems(
        items.map((item) => ({
          ...item,
          status: mode === 'direct' ? 'sent' : 'opened',
          dispatchedAt: Date.now(),
        }))
      );
      return;
    }

    setQueueItems(items);
    setActiveIndex(0);
    setPhase('queue');
  };

  const handleLaunchBatch = async (batchIndex: number) => {
    const group = batches[batchIndex];
    if (!group) return;
    const mode = await sendSmsDirectOrFallback(
      group.map((r) => r.phone),
      messageTemplate,
      smsSeparator
    );
    setSentBatchIndices((prev) => new Set(prev).add(batchIndex));

    const batchPhones = new Set(group.map((g) => g.phone));
    setQueueItems((prev) =>
      prev.map((item) =>
        batchPhones.has(item.recipient.phone)
          ? {
              ...item,
              status: mode === 'direct' ? 'sent' : 'opened',
              dispatchedAt: Date.now(),
            }
          : item
      )
    );
  };

  const handleFinishGroupLaunch = () => {
    const record: CampaignRecord = {
      id: `camp_${Date.now()}`,
      title: `ارسال گروهی (${recipients.length})`,
      messageTemplate,
      mode: 'group',
      items: queueItems,
      createdAt: Date.now(),
      totalSegments,
    };
    onCompleteCampaign(record);
    resetAndClose();
  };

  const handleLaunchItem = async (idx: number, advance: boolean) => {
    const target = queueItems[idx];
    if (!target) return;

    const mode = await sendSmsDirectOrFallback(
      [target.recipient.phone],
      target.renderedMessage,
      ','
    );

    const updated = queueItems.map((item, i) =>
      i === idx
        ? {
            ...item,
            status: mode === 'direct' ? ('sent' as const) : ('opened' as const),
            dispatchedAt: Date.now(),
          }
        : item
    );
    setQueueItems(updated);

    if (advance) {
      const nextPending = updated.findIndex(
        (item, i) => i > idx && item.status === 'pending'
      );
      if (nextPending !== -1) {
        setActiveIndex(nextPending);
      } else {
        const anyPending = updated.findIndex(
          (item) => item.status === 'pending'
        );
        if (anyPending !== -1) setActiveIndex(anyPending);
      }
    }
  };

  const handleShareItem = async (text: string) => {
    if (!canWebShare) return;
    try {
      await navigator.share({ text });
    } catch {
      // cancelled
    }
  };

  const handleMarkStatus = (idx: number, status: 'sent' | 'skipped') => {
    const updated = queueItems.map((item, i) =>
      i === idx ? { ...item, status, dispatchedAt: Date.now() } : item
    );
    setQueueItems(updated);
    const nextPending = updated.findIndex(
      (item, i) => i > idx && item.status === 'pending'
    );
    if (nextPending !== -1) {
      setActiveIndex(nextPending);
    } else {
      const anyPending = updated.findIndex((item) => item.status === 'pending');
      if (anyPending !== -1) setActiveIndex(anyPending);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1500);
    }
  };

  const handleSaveQueueAndClose = () => {
    const record: CampaignRecord = {
      id: `camp_${Date.now()}`,
      title: `ارسال صفی (${recipients.length})`,
      messageTemplate,
      mode: 'sequential',
      items: queueItems,
      createdAt: Date.now(),
      totalSegments,
    };
    onCompleteCampaign(record);
    resetAndClose();
  };

  const resetAndClose = () => {
    setPhase('confirm');
    setGroupLaunched(false);
    setQueueItems([]);
    setSentBatchIndices(new Set());
    setActiveIndex(0);
    setSwipeOffsetX(0);
    onClose();
  };

  const onCardTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const onCardTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const delta = e.touches[0].clientX - touchStartX.current;
    setSwipeOffsetX(Math.max(-110, Math.min(110, delta)));
  };
  const onCardTouchEnd = () => {
    if (swipeOffsetX > 72) {
      handleLaunchItem(activeIndex, true);
    } else if (swipeOffsetX < -72) {
      handleMarkStatus(activeIndex, 'skipped');
    }
    touchStartX.current = null;
    setSwipeOffsetX(0);
  };

  const sentCount = queueItems.filter(
    (i) => i.status === 'sent' || i.status === 'opened'
  ).length;
  const skippedCount = queueItems.filter((i) => i.status === 'skipped').length;
  const activeItem = queueItems[activeIndex];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-xl w-full sm:max-w-xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        <div className="pt-2.5 pb-1 sm:hidden flex justify-center">
          <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2
              id="dispatch-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {phase === 'confirm'
                ? 'ارسال پیامک'
                : phase === 'batch'
                ? 'ارسال دسته‌ای'
                : 'صف ارسال'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {recipients.length} گیرنده · {totalSegments} پیامک
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {phase === 'confirm' && !groupLaunched && (
            <>
              <div className="p-3.5 bg-slate-100 dark:bg-slate-800 rounded-2xl">
                <div className="bg-teal-700 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed">
                  {sampleMessage}
                </div>
              </div>

              <div className="space-y-2.5">
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors ${
                    isPersonalized
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 opacity-60 cursor-not-allowed'
                      : effectiveMode === 'group'
                      ? 'border-teal-700 bg-teal-50/40 dark:bg-teal-950/40 cursor-pointer'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 cursor-pointer'
                  }`}
                >
                  <input
                    type="radio"
                    name="dispatchMode"
                    checked={effectiveMode === 'group'}
                    disabled={isPersonalized}
                    onChange={() => setSelectedMode('group')}
                    className="mt-0.5 accent-teal-700 w-4 h-4"
                  />
                  <div className="space-y-2.5 flex-1">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      ارسال یکجا در پیامک گوشی
                    </div>

                    {!isPersonalized && recipients.length > 15 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                        {[10, 15, 20, 0].map((size) => (
                          <button
                            key={size}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              setBatchSize(size);
                            }}
                            className={`min-h-[32px] px-2.5 py-1 text-[11px] font-medium rounded-lg border cursor-pointer tabular-nums ${
                              batchSize === size
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {size === 0 ? 'یکجا' : `${size} نفره`}
                          </button>
                        ))}
                      </div>
                    )}

                    {!isPersonalized && isAndroid && recipients.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">
                          جداکننده اندروید:
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setSmsSeparator(',');
                          }}
                          className={`min-h-[30px] px-2 py-0.5 rounded-md border cursor-pointer ${
                            smsSeparator === ','
                              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          کاما (پیش‌فرض)
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setSmsSeparator(';');
                          }}
                          className={`min-h-[30px] px-2 py-0.5 rounded-md border cursor-pointer ${
                            smsSeparator === ';'
                              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          سمی‌کالن (سامسونگ/اندروید ۸)
                        </button>
                      </div>
                    )}

                    {isPersonalized && (
                      <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>به دلیل شخصی‌سازی نام، صف تک‌به‌تک فعال است.</span>
                      </p>
                    )}
                  </div>
                </label>

                <label
                  className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    effectiveMode === 'sequential'
                      ? 'border-teal-700 bg-teal-50/40 dark:bg-teal-950/40'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="dispatchMode"
                    checked={effectiveMode === 'sequential'}
                    onChange={() => setSelectedMode('sequential')}
                    className="accent-teal-700 w-4 h-4"
                  />
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    صف ارسال تک‌به‌تک (با نام هر گیرنده)
                  </div>
                </label>
              </div>
            </>
          )}

          {phase === 'batch' && (
            <div className="space-y-2.5">
              {batches.map((group, bIdx) => {
                const isDone = sentBatchIndices.has(bIdx);
                const copyKey = `batch_${bIdx}`;
                return (
                  <div
                    key={bIdx}
                    className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 ${
                      isDone
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                        : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        دسته {bIdx + 1} از {batches.length} ({group.length} نفر)
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                        {group.map((g) => g.name).slice(0, 3).join('، ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            copyKey,
                            group.map((g) => g.phone).join(', ')
                          )
                        }
                        title="کپی شماره‌های دسته"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
                      >
                        {copiedId === copyKey ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLaunchBatch(bIdx)}
                        className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl cursor-pointer ${
                          isDone
                            ? 'bg-emerald-700 text-white'
                            : 'bg-teal-700 text-white hover:bg-teal-800'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <ExternalLink className="w-3.5 h-3.5" />
                        )}
                        <span>{isDone ? 'ارسال مجدد' : 'ارسال دسته'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {phase === 'confirm' && groupLaunched && (
            <div className="space-y-4">
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl text-sm text-emerald-900 dark:text-emerald-200 tabular-nums">
                عملیات ارسال برای {recipients.length} گیرنده انجام شد.
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      'phones',
                      recipients.map((r) => r.phone).join(', ')
                    )
                  }
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>
                    {copiedId === 'phones' ? 'کپی شد' : 'کپی شماره‌ها'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyText('body', messageTemplate)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId === 'body' ? 'کپی شد' : 'کپی متن'}</span>
                </button>
                {canWebShare && (
                  <button
                    type="button"
                    onClick={() => handleShareItem(messageTemplate)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>اشتراک‌گذاری</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {phase === 'queue' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>
                    {sentCount} ارسال‌شده · {skippedCount} رد شده از{' '}
                    {queueItems.length}
                  </span>
                  <span>
                    {Math.round(
                      ((sentCount + skippedCount) / queueItems.length) * 100
                    )}
                    ٪
                  </span>
                </div>
                <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-700 dark:bg-teal-500 transition-all duration-200"
                    style={{
                      width: `${
                        ((sentCount + skippedCount) / queueItems.length) * 100
                      }%`,
                    }}
                  />
                </div>
              </div>

              {activeItem && (
                <div
                  onTouchStart={onCardTouchStart}
                  onTouchMove={onCardTouchMove}
                  onTouchEnd={onCardTouchEnd}
                  style={{
                    transform: `translateX(${swipeOffsetX}px)`,
                    transition:
                      swipeOffsetX === 0 ? 'transform 180ms ease-out' : 'none',
                  }}
                  className="p-4 border border-slate-200 dark:border-slate-700 rounded-2xl bg-slate-50 dark:bg-slate-800/70 space-y-3 select-none"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {activeIndex + 1}. {activeItem.recipient.name}
                    </div>
                    <span
                      className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums shrink-0"
                      dir="ltr"
                    >
                      {activeItem.recipient.phone}
                    </span>
                  </div>

                  <div className="bg-teal-700 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed">
                    {activeItem.renderedMessage}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleLaunchItem(activeIndex, true)}
                      className="min-h-[44px] flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>ارسال و بعدی</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMarkStatus(activeIndex, 'sent')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>ثبت</span>
                    </button>

                    {canWebShare && (
                      <button
                        type="button"
                        onClick={() =>
                          handleShareItem(activeItem.renderedMessage)
                        }
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
                        aria-label="اشتراک‌گذاری"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleMarkStatus(activeIndex, 'skipped')}
                      className="min-h-[44px] inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-xl cursor-pointer"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>رد</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {queueItems.map((item, idx) => (
                  <div
                    key={item.recipient.id}
                    onClick={() => setActiveIndex(idx)}
                    className={`px-4 min-h-[44px] py-2 flex items-center justify-between gap-3 text-xs cursor-pointer ${
                      idx === activeIndex
                        ? 'bg-teal-50/70 dark:bg-teal-950/40'
                        : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {idx + 1}. {item.recipient.name}
                    </span>
                    <span
                      className={`shrink-0 font-medium ${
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
                        ? 'باز شده'
                        : item.status === 'skipped'
                        ? 'رد شده'
                        : 'در انتظار'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex items-center justify-between gap-3 pb-4 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5">
          {phase === 'confirm' && !groupLaunched && (
            <>
              <button
                type="button"
                onClick={resetAndClose}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmStart}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {effectiveMode === 'group'
                    ? batches.length > 1
                      ? `ارسال (${batches.length} دسته)`
                      : 'ارسال پیامک'
                    : 'شروع صف'}
                </span>
              </button>
            </>
          )}

          {phase === 'batch' && (
            <>
              <button
                type="button"
                onClick={() => setPhase('queue')}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                تک‌به‌تک
              </button>
              <button
                type="button"
                onClick={handleFinishGroupLaunch}
                className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
              >
                ثبت و پایان
              </button>
            </>
          )}

          {phase === 'confirm' && groupLaunched && (
            <div className="w-full flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setGroupLaunched(false);
                  setPhase('queue');
                }}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                تک‌به‌تک
              </button>
              <button
                type="button"
                onClick={handleFinishGroupLaunch}
                className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
              >
                ثبت و پایان
              </button>
            </div>
          )}

          {phase === 'queue' && (
            <>
              <button
                type="button"
                onClick={resetAndClose}
                className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl cursor-pointer"
              >
                بستن
              </button>
              <button
                type="button"
                onClick={handleSaveQueueAndClose}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>ثبت و پایان</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
