import React from 'react';
import { Trash2 } from 'lucide-react';

export interface ConfirmDeleteModalProps {
  isOpen: boolean;
  isFa: boolean;
  title?: string;
  productTitle?: string;
  message?: string;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  isDeleting?: boolean;
}

export function ConfirmDeleteModal({
  isOpen,
  isFa,
  title,
  productTitle,
  message,
  onConfirm,
  onCancel,
  isDeleting = false,
}: ConfirmDeleteModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] bg-[#141210]/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#181614] border border-[#9E3333]/40 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-3 text-[#E6A3A3]">
          <div className="p-2.5 rounded-xl bg-[#9E3333]/20 border border-[#9E3333]/35">
            <Trash2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#F7F4EE]">
              {title || (isFa ? 'تأیید حذف اثر' : 'Confirm Artwork Deletion')}
            </h3>
            <p className="text-[11px] text-[#8A8177]">
              {isFa ? 'این عملیات غیرقابل بازگشت است' : 'This action cannot be undone'}
            </p>
          </div>
        </div>

        {productTitle && (
          <div className="p-3 rounded-xl bg-[#221F1C] border border-[#2E2924] text-xs text-[#C4A47C] font-bold flex items-center justify-between">
            <span className="text-[#8A8177] text-[11px]">{isFa ? 'اثر:' : 'Artwork:'}</span>
            <span className="truncate max-w-[220px]">{productTitle}</span>
          </div>
        )}

        <p className="text-xs text-[#E2DBD0] leading-relaxed">
          {message || (isFa ? 'آیا مطمئن هستید که می‌خواهید این اثر و تصویر آن را حذف کنید؟' : 'Are you sure you want to delete this artwork and its image?')}
        </p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#2E2924]">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl bg-[#221F1C] hover:bg-[#2B2623] text-[#E2DBD0] text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
          >
            {isFa ? 'انصراف' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl bg-[#9E3333] hover:bg-[#7D2626] text-[#F7F4EE] text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg disabled:opacity-50 cursor-pointer"
          >
            {isDeleting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{isFa ? 'در حال حذف...' : 'Deleting...'}</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'بله، حذف شود' : 'Yes, Delete'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDeleteModal;
