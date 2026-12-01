import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Globe, Phone, Mail, MapPin, X, BookOpen, Sparkles, Send, CheckCircle2, ShieldCheck, Heart, Layers, Eye, Lock, UserCheck, AlertCircle } from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';

interface AboutAndContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

export default function AboutAndContactModal({ isOpen, onClose, language }: AboutAndContactModalProps) {
  const isFa = language === 'fa';
  const { user, openAuthModal, magazineArticles } = useAuth();
  const { sendMessage } = useContactMessages();

  const [activeTab, setActiveTab] = useState<'about' | 'contact' | 'blog'>('about');
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [blogCategoryFilter, setBlogCategoryFilter] = useState<string>('همه');
  const [blogSearchQuery, setBlogSearchQuery] = useState<string>('');

  // Lazy Loading & Pagination state (3 articles per page)
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalArticles, setTotalArticles] = useState<number>(0);
  const [loadingArticles, setLoadingArticles] = useState<boolean>(false);
  const [paginatedArticles, setPaginatedArticles] = useState<any[]>([]);

  React.useEffect(() => {
    if (activeTab === 'blog') {
      setLoadingArticles(true);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '3',
        category: blogCategoryFilter,
        search: blogSearchQuery
      });
      fetch(`/api/articles?${params.toString()}`)
        .then(res => res.json())
        .then(data => {
          if (data && data.status === 'success') {
            setPaginatedArticles(data.articles || []);
            setTotalPages(data.totalPages || 1);
            setTotalArticles(data.total || 0);
          }
        })
        .catch(err => console.warn('Error lazy loading articles:', err))
        .finally(() => setLoadingArticles(false));
    }
  }, [activeTab, page, blogCategoryFilter, blogSearchQuery, magazineArticles.length]);

  const handleCategoryChange = (cat: string) => {
    setBlogCategoryFilter(cat);
    setPage(1);
  };

  const handleSearchChange = (q: string) => {
    setBlogSearchQuery(q);
    setPage(1);
  };

  const [formSent, setFormSent] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [formData, setFormData] = useState({ name: user?.displayName || '', phone: '', email: user?.email || '', message: '' });

  if (!isOpen) return null;

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal(isFa ? 'برای ارسال پیام به پشتیبانی، ابتدا باید وارد حساب کاربری شوید.' : 'Please sign in to send support messages.');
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
      setFormData({ name: user.displayName || '', phone: '', email: user.email || '', message: '' });
      setTimeout(() => {
        setFormSent(false);
      }, 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'خطا در ارسال پیام');
    } finally {
      setIsSubmitting(false);
    }
  };

  const articles = [
    {
      id: 1,
      titleFa: 'راهنمای کامل چیدمان دیوارنگاره و آثار کف با واقعیت افزوده (AR)',
      titleEn: 'Complete Guide to Murals & Floor Art with AR',
      categoryFa: 'راهنمای کیوریتوری',
      readTimeFa: '۵ دقیقه مطالعه',
      summaryFa: 'چگونه قبل از انتخاب آثار هنری، با دوربین گوشی طرح و بافت دقیق آن را روی دیوار و کف فضا شبیه‌سازی کنیم؟',
      contentFa: `انتخاب اثر هنری مناسب برای دیوار و کف یکی از حساس‌ترین مراحل طراحی فضا است. با توسعه فناوری واقعیت افزوده (AR) و استودیو سه‌بعدی dotVisionX، دیگر نیازی به حدس زدن نتیجه یا نگرانی از عدم هماهنگی رنگ‌ها نیست.

۱. اندازه‌گیری دقیق ابعاد با خط‌کش هوشمند AR
استودیو dotVisionX به شما اجازه می‌دهد ابعاد فیزیکی هر اثر را به سانتی‌متر تنظیم کنید و بافت اثر یا دیوارنگاره را با جزئیات دقیق مشاهده نمایید.

۲. تست نورپردازی روز، غروب و شب
یکی از برتری‌های گالری dotVisionX، امکان تغییر نورپردازی محیط از روز به غروب و شب است تا تاثیر نور محیط روی جلوه اثر مشخص شود.

۳. نمایش زنده با دوربین موبایل
با کلیک روی گزینه AR، می‌توانید اثر مورد نظر را مستقیماً روی دیوار واقعی فضای خود قرار داده و تصویر آن را با مخاطبان و معماران به اشتراک بگذارید.`
    },
    {
      id: 2,
      titleFa: 'چگونه اثر و قالی هنری مناسب سالن را آنلاین پرو کنیم؟',
      titleEn: 'How to Online Preview the Perfect Art Rug for Your Space',
      categoryFa: 'کیوریتوری فرش و بافت',
      readTimeFa: '۴ دقیقه مطالعه',
      summaryFa: 'تکنیک‌های سنجش ابعاد و هارمونی فرش دستباف و آثار هنری با چیدمان سالن در شبیه‌ساز سه‌بعدی.',
      contentFa: `فرش اصیل و آثار دست‌باف به عنوان نقطه کانونی معماری فضا محسوب می‌شوند. تناسب ابعاد اثر با مبلمان و نورپردازی محیط اهمیت فوق‌العاده‌ای دارد.

تکنیک‌های کلیدی:
• رعایت فاصله مناسب و تعادل بصری در چیدمان مبلمان و اثر.
• بررسی آثار ترنج‌دار و افشان در هماهنگی با ابعاد تالار.
• استفاده از نمایش هوشمند dotVisionX برای بررسی زنده اثر در محیط واقعی.`
    },
    {
      id: 3,
      titleFa: 'مزایای دیوارنگاره‌ها و سنگ‌نگاره‌ها در معماری معاصر',
      titleEn: 'Murals & Architectural Stone Art in Modern Spaces',
      categoryFa: 'معماری معاصر',
      readTimeFa: '۶ دقیقه مطالعه',
      summaryFa: 'بررسی مقاومت، انعکاس نور و نحوه نمایش آثار سطحی و دیوارنگاره‌ها در استودیو سه بعدی.',
      contentFa: `دیوارنگاره‌ها و اسلب‌های هنری بزرگ، حس اصالت و وقار به گالری‌ها و فضاهای مسکونی می‌بخشند.

ویژگی‌های برجسته:
• ماندگاری بالا و نگهداری آسان
• قابلیت شبیه‌سازی جزئیات بافت و نور در آتلیه dotVisionX
• قابلیت تنظیم مقیاس و چیدمان پترن‌های متنوع`
    }
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          dir={isFa ? 'rtl' : 'ltr'}
          className="npv-dialog relative w-full max-w-3xl bg-[#F7F4EE] border border-[#E2DBD0] rounded-3xl shadow-2xl overflow-hidden text-[#1C1B18] flex flex-col max-h-[90dvh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#3D3732] bg-[#2B2623]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#9C7A54]/20 border border-[#9C7A54]/40 flex items-center justify-center text-[#EFE5D8]">
                <Globe className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#F7F4EE] flex items-center gap-2">
                  {isFa ? 'مرکز اطلاعات گالری هنر dotVisionX' : 'dotVisionX Art Gallery Info Center'}
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#9C7A54]/25 text-[#EFE5D8] border border-[#9C7A54]/40 font-normal">
                    {isFa ? 'گالری و واقعیت افزوده' : '3D & AR Gallery'}
                  </span>
                </h3>
                <p className="text-xs text-[#D6CEC1] mt-0.5">
                  {isFa ? 'استودیو نمایش سه‌بعدی آثار هنری، تابلوها و سطوح' : 'Curated 3D & AR Art Exhibition Studio'}
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              aria-label={isFa ? 'بستن' : 'Close'}
              className="p-2 rounded-xl text-[#D6CEC1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 px-6 pt-3 border-b border-[#E2DBD0] bg-[#EFEAE0] text-xs font-semibold">
            <button
              onClick={() => { setActiveTab('about'); setSelectedArticleId(null); }}
              className={`px-4 py-2.5 rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'about'
                  ? 'border-[#9C7A54] text-[#1C1B18] bg-[#F7F4EE] font-bold'
                  : 'border-transparent text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              <Heart className="w-4 h-4 text-[#9C7A54]" />
              {isFa ? 'درباره گالری' : 'About Gallery'}
            </button>

            <button
              onClick={() => { setActiveTab('contact'); setSelectedArticleId(null); }}
              className={`px-4 py-2.5 rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'contact'
                  ? 'border-[#9C7A54] text-[#1C1B18] bg-[#F7F4EE] font-bold'
                  : 'border-transparent text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              <Phone className="w-4 h-4 text-[#9C7A54]" />
              {isFa ? 'تماس و کیوریشن' : 'Contact Us'}
            </button>

            <button
              onClick={() => setActiveTab('blog')}
              className={`px-4 py-2.5 rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'blog'
                  ? 'border-[#9C7A54] text-[#1C1B18] bg-[#F7F4EE] font-bold'
                  : 'border-transparent text-[#6E675F] hover:text-[#1C1B18]'
              }`}
            >
              <BookOpen className="w-4 h-4 text-[#9C7A54]" />
              {isFa ? 'مجله هنر و راهنماها' : 'Editorial & Guides'}
            </button>
          </div>

          {/* Content Body */}
          <div className="p-6 overflow-y-auto flex-1 space-y-6">
            {/* ABOUT US TAB */}
            {activeTab === 'about' && (
              <div className="space-y-6">
                <div className="p-5 rounded-2xl bg-[#EFEAE0] border border-[#E2DBD0] space-y-3">
                  <h4 className="text-sm font-black text-[#7D5F3E] flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[#9C7A54]" />
                    {isFa ? 'داستان شکل‌گیری گالری dotVisionX' : 'The dotVisionX Gallery Story'}
                  </h4>
                  <p className="text-xs text-[#1C1B18] leading-relaxed">
                    {isFa
                      ? 'گالری هنر dotVisionX پیشگام ارائه زیرساخت واقعیت افزوده (AR) و نمایش سه‌بعدی آنلاین برای آثار هنری، تابلوفرش‌ها، دیوارنگاره‌ها و سطوح هنری است. ما فاصله میان انتخاب آنلاین اثر و حضور واقعی آن در فضای زندگی شما را از میان برداشته‌ایم.'
                      : 'dotVisionX Art Gallery pioneers Augmented Reality (AR) and 3D exhibition curation for artworks, tapestries, and surface art.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl bg-white border border-[#E2DBD0] space-y-2">
                    <Layers className="w-6 h-6 text-[#9C7A54]" />
                    <h5 className="text-xs font-bold text-[#1C1B18]">{isFa ? 'دقت ابعادی و تناسب' : 'Physical Precision'}</h5>
                    <p className="text-[11px] text-[#6E675F] leading-normal">
                      {isFa ? 'تنظیم دقیق ابعاد اثر به سانتی‌متر، جزئیات بافت، نورپردازی موزه و قاب‌بندی.' : 'Centimeter precision for dimensions, texture fidelity, and lighting.'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-white border border-[#E2DBD0] space-y-2">
                    <Eye className="w-6 h-6 text-[#7D5F3E]" />
                    <h5 className="text-xs font-bold text-[#1C1B18]">{isFa ? 'واقعیت افزوده (AR)' : 'Mobile Augmented Reality'}</h5>
                    <p className="text-[11px] text-[#6E675F] leading-normal">
                      {isFa ? 'پرو مستقیم اثر هنری روی دیوار و کف فضای واقعی با دوربین گوشی بدون نصب اپ.' : 'Instant mobile AR camera projection on walls and floors.'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-white border border-[#E2DBD0] space-y-2">
                    <ShieldCheck className="w-6 h-6 text-[#2B2623]" />
                    <h5 className="text-xs font-bold text-[#1C1B18]">{isFa ? 'شناسنامه و سئو هنری' : 'Smart Curation & SEO'}</h5>
                    <p className="text-[11px] text-[#6E675F] leading-normal">
                      {isFa ? 'صفحات اختصاصی هنرمندان با داده‌های ساختاریافته Schema.org و کیوریشن معتبر.' : 'Dedicated artist spaces with Schema.org metadata and verified curation.'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* CONTACT US TAB */}
            {activeTab === 'contact' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-[#7D5F3E] flex items-center gap-2">
                    <Phone className="w-4 h-4" />
                    {isFa ? 'اطلاعات تماس و دفتر گالری' : 'Contact Details'}
                  </h4>

                  <div className="space-y-3 text-xs text-[#6E675F]">
                    <div className="p-3 rounded-xl bg-white border border-[#E2DBD0] flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-[#1C1B18]">{isFa ? 'نشانی دفتر گالری:' : 'Address:'}</div>
                        <div className="text-[#6E675F] text-[11px] mt-0.5">
                          {isFa ? 'پارک علم و فناوری البرز، ساختمان شهدای دانشگاهی، طبقه ۴، dotVisionX' : 'Alborz Science & Technology Park, Building 4, dotVisionX'}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-[#E2DBD0] flex items-start gap-3">
                      <Phone className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-[#1C1B18]">{isFa ? 'تلفن‌های مشاوره:' : 'Phone Numbers:'}</div>
                        <div className="text-[#6E675F] text-[11px] mt-0.5 font-mono" dir="ltr">
                          09120630266 · 09124991451
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-[#E2DBD0] flex items-start gap-3">
                      <Mail className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-[#1C1B18]">{isFa ? 'پست الکترونیک:' : 'Email Address:'}</div>
                        <div className="text-[#6E675F] text-[11px] mt-0.5 font-mono" dir="ltr">
                          neginpardisvira@gmail.com
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Contact Form */}
                <form onSubmit={handleContactSubmit} className="p-4 rounded-xl bg-white border border-[#E2DBD0] space-y-3 relative">
                  <h4 className="text-xs font-bold text-[#1C1B18] flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Send className="w-4 h-4 text-[#9C7A54]" />
                      {isFa ? 'ارسال پیام به تیم کیوریشن' : 'Send us a Message'}
                    </span>
                    {user && (
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#E8F2EC] text-[#2F684E] border border-[#2F684E]/20 font-normal flex items-center gap-1">
                        <UserCheck className="w-3 h-3" />
                        {user.displayName || user.email}
                      </span>
                    )}
                  </h4>

                  {!user ? (
                    <div className="p-6 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] text-center space-y-3 my-2">
                      <div className="w-10 h-10 rounded-full bg-[#EFE5D8] text-[#9C7A54] flex items-center justify-center mx-auto border border-[#E2DBD0]">
                        <Lock className="w-5 h-5" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-[#1C1B18]">
                          {isFa ? 'نیاز به ورود به حساب کاربری' : 'Sign In Required'}
                        </h5>
                        <p className="text-[11px] text-[#6E675F] mt-1 leading-relaxed">
                          {isFa
                            ? 'جهت ثبت و پیگیری پیام پشتیبانی در گالری، ابتدا وارد حساب کاربری خود شوید.'
                            : 'To submit a support message and track responses, please sign in first.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAuthModal(isFa ? 'برای ارسال پیام به گالری، ابتدا وارد حساب کاربری شوید.' : 'Please sign in to send messages.')}
                        className="px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-xs transition-colors cursor-pointer"
                      >
                        {isFa ? 'ورود / ثبت‌نام در گالری' : 'Sign In / Register'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="text-[11px] text-[#6E675F] bg-[#FAF8F4] p-2 rounded-lg border border-[#E2DBD0]">
                        {isFa
                          ? `فرستنده: ${user.displayName || 'مخاطب گالری'} (${user.email})`
                          : `Sender: ${user.displayName || 'Gallery Visitor'} (${user.email})`}
                      </div>

                      <div>
                        <input
                          type="text"
                          required
                          value={formData.name}
                          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                          placeholder={isFa ? 'نام و نام خانوادگی' : 'Full Name'}
                          className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E2DBD0] rounded-xl focus:outline-none focus:border-[#2B2623] text-[#1C1B18] placeholder-[#8A8177]"
                        />
                      </div>

                      <div>
                        <input
                          type="text"
                          required
                          value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                          placeholder={isFa ? 'شماره تماس / واتساپ' : 'Phone Number'}
                          className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E2DBD0] rounded-xl focus:outline-none focus:border-[#2B2623] text-[#1C1B18] placeholder-[#8A8177]"
                        />
                      </div>

                      <div>
                        <textarea
                          required
                          rows={3}
                          value={formData.message}
                          onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                          placeholder={isFa ? 'متن پیام یا استعلام خود را بنویسید...' : 'Your message...'}
                          className="w-full px-3 py-2 text-xs bg-[#FAF8F4] border border-[#E2DBD0] rounded-xl focus:outline-none focus:border-[#2B2623] text-[#1C1B18] placeholder-[#8A8177] resize-none"
                        />
                      </div>

                      {errorMsg && (
                        <div className="p-2.5 rounded-xl bg-[#FAEAEA] border border-[#9E3333]/30 text-[#9E3333] text-xs flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{errorMsg}</span>
                        </div>
                      )}

                      {formSent && (
                        <div className="p-2.5 rounded-xl bg-[#E8F2EC] border border-[#2F684E]/30 text-[#2F684E] text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{isFa ? 'پیام شما با موفقیت ثبت شد و برای بررسی به تیم گالری ارسال گردید.' : 'Message sent successfully!'}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-2.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isSubmitting ? (isFa ? 'در حال ثبت...' : 'Sending...') : (isFa ? 'ارسال پیام' : 'Send Message')}
                      </button>
                    </>
                  )}
                </form>
              </div>
            )}

            {/* BLOG & CURATORIAL GUIDES TAB */}
            {activeTab === 'blog' && (
              <div className="space-y-4">
                {selectedArticleId === null ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-xl bg-[#EFEAE0] border border-[#E2DBD0] text-xs text-[#1C1B18] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <span className="font-bold text-[#7D5F3E] flex items-center gap-2">
                        <BookOpen className="w-4 h-4 text-[#9C7A54]" />
                        {isFa ? 'مجله هنر و راهنمای کیوریشن گالری' : 'Art & Curatorial Magazine'}
                      </span>
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="bg-white text-[#1C1B18] px-2 py-0.5 rounded border border-[#E2DBD0] font-mono">
                          {totalArticles} {isFa ? 'یادداشت' : 'Articles'}
                        </span>
                      </div>
                    </div>

                    {/* Category Filter & Search */}
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                        {['همه', 'کیوریشن و فضا', 'مجموعه‌داری و هنر', 'معماری و نور', 'تکنولوژی و AR'].map((cat) => (
                          <button
                            key={cat}
                            onClick={() => handleCategoryChange(cat)}
                            className={`px-3 py-1.5 rounded-xl font-medium shrink-0 transition-colors cursor-pointer ${
                              blogCategoryFilter === cat
                                ? 'bg-[#2B2623] text-[#F7F4EE] font-bold'
                                : 'bg-white text-[#6E675F] hover:text-[#1C1B18] border border-[#E2DBD0]'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>

                      <input
                        type="text"
                        value={blogSearchQuery}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder={isFa ? 'جستجو در یادداشت‌ها...' : 'Search articles...'}
                        className="bg-white border border-[#E2DBD0] rounded-xl px-3 py-1.5 text-xs text-[#1C1B18] focus:outline-none focus:border-[#2B2623] sm:w-48 placeholder-[#8A8177]"
                      />
                    </div>

                    {loadingArticles ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 min-h-[180px]">
                        {[1, 2, 3].map((n) => (
                          <div key={n} className="p-4 rounded-xl bg-white border border-[#E2DBD0] animate-pulse space-y-3">
                            <div className="w-full h-24 bg-[#EFEAE0] rounded-lg"></div>
                            <div className="w-3/4 h-3 bg-[#EFEAE0] rounded"></div>
                            <div className="w-1/2 h-2 bg-[#EFEAE0] rounded"></div>
                          </div>
                        ))}
                      </div>
                    ) : paginatedArticles.length === 0 ? (
                      <div className="p-8 text-center text-[#6E675F] text-xs bg-white rounded-xl border border-[#E2DBD0]">
                        {isFa ? 'هیچ یادداشتی یافت نشد.' : 'No articles found.'}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {paginatedArticles.map((art) => (
                          <div
                            key={art.id}
                            onClick={() => setSelectedArticleId(art.id)}
                            className="p-3.5 rounded-xl bg-white border border-[#E2DBD0] hover:border-[#9C7A54] transition-all cursor-pointer space-y-2.5 flex flex-col justify-between group"
                          >
                            <div className="space-y-2">
                              <div className="relative h-28 rounded-lg overflow-hidden bg-[#EFEAE0] border border-[#E2DBD0]">
                                <img
                                  src={art.coverImage || 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?q=80&w=600'}
                                  alt={art.titleFa}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                                {art.isAiGenerated && (
                                  <span className="absolute top-2 left-2 text-[9px] bg-[#2B2623]/90 text-[#EFE5D8] font-bold px-1.5 py-0.5 rounded shadow flex items-center gap-1">
                                    <Sparkles className="w-2.5 h-2.5" />
                                    یادداشت هوشمند
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between text-[10px] text-[#6E675F]">
                                <span className="text-[#9C7A54] font-semibold">{art.categoryFa}</span>
                                <span>{art.readTimeFa || '۵ دقیقه'}</span>
                              </div>

                              <h5 className="text-xs font-bold text-[#1C1B18] leading-snug group-hover:text-[#9C7A54] transition-colors">
                                {art.titleFa}
                              </h5>

                              <p className="text-[11px] text-[#6E675F] line-clamp-2 leading-relaxed">
                                {art.summaryFa}
                              </p>
                            </div>

                            <div className="text-[11px] text-[#2B2623] font-bold flex items-center justify-between pt-2 border-t border-[#E2DBD0]">
                              <span>{isFa ? 'مطالعه کامل' : 'Read Article'}</span>
                              <span className="text-[10px] text-[#8A8177] font-mono">{art.publishedAt}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between pt-2 border-t border-[#E2DBD0] text-xs">
                        <button
                          onClick={() => setPage(p => Math.max(1, p - 1))}
                          disabled={page <= 1 || loadingArticles}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E2DBD0] text-[#1C1B18] hover:bg-[#EFEAE0] disabled:opacity-40 font-medium cursor-pointer"
                        >
                          {isFa ? '← صفحه قبل' : '← Previous'}
                        </button>

                        <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#6E675F]">
                          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => (
                            <button
                              key={pNum}
                              onClick={() => setPage(pNum)}
                              className={`w-7 h-7 rounded-lg transition-colors font-bold cursor-pointer ${
                                page === pNum
                                  ? 'bg-[#2B2623] text-[#F7F4EE]'
                                  : 'bg-white border border-[#E2DBD0] text-[#6E675F] hover:bg-[#EFEAE0]'
                              }`}
                            >
                              {pNum}
                            </button>
                          ))}
                        </div>

                        <button
                          onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                          disabled={page >= totalPages || loadingArticles}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E2DBD0] text-[#1C1B18] hover:bg-[#EFEAE0] disabled:opacity-40 font-medium cursor-pointer"
                        >
                          {isFa ? 'صفحه بعد →' : 'Next →'}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <button
                      onClick={() => setSelectedArticleId(null)}
                      className="text-xs text-[#9C7A54] font-bold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      ← {isFa ? 'بازگشت به مجله هنر' : 'Back to Editorial'}
                    </button>

                    {(() => {
                      const art = paginatedArticles.find(a => a.id === selectedArticleId) || magazineArticles.find(a => a.id === selectedArticleId);
                      if (!art) return null;
                      return (
                        <div className="p-5 rounded-2xl bg-white border border-[#E2DBD0] space-y-4 max-h-[420px] overflow-y-auto">
                          <div className="border-b border-[#E2DBD0] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] px-2 py-0.5 rounded bg-[#EFE5D8] text-[#7D5F3E] border border-[#E2DBD0]">
                                  {art.categoryFa}
                                </span>
                                {art.isAiGenerated && (
                                  <span className="text-[10px] px-2 py-0.5 rounded bg-[#E8F2EC] text-[#2F684E] border border-[#2F684E]/20 flex items-center gap-1">
                                    <Sparkles className="w-3 h-3" />
                                    تولیدشده توسط تحریریه هوشمند
                                  </span>
                                )}
                              </div>
                              <h3 className="text-sm font-bold text-[#1C1B18] mt-2 leading-snug">{art.titleFa}</h3>
                            </div>

                            <div className="text-[10px] text-[#8A8177] font-mono shrink-0">
                              {art.publishedAt}
                            </div>
                          </div>

                          <img
                            src={art.coverImage || 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?q=80&w=800'}
                            alt={art.titleFa}
                            referrerPolicy="no-referrer"
                            className="w-full h-48 object-cover rounded-xl border border-[#E2DBD0]"
                          />

                          {art.targetKeywords && art.targetKeywords.length > 0 && (
                            <div className="p-2.5 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] text-[11px] text-[#7D5F3E] flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-[#6E675F]">{isFa ? 'کلمات کلیدی سئو:' : 'SEO Keywords:'}</span>
                              {art.targetKeywords.map((kw: string, i: number) => (
                                <span key={i} className="bg-[#EFE5D8] px-2 py-0.5 rounded text-[10px]">
                                  #{kw}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="text-xs text-[#1C1B18] leading-relaxed whitespace-pre-line">
                            {art.contentFa}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
