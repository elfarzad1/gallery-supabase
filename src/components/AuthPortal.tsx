import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import ChangePasswordForm from './ChangePasswordForm';
import AccountEmailForm from './AccountEmailForm';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import { resolveSiteLogo } from '../utils/siteSettings';
import {
  formatCountdown,
  getFriendlyErrorMessage,
  toAsciiDigits,
  validateLoginFields,
  validateRecoveryVerifyFields,
  validateSignupFields,
} from '../utils/authFormHelpers';
import {
  INPUT_LIMITS,
  sanitizeEmailInput,
  sanitizePasswordInput,
  sanitizeTextInput,
} from '../utils/inputSanitizer';
import {
  User,
  Mail,
  Lock,
  Shield,
  X,
  LogOut,
  LogIn,
  UserPlus,
  FolderHeart,
  Store,
  UserCheck,
  KeyRound,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Eye,
  EyeOff,
} from 'lucide-react';
import { motion } from 'motion/react';

interface AuthPortalProps {
  onClose: () => void;
  language: 'fa' | 'en';
  noticeMessage?: string | null;
}

type AuthTab = 'login' | 'signup';

export default function AuthPortal({ onClose, language, noticeMessage }: AuthPortalProps) {
  const {
    user,
    signIn,
    signUp,
    requestPasswordRecovery,
    verifyPasswordRecovery,
    signOut,
    siteSettings,
  } = useAuth();
  const activeLogo = resolveSiteLogo(siteSettings, dotVisionXLogo);

  // Always start on Sign In ('login') tab when the portal opens
  const [activeTab, setActiveTab] = useState<AuthTab>('login');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Email + Password fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  // Password recovery state
  const [recoveryStep, setRecoveryStep] = useState<'input' | 'verify'>('input');
  const [recoveryNormalizedEmail, setRecoveryNormalizedEmail] = useState('');
  const [recoveryMaskedEmail, setRecoveryMaskedEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [recoveryResendSeconds, setRecoveryResendSeconds] = useState(0);
  const [recoveryDevCodeHint, setRecoveryDevCodeHint] = useState<string | null>(null);

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isFa = language === 'fa';

  useEffect(() => {
    if (recoveryResendSeconds <= 0) return;
    const timer = setInterval(() => {
      setRecoveryResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [recoveryResendSeconds]);

  useEffect(() => {
    if (!user) {
      setActiveTab('login');
      setRecoveryMode(false);
      setRecoveryStep('input');
      setRecoveryCode('');
      setRecoveryNewPassword('');
      setRecoveryConfirmPassword('');
      setRecoveryDevCodeHint(null);
      setShowChangePassword(false);
      setShowPassword(false);
    }
  }, [user]);

  const switchTab = (nextTab: AuthTab) => {
    setActiveTab(nextTab);
    setRecoveryMode(false);
    setError(null);
    setShowPassword(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateLoginFields({ email, password, isFa });
    if (!check.ok) {
      setError('error' in check ? check.error : '');
      return;
    }

    setLoading(true);
    try {
      await signIn(check.email, password);
      onClose();
    } catch (err: any) {
      setError(err?.message || (isFa ? 'ورود ناموفق بود. مجدداً تلاش کنید.' : 'Sign in failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateSignupFields({
      displayName,
      email,
      password,
      acceptedTerms,
      isFa,
    });
    if (!check.ok) {
      setError('error' in check ? check.error : '');
      return;
    }

    setLoading(true);
    try {
      await signUp(check.email, password, check.displayName, 'visitor', true);
      onClose();
    } catch (err: any) {
      setError(err?.message || (isFa ? 'ساخت اکانت ناموفق بود. مجدداً تلاش کنید.' : 'Account creation failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestPasswordRecovery = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) {
      setError(isFa ? 'لطفاً آدرس ایمیل حساب خود را وارد کنید.' : 'Please enter your account email address.');
      return;
    }

    setLoading(true);
    try {
      const result = await requestPasswordRecovery(cleanedEmail);
      setRecoveryNormalizedEmail(result.email || cleanedEmail);
      setRecoveryMaskedEmail(result.maskedEmail || cleanedEmail);
      setRecoveryResendSeconds(result.cooldownSeconds || 60);
      setRecoveryDevCodeHint(result.devCodeHint || null);
      setRecoveryCode('');
      setRecoveryNewPassword('');
      setRecoveryConfirmPassword('');
      setRecoveryStep('verify');
    } catch (err: any) {
      setError(err?.message || (isFa ? 'خطا در ارسال کد بازیابی رمز عبور.' : 'Failed to send password recovery code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const check = validateRecoveryVerifyFields({
      code: recoveryCode,
      newPassword: recoveryNewPassword,
      confirmPassword: recoveryConfirmPassword,
      isFa,
    });
    if (!check.ok) {
      setError('error' in check ? check.error : '');
      return;
    }

    setLoading(true);
    try {
      await verifyPasswordRecovery(
        recoveryNormalizedEmail || email.trim().toLowerCase(),
        check.digits,
        recoveryNewPassword
      );
      onClose();
    } catch (err: any) {
      setError(err?.message || (isFa ? 'بازیابی رمز عبور ناموفق بود.' : 'Password recovery failed.'));
    } finally {
      setLoading(false);
    }
  };

  const visibleEmail =
    user?.email && !user.email.endsWith('@otp.npv.local') ? user.email : null;

  const headerTitle = user
    ? (isFa ? 'پروفایل کاربری گالری' : 'Gallery Member Profile')
    : recoveryMode
    ? (isFa ? 'بازیابی رمز عبور' : 'Reset Password')
    : activeTab === 'signup'
    ? (isFa ? 'ساخت اکانت جدید' : 'Create New Account')
    : (isFa ? 'ورود به حساب کاربری' : 'Sign In to dotVisionX');

  const headerSubtitle = user
    ? (isFa ? `وارد شده به عنوان ${user.displayName}` : `Signed in as ${user.displayName}`)
    : recoveryMode
    ? (isFa ? 'دریافت کد بازیابی و تنظیم رمز عبور جدید از طریق ایمیل' : 'Recover your account and set a new password via email')
    : activeTab === 'signup'
    ? (isFa ? 'عضویت فوری با ایمیل و دسترسی کامل به گالری بدون نیاز به کد تایید' : 'Instant email membership with full gallery access — no email code required')
    : (isFa ? 'دسترسی امن با ایمیل برای مجموعه‌داران، هنرمندان و نگارخانه‌ها' : 'Email access for collectors, artists, and galleries');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        className="npv-dialog relative w-full max-w-[460px] max-h-[92dvh] overflow-y-auto bg-[#F7F4EE] border border-[#E2DBD0] rounded-3xl shadow-2xl text-[#1C1B18] p-6 sm:p-8"
        dir={isFa ? 'rtl' : 'ltr'}
      >
        {/* Subtle Editorial Warm Glow */}
        <div className="absolute -top-12 -right-12 w-40 h-40 bg-[#9C7A54]/10 blur-3xl rounded-full pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-40 h-40 bg-[#2B2623]/10 blur-3xl rounded-full pointer-events-none" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label={isFa ? 'بستن' : 'Close'}
          className={`absolute top-4 ${isFa ? 'left-4' : 'right-4'} flex h-11 w-11 items-center justify-center rounded-full bg-white border border-[#E2DBD0] text-[#2B2623] hover:bg-[#EFEAE0] transition-colors cursor-pointer`}
        >
          <X className="w-4 h-4" />
        </button>

        {/* Curatorial Header */}
        <div className="text-center space-y-2 mb-6 pt-1">
          <img
            src={activeLogo}
            alt={isFa ? `لوگوی ${siteSettings.brand.nameFa}` : `${siteSettings.brand.nameEn} Logo`}
            referrerPolicy="no-referrer"
            className="mx-auto h-14 w-14 rounded-2xl object-cover border border-[#E2DBD0] shadow-sm"
          />
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#1C1B18]">
              {headerTitle}
            </h2>
            <p className="text-xs text-[#6E675F] leading-relaxed max-w-xs mx-auto">
              {headerSubtitle}
            </p>
          </div>
        </div>

        {noticeMessage && !user && (
          <div className="p-3.5 mb-5 text-xs bg-[#FAF1E2] border border-[#A66E24]/30 text-[#1C1B18] rounded-2xl flex items-start gap-3 leading-relaxed font-medium">
            <FolderHeart className="w-5 h-5 text-[#A66E24] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold text-[#A66E24] block">
                {isFa ? 'نیازمند ورود به حساب کاربری:' : 'Sign In Required:'}
              </span>
              <p>{noticeMessage}</p>
            </div>
          </div>
        )}

        {error && (() => {
          const mapped = getFriendlyErrorMessage(error);
          return (
            <div
              role="alert"
              className="p-3.5 mb-5 text-xs bg-[#FAEAEA] border border-[#9E3333]/25 rounded-2xl space-y-2 text-start"
              dir={isFa ? 'rtl' : 'ltr'}
            >
              <div className="flex items-start gap-2 text-[#9E3333] font-bold leading-relaxed">
                <span className="shrink-0">⚠️</span>
                <span>{isFa ? mapped.farsi : mapped.english}</span>
              </div>
              {mapped.english !== mapped.farsi && (
                <div className="pt-1.5 border-t border-[#9E3333]/15 text-[10px] text-[#9E3333]/80 font-mono tracking-tight text-left" dir="ltr">
                  <span className="font-semibold">System Error:</span> {error}
                </div>
              )}
            </div>
          );
        })()}

        {/* Logged In Profile View */}
        {user ? (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-white border border-[#E2DBD0] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#6E675F]">{isFa ? 'نام شما:' : 'Name:'}</span>
                <span className="text-sm font-bold text-[#1C1B18]">{user.displayName}</span>
              </div>
              {user.phoneNumber && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#6E675F]">{isFa ? 'شماره موبایل:' : 'Mobile:'}</span>
                  <div className="flex items-center gap-1.5" dir="ltr">
                    <span className="text-sm font-mono font-semibold text-[#1C1B18]">{user.phoneNumber}</span>
                    {user.phoneVerified && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2F684E]" aria-label="Verified" />
                    )}
                  </div>
                </div>
              )}
              {visibleEmail && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#6E675F]">{isFa ? 'ایمیل:' : 'Email:'}</span>
                  <span className="text-sm font-mono text-[#6E675F] truncate" dir="ltr">{visibleEmail}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#6E675F]">{isFa ? 'نقش کاربری:' : 'Access Role:'}</span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold capitalize ${
                    user.role === 'admin'
                      ? 'bg-[#FAEAEA] text-[#9E3333] border border-[#9E3333]/25'
                      : user.role === 'seller'
                      ? 'bg-[#EFE5D8] text-[#7D5F3E] border border-[#9C7A54]/30'
                      : 'bg-[#E8F2EC] text-[#2F684E] border border-[#2F684E]/25'
                  }`}
                >
                  {user.role === 'admin' ? (
                    <Shield className="w-3.5 h-3.5" />
                  ) : user.role === 'seller' ? (
                    <Store className="w-3.5 h-3.5" />
                  ) : (
                    <UserCheck className="w-3.5 h-3.5" />
                  )}
                  {user.role === 'admin'
                    ? (isFa ? 'مدیر گالری' : 'Curator Admin')
                    : user.role === 'seller'
                    ? (isFa ? 'هنرمند / نگارخانه' : 'Artist / Gallery')
                    : (isFa ? 'بازدیدکننده / مجموعه‌دار' : 'Collector / Visitor')}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2DBD0] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowChangePassword((prev) => !prev)}
                className="w-full min-h-11 flex items-center justify-between px-4 py-3 text-xs font-bold text-[#1C1B18] hover:bg-[#FAF8F4] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#9C7A54]" />
                  <span>{isFa ? 'تنظیمات ایمیل، تغییر رمز و امنیت' : 'Email, Password & Security'}</span>
                </span>
                <span className="text-[11px] text-[#6E675F]">
                  {showChangePassword ? (isFa ? 'بستن' : 'Hide') : (isFa ? 'باز کردن' : 'Open')}
                </span>
              </button>
              {showChangePassword && (
                <div className="px-4 pb-4 pt-3 border-t border-[#E2DBD0] space-y-4">
                  <AccountEmailForm language={language} />
                  <ChangePasswordForm language={language} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={signOut}
                className="min-h-11 flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#9E3333] text-[#F7F4EE] hover:bg-[#822626] transition-all font-bold text-xs cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {isFa ? 'خروج از حساب' : 'Logout'}
              </button>

              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-4 py-3 rounded-xl bg-white border border-[#E2DBD0] text-[#1C1B18] hover:bg-[#EFEAE0] transition-all font-bold text-xs cursor-pointer"
              >
                {isFa ? 'بستن پنجره' : 'Close Window'}
              </button>
            </div>
          </div>
        ) : (
          /* Unauthenticated Email Auth Flow: Sign In (Default) / Create Account / Password Recovery */
          <div className="space-y-5">
            {!recoveryMode && (
              <div
                role="tablist"
                aria-label={isFa ? 'انتخاب ورود یا ساخت اکانت' : 'Sign in or create account'}
                className="grid grid-cols-2 gap-2 p-1.5 bg-[#EFEAE0] border border-[#E2DBD0] rounded-2xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'login'}
                  data-testid="auth-tab-login"
                  onClick={() => switchTab('login')}
                  className={`min-h-11 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                    activeTab === 'login'
                      ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                      : 'text-[#575049] hover:text-[#1C1B18] hover:bg-white/60'
                  }`}
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>{isFa ? 'ورود به حساب' : 'Sign In'}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'signup'}
                  data-testid="auth-tab-signup"
                  onClick={() => switchTab('signup')}
                  className={`min-h-11 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition-all cursor-pointer ${
                    activeTab === 'signup'
                      ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                      : 'bg-white/80 text-[#2B2623] border border-[#9C7A54]/35 hover:bg-white hover:border-[#9C7A54]'
                  }`}
                >
                  <UserPlus className="w-4 h-4 shrink-0 text-[#9C7A54]" />
                  <span>{isFa ? 'ساخت اکانت جدید' : 'Create Account'}</span>
                </button>
              </div>
            )}

            {recoveryMode ? (
              /* Password Recovery Flow */
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-[#E2DBD0]">
                  <span className="text-xs font-bold text-[#6E675F]">
                    {isFa ? 'بازیابی با کد یک‌بارمصرف ایمیل' : 'Email Recovery Code'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMode(false);
                      setRecoveryStep('input');
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9C7A54] hover:text-[#7D5F3E] cursor-pointer"
                  >
                    {isFa ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
                    <span>{isFa ? 'بازگشت به ورود' : 'Back to Sign In'}</span>
                  </button>
                </div>

                {recoveryStep === 'input' ? (
                  <form onSubmit={handleRequestPasswordRecovery} className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="auth-recovery-email" className="text-xs font-bold text-[#1C1B18] block">
                        {isFa ? 'ایمیل حساب کاربری' : 'Account Email Address'}
                      </label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                        <input
                          id="auth-recovery-email"
                          type="email"
                          autoComplete="email"
                          maxLength={INPUT_LIMITS.email}
                          value={email}
                          onChange={(e) => setEmail(sanitizeEmailInput(e.target.value, INPUT_LIMITS.email))}
                          placeholder="user@example.com"
                          dir="ltr"
                          className={`w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-10 pl-4 text-right' : 'pl-10 pr-4 text-left'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all`}
                          required
                        />
                      </div>
                      <p className="text-[11px] text-[#6E675F] leading-relaxed">
                        {isFa
                          ? 'کد ۶ رقمی بازیابی به ایمیل ثبت‌شده ارسال می‌شود تا رمز عبور جدید تنظیم کنید.'
                          : 'A 6-digit recovery code will be sent to your registered email.'}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-12 py-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <KeyRound className="w-4 h-4" />
                          <span>{isFa ? 'ارسال کد بازیابی رمز عبور' : 'Send Recovery Code'}</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyPasswordRecovery} className="space-y-3.5">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-white border border-[#E2DBD0] text-xs">
                      <div className="space-y-0.5">
                        <span className="text-[#6E675F] block text-[11px]">
                          {isFa ? 'کد بازیابی ارسال شد به:' : 'Recovery code sent to:'}
                        </span>
                        <span className="font-mono font-bold text-[#1C1B18]" dir="ltr">
                          {recoveryMaskedEmail || recoveryNormalizedEmail}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryStep('input');
                          setRecoveryCode('');
                          setError(null);
                        }}
                        className="flex items-center gap-1 text-xs font-bold text-[#9C7A54] hover:underline cursor-pointer"
                      >
                        <span>{isFa ? 'تغییر ایمیل' : 'Change'}</span>
                      </button>
                    </div>

                    {recoveryDevCodeHint && (
                      <div className="p-2.5 rounded-xl bg-[#FAF1E2] border border-[#A66E24]/30 text-[#1C1B18] text-[11px] flex items-center justify-between gap-2">
                        <span>{isFa ? 'کد آزمایشی بازیابی (Dev Mode):' : 'Preview Recovery Code:'}</span>
                        <span className="font-mono font-black text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-[#D6CEC1]" dir="ltr">
                          {recoveryDevCodeHint}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label htmlFor="auth-recovery-code" className="text-xs font-bold text-[#1C1B18] block">
                        {isFa ? 'کد بازیابی ۶ رقمی' : '6-Digit Recovery Code'}
                      </label>
                      <input
                        id="auth-recovery-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        dir="ltr"
                        value={recoveryCode}
                        onChange={(e) =>
                          setRecoveryCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="— — — — — —"
                        className="w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 px-4 text-center text-lg font-mono font-black tracking-[0.45em] text-[#1C1B18] placeholder:text-[#D6CEC1] focus:outline-none focus:border-[#9C7A54]"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="auth-recovery-password" className="text-xs font-bold text-[#1C1B18] block">
                        {isFa ? 'رمز عبور جدید (حداقل ۸ کاراکتر)' : 'New Password (min 8 characters)'}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                        <input
                          id="auth-recovery-password"
                          type="password"
                          minLength={8}
                          maxLength={INPUT_LIMITS.password}
                          value={recoveryNewPassword}
                          onChange={(e) => setRecoveryNewPassword(sanitizePasswordInput(e.target.value, INPUT_LIMITS.password))}
                          placeholder="••••••••"
                          dir="ltr"
                          className={`w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-10 pl-4 text-right' : 'pl-10 pr-4 text-left'} text-sm text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]`}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="auth-recovery-confirm" className="text-xs font-bold text-[#1C1B18] block">
                        {isFa ? 'تکرار رمز عبور جدید' : 'Confirm New Password'}
                      </label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                        <input
                          id="auth-recovery-confirm"
                          type="password"
                          minLength={8}
                          maxLength={INPUT_LIMITS.password}
                          value={recoveryConfirmPassword}
                          onChange={(e) => setRecoveryConfirmPassword(sanitizePasswordInput(e.target.value, INPUT_LIMITS.password))}
                          placeholder="••••••••"
                          dir="ltr"
                          className={`w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-10 pl-4 text-right' : 'pl-10 pr-4 text-left'} text-sm text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]`}
                          required
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-12 py-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      {loading ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <Shield className="w-4 h-4" />
                          <span>{isFa ? 'تغییر رمز عبور و ورود به حساب' : 'Reset Password & Sign In'}</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-[#6E675F]">
                        {recoveryResendSeconds > 0
                          ? (isFa ? `ارسال مجدد تا ${formatCountdown(recoveryResendSeconds)}` : `Resend in ${formatCountdown(recoveryResendSeconds)}`)
                          : (isFa ? 'کد را دریافت نکردید؟' : 'Did not receive the code?')}
                      </span>
                      <button
                        type="button"
                        disabled={recoveryResendSeconds > 0 || loading}
                        onClick={() => handleRequestPasswordRecovery()}
                        className="flex items-center gap-1 font-bold text-[#9C7A54] disabled:opacity-40 hover:underline cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{isFa ? 'ارسال مجدد کد' : 'Resend Code'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : activeTab === 'login' ? (
              /* Email & Password Login View (Default Active) */
              <div className="space-y-4">
                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="auth-login-email" className="text-xs font-bold text-[#1C1B18] block">
                      {isFa ? 'آدرس ایمیل' : 'Email Address'}
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                      <input
                        id="auth-login-email"
                        type="email"
                        autoComplete="email"
                        maxLength={INPUT_LIMITS.email}
                        value={email}
                        onChange={(e) => setEmail(sanitizeEmailInput(e.target.value, INPUT_LIMITS.email))}
                        placeholder="user@dotvisionx.com"
                        dir="ltr"
                        className={`w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-10 pl-4 text-right' : 'pl-10 pr-4 text-left'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all`}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="auth-login-password" className="text-xs font-bold text-[#1C1B18]">
                        {isFa ? 'رمز عبور' : 'Password'}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryMode(true);
                          setRecoveryStep('input');
                          setError(null);
                        }}
                        className="text-[11px] font-bold text-[#9C7A54] hover:text-[#7D5F3E] hover:underline cursor-pointer"
                      >
                        {isFa ? 'فراموشی رمز عبور؟' : 'Forgot password?'}
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                      <input
                        id="auth-login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        maxLength={INPUT_LIMITS.password}
                        value={password}
                        onChange={(e) => setPassword(sanitizePasswordInput(e.target.value, INPUT_LIMITS.password))}
                        placeholder="••••••••"
                        dir="ltr"
                        className={`w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-10 pl-11 text-right' : 'pl-10 pr-11 text-left'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all`}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={isFa ? 'نمایش یا مخفی کردن رمز عبور' : 'Toggle password visibility'}
                        className="absolute top-1.5 end-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-[#8A8177] hover:text-[#1C1B18] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    data-testid="auth-login-submit"
                    className="w-full min-h-12 py-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <LogIn className="w-4 h-4" />
                        <span>{isFa ? 'ورود به حساب کاربری' : 'Sign In'}</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Prominent Create Account Callout Card */}
                <div className="pt-1">
                  <div className="relative flex items-center justify-center my-2">
                    <div className="w-full border-t border-[#E2DBD0]" />
                    <span className="px-3 text-[11px] font-medium text-[#6E675F] bg-[#F7F4EE] whitespace-nowrap">
                      {isFa ? 'حساب کاربری ندارید؟' : 'New to dotVisionX?'}
                    </span>
                    <div className="w-full border-t border-[#E2DBD0]" />
                  </div>

                  <button
                    type="button"
                    data-testid="auth-open-signup-cta"
                    onClick={() => switchTab('signup')}
                    className="w-full min-h-12 mt-2 px-4 py-3 rounded-2xl bg-white border border-[#9C7A54]/45 hover:border-[#9C7A54] hover:bg-[#FAF8F4] transition-all flex items-center justify-between gap-3 cursor-pointer group shadow-xs"
                  >
                    <div className={`text-start space-y-0.5`}>
                      <span className="block text-xs sm:text-sm font-black text-[#1C1B18] group-hover:text-[#7D5F3E] transition-colors">
                        {isFa ? 'ساخت اکانت جدید' : 'Create a New Account'}
                      </span>
                      <span className="block text-[11px] text-[#6E675F]">
                        {isFa ? 'ثبت‌نام سریع با ایمیل و ورود آنی' : 'Quick email sign-up with instant access'}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFEAE0] text-[#2B2623] text-xs font-bold whitespace-nowrap shrink-0 group-hover:bg-[#2B2623] group-hover:text-[#F7F4EE] transition-colors">
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{isFa ? 'ثبت‌نام' : 'Sign Up'}</span>
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              /* Create New Account View (Direct, No Email Verification Step) */
              <div className="space-y-4">
                <form onSubmit={handleSignupSubmit} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label htmlFor="auth-signup-name" className="text-xs font-bold text-[#1C1B18] block">
                      {isFa ? 'نام و نام خانوادگی' : 'Full Name'}
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                      <input
                        id="auth-signup-name"
                        type="text"
                        autoComplete="name"
                        maxLength={INPUT_LIMITS.name}
                        value={displayName}
                        onChange={(e) => setDisplayName(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.name }))}
                        placeholder={isFa ? 'علی رضایی' : 'Alex Morgan'}
                        className="w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ps-10 pe-4 text-start text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-signup-email" className="text-xs font-bold text-[#1C1B18] block">
                      {isFa ? 'آدرس ایمیل' : 'Email Address'}
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                      <input
                        id="auth-signup-email"
                        type="email"
                        autoComplete="email"
                        maxLength={INPUT_LIMITS.email}
                        value={email}
                        onChange={(e) => setEmail(sanitizeEmailInput(e.target.value, INPUT_LIMITS.email))}
                        placeholder="user@dotvisionx.com"
                        dir="ltr"
                        className={`w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-10 pl-4 text-right' : 'pl-10 pr-4 text-left'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all`}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="auth-signup-password" className="text-xs font-bold text-[#1C1B18]">
                        {isFa ? 'رمز عبور' : 'Password'}
                      </label>
                      <span className="text-[11px] text-[#6E675F]">
                        {isFa ? 'حداقل ۸ کاراکتر' : 'Min 8 characters'}
                      </span>
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute top-3.5 start-3.5 w-4 h-4 text-[#8A8177]" />
                      <input
                        id="auth-signup-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        minLength={8}
                        maxLength={INPUT_LIMITS.password}
                        value={password}
                        onChange={(e) => setPassword(sanitizePasswordInput(e.target.value, INPUT_LIMITS.password))}
                        placeholder="••••••••"
                        dir="ltr"
                        className={`w-full min-h-11 bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-10 pl-11 text-right' : 'pl-10 pr-11 text-left'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all`}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={isFa ? 'نمایش یا مخفی کردن رمز عبور' : 'Toggle password visibility'}
                        className="absolute top-1.5 end-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-[#8A8177] hover:text-[#1C1B18] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E2DBD0] bg-white p-3 space-y-2">
                    <label className="flex items-start gap-2.5 text-xs text-[#1C1B18] cursor-pointer leading-5">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#2B2623] rounded cursor-pointer"
                      />
                      <span>
                        {isFa
                          ? 'قوانین و مقررات گالری را مطالعه کردم و با زدن این تیک موافقت خود را اعلام می‌دارم.'
                          : 'I have read the Gallery Terms & Rules and accept them by checking this box.'}
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowTermsModal(true)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#9C7A54] hover:underline cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{isFa ? 'مشاهده قوانین و مقررات گالری هنر dotVisionX' : 'View dotVisionX Terms & Rules'}</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !acceptedTerms}
                    data-testid="auth-signup-submit"
                    className="w-full min-h-12 py-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>{isFa ? 'ساخت اکانت جدید و ورود' : 'Create Account & Sign In'}</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="rounded-xl border border-[#D6CEC1] bg-[#EFE5D8]/60 p-3 text-[11px] leading-6 text-[#2B2623] flex items-start gap-2.5">
                  <Store className="w-4 h-4 text-[#9C7A54] shrink-0 mt-1" />
                  <div className="space-y-1">
                    <p className="font-black">
                      {isFa ? 'هنرمند یا نگارخانه هستید؟' : 'Are you an artist or gallery?'}
                    </p>
                    <p className="text-[#6E675F]">
                      {isFa
                        ? 'ابتدا با ایمیل ثبت‌نام کنید و سپس از صفحه تماس با ما یا چت کیوریتوری درخواست ارتقا به حساب هنرمند/نگارخانه ارسال کنید تا پنل ثبت آثار برایتان فعال شود.'
                        : 'Create your member account first, then message our curatorial desk via Contact Us or live chat to activate your Artist/Gallery studio panel.'}
                    </p>
                    <a
                      href="/contact"
                      onClick={(e) => {
                        e.preventDefault();
                        onClose();
                        window.history.pushState({ npvNavigation: true }, '', '/contact');
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }}
                      className="inline-block font-bold text-[#7D5F3E] underline underline-offset-2 hover:text-[#1C1B18]"
                    >
                      {isFa ? 'رفتن به صفحه تماس و درخواست همکاری ←' : 'Go to Contact & Partner Request →'}
                    </a>
                  </div>
                </div>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => switchTab('login')}
                    className="text-xs font-bold text-[#6E675F] hover:text-[#1C1B18] transition-colors cursor-pointer"
                  >
                    {isFa ? 'قبلاً اکانت ساخته‌اید؟ ورود به حساب' : 'Already have an account? Sign In'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </motion.div>

      {showTermsModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#141210]/70 backdrop-blur-sm"
          dir={isFa ? 'rtl' : 'ltr'}
          onClick={() => setShowTermsModal(false)}
        >
          <div
            className="w-full max-w-lg max-h-[82dvh] overflow-y-auto rounded-3xl bg-[#F7F4EE] border border-[#E2DBD0] p-5 sm:p-6 shadow-2xl text-[#1C1B18] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2DBD0] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#9C7A54]" />
                <h3 className="text-base font-black">
                  {isFa ? 'قوانین و مقررات استفاده از گالری هنر dotVisionX' : 'dotVisionX Art Gallery Terms & Rules'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFEAE0] text-[#2B2623] hover:bg-[#E2DBD0] cursor-pointer"
                aria-label={isFa ? 'بستن' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-6 text-[#6E675F]">
              {isFa ? (
                <>
                  <p>
                    ۱. <strong className="text-[#1C1B18]">کاربری و اصالت اطلاعات:</strong> عضویت در گالری هنر dotVisionX به معنای پذیرش مسئولیت صحت اطلاعات واردشده (نام، شماره تماس، ایمیل و نشانی) در فرآیند استعلام و ثبت درخواست آثار هنری است.
                  </p>
                  <p>
                    ۲. <strong className="text-[#1C1B18]">حریم خصوصی و امنیت حساب:</strong> اطلاعات تماس و پیام‌های پشتیبانی و گفتگو با نگارخانه‌ها و هنرمندان با استانداردهای امنیتی نگهداری شده و صرفاً در جهت پیگیری آثار و پاسخگویی استفاده می‌شود.
                  </p>
                  <p>
                    ۳. <strong className="text-[#1C1B18]">نمایش سه‌بعدی و مشاهده زنده در محیط:</strong> آتلیه پیش‌نمایش dotVisionX برای کمک به ارزیابی دقیق‌تر ابعاد و تناسب اثر در فضا طراحی شده است؛ اختلاف جزئی نور و کالیبراسیون نمایشگر ممکن است با اثر فیزیکی متفاوت باشد و ملاک نهایی شناسنامه اثر ثبت‌شده توسط نگارخانه است.
                  </p>
                  <p>
                    ۴. <strong className="text-[#1C1B18]">رفتار حرفه‌ای در گفتگو و نقد آثار:</strong> ارسال هرگونه محتوای توهین‌آمیز، تبلیغات غیرمرتبط یا فایل‌های غیرمجاز در گفتگو و بخش نقدها ممنوع بوده و می‌تواند منجر به تعلیق حساب کاربری شود.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    1. <strong className="text-[#1C1B18]">Account & Data Accuracy:</strong> Registering on dotVisionX Art Gallery confirms that your provided contact and delivery information is accurate for curatorial inquiries and acquisitions.
                  </p>
                  <p>
                    2. <strong className="text-[#1C1B18]">Privacy & Security:</strong> Account credentials, chats, and attachments are stored securely and used solely for gallery support and artwork fulfillment.
                  </p>
                  <p>
                    3. <strong className="text-[#1C1B18]">3D & AR Visualization:</strong> dotVisionX provides scale-accurate AR previews; slight variations in ambient lighting and display calibration may occur relative to physical artworks.
                  </p>
                  <p>
                    4. <strong className="text-[#1C1B18]">Acceptable Conduct:</strong> Abusive behavior, spam, or unauthorized uploads in chat or critiques are prohibited and may result in account suspension.
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2DBD0]">
              <button
                type="button"
                onClick={() => {
                  setAcceptedTerms(true);
                  setShowTermsModal(false);
                }}
                className="rounded-xl bg-[#2B2623] px-4 py-2.5 text-xs font-bold text-[#F7F4EE] hover:bg-[#171412] cursor-pointer"
              >
                {isFa ? 'موافقم و تایید می‌کنم' : 'Accept & Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
