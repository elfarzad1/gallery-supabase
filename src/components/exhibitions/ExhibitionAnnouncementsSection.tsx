import React, { useEffect, useState } from 'react';
import { CalendarDays, Clock, Lock, Sparkles, Ticket, Users } from 'lucide-react';
import type { Language } from '../../types';
import { formatExhibitionPhaseFa } from '../../utils/exhibitionRules';
import ExhibitionViewerModal from './ExhibitionViewerModal';

export interface PublicExhibitionCard {
  id: string;
  sellerId: string;
  sellerName: string;
  titleFa: string;
  summaryFa: string;
  artStyle: string;
  coverUrl: string;
  startsAt: number;
  endsAt: number;
  hasPaintings: boolean;
  hasSculptures: boolean;
  enableWatermark: boolean;
  ticketPrice: number;
  ticketValidityHours: number | null;
  phase: 'upcoming' | 'live' | 'ended';
  approvedItemCount: number;
  owners: string[];
  viewerHasAccess: boolean;
  viewerTicketExpiresAt: number | null;
}

interface ExhibitionAnnouncementsSectionProps {
  language?: Language;
  standalone?: boolean;
}

function formatDateFa(ms: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export default function ExhibitionAnnouncementsSection({
  language = 'fa',
  standalone = false,
}: ExhibitionAnnouncementsSectionProps) {
  const isFa = language === 'fa';
  const [exhibitions, setExhibitions] = useState<PublicExhibitionCard[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/exhibitions/public', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : { exhibitions: [] }))
      .then((data) => {
        if (active && Array.isArray(data?.exhibitions)) {
          setExhibitions(data.exhibitions);
        }
      })
      .catch(() => {
        if (active) setExhibitions([]);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  if (exhibitions.length === 0 && !standalone) return null;

  return (
    <section
      id="exhibitions"
      aria-label={isFa ? 'اعلانات نمایشگاه‌های فعال' : 'Active Exhibitions'}
      className="mx-auto max-w-7xl px-5 py-10 sm:px-10 sm:py-14"
    >
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-[#E2DBD0] pb-4">
        <div>
          <p
            dir="ltr"
            className={`mb-2 text-[10px] font-bold tracking-[0.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}
          >
            EXHIBITION HALL
          </p>
          <h2 className="flex items-center gap-2 text-2xl font-black text-[#1C1B18] sm:text-3xl">
            <Sparkles className="h-5 w-5 text-[#9C7A54]" />
            <span>{isFa ? 'اعلانات نمایشگاه‌ها' : 'Scheduled Exhibitions'}</span>
          </h2>
          <p className="mt-2 text-xs leading-6 text-[#6E675F]">
            {isFa
              ? 'رویدادهای هنری تاییدشده با امکان بازدید زمان‌بندی‌شده، اطلاعات صاحبان آثار و مشاهده ایمن در فضای واقعی.'
              : 'Curated exhibitions with scheduled access, artwork owners, and protected true-scale viewing.'}
          </p>
        </div>
        <span className="text-xs font-bold text-[#6E675F] tabular-nums">
          {isFa
            ? `${exhibitions.length.toLocaleString('fa-IR')} نمایشگاه فعال / پیش‌رو`
            : `${exhibitions.length} active or upcoming`}
        </span>
      </div>

      {exhibitions.length === 0 ? (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white px-6 py-16 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] text-[#9C7A54]">
            <CalendarDays className="h-6 w-6" />
          </div>
          <h3 className="text-base font-black text-[#1C1B18]">
            {!loaded
              ? isFa
                ? 'در حال دریافت فهرست نمایشگاه‌ها...'
                : 'Loading exhibitions...'
              : isFa
              ? 'در حال حاضر نمایشگاه زمان‌بندی‌شده‌ای فعال نیست'
              : 'No scheduled exhibitions are currently active'}
          </h3>
          {loaded && (
            <p className="mx-auto max-w-md text-xs leading-7 text-[#6E675F]">
              {isFa
                ? 'نمایشگاه‌های تاییدشده هنرمندان پس از بررسی مدیریت بلافاصله در این صفحه و در اعلانات صفحه نخست قرار می‌گیرند. هنرمندان می‌توانند از پنل کاربری خود درخواست برگزاری نمایشگاه ثبت کنند.'
                : 'Approved artist exhibitions appear here and in the homepage announcements strip. Artists can submit exhibition requests from their studio dashboard.'}
            </p>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {exhibitions.map((ex) => {
          const isPaid = ex.ticketPrice > 0;
          const phaseText = isFa
            ? formatExhibitionPhaseFa(ex.phase)
            : ex.phase === 'live'
            ? 'Live Now'
            : 'Upcoming';

          return (
            <article
              key={ex.id}
              onClick={() => setSelectedId(ex.id)}
              onContextMenu={(e) => e.preventDefault()}
              className="group cursor-pointer overflow-hidden rounded-2xl border border-[#E2DBD0] bg-white transition hover:border-[#9C7A54]"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-[#EFEBE3]">
                <img
                  src={ex.coverUrl}
                  alt={ex.titleFa}
                  draggable={false}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] select-none"
                />
                <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                  <span
                    className={`rounded-md px-2.5 py-1 text-[10px] font-black ${
                      ex.phase === 'live'
                        ? 'bg-[#2B2623] text-[#FAF8F4]'
                        : 'bg-white/95 text-[#1C1B18] border border-[#E2DBD0]'
                    }`}
                  >
                    {phaseText}
                  </span>
                  <span className="rounded-md bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#7D5F3E] border border-[#E2DBD0]">
                    {ex.artStyle}
                  </span>
                </div>
              </div>

              <div className="space-y-3 p-4">
                <div>
                  <h3 className="line-clamp-1 text-base font-black text-[#1C1B18]">{ex.titleFa}</h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-6 text-[#6E675F]">{ex.summaryFa}</p>
                </div>

                <div className="space-y-1.5 border-t border-[#F0EBE2] pt-3 text-[11px] text-[#6E675F]">
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 shrink-0 text-[#9C7A54]" />
                    <span className="truncate">
                      {isFa ? 'صاحبان آثار: ' : 'Owners: '}
                      <strong className="font-bold text-[#1C1B18]">
                        {ex.owners.length > 0 ? ex.owners.slice(0, 3).join('، ') : ex.sellerName}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#9C7A54]" />
                    <span className="tabular-nums">
                      {isFa
                        ? `${formatDateFa(ex.startsAt)} تا ${formatDateFa(ex.endsAt)}`
                        : `${new Date(ex.startsAt).toLocaleDateString()} – ${new Date(ex.endsAt).toLocaleDateString()}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-bold text-[#1C1B18] tabular-nums">
                      {isFa
                        ? `${ex.approvedItemCount.toLocaleString('fa-IR')} اثر`
                        : `${ex.approvedItemCount} artworks`}
                      {ex.hasSculptures ? (isFa ? ' · شامل مجسمه' : ' · incl. sculpture') : ''}
                    </span>
                    {isPaid ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#EFE5D8] px-2 py-0.5 text-[10px] font-black text-[#7D5F3E] tabular-nums">
                        {ex.viewerHasAccess ? <Ticket className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                        <span>
                          {isFa
                            ? `${ex.ticketPrice.toLocaleString('fa-IR')} تومان`
                            : `${ex.ticketPrice.toLocaleString()} T`}
                        </span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-700">
                        {isFa ? 'ورود رایگان' : 'Free Entry'}
                      </span>
                    )}
                  </div>
                  {isPaid && ex.ticketValidityHours != null && (
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#6E675F]">
                      <Clock className="h-3 w-3 text-[#9C7A54]" />
                      <span>
                        {isFa
                          ? `اعتبار هر بلیط: ${ex.ticketValidityHours.toLocaleString('fa-IR')} ساعت از تایید`
                          : `Ticket validity: ${ex.ticketValidityHours}h from approval`}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(ex.id);
                  }}
                  className="mt-1 flex min-h-10 w-full items-center justify-center rounded-xl bg-[#2B2623] px-4 text-xs font-bold text-[#FAF8F4] transition hover:bg-[#1C1B18] cursor-pointer"
                >
                  {isPaid && !ex.viewerHasAccess
                    ? isFa
                      ? 'مشاهده اطلاعات و تهیه بلیط'
                      : 'View Details & Buy Ticket'
                    : isFa
                    ? 'ورود به نمایشگاه'
                    : 'Enter Exhibition'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {selectedId && (
        <ExhibitionViewerModal
          exhibitionId={selectedId}
          language={language}
          onClose={() => setSelectedId(null)}
        />
      )}
    </section>
  );
}
