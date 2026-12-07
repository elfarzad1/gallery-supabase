import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  UserCheck,
} from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import { resolveSiteLogo } from '../utils/siteSettings';
import SEO from './SEO';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import {
  INPUT_LIMITS,
  sanitizeEmailInput,
  sanitizePhoneInput,
  sanitizeTextInput,
} from '../utils/inputSanitizer';

interface ContactPageProps {
  language: Language;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

export default function ContactPage({ language, onNavigate, onOpenCart }: ContactPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();
  const { user, openAuthModal, siteSettings } = useAuth();
  const { sendMessage } = useContactMessages();
  const activeLogo = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const contact = siteSettings.contact;
  const brand = siteSettings.brand;
  const brandName = isFa ? brand.nameFa : brand.nameEn;
  const wordmark = `${brand.wordmarkPrimary}${brand.wordmarkAccent ? ` ${brand.wordmarkAccent}` : ''}`;
  const cleanEmail = sanitizeEmailInput(contact.email || '', INPUT_LIMITS.email);
  const isValidMailto = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);

  const [formSent, setFormSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [formData, setFormData] = useState({
    name: user?.displayName || '',
    phone: user?.phoneNumber || '',
    email: user?.email || '',
    message: '',
  });

  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        name: prev.name || user.displayName || '',
        phone: prev.phone || user.phoneNumber || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [user]);

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای ارسال پیام به پشتیبانی، ابتدا باید وارد حساب کاربری شوید.'
          : 'Please sign in to send support messages.'
      );
      return;
    }

    if (user.isSuspended) {
      setErrorMsg(
        user.banReason
          ? `حساب کاربری شما مسدود شده است: ${user.banReason}`
          : isFa
          ? 'حساب کاربری شما توسط مدیریت مسدود شده و امکان ارسال پیام ندارد.'
          : 'Your account is suspended and cannot submit messages.'
      );
      return;
    }

    if (!formData.message.trim()) {
      setErrorMsg(isFa ? 'لطفاً متن پیام خود را وارد کنید.' : 'Please enter your message.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');
    try {
      await sendMessage({
        name: formData.name || user.displayName || 'کاربر',
        phone: formData.phone,
        email: formData.email || user.email,
        message: formData.message,
      });
      setFormSent(true);
      setFormData({
        name: user.displayName || '',
        phone: user.phoneNumber || '',
        email: user.email || '',
        message: '',
      });
      setTimeout(() => setFormSent(false), 6000);
    } catch (err: any) {
      setErrorMsg(err?.message || (isFa ? 'خطا در ارسال پیام' : 'Failed to send message'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] text-[#1C1B18] pb-28">
      <SEO
        title={
          isFa
            ? `${contact.headlineFa || 'تماس با ما'} | ${brandName}`
            : `${contact.headlineEn || 'Contact Us'} | ${brandName}`
        }
        description={
          isFa
            ? (contact.subtitleFa || '').slice(0, 160) ||
              `اطلاعات تماس رسمی، نشانی دفتر، تلفن‌های مشاوره و فرم ارتباط مستقیم با ${brandName}.`
            : (contact.subtitleEn || '').slice(0, 160) ||
              `Official ${brandName} contact details, desk hours, and direct curatorial inquiry form.`
        }
        keywords={
          isFa
            ? [`تماس با ${brandName}`, 'پشتیبانی گالری هنر', 'همکاری هنرمندان']
            : [`Contact ${brandName}`, 'art gallery support', 'artist partnership']
        }
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه نخست' : 'Home', url: '/' },
          { name: isFa ? 'تماس با ما' : 'Contact Us', url: '/contact' },
        ]}
      />

      <header className={`sticky top-0 z-20 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-4 px-3.5 py-3.5 sm:px-8 sm:py-4">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex min-w-0 items-center gap-2 sm:gap-2.5 text-xs sm:text-sm font-black"
          >
            <img
              src={activeLogo}
              alt={isFa ? `لوگوی ${brandName}` : `${brandName} Logo`}
              referrerPolicy="no-referrer"
              className="h-8 w-8 sm:h-10 sm:w-10 rounded-full object-cover border border-[#E2DBD0] shrink-0"
            />
            <span className="truncate">
              {wordmark}
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#6E675F]">
            <a href="/dotgallery/artists" onClick={(e) => handleLinkClick('/dotgallery/artists', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'هنرمندان' : 'Artists'}
            </a>
            <a href="/about" onClick={(e) => handleLinkClick('/about', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'درباره ما' : 'About'}
            </a>
            <a href="/blog" onClick={(e) => handleLinkClick('/blog', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'مجله هنر' : 'Journal'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} />
            <a
              href="/"
              onClick={(e) => handleLinkClick('/', e)}
              className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#2B2623] px-4 py-2 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412]"
            >
              <span>{isFa ? 'گالری هنر' : 'Art Gallery'}</span>
              {isFa ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14 space-y-10">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-bold text-[#9C7A54]">
            {isFa ? contact.eyebrowFa : contact.eyebrowEn}
          </p>
          <h1 className="text-3xl sm:text-4xl font-black text-[#1C1B18]">
            {isFa ? contact.headlineFa : contact.headlineEn}
          </h1>
          <p className="text-sm leading-7 text-[#6E675F] whitespace-pre-line">
            {isFa ? contact.subtitleFa : contact.subtitleEn}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Contact Information Column */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-[24px] border border-[#E2DBD0] bg-white p-6 space-y-5">
              <h2 className="text-sm font-black text-[#1C1B18]">
                {isFa ? 'اطلاعات تماس و دفتر گالری' : 'Gallery Desk & Support Lines'}
              </h2>

              <div className="space-y-4 text-xs">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFEAE0] text-[#2B2623]">
                    <MapPin size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#1C1B18]">{isFa ? 'نشانی دفتر مرکزی:' : 'Address:'}</p>
                    <p className="mt-1 leading-6 text-[#6E675F] whitespace-pre-line">
                      {isFa ? contact.addressFa : contact.addressEn}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFEAE0] text-[#2B2623]">
                    <Phone size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#1C1B18]">{isFa ? 'تلفن‌های مشاوره و پشتیبانی:' : 'Phone Numbers:'}</p>
                    <p className="mt-1 font-mono text-[#6E675F] tabular-nums" dir="ltr">
                      {contact.phones}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFEAE0] text-[#2B2623]">
                    <Mail size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#1C1B18]">{isFa ? 'پست الکترونیک:' : 'Email:'}</p>
                    {isValidMailto ? (
                      <a
                        href={`mailto:${cleanEmail}`}
                        className="mt-1 inline-block font-mono text-[#9C7A54] hover:underline"
                        dir="ltr"
                      >
                        {cleanEmail}
                      </a>
                    ) : (
                      <span className="mt-1 inline-block font-mono text-[#6E675F]" dir="ltr">
                        {cleanEmail || '—'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFEAE0] text-[#2B2623]">
                    <Clock size={17} />
                  </div>
                  <div>
                    <p className="font-bold text-[#1C1B18]">{isFa ? 'ساعات پاسخگویی:' : 'Support Hours:'}</p>
                    <p className="mt-1 leading-6 text-[#6E675F] tabular-nums">
                      {isFa ? contact.hoursFa : contact.hoursEn}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {user?.role !== 'admin' && user?.role !== 'seller' && (
              <div className="rounded-[24px] border border-[#E2DBD0] bg-[#EFEAE0] p-6 space-y-3">
                <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
                  <MessageSquare size={17} className="text-[#9C7A54]" />
                  <span>{isFa ? 'گفت‌وگوی آنلاین با کیوریتور' : 'Live Curatorial Chat'}</span>
                </h3>
                <p className="text-xs leading-6 text-[#6E675F]">
                  {isFa
                    ? 'اگر درباره اصالت، ابعاد یا قیمت اثر هنری پرسشی دارید، می‌توانید همین الان در پنجره گفت‌وگو پیام بفرستید.'
                    : 'Need a quick answer about provenance, dimensions, or pricing? Open the live chat drawer.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      openAuthModal(
                        isFa
                          ? 'برای استفاده از گفت‌وگوی آنلاین ابتدا وارد حساب کاربری خود شوید.'
                          : 'Please sign in to open live chat.'
                      );
                      return;
                    }
                    window.dispatchEvent(new Event('npv-open-chat'));
                  }}
                  className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#2B2623] px-4 py-2 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412] cursor-pointer"
                >
                  <MessageSquare size={15} />
                  <span>{isFa ? 'باز کردن چت آنلاین' : 'Open Live Chat'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Contact Form Column */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleContactSubmit}
              className="rounded-[24px] border border-[#E2DBD0] bg-white p-6 sm:p-8 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2DBD0] pb-4">
                <h2 className="text-base font-black text-[#1C1B18] flex items-center gap-2">
                  <Send size={17} className={`text-[#9C7A54] ${isFa ? '-scale-x-100' : ''}`} />
                  <span>{isFa ? 'ارسال پیام به تیم کیوریشن و پشتیبانی' : 'Send a Direct Message'}</span>
                </h2>
                {user && (
                  <span className="text-xs font-bold text-[#2F684E] flex items-center gap-1.5">
                    <UserCheck size={14} />
                    <span>{user.displayName || user.email}</span>
                  </span>
                )}
              </div>

              {!user ? (
                <div className="rounded-2xl border border-[#E2DBD0] bg-[#FAF8F4] p-7 text-center space-y-4">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFEAE0] text-[#2B2623]">
                    <Lock size={20} />
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h3 className="text-sm font-black text-[#1C1B18]">
                      {isFa ? 'نیاز به ورود به حساب کاربری' : 'Sign In Required'}
                    </h3>
                    <p className="text-xs leading-6 text-[#6E675F]">
                      {isFa
                        ? 'جهت ثبت پیام و پیگیری پاسخ تیم گالری در پنل کاربری، ابتدا وارد حساب خود شوید.'
                        : 'Please sign in so we can link your message and deliver replies to your account.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openAuthModal(
                        isFa
                          ? 'برای ارسال پیام به گالری، ابتدا وارد حساب کاربری شوید.'
                          : 'Please sign in to send messages.'
                      )
                    }
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#2B2623] px-6 py-2.5 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412] cursor-pointer"
                  >
                    <span>{isFa ? 'ورود / ثبت‌نام در گالری' : 'Sign In / Register'}</span>
                  </button>
                </div>
              ) : user.isSuspended ? (
                <div className="rounded-2xl border border-[#9E3333]/30 bg-[#FAEAEA] p-6 space-y-2.5 text-[#9E3333]">
                  <div className="flex items-center gap-2 text-sm font-black">
                    <Ban size={18} className="shrink-0" />
                    <span>{isFa ? 'امکان ارسال پیام برای این حساب مسدود است' : 'Messaging Disabled for This Account'}</span>
                  </div>
                  <p className="text-xs leading-6">
                    {user.banReason
                      ? `علت مسدودیت: ${user.banReason}`
                      : isFa
                      ? 'حساب کاربری شما توسط مدیریت مسدود شده است.'
                      : 'Your account has been suspended by administration.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'نام و نام خانوادگی' : 'Full Name'}
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={INPUT_LIMITS.name}
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.name }) })}
                        placeholder={isFa ? 'مثلاً آرش کریمی' : 'Full Name'}
                        className="w-full min-h-11 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 text-xs text-[#1C1B18] outline-none focus:border-[#9C7A54] focus:bg-white transition"
                      />
                    </label>

                    <label className="space-y-1.5 block">
                      <span className="text-xs font-bold text-[#6E675F]">
                        {isFa ? 'شماره تماس / واتساپ' : 'Phone Number'}
                      </span>
                      <input
                        type="tel"
                        inputMode="tel"
                        required
                        maxLength={INPUT_LIMITS.phone}
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: sanitizePhoneInput(e.target.value, INPUT_LIMITS.phone) })}
                        placeholder={isFa ? '0912...' : 'Phone Number'}
                        dir="ltr"
                        className={`w-full min-h-11 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 text-xs text-[#1C1B18] outline-none focus:border-[#9C7A54] focus:bg-white transition ${isFa ? 'text-right' : 'text-left'}`}
                      />
                    </label>
                  </div>

                  <label className="space-y-1.5 block">
                    <span className="text-xs font-bold text-[#6E675F]">
                      {isFa ? 'ایمیل جهت دریافت پاسخ' : 'Email'}
                    </span>
                    <input
                      type="email"
                      maxLength={INPUT_LIMITS.email}
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: sanitizeEmailInput(e.target.value, INPUT_LIMITS.email) })}
                      placeholder="name@example.com"
                      dir="ltr"
                      className={`w-full min-h-11 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 text-xs text-[#1C1B18] outline-none focus:border-[#9C7A54] focus:bg-white transition ${isFa ? 'text-right' : 'text-left'}`}
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <span className="text-xs font-bold text-[#6E675F]">
                      {isFa ? 'متن پیام یا درخواست همکاری هنری' : 'Message'}
                    </span>
                    <textarea
                      required
                      rows={5}
                      maxLength={INPUT_LIMITS.message}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.message, multiline: true }) })}
                      placeholder={isFa ? 'شرح موضوع، استعلام اثر یا درخواست عضویت هنرمند را بنویسید...' : 'Write your message...'}
                      className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-3.5 text-xs leading-6 text-[#1C1B18] outline-none focus:border-[#9C7A54] focus:bg-white transition resize-y"
                    />
                  </label>

                  {errorMsg && (
                    <div className="rounded-xl border border-[#9E3333]/30 bg-[#FAEAEA] p-3 text-xs text-[#9E3333] flex items-center gap-2">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  {formSent && (
                    <div className="rounded-xl border border-[#2F684E]/30 bg-[#E8F2EC] p-3 text-xs text-[#2F684E] flex items-center gap-2">
                      <CheckCircle2 size={16} className="shrink-0" />
                      <span>
                        {isFa
                          ? 'پیام شما با موفقیت ثبت شد و برای بررسی به تیم گالری ارسال گردید.'
                          : 'Your message has been submitted successfully.'}
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#2B2623] px-7 py-2.5 text-xs font-bold text-[#F7F4EE] transition hover:bg-[#171412] disabled:opacity-50 cursor-pointer"
                  >
                    <Send size={15} className={isFa ? '-scale-x-100' : ''} />
                    <span>
                      {isSubmitting
                        ? isFa
                          ? 'در حال ارسال...'
                          : 'Sending...'
                        : isFa
                        ? 'ثبت و ارسال پیام'
                        : 'Send Message'}
                    </span>
                  </button>
                </>
              )}
            </form>
          </div>
        </div>

        <footer className="mt-12 border-t border-[#E2DBD0] pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6E675F]">
          <span className="font-bold text-[#1C1B18]">{isFa ? brand.footerCaptionFa : brand.footerCaptionEn}</span>
          <nav className="flex flex-wrap items-center gap-5 font-bold">
            <a href="/terms" onClick={(e) => handleLinkClick('/terms', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'قوانین و مقررات' : 'Terms'}
            </a>
            <a href="/privacy" onClick={(e) => handleLinkClick('/privacy', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'حریم خصوصی' : 'Privacy'}
            </a>
            <a href="/return-policy" onClick={(e) => handleLinkClick('/return-policy', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'شرایط مرجوعی' : 'Return Policy'}
            </a>
            <a href="/about" onClick={(e) => handleLinkClick('/about', e)} className="hover:text-[#1C1B18]">
              {isFa ? 'درباره گالری' : 'About'}
            </a>
          </nav>
        </footer>
      </main>
    </div>
  );
}
