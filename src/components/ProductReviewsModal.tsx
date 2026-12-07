import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, MessageSquare, X, Send, ShieldCheck, Trash2, CheckCircle2, UserCheck, AlertCircle } from 'lucide-react';
import { useReviews } from '../contexts/ReviewsContext';
import { useAuth } from '../contexts/AuthContext';
import { Language } from '../types';
import { showAppToast } from './common/Toast';
import { INPUT_LIMITS, sanitizeTextInput } from '../utils/inputSanitizer';

interface ProductReviewsModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productTitle: string;
  sellerId: string;
  sellerName?: string;
  language: Language;
}

export default function ProductReviewsModal({
  isOpen,
  onClose,
  productId,
  productTitle,
  sellerId,
  sellerName,
  language
}: ProductReviewsModalProps) {
  const isFa = language === 'fa';
  const { user, openAuthModal } = useAuth();
  const { getProductRating, addReview, deleteReview, loadProductReviews } = useReviews();

  const [newRating, setNewRating] = useState<number>(5);
  const [newComment, setNewComment] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen && productId) {
      loadProductReviews(productId);
    }
  }, [isOpen, productId, loadProductReviews]);

  if (!isOpen) return null;

  const { avgRating, reviewCount, reviews } = getProductRating(productId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('برای ثبت نظر و امتیازدهی، لطفاً وارد حساب کاربری خود شوید.');
      return;
    }
    if (user.isSuspended) {
      setErrorMsg(
        user.banReason?.trim()
          ? isFa
            ? `حساب کاربری شما مسدود شده است و امکان ثبت نظر ندارید. دلیل: ${user.banReason.trim()}`
            : `Account suspended: ${user.banReason.trim()}`
          : isFa
          ? 'حساب کاربری شما مسدود شده است و امکان ثبت نظر ندارید.'
          : 'Your account is suspended and cannot submit reviews.'
      );
      return;
    }

    if (!newComment.trim()) {
      setErrorMsg(isFa ? 'لطفاً متن نظر خود را وارد کنید.' : 'Please enter your review comment.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await addReview({
        productId,
        productTitle,
        sellerId,
        sellerName,
        rating: newRating,
        comment: newComment,
      });
      setNewComment('');
      setNewRating(5);
      setSuccessMsg(
        isFa
          ? 'یادداشت شما ثبت شد و پس از تایید کیوریتور در شناسنامه اثر منتشر می‌شود (وضعیت در حساب کاربری قابل پیگیری است).'
          : 'Your review was saved and awaits curatorial approval.'
      );
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'خطا در ثبت دیدگاه');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    try {
      await deleteReview(reviewId);
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در حذف دیدگاه' : 'Delete error',
        message: err.message,
      });
    }
  };

  const canDeleteReview = (revSellerId: string, revUserId?: string) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (revUserId && user.uid === revUserId) return true;
    if (user.role === 'seller' && (user.uid === sellerId || user.uid === revSellerId)) return true;
    return false;
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          dir={isFa ? 'rtl' : 'ltr'}
          className="relative w-full max-w-2xl bg-[#F7F4EE] border border-[#E2DBD0] rounded-3xl shadow-2xl overflow-hidden text-[#1C1B18] flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2DBD0] bg-[#FAF8F4]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EFE5D8] border border-[#9C7A54]/30 flex items-center justify-center text-[#9C7A54]">
                <Star className="w-5 h-5 fill-[#9C7A54] text-[#9C7A54]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1C1B18] flex items-center gap-2">
                  {isFa ? 'نقد و دیدگاه‌های مجموعه‌داران' : 'Collector Impressions & Ratings'}
                </h3>
                <p className="text-xs text-[#6E675F] truncate max-w-sm mt-0.5">{productTitle}</p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl text-[#6E675F] hover:text-[#1C1B18] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Rating Summary Bar */}
          <div className="p-4 bg-[#EFEAE0] border-b border-[#E2DBD0] flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="text-3xl font-black text-[#9C7A54]">{avgRating}</div>
              <div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        star <= Math.round(avgRating)
                          ? 'text-[#9C7A54] fill-[#9C7A54]'
                          : 'text-[#D6CEC1]'
                      }`}
                    />
                  ))}
                </div>
                <div className="text-xs text-[#6E675F] mt-1">
                  {isFa ? `بر اساس ${reviewCount} دیدگاه ثبت‌شده` : `Based on ${reviewCount} impressions`}
                </div>
              </div>
            </div>

          </div>

          {/* Body Content */}
          <div className="p-6 overflow-y-auto space-y-6 flex-1">
            {/* Submit Form */}
            <form onSubmit={handleSubmit} className="p-4 rounded-xl bg-white border border-[#E2DBD0] space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#1C1B18]">
                  {isFa ? 'امتیاز شما به این اثر هنری:' : 'Your Rating:'}
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewRating(star)}
                      aria-label={isFa ? `امتیاز ${star} از ۵` : `${star} out of 5 stars`}
                      aria-pressed={star === newRating}
                      className="flex h-11 w-11 items-center justify-center hover:scale-110 transition-transform cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= newRating
                            ? 'text-[#9C7A54] fill-[#9C7A54]'
                            : 'text-[#D6CEC1] hover:text-[#9C7A54]/60'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <textarea
                  maxLength={INPUT_LIMITS.message}
                  value={newComment}
                  onChange={(e) => setNewComment(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.message, multiline: true }))}
                  placeholder={isFa ? 'تجربه و برداشت خود را از زیبایی‌شناسی، بافت یا نمایش آنلاین این اثر بنویسید...' : 'Share your impression of this artwork...'}
                  rows={3}
                  className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E2DBD0] rounded-xl focus:outline-none focus:border-[#9C7A54] text-[#1C1B18] placeholder-[#8A8177] resize-none"
                />
              </div>

              {errorMsg && (
                <div className="flex items-center gap-2 text-xs text-[#9E3333] bg-[#FAEAEA] p-2.5 rounded-lg border border-[#9E3333]/25">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 text-xs text-[#2F684E] bg-[#E8F2EC] p-2.5 rounded-lg border border-[#2F684E]/25">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-11 items-center gap-2 px-5 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? (isFa ? 'در حال ثبت...' : 'Submitting...') : (isFa ? 'ثبت دیدگاه و امتیاز' : 'Submit Impression')}
                </button>
              </div>
            </form>

            {/* Reviews List */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-[#1C1B18] flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#9C7A54]" />
                {isFa ? 'دیدگاه‌های مخاطبان' : 'Collector Impressions'}
              </h4>

              {reviews.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#6E675F] border border-dashed border-[#D6CEC1] rounded-xl bg-white">
                  {isFa ? 'هنوز دیدگاهی برای این اثر ثبت نشده است. اولین نفری باشید که یادداشت می‌نویسید!' : 'No impressions yet. Be the first to share one!'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="p-3.5 rounded-xl bg-white border border-[#E2DBD0] space-y-2 relative group"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-[#EFE5D8] flex items-center justify-center text-xs font-bold text-[#9C7A54] border border-[#E2DBD0]">
                            {rev.userName ? rev.userName[0].toUpperCase() : 'U'}
                          </div>
                          <div>
                            <span className="text-xs font-bold text-[#1C1B18]">{rev.userName}</span>
                            <span className="text-[10px] text-[#6E675F] block">
                              {new Date(rev.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= rev.rating
                                    ? 'text-[#9C7A54] fill-[#9C7A54]'
                                    : 'text-[#E2DBD0]'
                                }`}
                              />
                            ))}
                          </div>

                          {canDeleteReview(rev.sellerId, rev.userId) && (
                            <button
                              onClick={() => handleDelete(rev.id)}
                              className="p-1 text-[#6E675F] hover:text-[#9E3333] hover:bg-[#FAEAEA] rounded transition-colors cursor-pointer"
                              title={isFa ? 'حذف این دیدگاه' : 'Delete impression'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-[#1C1B18] leading-relaxed pr-9">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
