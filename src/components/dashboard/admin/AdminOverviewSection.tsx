import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  HelpCircle,
  Mail,
  MessageSquare,
  Package,
  ShoppingBag,
  Store,
  Users,
} from 'lucide-react';
import type { AdminTabKey } from '../../../utils/adminNav';

interface AdminOverviewSectionProps {
  isFa: boolean;
  totalProducts: number;
  pendingProductsCount: number;
  sellersCount: number;
  usersCount: number;
  unreadMessagesCount: number;
  unreadChatCount: number;
  pendingQuestionsCount: number;
  onJumpToTab: (key: AdminTabKey) => void;
}

export default function AdminOverviewSection({
  isFa,
  totalProducts,
  pendingProductsCount,
  sellersCount,
  usersCount,
  unreadMessagesCount,
  unreadChatCount,
  pendingQuestionsCount,
  onJumpToTab,
}: AdminOverviewSectionProps) {
  const ArrowIcon = isFa ? ArrowLeft : ArrowRight;

  const actionQueue = [
    {
      key: 'moderation' as AdminTabKey,
      label: isFa ? 'آثار در انتظار تایید' : 'Pending Artworks',
      count: pendingProductsCount,
      icon: Clock,
      urgent: pendingProductsCount > 0,
    },
    {
      key: 'messages' as AdminTabKey,
      label: isFa ? 'پیام‌های خوانده‌نشده فرم تماس' : 'Unread Contact Messages',
      count: unreadMessagesCount,
      icon: Mail,
      urgent: unreadMessagesCount > 0,
    },
    {
      key: 'messages' as AdminTabKey,
      label: isFa ? 'چت‌های منتظر پاسخ' : 'Unread Live Chats',
      count: unreadChatCount,
      icon: MessageSquare,
      urgent: unreadChatCount > 0,
    },
    {
      key: 'questions' as AdminTabKey,
      label: isFa ? 'پرسش‌های بی‌پاسخ کاربران' : 'Pending Questions',
      count: pendingQuestionsCount,
      icon: HelpCircle,
      urgent: pendingQuestionsCount > 0,
    },
  ];

  return (
    <div className="space-y-5" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="space-y-1">
        <h3 className="text-base sm:text-lg font-black text-[#1C1B18]">
          {isFa ? 'نمای کلی مدیریت و کارهای نیازمند اقدام' : 'Management Overview & Action Queue'}
        </h3>
        <p className="text-xs text-[#6E675F]">
          {isFa
            ? 'از این صفحه وضعیت کل گالری را ببینید و با یک کلیک وارد بخش مورد نظر شوید.'
            : 'Monitor gallery health and jump directly to pending moderation or support tasks.'}
        </p>
      </div>

      {/* Action Needed Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        {actionQueue.map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={`${item.key}-${idx}`}
              type="button"
              onClick={() => onJumpToTab(item.key)}
              className={`rounded-2xl border p-4 text-start transition cursor-pointer flex flex-col justify-between gap-3 ${
                item.urgent
                  ? 'border-[#A66E24]/45 bg-[#FAF1E2] hover:border-[#A66E24]'
                  : 'border-[#E2DBD0] bg-white hover:border-[#9C7A54]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    item.urgent ? 'bg-[#A66E24] text-white' : 'bg-[#EFEAE0] text-[#2B2623]'
                  }`}
                >
                  <Icon size={17} />
                </span>
                <span className="text-2xl font-black text-[#1C1B18]">
                  {item.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#2B2623]">
                <span>{item.label}</span>
                <ArrowIcon size={14} className="shrink-0 opacity-70" />
              </div>
            </button>
          );
        })}
      </div>

      {/* KPI Snapshot */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
        <button
          type="button"
          onClick={() => onJumpToTab('catalog')}
          className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-start hover:border-[#9C7A54] transition cursor-pointer"
        >
          <p className="text-xs font-bold text-[#6E675F] inline-flex items-center gap-1.5">
            <Package size={14} className="text-[#9C7A54]" />
            <span>{isFa ? 'کل آثار کاتالوگ' : 'Total Artworks'}</span>
          </p>
          <p className="mt-2 text-2xl font-black text-[#1C1B18]">
            {totalProducts.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('sellers')}
          className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-start hover:border-[#9C7A54] transition cursor-pointer"
        >
          <p className="text-xs font-bold text-[#6E675F] inline-flex items-center gap-1.5">
            <Store size={14} className="text-[#9C7A54]" />
            <span>{isFa ? 'هنرمندان / نگارخانه‌ها' : 'Artists / Studios'}</span>
          </p>
          <p className="mt-2 text-2xl font-black text-[#1C1B18]">
            {sellersCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('users')}
          className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-start hover:border-[#9C7A54] transition cursor-pointer"
        >
          <p className="text-xs font-bold text-[#6E675F] inline-flex items-center gap-1.5">
            <Users size={14} className="text-[#9C7A54]" />
            <span>{isFa ? 'کل کاربران' : 'Total Users'}</span>
          </p>
          <p className="mt-2 text-2xl font-black text-[#1C1B18]">
            {usersCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onJumpToTab('orders')}
          className="rounded-2xl border border-[#E2DBD0] bg-white p-4 text-start hover:border-[#9C7A54] transition cursor-pointer"
        >
          <p className="text-xs font-bold text-[#6E675F] inline-flex items-center gap-1.5">
            <ShoppingBag size={14} className="text-[#9C7A54]" />
            <span>{isFa ? 'مدیریت سفارش‌ها' : 'Manage Orders'}</span>
          </p>
          <p className="mt-2 text-xs font-bold text-[#9C7A54]">
            {isFa ? 'مشاهده وضعیت و پیگیری ←' : 'View & track →'}
          </p>
        </button>
      </div>
    </div>
  );
}
