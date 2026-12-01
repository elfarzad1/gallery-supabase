import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { localAuthMode } from '../lib/localAuth';
import ChangePasswordForm from './ChangePasswordForm';
import AccountEmailForm from './AccountEmailForm';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import {
  User,
  Mail,
  Lock,
  Shield,
  X,
  LogOut,
  FolderHeart,
  Store,
  UserCheck,
  Smartphone,
  KeyRound,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  FileText
} from 'lucide-react';
import { motion } from 'motion/react';

interface AuthPortalProps {
  onClose: () => void;
  language: 'fa' | 'en';
  noticeMessage?: string | null;
}

export default function AuthPortal({ onClose, language, noticeMessage }: AuthPortalProps) {
  const {
    user,
    signIn,
    signUp,
    verifyEmailActivation,
    resendEmailActivation,
    requestMobileOtp,
    verifyMobileOtp,
    requestPasswordRecovery,
    verifyPasswordRecovery,
    signOut,
  } = useAuth();
  const [authMethod, setAuthMethod] = useState<'phone' | 'email'>('phone');
  const [emailSubMode, setEmailSubMode] = useState<'password' | 'recovery'>('password');
  const [isSignUp, setIsSignUp] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);

  // Email + Password fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  // Email account activation verification state
  const [activationPending, setActivationPending] = useState(false);
  const [activationEmail, setActivationEmail] = useState('');
  const [activationMaskedEmail, setActivationMaskedEmail] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [activationResendSeconds, setActivationResendSeconds] = useState(0);
  const [activationDevCodeHint, setActivationDevCodeHint] = useState<string | null>(null);

  // Password recovery state
  const [recoveryStep, setRecoveryStep] = useState<'input' | 'verify'>('input');
  const [recoveryNormalizedEmail, setRecoveryNormalizedEmail] = useState('');
  const [recoveryMaskedEmail, setRecoveryMaskedEmail] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [recoveryResendSeconds, setRecoveryResendSeconds] = useState(0);
  const [recoveryDevCodeHint, setRecoveryDevCodeHint] = useState<string | null>(null);

  // Mobile OTP state
  const [phoneStep, setPhoneStep] = useState<'input' | 'verify'>('input');
  const [phoneInput, setPhoneInput] = useState('');
  const [normalizedPhoneLocal, setNormalizedPhoneLocal] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpDisplayName, setOtpDisplayName] = useState('');
  const [isExistingOtpUser, setIsExistingOtpUser] = useState(true);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isFa = language === 'fa';

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  useEffect(() => {
    if (recoveryResendSeconds <= 0) return;
    const timer = setInterval(() => {
      setRecoveryResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [recoveryResendSeconds]);

  useEffect(() => {
    if (activationResendSeconds <= 0) return;
    const timer = setInterval(() => {
      setActivationResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [activationResendSeconds]);

  useEffect(() => {
    if (!user) {
      setPhoneStep('input');
      setOtpCode('');
      setOtpDisplayName('');
      setDevCodeHint(null);
      setRecoveryStep('input');
      setRecoveryCode('');
      setRecoveryNewPassword('');
      setRecoveryConfirmPassword('');
      setRecoveryDevCodeHint(null);
      setActivationPending(false);
      setActivationCode('');
      setActivationDevCodeHint(null);
      setShowChangePassword(false);
    }
  }, [user]);

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const toAsciiDigits = (str: string) =>
    str
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  const getFriendlyErrorMessage = (rawError: string): { farsi: string; english: string } => {
    const lower = rawError.toLowerCase();

    if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
      return {
        farsi: 'ایمیل یا رمز عبور اشتباه است. لطفاً اطلاعات ورود خود را بررسی کنید.',
        english: 'Invalid login credentials. Please check your email or password.'
      };
    }
    if (lower.includes('email not confirmed')) {
      return {
        farsi: 'ایمیل شما هنوز تأیید نشده است. لطفاً صندوق ورودی ایمیل خود را برای لینک فعال‌سازی بررسی کنید.',
        english: 'Email is not confirmed yet. Please check your inbox for the activation link.'
      };
    }
    if (lower.includes('user not found')) {
      return {
        farsi: 'کاربری با این آدرس ایمیل یافت نشد.',
        english: 'No user found with this email address.'
      };
    }
    if (lower.includes('password must contain at least 8') || lower.includes('password must contain at least 12')) {
      return {
        farsi: 'رمز عبور باید حداقل ۸ نویسه داشته باشد.',
        english: 'Password must contain at least 8 characters.'
      };
    }
    if (lower.includes('password is too short')) {
      return {
        farsi: 'رمز عبور بسیار کوتاه است. حداقل باید شامل ۶ کاراکتر باشد.',
        english: 'Password is too short. It must be at least 6 characters long.'
      };
    }
    if (lower.includes('email already in use') || lower.includes('user already exists') || lower.includes('already registered')) {
      return {
        farsi: 'این ایمیل قبلاً ثبت نام شده است. لطفاً به حساب خود وارد شوید.',
        english: 'This email is already registered. Please sign in instead.'
      };
    }
    if (lower.includes('invalid email')) {
      return {
        farsi: 'فرمت آدرس ایمیل وارد شده معتبر نمی‌باشد.',
        english: 'The email address format is invalid.'
      };
    }
    if (lower.includes('network') || lower.includes('failed to fetch')) {
      return {
        farsi: 'خطا در اتصال به شبکه. لطفاً اتصال اینترنت خود را بررسی کنید.',
        english: 'Network connection error. Please check your internet connection.'
      };
    }
    if (lower.includes('rate limit') || lower.includes('too many requests')) {
      return {
        farsi: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد مجدداً تلاش کنید.',
        english: 'Too many requests. Please wait a few minutes before trying again.'
      };
    }

    return {
      farsi: rawError,
      english: rawError
    };
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isSignUp && !acceptedTerms) {
      setError(
        isFa
          ? 'مطالعه و تایید قوانین و مقررات dotVisionX برای ثبت‌نام الزامی است.'
          : 'You must read and accept the dotVisionX Terms & Rules to register.'
      );
      return;
    }
    setLoading(true);

    try {
      if (isSignUp) {
        if (!displayName.trim()) {
          throw new Error(isFa ? 'نام و نام خانوادگی اجباری است' : 'Display name is required');
        }
        const regResult = await signUp(email, password, displayName.trim(), 'visitor', true);
        if (regResult.requiresEmailVerification) {
          setActivationEmail(regResult.email || email.trim().toLowerCase());
          setActivationMaskedEmail(regResult.maskedEmail || email.trim().toLowerCase());
          setActivationResendSeconds(regResult.cooldownSeconds || 60);
          setActivationDevCodeHint(regResult.devCodeHint || null);
          setActivationCode('');
          setActivationPending(true);
          return;
        }
      } else {
        try {
          await signIn(email, password);
        } catch (loginErr: any) {
          if (loginErr?.code === 'EMAIL_NOT_VERIFIED') {
            const targetEmail = String(loginErr.email || email).trim().toLowerCase();
            setActivationEmail(targetEmail);
            setActivationMaskedEmail(targetEmail);
            setActivationResendSeconds(0);
            setActivationDevCodeHint(null);
            setActivationCode('');
            setActivationPending(true);
            setError(
              isFa
                ? 'حساب شما هنوز فعال نشده است. کد ۶ رقمی ارسال‌شده به ایمیلتان را وارد کنید یا درخواست ارسال مجدد دهید.'
                : 'Your account is not active yet. Enter the 6-digit code sent to your email or resend a new code.'
            );
            return;
          }
          throw loginErr;
        }
      }
      onClose();
    } catch (err: any) {
      setError(err.message || (isFa ? 'عملیات ناموفق بود. مجدداً تلاش کنید.' : 'Action failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = toAsciiDigits(activationCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'لطفاً کد ۶ رقمی فعال‌سازی ایمیل را کامل وارد کنید.' : 'Please enter the 6-digit activation code.');
      return;
    }
    setLoading(true);
    try {
      await verifyEmailActivation(activationEmail || email.trim().toLowerCase(), digits);
      setActivationPending(false);
      setActivationCode('');
      setActivationDevCodeHint(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || (isFa ? 'کد فعال‌سازی نامعتبر است.' : 'Invalid activation code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResendEmailActivation = async () => {
    setError(null);
    const targetEmail = (activationEmail || email).trim().toLowerCase();
    if (!targetEmail) return;
    setLoading(true);
    try {
      const res = await resendEmailActivation(targetEmail);
      setActivationEmail(res.email || targetEmail);
      setActivationMaskedEmail(res.maskedEmail || targetEmail);
      setActivationResendSeconds(res.cooldownSeconds || 60);
      setActivationDevCodeHint(res.devCodeHint || null);
      setActivationCode('');
    } catch (err: any) {
      setError(err?.message || (isFa ? 'خطا در ارسال مجدد کد فعال‌سازی.' : 'Failed to resend activation code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    const cleanedPhone = toAsciiDigits(phoneInput).trim();
    if (!cleanedPhone) {
      setError(isFa ? 'لطفاً شماره موبایل خود را وارد کنید.' : 'Please enter your mobile number.');
      return;
    }

    setLoading(true);
    try {
      const result = await requestMobileOtp(cleanedPhone);
      setNormalizedPhoneLocal(result.phoneLocal || cleanedPhone);
      setMaskedPhone(result.maskedPhone || cleanedPhone);
      setIsExistingOtpUser(result.isExistingUser);
      setResendSeconds(result.cooldownSeconds || 60);
      setDevCodeHint(result.devCodeHint || null);
      setOtpCode('');
      setPhoneStep('verify');
    } catch (err: any) {
      setError(err.message || (isFa ? 'خطا در ارسال کد تایید.' : 'Failed to send verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = toAsciiDigits(otpCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'لطفاً کد ۶ رقمی ارسال‌شده را کامل وارد کنید.' : 'Please enter the 6-digit verification code.');
      return;
    }
    if (!isExistingOtpUser && !acceptedTerms) {
      setError(
        isFa
          ? 'مطالعه و تایید قوانین و مقررات dotVisionX برای ثبت‌نام الزامی است.'
          : 'You must read and accept the dotVisionX Terms & Rules to register.'
      );
      return;
    }

    setLoading(true);
    try {
      await verifyMobileOtp(
        normalizedPhoneLocal || toAsciiDigits(phoneInput).trim(),
        digits,
        !isExistingOtpUser ? otpDisplayName.trim() : undefined,
        !isExistingOtpUser ? true : undefined
      );
      onClose();
    } catch (err: any) {
      setError(err.message || (isFa ? 'کد تایید نامعتبر است.' : 'Invalid verification code.'));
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
      setError(err.message || (isFa ? 'خطا در ارسال کد بازیابی رمز عبور.' : 'Failed to send password recovery code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const digits = toAsciiDigits(recoveryCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'لطفاً کد ۶ رقمی ارسال‌شده به ایمیل را وارد کنید.' : 'Please enter the 6-digit recovery code.');
      return;
    }
    if (recoveryNewPassword.length < 8) {
      setError(isFa ? 'رمز عبور جدید باید حداقل ۸ نویسه داشته باشد.' : 'Password must contain at least 8 characters.');
      return;
    }
    if (recoveryNewPassword !== recoveryConfirmPassword) {
      setError(isFa ? 'تکرار رمز عبور جدید با رمز عبور جدید مطابقت ندارد.' : 'New password confirmation does not match.');
      return;
    }

    setLoading(true);
    try {
      await verifyPasswordRecovery(
        recoveryNormalizedEmail || email.trim().toLowerCase(),
        digits,
        recoveryNewPassword
      );
      onClose();
    } catch (err: any) {
      setError(err.message || (isFa ? 'بازیابی رمز عبور ناموفق بود.' : 'Password recovery failed.'));
    } finally {
      setLoading(false);
    }
  };

  const visibleEmail =
    user?.email && !user.email.endsWith('@otp.npv.local') ? user.email : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="npv-dialog relative w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#F7F4EE] border border-[#E2DBD0] rounded-3xl shadow-2xl text-[#1C1B18] p-5 sm:p-8"
        dir={isFa ? 'rtl' : 'ltr'}
      >
        {/* Subtle Warm Accents */}
        <div className="absolute -top-10 -right-10 w-40 h-40 bg-[#9C7A54]/10 blur-3xl rounded-full pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-[#2B2623]/10 blur-3xl rounded-full pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label={isFa ? 'بستن' : 'Close'}
          className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-white border border-[#E2DBD0] text-[#2B2623] hover:bg-[#EFEAE0] transition-all cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="text-center space-y-1.5 mb-5">
          <img
            src={dotVisionXLogo}
            alt="لوگوی گالری هنر dotVisionX"
            referrerPolicy="no-referrer"
            className="mx-auto mb-2 h-14 w-14 rounded-2xl object-cover border border-[#E2DBD0] shadow-md"
          />
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-[#1C1B18]">
            {user
              ? (isFa ? 'پروفایل کاربری گالری' : 'Gallery Member Profile')
              : authMethod === 'phone'
              ? (isFa ? 'ورود سریع با شماره موبایل' : 'Mobile OTP Login')
              : isSignUp
              ? (isFa ? 'عضویت در گالری هنر dotVisionX' : 'Join dotVisionX Art Gallery')
              : (isFa ? 'ورود با ایمیل و رمز عبور' : 'Email & Password Login')}
          </h2>
          <p className="text-xs text-[#6E675F]">
            {user
              ? (isFa ? `وارد شده به عنوان ${user.displayName}` : `Logged in as ${user.displayName}`)
              : (isFa ? 'احراز هویت امن برای مجموعه‌داران، هنرمندان و نگارخانه‌ها' : 'Secure access for Collectors, Artists, Galleries, and Curators')}
          </p>
        </div>

        {noticeMessage && !user && (
          <div className="p-3.5 mb-4 text-xs bg-[#FAF1E2] border border-[#A66E24]/30 text-[#1C1B18] rounded-2xl flex items-start gap-3 leading-relaxed font-medium">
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
            <div className="p-3.5 mb-4 text-xs bg-[#FAEAEA] border border-[#9E3333]/25 rounded-2xl space-y-2 text-right" dir="rtl">
              <div className="flex items-start gap-2 text-[#9E3333] font-bold leading-relaxed">
                <span className="shrink-0">⚠️</span>
                <span>{mapped.farsi}</span>
              </div>
              {mapped.english !== mapped.farsi && (
                <div className="pt-1.5 border-t border-[#9E3333]/15 text-[10px] text-[#9E3333]/80 font-mono tracking-tight text-left" dir="ltr">
                  <span className="font-semibold">System Error:</span> {error}
                </div>
              )}
            </div>
          );
        })()}

        {/* Logged In View */}
        {user ? (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-white border border-[#E2DBD0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#6E675F]">{isFa ? 'نام شما:' : 'Name:'}</span>
                <span className="text-sm font-bold text-[#1C1B18]">{user.displayName}</span>
              </div>
              {user.phoneNumber && (
                <div className="flex items-center justify-between">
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
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#6E675F]">{isFa ? 'ایمیل:' : 'Email:'}</span>
                  <span className="text-sm font-mono text-[#6E675F]" dir="ltr">{visibleEmail}</span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#6E675F]">{isFa ? 'نقش کاربری:' : 'Access Role:'}</span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold capitalize ${
                  user.role === 'admin' ? 'bg-[#FAEAEA] text-[#9E3333] border border-[#9E3333]/25' :
                  user.role === 'seller' ? 'bg-[#EFE5D8] text-[#7D5F3E] border border-[#9C7A54]/30' :
                  'bg-[#E8F2EC] text-[#2F684E] border border-[#2F684E]/25'
                }`}>
                  {user.role === 'admin' ? <Shield className="w-3.5 h-3.5" /> :
                   user.role === 'seller' ? <Store className="w-3.5 h-3.5" /> :
                   <UserCheck className="w-3.5 h-3.5" />}
                  {user.role === 'admin' ? (isFa ? 'مدیر گالری' : 'Curator Admin') :
                   user.role === 'seller' ? (isFa ? 'هنرمند / نگارخانه' : 'Artist / Gallery') :
                   (isFa ? 'بازدیدکننده / مجموعه‌دار' : 'Collector / Visitor')}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2DBD0] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowChangePassword((prev) => !prev)}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-bold text-[#1C1B18] hover:bg-[#FAF8F4] transition-colors cursor-pointer"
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
                onClick={signOut}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#9E3333] text-[#F7F4EE] hover:bg-[#822626] transition-all font-bold text-xs cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {isFa ? 'خروج از حساب' : 'Logout'}
              </button>

              <button
                onClick={onClose}
                className="px-4 py-3 rounded-xl bg-white border border-[#E2DBD0] text-[#1C1B18] hover:bg-[#EFEAE0] transition-all font-bold text-xs cursor-pointer"
              >
                {isFa ? 'بستن پنجره' : 'Close Window'}
              </button>
            </div>
          </div>
        ) : (
          /* Authentication Forms */
          <div className="space-y-4">
            {/* Auth Method Switcher: Mobile OTP vs Email */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#EFEAE0] border border-[#E2DBD0] rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('phone');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  authMethod === 'phone'
                    ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                    : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{isFa ? 'ورود با موبایل (OTP)' : 'Mobile OTP'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMethod('email');
                  setError(null);
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  authMethod === 'email'
                    ? 'bg-[#2B2623] text-[#F7F4EE] shadow-sm'
                    : 'text-[#6E675F] hover:text-[#1C1B18]'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{isFa ? 'ایمیل و رمز عبور' : 'Email & Password'}</span>
              </button>
            </div>

            {authMethod === 'phone' ? (
              phoneStep === 'input' ? (
                <form onSubmit={handleRequestOtp} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-[#1C1B18] block">
                      {isFa ? 'شماره موبایل' : 'Mobile Number'}
                    </label>
                    <div className="relative">
                      <Smartphone className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                      <input
                        type="tel"
                        inputMode="tel"
                        dir="ltr"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="09123456789"
                        className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm font-mono text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all`}
                        required
                      />
                    </div>
                    <p className="text-[11px] text-[#6E675F]">
                      {isFa
                        ? 'کد تایید ۶ رقمی یک‌بارمصرف به شماره موبایل شما پیامک می‌شود.'
                        : 'A 6-digit one-time verification code will be sent via SMS.'}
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
                        <span>{isFa ? 'دریافت کد تایید پیامکی' : 'Send Verification Code'}</span>
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtpSubmit} className="space-y-3.5">
                  <div className="flex items-center justify-between p-3 rounded-2xl bg-white border border-[#E2DBD0] text-xs">
                    <div className="space-y-0.5">
                      <span className="text-[#6E675F] block text-[11px]">
                        {isFa ? 'کد تایید ارسال شد به:' : 'Verification code sent to:'}
                      </span>
                      <span className="font-mono font-bold text-[#1C1B18]" dir="ltr">
                        {maskedPhone || normalizedPhoneLocal}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPhoneStep('input');
                        setOtpCode('');
                        setError(null);
                      }}
                      className="flex items-center gap-1 text-xs font-bold text-[#9C7A54] hover:underline cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>{isFa ? 'ویرایش شماره' : 'Change'}</span>
                    </button>
                  </div>

                  {devCodeHint && (
                    <div className="p-2.5 rounded-xl bg-[#FAF1E2] border border-[#A66E24]/30 text-[#1C1B18] text-[11px] flex items-center justify-between gap-2">
                      <span>
                        {isFa ? 'کد آزمایشی پیش‌نمایش (بدون پنل پیامک):' : 'Preview Test OTP Code:'}
                      </span>
                      <span className="font-mono font-black text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-[#D6CEC1]" dir="ltr">
                        {devCodeHint}
                      </span>
                    </div>
                  )}

                  {!isExistingOtpUser && (
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#1C1B18] block">
                        {isFa
                          ? 'نام و نام خانوادگی (اختیاری - فقط برای اولین ورود)'
                          : 'Full Name (Optional - First time only)'}
                      </label>
                      <div className="relative">
                        <User className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                        <input
                          type="text"
                          value={otpDisplayName}
                          onChange={(e) => setOtpDisplayName(e.target.value)}
                          placeholder={isFa ? 'علی رضایی (برای ورودهای بعدی ذخیره می‌شود)' : 'Full Name (saved for future logins)'}
                          className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4 text-right' : 'pl-9 pr-4 text-left'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54]`}
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#1C1B18] block">
                      {isFa ? 'کد تایید ۶ رقمی' : '6-Digit Verification Code'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      dir="ltr"
                      value={otpCode}
                      onChange={(e) => setOtpCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                      placeholder="— — — — — —"
                      className="w-full bg-white border border-[#E2DBD0] rounded-xl py-3 px-4 text-center text-lg font-mono font-black tracking-[0.45em] text-[#1C1B18] placeholder:text-[#D6CEC1] focus:outline-none focus:border-[#9C7A54] focus:ring-2 focus:ring-[#9C7A54]/15 transition-all"
                      required
                    />
                  </div>

                  {!isExistingOtpUser && (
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
                  )}

                  <button
                    type="submit"
                    disabled={loading || (!isExistingOtpUser && !acceptedTerms)}
                    className="w-full min-h-12 py-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <Shield className="w-4 h-4" />
                        <span>{isFa ? 'تایید کد و ورود به حساب' : 'Verify & Sign In'}</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="text-[#6E675F]">
                      {resendSeconds > 0
                        ? (isFa ? `ارسال مجدد تا ${formatCountdown(resendSeconds)}` : `Resend in ${formatCountdown(resendSeconds)}`)
                        : (isFa ? 'کد را دریافت نکردید؟' : 'Did not receive the code?')}
                    </span>
                    <button
                      type="button"
                      disabled={resendSeconds > 0 || loading}
                      onClick={() => handleRequestOtp()}
                      className="flex items-center gap-1 font-bold text-[#9C7A54] disabled:opacity-40 hover:underline cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{isFa ? 'ارسال مجدد کد' : 'Resend Code'}</span>
                    </button>
                  </div>
                </form>
              )
            ) : (
              /* Email Tab: Password Login/Signup OR Password Recovery */
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-1 p-1 bg-white border border-[#E2DBD0] rounded-xl text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailSubMode('password');
                      setError(null);
                    }}
                    className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                      emailSubMode === 'password'
                        ? 'bg-[#EFEAE0] text-[#1C1B18]'
                        : 'text-[#6E675F] hover:text-[#1C1B18]'
                    }`}
                  >
                    {isFa ? 'رمز عبور' : 'Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailSubMode('recovery');
                      setError(null);
                    }}
                    className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                      emailSubMode === 'recovery'
                        ? 'bg-[#EFEAE0] text-[#1C1B18]'
                        : 'text-[#6E675F] hover:text-[#1C1B18]'
                    }`}
                  >
                    {isFa ? 'بازیابی رمز عبور' : 'Reset Password'}
                  </button>
                </div>

                {emailSubMode === 'recovery' ? (
                  recoveryStep === 'input' ? (
                    <form onSubmit={handleRequestPasswordRecovery} className="space-y-3.5">
                      <div className="space-y-1.5">
                        <label className="text-xs font-bold text-[#1C1B18] block">
                          {isFa ? 'ایمیل حساب کاربری جهت بازیابی رمز' : 'Account Email for Recovery'}
                        </label>
                        <div className="relative">
                          <Mail className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                          <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="user@gmail.com"
                            dir="ltr"
                            className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54]`}
                            required
                          />
                        </div>
                        <p className="text-[11px] text-[#6E675F]">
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

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setEmailSubMode('password');
                            setError(null);
                          }}
                          className="text-xs font-semibold text-[#6E675F] hover:text-[#2B2623] cursor-pointer"
                        >
                          {isFa ? 'بازگشت به ورود با رمز عبور' : 'Back to Password Login'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyPasswordRecovery} className="space-y-3">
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
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>{isFa ? 'تغییر ایمیل' : 'Change'}</span>
                        </button>
                      </div>

                      {recoveryDevCodeHint && (
                        <div className="p-2.5 rounded-xl bg-[#FAF1E2] border border-[#A66E24]/30 text-[#1C1B18] text-[11px] flex items-center justify-between gap-2">
                          <span>
                            {isFa ? 'کد آزمایشی بازیابی (Dev Mode):' : 'Preview Recovery Code:'}
                          </span>
                          <span className="font-mono font-black text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-[#D6CEC1]" dir="ltr">
                            {recoveryDevCodeHint}
                          </span>
                        </div>
                      )}

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-[#1C1B18] block">
                          {isFa ? 'کد بازیابی ۶ رقمی' : '6-Digit Recovery Code'}
                        </label>
                        <input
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
                        <label className="text-xs font-bold text-[#1C1B18] block">
                          {isFa ? 'رمز عبور جدید (حداقل ۸ کاراکتر)' : 'New Password (min 8 characters)'}
                        </label>
                        <div className="relative">
                          <Lock className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                          <input
                            type="password"
                            minLength={8}
                            value={recoveryNewPassword}
                            onChange={(e) => setRecoveryNewPassword(e.target.value)}
                            placeholder="••••••••"
                            dir="ltr"
                            className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]`}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-[#1C1B18] block">
                          {isFa ? 'تکرار رمز عبور جدید' : 'Confirm New Password'}
                        </label>
                        <div className="relative">
                          <Lock className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                          <input
                            type="password"
                            minLength={8}
                            value={recoveryConfirmPassword}
                            onChange={(e) => setRecoveryConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                            dir="ltr"
                            className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]`}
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
                  )
                ) : activationPending ? (
                  <form onSubmit={handleVerifyEmailActivation} className="space-y-3.5">
                    <div className="flex items-center justify-between p-3 rounded-2xl bg-white border border-[#E2DBD0] text-xs">
                      <div className="space-y-0.5">
                        <span className="text-[#6E675F] block text-[11px]">
                          {isFa ? 'کد فعال‌سازی حساب ارسال شد به:' : 'Activation code sent to:'}
                        </span>
                        <span className="font-mono font-bold text-[#1C1B18]" dir="ltr">
                          {activationMaskedEmail || activationEmail}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActivationPending(false);
                          setActivationCode('');
                          setActivationDevCodeHint(null);
                          setError(null);
                        }}
                        className="flex items-center gap-1 text-xs font-bold text-[#9C7A54] hover:underline cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                        <span>{isFa ? 'تغییر ایمیل' : 'Change'}</span>
                      </button>
                    </div>

                    <p className="rounded-xl border border-[#A66E24]/30 bg-[#FAF1E2] px-3 py-2 text-[11px] font-medium text-[#1C1B18]">
                      {isFa
                        ? 'تا پیش از تایید کد ۶ رقمی ارسال‌شده به ایمیل، حساب شما فعال نخواهد شد و امکان ورود وجود ندارد.'
                        : 'Your account remains inactive until you enter the 6-digit verification code sent to your email.'}
                    </p>

                    {activationDevCodeHint && (
                      <div className="p-2.5 rounded-xl bg-[#FAF1E2] border border-[#A66E24]/30 text-[#1C1B18] text-[11px] flex items-center justify-between gap-2">
                        <span>
                          {isFa ? 'کد آزمایشی فعال‌سازی (Dev Mode):' : 'Preview Activation Code:'}
                        </span>
                        <span className="font-mono font-black text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-[#D6CEC1]" dir="ltr">
                          {activationDevCodeHint}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#1C1B18] block">
                        {isFa ? 'کد فعال‌سازی ۶ رقمی' : '6-Digit Activation Code'}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        dir="ltr"
                        value={activationCode}
                        onChange={(e) =>
                          setActivationCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="— — — — — —"
                        className="w-full bg-white border border-[#E2DBD0] rounded-xl py-3 px-4 text-center text-lg font-mono font-black tracking-[0.45em] text-[#1C1B18] placeholder:text-[#D6CEC1] focus:outline-none focus:border-[#9C7A54]"
                        required
                      />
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
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{isFa ? 'تایید کد و فعال‌سازی حساب' : 'Verify & Activate Account'}</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-[#6E675F]">
                        {activationResendSeconds > 0
                          ? (isFa ? `ارسال مجدد تا ${formatCountdown(activationResendSeconds)}` : `Resend in ${formatCountdown(activationResendSeconds)}`)
                          : (isFa ? 'ایمیل را دریافت نکردید؟' : 'Did not receive the email?')}
                      </span>
                      <button
                        type="button"
                        disabled={activationResendSeconds > 0 || loading}
                        onClick={handleResendEmailActivation}
                        className="flex items-center gap-1 font-bold text-[#9C7A54] disabled:opacity-40 hover:underline cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{isFa ? 'ارسال مجدد کد' : 'Resend Code'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <form onSubmit={handleEmailSubmit} className="space-y-3">
                      {isSignUp && (
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-[#1C1B18]">{isFa ? 'نام و نام خانوادگی' : 'Full Name'}</label>
                          <div className="relative">
                            <User className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                            <input
                              type="text"
                              value={displayName}
                              onChange={(e) => setDisplayName(e.target.value)}
                              placeholder={isFa ? 'علی رضایی' : 'John Doe'}
                              className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4 text-right' : 'pl-9 pr-4 text-left'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] transition-colors`}
                            />
                          </div>
                        </div>
                      )}

                      {isSignUp && localAuthMode && (
                        <p className="rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3 py-2 text-[11px] font-medium text-[#6E675F]">
                          {isFa
                            ? 'پس از ثبت‌نام، کد فعال‌سازی ۶ رقمی به ایمیل شما ارسال می‌شود و حساب پس از تایید ایمیل فعال خواهد شد.'
                            : 'After registration, a 6-digit activation code is sent to your email. Your account activates once verified.'}
                        </p>
                      )}

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-[#1C1B18]">{isFa ? 'آدرس ایمیل' : 'Email Address'}</label>
                        <div className="relative">
                          <Mail className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                          <input
                            type="text"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="user@dotvisionx.com"
                            dir="ltr"
                            className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] transition-colors`}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-[#1C1B18]">{isFa ? 'رمز عبور' : 'Password'}</label>
                        <div className="relative">
                          <Lock className={`absolute top-3.5 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                          <input
                            type="password"
                            minLength={localAuthMode && isSignUp ? 8 : undefined}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            dir="ltr"
                            className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2.5 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#1C1B18] placeholder:text-[#8A8177] focus:outline-none focus:border-[#9C7A54] transition-colors`}
                            required
                          />
                        </div>
                      </div>

                      {isSignUp && (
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
                      )}

                      <button
                        type="submit"
                        disabled={loading || (isSignUp && !acceptedTerms)}
                        className="w-full mt-4 min-h-12 py-3 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        {loading ? (
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        ) : (
                          <>
                            <Shield className="w-4 h-4" />
                            {isSignUp
                              ? (isFa ? 'ثبت نام و ارسال کد تایید ایمیل' : 'Register & Send Verification Email')
                              : (isFa ? 'ورود با ایمیل' : 'Login')}
                          </>
                        )}
                      </button>
                    </form>

                    <div className="flex flex-col items-center gap-2 pt-1">
                      {!isSignUp && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmailSubMode('recovery');
                            setRecoveryStep('input');
                            setError(null);
                          }}
                          className="text-xs font-bold text-[#9C7A54] hover:underline cursor-pointer"
                        >
                          {isFa ? 'فراموشی رمز عبور؟ بازیابی با ایمیل' : 'Forgot password? Recover via email'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setIsSignUp(!isSignUp);
                          setActivationPending(false);
                          setError(null);
                        }}
                        className="text-xs font-semibold text-[#6E675F] hover:text-[#1C1B18] transition-colors cursor-pointer"
                      >
                        {isSignUp
                          ? (isFa ? 'قبلاً ثبت نام کرده‌اید؟ ورود به حساب' : 'Already have an account? Login')
                          : (isFa ? 'حساب کاربری ندارید؟ عضویت رایگان' : "Don't have an account? Sign Up Free")}
                      </button>
                    </div>
                  </>
                )}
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
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EFEAE0] text-[#2B2623] hover:bg-[#E2DBD0] cursor-pointer"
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
                    ۳. <strong className="text-[#1C1B18]">نمایش سه‌بعدی و واقعیت افزوده (AR):</strong> آتلیه پیش‌نمایش dotVisionX برای کمک به ارزیابی دقیق‌تر ابعاد و تناسب اثر در فضا طراحی شده است؛ اختلاف جزئی نور و کالیبراسیون نمایشگر ممکن است با اثر فیزیکی متفاوت باشد و ملاک نهایی شناسنامه اثر ثبت‌شده توسط نگارخانه است.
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
