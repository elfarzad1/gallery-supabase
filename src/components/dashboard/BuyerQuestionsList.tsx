import React, { useEffect, useState, useCallback } from 'react';
import { HelpCircle, Clock, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ProductItem, ProductQuestion } from '../../types/database';
import { localAuthMode } from '../../lib/localAuth';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast, requestAppConfirm } from '../common/Toast';

interface BuyerQuestionsListProps {
  language: 'fa' | 'en';
  onOpenProduct?: (product: ProductItem) => void;
}

export default function BuyerQuestionsList({ language, onOpenProduct }: BuyerQuestionsListProps) {
  const isFa = language === 'fa';
  const { user, allProducts } = useAuth();
  const [questions, setQuestions] = useState<ProductQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMyQuestions = useCallback(async () => {
    if (!user) {
      setQuestions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-questions/my');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setQuestions(Array.isArray(data.questions) ? data.questions : []);
      } else {
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const mine = (Array.isArray(all) ? all : []).filter((q) => q.userId === user.uid);
        setQuestions(mine);
      }
    } catch {
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadMyQuestions();
  }, [loadMyQuestions]);

  const handleDelete = async (id: string) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف پرسش' : 'Delete Question',
      message: isFa ? 'آیا از حذف این پرسش اطمینان دارید؟' : 'Delete this question?',
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed');
      } else {
        const all = await secureGetItem<ProductQuestion[]>('npv_product_questions', []);
        const next = (Array.isArray(all) ? all : []).filter((q) => q.id !== id);
        await secureSetItem('npv_product_questions', next, 'persistent');
      }
      setQuestions((prev) => prev.filter((q) => q.id !== id));
      showAppToast({ type: 'success', title: isFa ? 'پرسش شما حذف شد.' : 'Question deleted.' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'حذف پرسش ناموفق بود.' : 'Delete failed.' });
    }
  };

  if (!user) return null;

  return (
    <div className="pt-6 border-t border-[#E2DBD0] space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-black flex items-center gap-2 text-[#1C1B18]">
          <HelpCircle className="w-4 h-4 text-[#9C7A54]" />
          <span>{isFa ? 'پرسش‌های ثبت‌شده من' : 'My Submitted Questions'}</span>
        </h3>
        <p className="text-xs text-[#6E675F]">
          {isFa
            ? 'مشاهده وضعیت تایید مدیریت و پاسخ هنرمند یا کیوریتور به پرسش‌های شما.'
            : 'Track approval status and official replies on your submitted artwork questions.'}
        </p>
      </div>

      {loading ? (
        <p className="text-xs text-[#6E675F]">{isFa ? 'در حال بارگذاری...' : 'Loading...'}</p>
      ) : questions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2DBD0] bg-white py-8 text-center text-xs text-[#6E675F]">
          {isFa ? 'شما هنوز پرسشی برای آثار ثبت نکرده‌اید.' : 'You have not asked any artwork questions yet.'}
        </div>
      ) : (
        <div className="space-y-3">
          {questions.map((q) => {
            const st = q.moderationStatus || 'pending';
            const matchedProd = allProducts.find((p) => p.id === q.productId);
            return (
              <div key={q.id} className="rounded-2xl border border-[#E2DBD0] bg-white p-4 space-y-2.5 text-[#1C1B18]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => matchedProd && onOpenProduct?.(matchedProd)}
                      className={`text-start text-sm font-black text-[#1C1B18] truncate block max-w-full ${
                        matchedProd ? 'hover:text-[#9C7A54] hover:underline cursor-pointer' : ''
                      }`}
                    >
                      {q.productTitle || matchedProd?.titleFa || (isFa ? 'اثر هنری' : 'Artwork')}
                    </button>
                    <span className="text-[11px] text-[#6E675F] tabular-nums">
                      {new Date(q.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        st === 'approved'
                          ? 'bg-[#E8F2EC] text-[#2F684E]'
                          : st === 'rejected'
                          ? 'bg-[#FAEAEA] text-[#9E3333]'
                          : 'bg-[#FAF1E2] text-[#A66E24]'
                      }`}
                    >
                      {st === 'approved' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : st === 'rejected' ? (
                        <XCircle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {st === 'approved'
                          ? isFa
                            ? 'تایید و منتشر شده'
                            : 'Approved'
                          : st === 'rejected'
                          ? isFa
                            ? 'تایید نشده'
                            : 'Rejected'
                          : isFa
                          ? 'در انتظار تایید مدیریت'
                          : 'Pending Approval'}
                      </span>
                    </span>

                    <button
                      type="button"
                      onClick={() => void handleDelete(q.id)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] px-2.5 py-1 text-xs font-bold text-[#9E3333] hover:bg-[#9E3333] hover:text-[#F7F4EE] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isFa ? 'حذف' : 'Delete'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-[#1C1B18] leading-relaxed bg-[#FAF8F4] rounded-xl p-3 border border-[#E2DBD0]">
                  {q.question}
                </p>

                {q.answer && (
                  <div className="rounded-xl border border-[#2F684E]/30 bg-[#E8F2EC] p-3 text-xs space-y-1">
                    <div className="font-black text-[#2F684E] text-[11px]">
                      {q.answeredByRole === 'admin'
                        ? isFa
                          ? 'پاسخ کیوریتور و پشتیبانی رسمی'
                          : 'Official Curatorial Support'
                        : isFa
                        ? `پاسخ هنرمند (${q.answeredByName || ''})`
                        : `Artist (${q.answeredByName || ''})`}
                    </div>
                    <p className="text-[#1C1B18] leading-relaxed">{q.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
