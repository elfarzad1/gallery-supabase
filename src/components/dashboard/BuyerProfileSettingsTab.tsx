import React from 'react';
import { Bell, Heart, KeyRound, Mail, MapPin, ShieldCheck, UserRound } from 'lucide-react';
import type { UserProfile } from '../../types/database';
import AccountEmailForm from '../AccountEmailForm';
import ChangePasswordForm from '../ChangePasswordForm';

interface BuyerProfileSettingsTabProps {
  user: UserProfile;
  language: 'fa' | 'en';
  favoritesCount: number;
  reviewsCount: number;
}

export default function BuyerProfileSettingsTab({
  user,
  language,
  favoritesCount,
  reviewsCount,
}: BuyerProfileSettingsTabProps) {
  const isFa = language === 'fa';
  const visibleEmail = user.email && !user.email.endsWith('@otp.npv.local') ? user.email : null;

  return (
    <div className="space-y-6" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="space-y-1">
        <h3 className="text-base font-black text-[#1C1B18]">
          {isFa ? 'پروفایل و تنظیمات حساب' : 'Profile & Account Settings'}
        </h3>
        <p className="text-xs text-[#6E675F]">
          {isFa
            ? 'اطلاعات حساب کاربری، ایمیل، رمز عبور و خلاصه فعالیت‌های شما در یک جا.'
            : 'Manage your profile details, email, password, and gallery activity in one place.'}
        </p>
      </div>

      {/* Summary Card */}
      <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#EFE5D8] border border-[#D6CEC1] text-[#7D5F3E]">
            {user.companyLogo ? (
              <img
                src={user.companyLogo}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="h-full w-full rounded-2xl object-cover"
              />
            ) : (
              <UserRound size={26} />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h4 className="text-sm sm:text-base font-black text-[#1C1B18] truncate">
              {user.displayName || (isFa ? 'مجموعه‌دار گالری' : 'Gallery Collector')}
            </h4>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6E675F]">
              {visibleEmail && (
                <span className="inline-flex items-center gap-1.5" dir="ltr">
                  <Mail size={13} className="text-[#9C7A54]" />
                  <span>{visibleEmail}</span>
                </span>
              )}
              {user.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={13} className="text-[#9C7A54]" />
                  <span>{user.location}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-[#2F684E] font-bold">
                <ShieldCheck size={13} />
                <span>{isFa ? 'حساب مجموعه‌دار فعال' : 'Active Collector Account'}</span>
              </span>
            </div>
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3 border-t border-[#E2DBD0] pt-4 text-xs tabular-nums">
          <div className="rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] p-3">
            <dt className="flex items-center gap-1.5 text-[#6E675F]">
              <Heart size={13} className="text-[#9C7A54]" />
              <span>{isFa ? 'آثار نشان‌شده' : 'Saved Works'}</span>
            </dt>
            <dd className="mt-1.5 text-lg font-black text-[#1C1B18]">
              {favoritesCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </dd>
          </div>
          <div className="rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] p-3">
            <dt className="flex items-center gap-1.5 text-[#6E675F]">
              <Bell size={13} className="text-[#9C7A54]" />
              <span>{isFa ? 'دیدگاه‌های ثبت‌شده' : 'Posted Reviews'}</span>
            </dt>
            <dd className="mt-1.5 text-lg font-black text-[#1C1B18]">
              {reviewsCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] p-3">
            <dt className="flex items-center gap-1.5 text-[#6E675F]">
              <KeyRound size={13} className="text-[#9C7A54]" />
              <span>{isFa ? 'وضعیت امنیت' : 'Account Security'}</span>
            </dt>
            <dd className="mt-1.5 text-sm font-black text-[#2F684E]">
              {isFa ? 'ورود ایمن با رمز' : 'Password Protected'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Email & Password Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
          <h4 className="text-sm font-black text-[#1C1B18]">
            {isFa ? 'تنظیمات ایمیل حساب' : 'Account Email'}
          </h4>
          <AccountEmailForm language={language} />
        </section>

        <section className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
          <h4 className="text-sm font-black text-[#1C1B18]">
            {isFa ? 'تغییر رمز عبور' : 'Change Password'}
          </h4>
          <ChangePasswordForm language={language} />
        </section>
      </div>
    </div>
  );
}
