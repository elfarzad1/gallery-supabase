import React, { Suspense, lazy, useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import { useReviews } from '../contexts/ReviewsContext';
import { ProductItem, ProductType } from '../types/database';
import ProductCard from './dashboard/ProductCard';
import type { SellerManagementSection } from './dashboard/SellerPanel';
import type { AdminManagementSection } from './dashboard/AdminPanel';

const SellerPanel = lazy(() => import('./dashboard/SellerPanel'));
const AdminPanel = lazy(() => import('./dashboard/AdminPanel'));
import BuyerOrdersPanel from './dashboard/BuyerOrdersPanel';
import AddressBookPanel from './dashboard/AddressBookPanel';
import BuyerQuestionsList from './dashboard/BuyerQuestionsList';
import ChangePasswordForm from './ChangePasswordForm';
import AccountEmailForm from './AccountEmailForm';
import { TouchScrollContainer } from './common/TouchScrollContainer';
import { showAppToast, requestAppConfirm } from './common/Toast';
import {
  Tag,
  Heart,
  Sparkles,
  FolderHeart,
  Search,
  Store,
  Grid,
  X,
  Plus,
  Shield,
  MessageSquare,
  LogOut,
  Users,
  Package,
  KeyRound,
  Star,
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  MapPin,
  Truck,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface DashboardPanelsProps {
  onClose: () => void;
  language: 'fa' | 'en';
  onLaunchSim: (category: ProductType, presetId: string) => void;
  onOpenProduct?: (product: ProductItem) => void;
  onOpenStore?: (seller: string) => void;
  theme?: 'light' | 'dark';
  accountMode?: boolean;
}

type VisitorTab = 'recommendations' | 'favorites' | 'orders' | 'addresses' | 'my-reviews';

export default function DashboardPanels({
  onClose,
  language,
  onLaunchSim,
  onOpenProduct,
  theme = 'dark',
  accountMode = false,
}: DashboardPanelsProps) {
  const {
    user,
    openAuthModal,
    products,
    allProducts,
    interactions,
    addProduct,
    toggleFavorite,
    fetchUsers,
    updateUserRole,
    updateUserProfileAdmin,
    signOut,
    loadInteractions,
  } = useAuth();
  const { unreadCount, unreadAdminChatCount, unreadSellerChatCount, loadMessages, registerChatActivity } = useContactMessages();
  const { myReviews, loadMyReviews, deleteReview } = useReviews();

  const isAdmin = user?.role === 'admin';
  const isSeller = user?.role === 'seller';
  const isManagementUser = isAdmin || isSeller;

  // Management users get dedicated 2-section workspaces; visitors get discovery/favorites tabs.
  const [adminSection, setAdminSection] = useState<AdminManagementSection>('operations');
  const [sellerSection, setSellerSection] = useState<SellerManagementSection>('catalog');
  const [visitorTab, setVisitorTab] = useState<VisitorTab>('favorites');
  const [signOutError, setSignOutError] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // Sync default visitor tab if accountMode changes
  useEffect(() => {
    if (!isManagementUser && accountMode) {
      setVisitorTab('favorites');
    }
  }, [accountMode, isManagementUser]);

  // Activate inbox/chat polling and on-demand messages only when management workspace is open
  useEffect(() => {
    if (!isManagementUser) return;
    registerChatActivity('dashboard', true);
    if (isAdmin) {
      loadMessages();
    }
    return () => {
      registerChatActivity('dashboard', false);
    };
  }, [isManagementUser, isAdmin, loadMessages, registerChatActivity]);

  // Lazy-load user/system interactions when management panel or recommendations tab opens
  useEffect(() => {
    if (isManagementUser || visitorTab === 'recommendations') {
      loadInteractions();
    }
  }, [isManagementUser, visitorTab, loadInteractions]);

  // Lazy-load signed-in customer's own reviews when opening 'my-reviews' tab
  useEffect(() => {
    if (!isManagementUser && visitorTab === 'my-reviews' && user) {
      loadMyReviews(true);
    }
  }, [isManagementUser, visitorTab, user, loadMyReviews]);

  // Hashtag Recommendation states (visitor-only)
  const [selectedHashtags, setSelectedHashtags] = useState<string[]>([]);
  const [hashtagSearchQuery, setHashtagSearchQuery] = useState<string>('');
  const [tagMatchMode, setTagMatchMode] = useState<'any' | 'all'>('any');

  const isFa = language === 'fa';
  // Admin and Seller portals always render on our clean light architectural palette for full readability
  const isLight = isManagementUser ? true : theme === 'light';

  const handleFavGuard = (productId: string) => {
    if (!user) {
      showAppToast({
        type: 'info',
        title: isFa ? 'نیاز به ورود به حساب کاربری' : 'Sign in required',
        message: isFa
          ? 'لطفاً برای نشان کردن آثار ابتدا وارد حساب خود شوید.'
          : 'Please sign in to save artworks to your favorites.',
      });
      return;
    }
    toggleFavorite(productId);
  };

  // Extract all unique hashtags available across products with product count
  const allAppHashtags = React.useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      (p.tags || []).forEach((t) => {
        const cleanTag = t.trim();
        if (cleanTag && !cleanTag.startsWith('collection:')) {
          map.set(cleanTag, (map.get(cleanTag) || 0) + 1);
        }
      });
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [products]);

  const hashtagRecommendedProducts = React.useMemo(() => {
    if (selectedHashtags.length === 0) return products;
    return products.filter((p) => {
      const pTags = (p.tags || []).map((t) => t.toLowerCase().trim());
      return tagMatchMode === 'all'
        ? selectedHashtags.every((st) => pTags.includes(st.toLowerCase().trim()))
        : selectedHashtags.some((st) => pTags.includes(st.toLowerCase().trim()));
    });
  }, [products, selectedHashtags, tagMatchMode]);

  const totalAdminOpsAlerts = unreadCount + unreadAdminChatCount;

  const panelTitle = isAdmin
    ? isFa
      ? 'پنل مدیریت یکپارچه ادمین'
      : 'Admin Management Console'
    : isSeller
      ? isFa
        ? `پنل هنرمند — ${user?.displayName || ''}`
        : `Artist Studio — ${user?.displayName || ''}`
      : accountMode
        ? isFa
          ? 'حساب کاربری و علاقه‌مندی‌ها'
          : 'Account & Favorites'
        : isFa
          ? 'کشف آثار و علاقه‌مندی‌ها'
          : 'Discovery & Favorites';

  return (
    <div
      className={`fixed inset-0 z-[70] flex items-end md:items-center justify-center ${
        accountMode ? 'p-0' : 'p-0 md:p-4'
      } bg-black/55 backdrop-blur-sm overflow-hidden`}
    >
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ type: 'spring', damping: 28, stiffness: 360 }}
        className={`relative w-full ${
          accountMode ? 'h-[100dvh]' : 'max-w-6xl h-[92vh] md:h-[88vh] rounded-t-[2rem] md:rounded-3xl'
        } shadow-2xl flex flex-col overflow-hidden transition-colors duration-300 border ${
          isLight
            ? 'bg-[#F7F4EE] border-[#E2DBD0] text-[#1C1B18]'
            : 'bg-[#141210] border-[#2E2924] text-[#F7F4EE]'
        }`}
        dir={isFa ? 'rtl' : 'ltr'}
      >
        {/* Top Modal Header */}
        <header
          className={`flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b gap-2 shrink-0 ${
            isLight
              ? 'bg-white border-[#E2DBD0] text-[#1C1B18]'
              : 'bg-[#181614] border-[#2E2924] text-[#F7F4EE]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                isAdmin
                  ? 'bg-[#2B2623] text-white border-[#2B2623]'
                  : isSeller
                    ? 'bg-[#EFEAE0] text-[#2B2623] border-[#E2DBD0]'
                    : isLight
                      ? 'bg-[#EFEAE0] text-[#2B2623] border-[#E2DBD0]'
                      : 'bg-[#2B2623] text-[#C4A47C] border-[#2E2924]'
              }`}
            >
              {isAdmin ? (
                <Shield className="w-4 h-4" />
              ) : isSeller ? (
                <Store className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-base font-black truncate">{panelTitle}</h2>
              {isManagementUser && (
                <p className="text-[11px] text-[#6E675F] truncate hidden sm:block">
                  {isAdmin
                    ? isFa
                      ? 'تفکیک‌شده در ۲ بخش تخصصی: عملیات نگارخانه‌ها و ارتباطات | مدیریت کاتالوگ و تایید اثر'
                      : '2 Specialized Sections: Operations & Comms | Catalog & System'
                    : isFa
                      ? 'تفکیک‌شده در ۲ بخش تخصصی: آثار و کاتالوگ | هویت برند، گفت‌وگو با مخاطبان و دیدگاه‌ها'
                      : '2 Specialized Sections: Gallery Catalog | Brand Identity, Collector Chat & Reviews'}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                className={`min-h-10 rounded-xl px-3 text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  isLight
                    ? 'border-[#E2DBD0] bg-[#F7F4EE] text-[#2B2623] hover:border-[#2B2623]'
                    : 'border-[#2E2924] bg-[#221F1C] text-[#EFEAE0] hover:bg-[#2B2623]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isFa ? 'ایمیل و رمز عبور' : 'Email & Password'}</span>
              </button>
            )}
            {accountMode && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    setSignOutError(false);
                    await signOut();
                    onClose();
                  } catch {
                    setSignOutError(true);
                  }
                }}
                className={`min-h-10 rounded-xl px-3 text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  isLight
                    ? 'border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333]/15'
                    : 'border-[#9E3333]/40 bg-[#9E3333]/20 text-[#F7F4EE] hover:bg-[#9E3333]/35'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isFa ? 'خروج' : 'Sign out'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`min-h-10 px-3 sm:px-4 py-1.5 rounded-xl text-xs font-bold transition-colors border inline-flex items-center gap-1.5 cursor-pointer ${
                isLight
                  ? 'border-[#E2DBD0] bg-[#F7F4EE] text-[#1C1B18] hover:border-[#2B2623]'
                  : 'border-[#2E2924] bg-[#221F1C] text-[#EFEAE0] hover:bg-[#2B2623]'
              }`}
            >
              {isFa ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              <span>{isFa ? 'بازگشت به گالری' : 'Back to Gallery'}</span>
            </button>
          </div>
        </header>

        {signOutError && (
          <p role="alert" className="px-6 py-2 text-xs font-bold bg-[#FAEAEA] text-[#9E3333] border-b border-[#9E3333]/25">
            {isFa ? 'خروج از حساب انجام نشد. لطفاً دوباره تلاش کنید.' : 'Could not sign out. Please try again.'}
          </p>
        )}

        {/* Role-Specific Navigation Bar */}
        <div
          className={`shrink-0 px-4 sm:px-6 py-3 border-b ${
            isLight ? 'bg-[#FAF8F4] border-[#E2DBD0]' : 'bg-[#181614] border-[#2E2924]'
          }`}
        >
          {/* ADMIN: Strictly 2 Management Sections (No customer discovery tabs) */}
          {isAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="tablist" aria-label="Admin sections">
              <button
                type="button"
                role="tab"
                aria-selected={adminSection === 'operations'}
                onClick={() => setAdminSection('operations')}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-start transition-colors cursor-pointer ${
                  adminSection === 'operations'
                    ? 'border-[#2B2623] bg-[#2B2623] text-white'
                    : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black flex items-center gap-2">
                    <span>
                      {isFa
                        ? 'بخش ۱: هنرمندان، کاربران و نظارت ارتباطات'
                        : 'Section 1: Artists, Users & Comms Oversight'}
                    </span>
                    {totalAdminOpsAlerts > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                          adminSection === 'operations'
                            ? 'bg-[#9C7A54] text-[#F7F4EE]'
                            : 'bg-[#FAF1E2] text-[#A66E24] border border-[#A66E24]/35'
                        }`}
                      >
                        {totalAdminOpsAlerts}
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 truncate ${
                      adminSection === 'operations' ? 'text-white/80' : 'text-[#6E675F]'
                    }`}
                  >
                    {isFa
                      ? 'تغییر نام نگارخانه، دسته‌های مجاز، قوانین چت، رصد گفت‌وگوها و مدیریت دیدگاه‌ها'
                      : 'Gallery renaming, category access, chat routing, silent oversight & reviews'}
                  </div>
                </div>
                <Users className="w-5 h-5 shrink-0 ms-2" />
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={adminSection === 'catalog'}
                onClick={() => setAdminSection('catalog')}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-start transition-colors cursor-pointer ${
                  adminSection === 'catalog'
                    ? 'border-[#2B2623] bg-[#2B2623] text-white'
                    : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black">
                    {isFa
                      ? 'بخش ۲: تایید آثار، کاتالوگ و تحلیل سامانه'
                      : 'Section 2: Moderation, Catalog & Analytics'}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 truncate ${
                      adminSection === 'catalog' ? 'text-white/80' : 'text-[#6E675F]'
                    }`}
                  >
                    {isFa
                      ? 'صف تایید آثار، ثبت مستقیم اثر، ویرایش کاتالوگ و نگهداری دیتا'
                      : 'Approval queue, direct upload, artwork editing, KPIs & maintenance'}
                  </div>
                </div>
                <Package className="w-5 h-5 shrink-0 ms-2" />
              </button>
            </div>
          )}

          {/* SELLER: Strictly 2 Management Sections (No customer discovery tabs) */}
          {isSeller && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="tablist" aria-label="Seller sections">
              <button
                type="button"
                role="tab"
                aria-selected={sellerSection === 'catalog'}
                onClick={() => setSellerSection('catalog')}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-start transition-colors cursor-pointer ${
                  sellerSection === 'catalog'
                    ? 'border-[#2B2623] bg-[#2B2623] text-white'
                    : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black">
                    {isFa ? 'بخش ۱: آثار و کالکشن‌ها' : 'Section 1: Artworks & Collections'}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 truncate ${
                      sellerSection === 'catalog' ? 'text-white/80' : 'text-[#6E675F]'
                    }`}
                  >
                    {isFa
                      ? 'آمار نمایش و بازخورد، فهرست آثار، ثبت تکی و آپلود گروهی'
                      : 'Catalog KPIs, artwork edits, single & batch uploads'}
                  </div>
                </div>
                <Grid className="w-5 h-5 shrink-0 ms-2" />
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={sellerSection === 'comms'}
                onClick={() => setSellerSection('comms')}
                className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-start transition-colors cursor-pointer ${
                  sellerSection === 'comms'
                    ? 'border-[#2B2623] bg-[#2B2623] text-white'
                    : 'border-[#E2DBD0] bg-white text-[#1C1B18] hover:border-[#9C7A54]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black flex items-center gap-2">
                    <span>
                      {isFa
                        ? 'بخش ۲: هویت برند، گفت‌وگو با مجموعه‌داران و دیدگاه‌ها'
                        : 'Section 2: Brand Profile, Collector Chat & Reviews'}
                    </span>
                    {unreadSellerChatCount > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums ${
                          sellerSection === 'comms'
                            ? 'bg-[#9C7A54] text-[#F7F4EE]'
                            : 'bg-[#FAF1E2] text-[#A66E24] border border-[#A66E24]/35'
                        }`}
                      >
                        {unreadSellerChatCount}
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 truncate ${
                      sellerSection === 'comms' ? 'text-white/80' : 'text-[#6E675F]'
                    }`}
                  >
                    {isFa
                      ? 'لوگو و معرفی نگارخانه (نام قفل‌شده توسط مدیریت)، گفت‌وگوی مجموعه‌داران و دیدگاه‌ها'
                      : 'Logo & bio (name locked by admin), collector inbox & artwork reviews'}
                  </div>
                </div>
                <MessageSquare className="w-5 h-5 shrink-0 ms-2" />
              </button>
            </div>
          )}

          {/* VISITOR / GUEST: Customer Favorites, Hashtags & Reviews Tabs */}
          {!isManagementUser && (
            <TouchScrollContainer className="gap-2 p-0.5">
              <button
                type="button"
                onClick={() => setVisitorTab('favorites')}
                className={`shrink-0 min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border cursor-pointer select-none ${
                  visitorTab === 'favorites'
                    ? 'bg-[#2B2623] text-white border-[#2B2623]'
                    : isLight
                      ? 'bg-white text-[#6E675F] border-[#E2DBD0] hover:border-[#2B2623]'
                      : 'text-[#D6CEC1] border-[#2E2924] hover:bg-[#221F1C]'
                }`}
              >
                <FolderHeart className="w-4 h-4 shrink-0" />
                <span>{isFa ? 'مورد علاقه‌های من' : 'My Favorites'}</span>
              </button>

              <button
                type="button"
                onClick={() => setVisitorTab('recommendations')}
                className={`shrink-0 min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border cursor-pointer select-none ${
                  visitorTab === 'recommendations'
                    ? 'bg-[#2B2623] text-white border-[#2B2623]'
                    : isLight
                      ? 'bg-white text-[#6E675F] border-[#E2DBD0] hover:border-[#2B2623]'
                      : 'text-[#D6CEC1] border-[#2E2924] hover:bg-[#221F1C]'
                }`}
              >
                <Tag className="w-4 h-4 shrink-0" />
                <span>{isFa ? 'پیشنهادها بر اساس هشتگ' : 'Hashtag Discovery'}</span>
              </button>

              <button
                type="button"
                onClick={() => setVisitorTab('orders')}
                className={`shrink-0 min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border cursor-pointer select-none ${
                  visitorTab === 'orders'
                    ? 'bg-[#2B2623] text-white border-[#2B2623]'
                    : isLight
                      ? 'bg-white text-[#6E675F] border-[#E2DBD0] hover:border-[#2B2623]'
                      : 'text-[#D6CEC1] border-[#2E2924] hover:bg-[#221F1C]'
                }`}
              >
                <Truck className="w-4 h-4 shrink-0" />
                <span>{isFa ? 'پیگیری درخواست‌ها و مرجوعی' : 'Acquisitions & Returns'}</span>
              </button>

              <button
                type="button"
                onClick={() => setVisitorTab('addresses')}
                className={`shrink-0 min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border cursor-pointer select-none ${
                  visitorTab === 'addresses'
                    ? 'bg-[#2B2623] text-white border-[#2B2623]'
                    : isLight
                      ? 'bg-white text-[#6E675F] border-[#E2DBD0] hover:border-[#2B2623]'
                      : 'text-[#D6CEC1] border-[#2E2924] hover:bg-[#221F1C]'
                }`}
              >
                <MapPin className="w-4 h-4 shrink-0" />
                <span>{isFa ? 'دفترچه آدرس‌ها' : 'Address Book'}</span>
              </button>

              <button
                type="button"
                onClick={() => setVisitorTab('my-reviews')}
                className={`shrink-0 min-h-10 px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 border cursor-pointer select-none ${
                  visitorTab === 'my-reviews'
                    ? 'bg-[#2B2623] text-white border-[#2B2623]'
                    : isLight
                      ? 'bg-white text-[#6E675F] border-[#E2DBD0] hover:border-[#2B2623]'
                      : 'text-[#D6CEC1] border-[#2E2924] hover:bg-[#221F1C]'
                }`}
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>{isFa ? 'دیدگاه‌ها و پرسش‌های من' : 'My Reviews & Q&A'}</span>
              </button>
            </TouchScrollContainer>
          )}
        </div>

        {/* Main Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 pb-28 scrollbar-thin">
          <AnimatePresence mode="wait">
            {/* ADMIN PANEL (2 Sections) */}
            {isAdmin && (
              <motion.div
                key={`admin-${adminSection}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <Suspense fallback={<div role="status" className="py-16 text-center text-sm text-[#6E675F]">{isFa ? 'در حال بارگذاری پنل مدیریت...' : 'Loading admin workspace...'}</div>}>
                  <AdminPanel
                    isFa={isFa}
                    products={allProducts}
                    interactions={interactions}
                    onLaunch={onLaunchSim}
                    onOpenProduct={onOpenProduct}
                    fetchUsers={fetchUsers}
                    updateUserRole={updateUserRole}
                    updateUserProfileAdmin={updateUserProfileAdmin}
                    section={adminSection}
                    onSectionChange={setAdminSection}
                  />
                </Suspense>
              </motion.div>
            )}

            {/* SELLER PANEL (2 Sections) */}
            {isSeller && (
              <motion.div
                key={`seller-${sellerSection}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <Suspense fallback={<div role="status" className="py-16 text-center text-sm text-[#6E675F]">{isFa ? 'در حال بارگذاری پنل هنرمند...' : 'Loading gallery workspace...'}</div>}>
                  <SellerPanel
                    isFa={isFa}
                    products={allProducts}
                    interactions={interactions}
                    onAdd={addProduct}
                    onLaunch={onLaunchSim}
                    onOpenProduct={onOpenProduct}
                    section={sellerSection}
                    onSectionChange={setSellerSection}
                  />
                </Suspense>
              </motion.div>
            )}

            {/* VISITOR: HASHTAG RECOMMENDATIONS */}
            {!isManagementUser && visitorTab === 'recommendations' && (
              <motion.div
                key="visitor-rec"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-6"
              >
                <div
                  className={`p-5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                    isLight
                      ? 'bg-[#EFE5D8] border-[#E2DBD0] text-[#1C1B18]'
                      : 'bg-[#221F1C] border-[#2E2924] text-[#F7F4EE]'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Tag className="w-5 h-5 text-[#9C7A54] shrink-0" />
                      <h3 className="text-base sm:text-lg font-black">
                        {isFa ? 'پیشنهادهای هوشمند بر اساس هشتگ‌ها' : 'Hashtag-Based Recommendations'}
                      </h3>
                    </div>
                    <p className={`text-xs leading-relaxed ${isLight ? 'text-[#6E675F]' : 'text-[#D6CEC1]'}`}>
                      {isFa
                        ? 'هشتگ‌های دلخواه خود را انتخاب کنید تا تمام آثار مرتبط نمایش داده شوند.'
                        : 'Select hashtags below to filter and discover matching artworks.'}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-white text-[#2B2623] border border-[#E2DBD0] text-xs font-bold tabular-nums shrink-0">
                    {isFa ? `${selectedHashtags.length} هشتگ فعال` : `${selectedHashtags.length} Active`}
                  </span>
                </div>

                {/* Selected Hashtags */}
                <div
                  className={`p-4 rounded-2xl border space-y-3 ${
                    isLight ? 'bg-white border-[#E2DBD0]' : 'bg-[#181614] border-[#2E2924]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E2DBD0]">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <Tag className="w-4 h-4 text-[#9C7A54]" />
                      <span>{isFa ? 'هشتگ‌های انتخابی شما:' : 'Selected Hashtags:'}</span>
                    </span>

                    {selectedHashtags.length > 0 && (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 p-0.5 rounded-lg border border-[#E2DBD0] bg-[#F7F4EE] text-[11px] font-bold">
                          <button
                            type="button"
                            onClick={() => setTagMatchMode('any')}
                            className={`px-2 py-0.5 rounded-md cursor-pointer ${
                              tagMatchMode === 'any' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F]'
                            }`}
                          >
                            {isFa ? 'حداقل یکی (یا)' : 'Any (OR)'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setTagMatchMode('all')}
                            className={`px-2 py-0.5 rounded-md cursor-pointer ${
                              tagMatchMode === 'all' ? 'bg-[#2B2623] text-white' : 'text-[#6E675F]'
                            }`}
                          >
                            {isFa ? 'همه موارد (و)' : 'All (AND)'}
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setSelectedHashtags([])}
                          className="text-xs font-bold text-[#9E3333] hover:underline px-2 py-1 cursor-pointer"
                        >
                          {isFa ? 'پاک کردن همه' : 'Clear All'}
                        </button>
                      </div>
                    )}
                  </div>

                  {selectedHashtags.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedHashtags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#2B2623] text-white"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedHashtags((prev) => prev.filter((t) => t !== tag))}
                            aria-label={isFa ? `حذف هشتگ ${tag}` : `Remove hashtag ${tag}`}
                            className="hover:text-[#EFE5D8] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#6E675F] py-3 text-center">
                      {isFa
                        ? 'هنوز هشتگی انتخاب نکرده‌اید. روی هشتگ‌های زیر کلیک کنید.'
                        : 'No hashtags selected yet. Click any hashtag below.'}
                    </p>
                  )}
                </div>

                {/* Available Hashtags */}
                <div
                  className={`p-4 rounded-2xl border space-y-3 ${
                    isLight ? 'bg-white border-[#E2DBD0]' : 'bg-[#181614] border-[#2E2924]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                    <span className="text-xs font-bold">
                      {isFa ? 'هشتگ‌های موجود در گالری:' : 'Available Gallery Hashtags:'}
                    </span>
                    <div className="relative max-w-xs">
                      <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#6E675F]" />
                      <input
                        type="text"
                        value={hashtagSearchQuery}
                        onChange={(e) => setHashtagSearchQuery(e.target.value)}
                        placeholder={isFa ? 'جستجو در هشتگ‌ها...' : 'Search hashtags...'}
                        className={`w-full min-h-9 ps-8 pe-3 py-1.5 rounded-xl text-xs border focus:outline-none ${
                          isLight
                            ? 'bg-[#F7F4EE] border-[#E2DBD0] text-[#1C1B18]'
                            : 'bg-[#221F1C] border-[#2E2924] text-[#F7F4EE]'
                        }`}
                        dir={isFa ? 'rtl' : 'ltr'}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 max-h-48 overflow-y-auto pt-1">
                    {allAppHashtags
                      .filter(
                        ([tag]) =>
                          hashtagSearchQuery === '' ||
                          tag.toLowerCase().includes(hashtagSearchQuery.toLowerCase())
                      )
                      .map(([tag, count]) => {
                        const isSelected = selectedHashtags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => {
                              setSelectedHashtags((prev) =>
                                isSelected ? prev.filter((t) => t !== tag) : [...prev, tag]
                              );
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all border flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? 'bg-[#2B2623] text-white border-[#2B2623]'
                                : isLight
                                  ? 'bg-[#F7F4EE] hover:bg-[#EFEAE0] text-[#6E675F] border-[#E2DBD0]'
                                  : 'bg-[#221F1C] hover:bg-[#2B2623] text-[#D6CEC1] border-[#2E2924]'
                            }`}
                          >
                            <span>#{tag}</span>
                            <span className="text-[10px] opacity-75 tabular-nums">{count}</span>
                            {isSelected ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Matching Products */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-[#6E675F] tabular-nums">
                    {isFa
                      ? `آثار پیشنهادی (${hashtagRecommendedProducts.length} اثر)`
                      : `Recommended Artworks (${hashtagRecommendedProducts.length} items)`}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {hashtagRecommendedProducts.length > 0 ? (
                      hashtagRecommendedProducts.map((prod, pIdx) => (
                        <ProductCard
                          key={`${prod.id}-${pIdx}`}
                          product={prod}
                          isFa={isFa}
                          isLight={isLight}
                          onLaunch={onLaunchSim}
                          onFavToggle={handleFavGuard}
                          isFav={user?.favorites.includes(prod.id) || false}
                        />
                      ))
                    ) : (
                      <div className="col-span-full py-12 text-center space-y-3">
                        <Tag className="w-10 h-10 text-[#8A8177] mx-auto" />
                        <p className="text-xs text-[#6E675F]">
                          {isFa
                            ? 'هیچ اثری با ترکیب هشتگ‌های انتخاب‌شده یافت نشد.'
                            : 'No artworks match the selected hashtags.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setSelectedHashtags([])}
                          className="px-4 py-2 rounded-xl text-xs font-bold bg-[#2B2623] text-white cursor-pointer"
                        >
                          {isFa ? 'مشاهده همه آثار' : 'Show All Artworks'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* VISITOR: FAVORITES */}
            {!isManagementUser && visitorTab === 'favorites' && (
              <motion.div
                key="visitor-fav"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <h3 className="text-base font-black">
                    {isFa ? 'آثار نشان‌شده شما' : 'Your Bookmarked Artworks'}
                  </h3>
                  <p className="text-xs text-[#6E675F]">
                    {isFa
                      ? 'دسترسی سریع به آثار هنری مورد علاقه برای مشاهده و مقایسه.'
                      : 'Quick shortcuts to all your saved artworks.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {products.filter((p) => user?.favorites.includes(p.id)).length > 0 ? (
                    products
                      .filter((p) => user?.favorites.includes(p.id))
                      .map((prod, pIdx) => (
                        <ProductCard
                          key={`${prod.id}-${pIdx}`}
                          product={prod}
                          isFa={isFa}
                          isLight={isLight}
                          onLaunch={onLaunchSim}
                          onFavToggle={handleFavGuard}
                          isFav={true}
                        />
                      ))
                  ) : (
                    <div className="col-span-full py-12 text-center space-y-3">
                      <Heart className="w-12 h-12 text-[#8A8177] mx-auto" />
                      <p className="text-sm text-[#6E675F]">
                        {isFa
                          ? 'لیست علاقه‌مندی‌های شما در حال حاضر خالی است.'
                          : 'No bookmarked items in your list yet.'}
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}

            {/* VISITOR: ORDERS & RETURNS */}
            {!isManagementUser && visitorTab === 'orders' && (
              <motion.div
                key="visitor-orders"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <BuyerOrdersPanel language={language} />
              </motion.div>
            )}

            {/* VISITOR: ADDRESS BOOK */}
            {!isManagementUser && visitorTab === 'addresses' && (
              <motion.div
                key="visitor-addresses"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <AddressBookPanel language={language} />
              </motion.div>
            )}

            {/* VISITOR: MY REVIEWS (View status & Delete-only) */}
            {!isManagementUser && visitorTab === 'my-reviews' && (
              <motion.div
                key="visitor-my-reviews"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <h3 className="text-base font-black">
                    {isFa ? 'نظرات ثبت‌شده من' : 'My Submitted Reviews'}
                  </h3>
                  <p className="text-xs text-[#6E675F]">
                    {isFa
                      ? 'مشاهده وضعیت تایید و مدیریت نظرات ثبت‌شده شما برای آثار (تنها امکان حذف نظر وجود دارد).'
                      : 'Track approval status and delete your submitted artwork reviews.'}
                  </p>
                </div>

                {!user ? (
                  <div className="rounded-2xl border border-dashed border-[#E2DBD0] bg-white p-8 text-center space-y-3">
                    <MessageSquare className="w-10 h-10 text-[#8A8177] mx-auto" />
                    <p className="text-xs text-[#6E675F]">
                      {isFa
                        ? 'برای مشاهده یا حذف دیدگاه‌های ثبت‌شده خود ابتدا وارد حساب کاربری شوید.'
                        : 'Please sign in to view your reviews.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => openAuthModal(isFa ? 'برای مشاهده دیدگاه‌های خود وارد شوید.' : 'Please sign in.')}
                      className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#2B2623] px-4 py-2 text-xs font-bold text-white hover:bg-[#171412] transition cursor-pointer"
                    >
                      {isFa ? 'ورود / ثبت‌نام' : 'Sign In'}
                    </button>
                  </div>
                ) : myReviews.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E2DBD0] bg-white py-12 text-center space-y-3">
                    <MessageSquare className="w-11 h-11 text-[#8A8177] mx-auto" />
                    <p className="text-sm text-[#6E675F]">
                      {isFa ? 'شما هنوز دیدگاهی برای آثار ثبت نکرده‌اید.' : 'You have not posted any reviews yet.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myReviews.map((rev) => {
                      const status = rev.moderationStatus || 'approved';
                      const matchedProd = allProducts.find((p) => p.id === rev.productId);
                      const prodImg = rev.productImageUrl || matchedProd?.imageUrl;
                      return (
                        <div
                          key={rev.id}
                          className="rounded-2xl border border-[#E2DBD0] bg-white p-4 space-y-3 text-[#1C1B18]"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {prodImg ? (
                                <img
                                  src={prodImg}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="h-12 w-12 shrink-0 rounded-xl border border-[#E2DBD0] object-cover"
                                />
                              ) : (
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E2DBD0] bg-[#EFEAE0] text-[#2B2623]">
                                  <Package className="w-5 h-5" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => matchedProd && onOpenProduct?.(matchedProd)}
                                  className={`text-start text-sm font-black text-[#1C1B18] truncate block max-w-full ${
                                    matchedProd ? 'hover:text-[#9C7A54] hover:underline cursor-pointer' : ''
                                  }`}
                                >
                                  {rev.productTitle || matchedProd?.titleFa || (isFa ? 'اثر هنری' : 'Artwork')}
                                </button>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#6E675F]">
                                  <span className="inline-flex items-center gap-0.5 text-[#9C7A54] font-bold">
                                    {[1, 2, 3, 4, 5].map((s) => (
                                      <Star
                                        key={s}
                                        className={`w-3.5 h-3.5 ${
                                          s <= rev.rating
                                            ? 'fill-[#9C7A54] text-[#9C7A54]'
                                            : 'text-[#E2DBD0]'
                                        }`}
                                      />
                                    ))}
                                  </span>
                                  <span>·</span>
                                  <span className="tabular-nums">
                                    {new Date(rev.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                  status === 'approved'
                                    ? 'bg-[#E8F2EC] text-[#2F684E]'
                                    : status === 'rejected'
                                    ? 'bg-[#FAEAEA] text-[#9E3333]'
                                    : 'bg-[#FAF1E2] text-[#A66E24]'
                                }`}
                              >
                                {status === 'approved' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : status === 'rejected' ? (
                                  <XCircle className="w-3.5 h-3.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {status === 'approved'
                                    ? isFa
                                      ? 'تایید و منتشر شده'
                                      : 'Approved'
                                    : status === 'rejected'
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
                                onClick={async () => {
                                  const confirmed = await requestAppConfirm({
                                    title: isFa ? 'حذف دیدگاه' : 'Delete Review',
                                    message: isFa
                                      ? 'آیا از حذف این دیدگاه اطمینان دارید؟'
                                      : 'Are you sure you want to delete this review?',
                                    confirmLabel: isFa ? 'حذف' : 'Delete',
                                    cancelLabel: isFa ? 'انصراف' : 'Cancel',
                                    isDanger: true,
                                    isFa,
                                  });
                                  if (!confirmed) return;
                                  try {
                                    await deleteReview(rev.id);
                                    showAppToast({
                                      type: 'success',
                                      title: isFa ? 'دیدگاه شما با موفقیت حذف شد.' : 'Review deleted.',
                                    });
                                  } catch (err: any) {
                                    showAppToast({
                                      type: 'error',
                                      title: isFa ? 'خطا در حذف دیدگاه' : 'Delete error',
                                      message: err.message,
                                    });
                                  }
                                }}
                                aria-label={isFa ? 'حذف دیدگاه' : 'Delete review'}
                                title={isFa ? 'حذف دیدگاه' : 'Delete review'}
                                className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] px-2.5 py-1.5 text-xs font-bold text-[#9E3333] hover:bg-[#9E3333] hover:text-[#F7F4EE] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{isFa ? 'حذف' : 'Delete'}</span>
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-[#1C1B18] leading-relaxed bg-[#FAF8F4] rounded-xl p-3 border border-[#E2DBD0]">
                            {rev.comment}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
                <BuyerQuestionsList language={language} onOpenProduct={onOpenProduct} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {showPasswordModal && user && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl bg-[#F7F4EE] border border-[#E2DBD0] shadow-2xl p-5 sm:p-6 text-[#1C1B18] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#2B2623]" />
                <h3 className="text-sm font-black">
                  {isFa ? 'تنظیمات ایمیل، تغییر رمز و امنیت حساب' : 'Email, Password & Account Security'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                aria-label={isFa ? 'بستن' : 'Close'}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white border border-[#E2DBD0] text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <AccountEmailForm language={language} />
            <ChangePasswordForm language={language} />
          </div>
        </div>
      )}
    </div>
  );
}
