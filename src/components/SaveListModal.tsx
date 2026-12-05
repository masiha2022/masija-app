import { useState } from 'react';
import { LIST_CATEGORIES, type ListCategory, type Recipient } from '../types';
import { BottomSheet } from './BottomSheet';

interface SaveListModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipients: Recipient[];
  initialName?: string;
  initialCategory?: ListCategory;
  initialDescription?: string;
  mode?: 'create' | 'edit';
  onSave: (data: {
    name: string;
    category: ListCategory;
    description: string;
  }) => void;
}

export function SaveListModal({
  isOpen,
  onClose,
  recipients,
  initialName = '',
  initialCategory = 'مشتریان',
  initialDescription = '',
  mode = 'create',
  onSave,
}: SaveListModalProps) {
  const [name, setName] = useState(initialName);
  const [category, setCategory] = useState<ListCategory>(initialCategory);
  const [description, setDescription] = useState(initialDescription);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('لطفاً نام لیست را وارد کنید.');
      return;
    }
    onSave({
      name: name.trim(),
      category,
      description: description.trim(),
    });
    if (mode === 'create') {
      setName('');
      setDescription('');
    }
    setError('');
    onClose();
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'create' ? 'ذخیره لیست' : 'ویرایش لیست'}
      subtitle={`${recipients.length} عضو`}
      maxWidthClass="sm:max-w-md"
    >
      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="list-name-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            نام لیست
          </label>
          <input
            id="list-name-input"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
            placeholder="مثلاً: مشتریان ویژه"
            className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            نوع لیست
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {LIST_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[42px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                  category === cat
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="list-desc-input"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            یادداشت (اختیاری)
          </label>
          <input
            id="list-desc-input"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="یادداشت کوتاه"
            className="w-full min-h-[44px] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            انصراف
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl cursor-pointer"
          >
            {mode === 'create' ? 'ذخیره لیست' : 'ثبت تغییرات'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
