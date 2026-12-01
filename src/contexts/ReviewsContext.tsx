import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import { ProductReview } from '../types/database';
import { useAuth } from './AuthContext';
import { logServerEvent } from '../utils/serverLogger';
import { getAuthHeaders } from '../utils/authHeaders';
import { secureGetItem, secureSetItem } from '../utils/secureStorage';
import { localAuthMode } from '../lib/localAuth';

async function localReviewsRequest(path = '', method = 'GET', body?: Record<string, unknown>) {
  const response = await fetch(`/api/local-reviews${path}`, {
    method,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'خطا در دریافت یا ذخیره دیدگاه.');
  return data;
}

interface ReviewsContextType {
  reviews: ProductReview[];
  myReviews: ProductReview[];
  loading: boolean;
  loadProductReviews: (productId: string, force?: boolean) => Promise<void>;
  loadAllReviews: (ratingsOnly?: boolean, force?: boolean) => Promise<void>;
  loadMyReviews: (force?: boolean) => Promise<void>;
  addReview: (reviewData: {
    productId: string;
    productTitle: string;
    sellerId: string;
    sellerName?: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
  updateReviewStatus: (
    reviewId: string,
    status: 'pending' | 'approved' | 'rejected'
  ) => Promise<void>;
  deleteReview: (reviewId: string) => Promise<void>;
  deleteOldReviews: (monthsOld?: number) => Promise<{ deletedCount: number }>;
  runAiModeration: () => Promise<{ flaggedCount: number; summaryFa: string }>;
  deleteFlaggedReviews: () => Promise<number>;
  getProductRating: (productId: string) => {
    avgRating: number;
    reviewCount: number;
    reviews: ProductReview[];
  };
}

const ReviewsContext = createContext<ReviewsContextType | undefined>(undefined);

const mapRowToReview = (r: any, includeEmail = false): ProductReview => ({
  id: r.id,
  productId: r.product_id,
  productTitle: r.product_title || '',
  productImageUrl: r.product_image_url || undefined,
  sellerId: r.seller_id || '',
  sellerName: r.seller_name,
  userId: r.user_id || '',
  userName: r.user_name || '',
  ...(includeEmail && r.user_email ? { userEmail: r.user_email } : {}),
  rating: Number(r.rating || 5),
  comment: r.comment || '',
  createdAt: Number(r.created_at || Date.now()),
  isFlaggedByAI: Boolean(r.is_flagged_by_ai),
  aiModerationReason: r.ai_moderation_reason,
  moderationStatus: (r.moderation_status || 'approved') as 'pending' | 'approved' | 'rejected',
});

export const ReviewsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, allProducts } = useAuth();
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [myReviews, setMyReviews] = useState<ProductReview[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const loadedProductIdsRef = useRef<Set<string>>(new Set());
  const allReviewsScopeRef = useRef<'none' | 'ratings' | 'full'>('none');
  const myReviewsLoadedRef = useRef<boolean>(false);

  useEffect(() => {
    allReviewsScopeRef.current = 'none';
    if (!user) {
      myReviewsLoadedRef.current = false;
      setMyReviews([]);
    }
  }, [user?.uid, user?.role]);

  const persistPreviewReviewsIfNeeded = useCallback((updatedList: ProductReview[]) => {
    if (!localAuthMode) {
      void secureSetItem('npv_product_reviews', updatedList, 'persistent');
    }
  }, []);

  // Lazy-load public approved reviews for a single product (without user_email)
  const loadProductReviews = useCallback(async (productId: string, force = false) => {
    if (!productId) return;
    if (
      !force &&
      (loadedProductIdsRef.current.has(productId) || allReviewsScopeRef.current === 'full')
    ) {
      return;
    }

    setLoading(true);
    try {
      if (localAuthMode) {
        const data = await localReviewsRequest(`?productId=${encodeURIComponent(productId)}`);
        setReviews((prev) => [
          ...data.reviews.map((row: any) => mapRowToReview(row)),
          ...prev.filter((item) => item.productId !== productId),
        ]);
        loadedProductIdsRef.current.add(productId);
        return;
      }
      const allLocal = await secureGetItem<ProductReview[]>('npv_product_reviews', []);
      setReviews(allLocal);
      loadedProductIdsRef.current.add(productId);
    } catch {
      // non-fatal product review load error
    } finally {
      setLoading(false);
    }
  }, []);

  // Load current customer's own reviews (including pending/approved/rejected statuses)
  const loadMyReviews = useCallback(
    async (force = false) => {
      if (!user) {
        setMyReviews([]);
        myReviewsLoadedRef.current = false;
        return;
      }
      if (!force && myReviewsLoadedRef.current) return;

      setLoading(true);
      try {
        if (localAuthMode) {
          const data = await localReviewsRequest('?scope=mine');
          setMyReviews(data.reviews.map((row: any) => mapRowToReview(row, false)));
          myReviewsLoadedRef.current = true;
          return;
        }
        const saved = await secureGetItem<ProductReview[]>('npv_product_reviews', []);
        setMyReviews(saved.filter((r) => r.userId === user.uid));
        myReviewsLoadedRef.current = true;
      } catch {
        // non-fatal
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  // Lazy-load all reviews either for rankings or moderation panel
  const loadAllReviews = useCallback(
    async (ratingsOnly = false, force = false) => {
      if (!force) {
        if (ratingsOnly && (allReviewsScopeRef.current === 'ratings' || allReviewsScopeRef.current === 'full')) {
          return;
        }
        if (!ratingsOnly && allReviewsScopeRef.current === 'full') {
          return;
        }
      }

      setLoading(true);
      try {
        if (localAuthMode) {
          const useManageScope = !ratingsOnly && (user?.role === 'admin' || user?.role === 'seller');
          const data = await localReviewsRequest(useManageScope ? '?scope=manage' : '');
          setReviews(data.reviews.map((row: any) => mapRowToReview(row, user?.role === 'admin')));
          allReviewsScopeRef.current = useManageScope || !ratingsOnly ? 'full' : 'ratings';
          return;
        }
        const saved = await secureGetItem<ProductReview[]>('npv_product_reviews', []);
        setReviews(saved);
        allReviewsScopeRef.current = 'full';
      } catch {
        // non-fatal all-reviews load error
      } finally {
        setLoading(false);
      }
    },
    [user?.role]
  );

  // Save reviews state helper
  const saveReviewsState = (updatedList: ProductReview[]) => {
    setReviews(updatedList);
    persistPreviewReviewsIfNeeded(updatedList);
  };

  // Add Review (defaults to 'pending' moderation status)
  const addReview = async (reviewData: {
    productId: string;
    productTitle: string;
    sellerId: string;
    sellerName?: string;
    rating: number;
    comment: string;
  }) => {
    if (!user) {
      throw new Error('برای ثبت نظر ابتدا باید وارد حساب کاربری شوید.');
    }
    if (user.isSuspended) {
      throw new Error(
        user.banReason?.trim()
          ? `حساب کاربری شما مسدود شده است و امکان ثبت نظر ندارید. دلیل: ${user.banReason.trim()}`
          : 'حساب کاربری شما مسدود شده است و امکان ثبت نظر ندارید.'
      );
    }

    const newReview: ProductReview = {
      id: 'rev-' + Math.random().toString(36).substr(2, 9),
      productId: reviewData.productId,
      productTitle: reviewData.productTitle,
      sellerId: reviewData.sellerId,
      sellerName: reviewData.sellerName || 'نگارخانه همکار dotVisionX',
      userId: user.uid,
      userName: user.displayName || 'مجموعه‌دار گرامی',
      userEmail: user.email,
      rating: Math.min(5, Math.max(1, reviewData.rating)),
      comment: reviewData.comment.trim(),
      createdAt: Date.now(),
      moderationStatus: 'pending',
    };

    if (localAuthMode) {
      const result = await localReviewsRequest('', 'POST', {
        productId: reviewData.productId,
        rating: reviewData.rating,
        comment: reviewData.comment,
      });
      Object.assign(newReview, mapRowToReview(result.review));
      delete newReview.userEmail;
    }

    saveReviewsState([newReview, ...reviews]);
    setMyReviews((prev) => [newReview, ...prev.filter((r) => r.id !== newReview.id)]);

    logServerEvent({
      category: 'review',
      action: 'REVIEW_ADDED',
      message: `ثبت یادداشت و دیدگاه (${newReview.rating}/5 - در انتظار تایید) برای اثر «${newReview.productTitle}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: newReview.productId,
      targetType: 'product',
    });
  };

  // Admin approves or rejects review publication
  const updateReviewStatus = async (
    reviewId: string,
    status: 'pending' | 'approved' | 'rejected'
  ) => {
    if (!user || user.role !== 'admin') {
      throw new Error('تنها مدیر گالری اجازه تغییر وضعیت انتشار دیدگاه‌ها را دارد.');
    }

    if (localAuthMode) {
      const result = await localReviewsRequest(`/${encodeURIComponent(reviewId)}/status`, 'PATCH', {
        status,
      });
      const updatedRow = mapRowToReview(result.review, true);
      saveReviewsState(reviews.map((r) => (r.id === reviewId ? { ...r, ...updatedRow } : r)));
      setMyReviews((prev) => prev.map((r) => (r.id === reviewId ? { ...r, ...updatedRow } : r)));
    } else {
      saveReviewsState(
        reviews.map((r) => (r.id === reviewId ? { ...r, moderationStatus: status } : r))
      );
      setMyReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, moderationStatus: status } : r))
      );
    }

    logServerEvent({
      category: 'admin',
      action: 'REVIEW_MODERATION_STATUS',
      message: `تغییر وضعیت دیدگاه ${reviewId} به ${status}`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: reviewId,
      targetType: 'review',
    });
  };

  // Delete Review with strict admin, owning-seller, or author verification
  const deleteReview = async (reviewId: string) => {
    const target =
      reviews.find((r) => r.id === reviewId) || myReviews.find((r) => r.id === reviewId);
    if (!target) return;

    if (!user) {
      throw new Error('شما مجاز به انجام این عملیات نیستید.');
    }

    const isAuthor = target.userId === user.uid;
    const isOwnerSeller =
      user.role === 'seller' &&
      (target.sellerId === user.uid ||
        allProducts.some((p) => p.id === target.productId && p.sellerId === user.uid));
    const isAdmin = user.role === 'admin';

    if (!isAdmin && !isOwnerSeller && !isAuthor) {
      throw new Error('شما مجاز به حذف این دیدگاه نیستید.');
    }

    if (localAuthMode) {
      await localReviewsRequest(`/${encodeURIComponent(reviewId)}`, 'DELETE');
    }
    saveReviewsState(reviews.filter((r) => r.id !== reviewId));
    setMyReviews((prev) => prev.filter((r) => r.id !== reviewId));

    logServerEvent({
      level: 'warn',
      category: 'review',
      action: 'REVIEW_DELETED',
      message: `حذف دیدگاه مربوط به «${target.productTitle}»`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
      targetId: reviewId,
      targetType: 'review',
    });
  };

  // Delete Old Reviews (e.g. older than 6 months)
  const deleteOldReviews = async (monthsOld: number = 6) => {
    if (!user || user.role !== 'admin') {
      throw new Error('تنها مدیر کل سیستم اجازه پاکسازی نظرات قدیمی را دارد.');
    }

    const cutoffTime = Date.now() - monthsOld * 30 * 24 * 60 * 60 * 1000;
    const initialCount = reviews.length;
    const remaining = reviews.filter((r) => r.createdAt >= cutoffTime);
    const deletedCount = initialCount - remaining.length;

    if (localAuthMode) {
      const result = await localReviewsRequest('/purge', 'POST', { months: monthsOld });
      saveReviewsState(remaining);
      return { deletedCount: result.deletedCount };
    }
    saveReviewsState(remaining);
    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'OLD_REVIEWS_PURGED',
      message: `پاکسازی ${deletedCount} دیدگاه قدیمی‌تر از ${monthsOld} ماه`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
    });

    return { deletedCount };
  };

  // Run AI Moderation Audit (Gemini)
  const runAiModeration = async () => {
    if (!user || user.role !== 'admin') {
      throw new Error('تنها مدیر کل سیستم اجازه ممیزی نظرات با هوش مصنوعی را دارد.');
    }

    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/moderate-reviews', {
        method: 'POST',
        headers,
        body: JSON.stringify({ reviews }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      const flaggedList = data.flaggedReviews || [];
      const flaggedMap = new Map<string, string>();
      flaggedList.forEach((f: any) => flaggedMap.set(f.id, f.reason || 'محتوای نامناسب'));

      const updated = reviews.map((r) => {
        if (flaggedMap.has(r.id)) {
          return {
            ...r,
            isFlaggedByAI: true,
            aiModerationReason: flaggedMap.get(r.id),
          };
        }
        return r;
      });

      saveReviewsState(updated);
      logServerEvent({
        category: 'admin',
        action: 'AI_REVIEW_MODERATION_RUN',
        message: `پالایش هوشمند نظرات اجرا شد (${flaggedList.length} مورد مشکوک)`,
        actorId: user.uid,
        actorName: user.displayName,
        actorRole: user.role,
      });
      return {
        flaggedCount: flaggedList.length,
        summaryFa: data.summaryFa || `تعداد ${flaggedList.length} نظر متخلف توسط Gemini شناسایی شد.`,
      };
    } catch (e: any) {
      throw new Error('خطا در ارزیابی هوشمند نظرات: ' + (e.message || e));
    }
  };

  // Delete all flagged reviews
  const deleteFlaggedReviews = async () => {
    if (!user || user.role !== 'admin') {
      throw new Error('تنها مدیر کل سیستم مجاز به حذف گروهی نظرات متخلف است.');
    }

    const initialCount = reviews.length;
    const cleanReviews = reviews.filter((r) => !r.isFlaggedByAI);
    const deletedCount = localAuthMode
      ? (await localReviewsRequest('/delete-flagged', 'POST', {})).deletedCount
      : initialCount - cleanReviews.length;

    saveReviewsState(cleanReviews);
    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'FLAGGED_REVIEWS_DELETED',
      message: `حذف گروهی ${deletedCount} دیدگاه نامناسب تاییدشده توسط هوش مصنوعی`,
      actorId: user.uid,
      actorName: user.displayName,
      actorRole: user.role,
    });

    return deletedCount;
  };

  // Calculate Rating stats for a specific product (publicly counts ONLY approved reviews)
  const getProductRating = useCallback(
    (productId: string) => {
      const prodReviews = reviews.filter(
        (r) =>
          r.productId === productId &&
          (r.moderationStatus || 'approved') === 'approved'
      );
      if (prodReviews.length === 0) {
        return {
          avgRating: 5.0,
          reviewCount: 0,
          reviews: [],
        };
      }

      const totalStars = prodReviews.reduce((sum, r) => sum + r.rating, 0);
      const avg = Number((totalStars / prodReviews.length).toFixed(1));

      return {
        avgRating: avg,
        reviewCount: prodReviews.length,
        reviews: prodReviews,
      };
    },
    [reviews]
  );

  return (
    <ReviewsContext.Provider
      value={{
        reviews,
        myReviews,
        loading,
        loadProductReviews,
        loadAllReviews,
        loadMyReviews,
        addReview,
        updateReviewStatus,
        deleteReview,
        deleteOldReviews,
        runAiModeration,
        deleteFlaggedReviews,
        getProductRating,
      }}
    >
      {children}
    </ReviewsContext.Provider>
  );
};

export const useReviews = () => {
  const context = useContext(ReviewsContext);
  if (!context) {
    throw new Error('useReviews must be used within a ReviewsProvider');
  }
  return context;
};
