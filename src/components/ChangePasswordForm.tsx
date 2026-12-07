import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { localAuthMode } from '../lib/localAuth';
import { Lock, KeyRound, ShieldCheck, CheckCircle2, Eye, EyeOff, Mail, RefreshCw, ArrowRight } from 'lucide-react';
import { INPUT_LIMITS, sanitizePasswordInput } from '../utils/inputSanitizer';

interface ChangePasswordFormProps {
  language: 'fa' | 'en';
  onSuccess?: () => void;
}

export default function ChangePasswordForm({ language, onSuccess }: ChangePasswordFormProps) {
  const { user, hasPassword, adminEmailLocked, requestPasswordChangeCode, verifyPasswordChangeCode } = useAuth();
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [currentPassword, setCurrentPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [showPasswords, setShowPasswords] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isFa = language === 'fa';

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  if (!user) return null;

  const hasUsableEmail = Boolean(user.email && !user.email.endsWith('@otp.npv.local'));
  const requiresCurrentPassword = hasPassword || user.role === 'admin';

  const toAsciiDigits = (str: string) =>
    str
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const mapPasswordError = (raw: string): string => {
    const lower = raw.toLowerCase();
    if (lower.includes('current password is incorrect')) {
      return isFa ? 'رمز عبور فعلی اشتباه است.' : 'Current password is incorrect.';
    }
    if (lower.includes('must be different')) {
      return isFa ? 'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.' : 'New password must differ from current password.';
    }
    if (lower.includes('at least 8') || lower.includes('at least 12')) {
      return isFa ? 'رمز عبور جدید باید حداقل ۸ نویسه داشته باشد.' : 'New password must be at least 8 characters.';
    }
    if (lower.includes('valid email')) {
      return isFa ? 'برای تنظیم رمز عبور باید حساب دارای ایمیل معتبر باشد.' : 'A valid account email is required to set a password.';
    }
    return raw;
  };

  const handleRequestCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (requiresCurrentPassword && !currentPassword) {
      setError(isFa ? 'لطفاً ابتدا رمز عبور فعلی را وارد کنید.' : 'Please enter your current password first.');
      return;
    }

    setLoading(true);
    try {
      const res = await requestPasswordChangeCode(requiresCurrentPassword ? currentPassword : undefined);
      setMaskedEmail(res.maskedEmail || res.email || user.email || '');
      setResendSeconds(res.cooldownSeconds || 60);
      setDevCodeHint(res.devCodeHint || null);
      setVerificationCode('');
      setStep('verify');
    } catch (err: any) {
      setError(mapPasswordError(String(err?.message || (isFa ? 'خطا در ارسال کد تایید ایمیل.' : 'Failed to send verification code.'))));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const digits = toAsciiDigits(verificationCode).replace(/\D/g, '');
    if (digits.length !== 6) {
      setError(isFa ? 'لطفاً کد ۶ رقمی ارسال‌شده به ایمیل را کامل وارد کنید.' : 'Please enter the 6-digit verification code.');
      return;
    }
    if (requiresCurrentPassword && !currentPassword) {
      setError(isFa ? 'لطفاً رمز عبور فعلی را وارد کنید.' : 'Please enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setError(isFa ? 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.' : 'New password must contain at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(isFa ? 'تکرار رمز عبور جدید با رمز عبور جدید مطابقت ندارد.' : 'New password confirmation does not match.');
      return;
    }

    setLoading(true);
    try {
      await verifyPasswordChangeCode(digits, requiresCurrentPassword ? currentPassword : undefined, newPassword);
      setStep('request');
      setCurrentPassword('');
      setVerificationCode('');
      setNewPassword('');
      setConfirmPassword('');
      setDevCodeHint(null);
      setResendSeconds(0);
      setSuccessMessage(
        isFa
          ? 'رمز عبور با تایید کد ایمیل با موفقیت تغییر یافت و نشست‌های قبلی باطل شدند.'
          : 'Password updated with email verification and older sessions were revoked.'
      );
      if (onSuccess) onSuccess();
    } catch (err: any) {
      setError(mapPasswordError(String(err?.message || (isFa ? 'خطا در تغییر رمز عبور.' : 'Failed to change password.'))));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3" dir={isFa ? 'rtl' : 'ltr'}>
      {user.role === 'admin' && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${
            adminEmailLocked
              ? 'border-[#2F684E]/25 bg-[#E8F2EC] text-[#2F684E]'
              : 'border-[#A66E24]/25 bg-[#FAF1E2] text-[#A66E24]'
          }`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            {adminEmailLocked
              ? isFa
                ? `قفل تک‌جیمیل ادمین فعال است (${user.email})`
                : `Single-Gmail Admin Lock active (${user.email})`
              : isFa
                ? 'توصیه امنیتی: متغیر ADMIN_ALLOWED_EMAIL را روی جیمیل مدیریت تنظیم کنید.'
                : 'Security tip: set ADMIN_ALLOWED_EMAIL in server config.'}
          </span>
        </div>
      )}

      {!localAuthMode ? (
        <p className="text-xs text-[#6E675F] bg-[#EFEAE0] border border-[#E2DBD0] rounded-xl p-3">
          {isFa
            ? 'تغییر رمز عبور فقط در حالت اتصال به پایگاه داده PostgreSQL فعال است.'
            : 'Password change is active in PostgreSQL deployment mode.'}
        </p>
      ) : !hasUsableEmail ? (
        <p className="text-xs text-[#6E675F] bg-[#EFEAE0] border border-[#E2DBD0] rounded-xl p-3">
          {isFa
            ? 'این حساب فقط با شماره موبایل ایجاد شده است. برای تنظیم یا تغییر رمز عبور، ابتدا از کادر بالا یک ایمیل معتبر ثبت کنید.'
            : 'This mobile OTP account does not have an email address yet. Add an email above first to set or change a password.'}
        </p>
      ) : (
        <div className="space-y-2.5">
          {error && (
            <div role="alert" className="p-2.5 rounded-xl bg-[#FAEAEA] border border-[#9E3333]/25 text-[#9E3333] text-xs font-bold">
              {error}
            </div>
          )}

          {successMessage && (
            <div className="p-2.5 rounded-xl bg-[#E8F2EC] border border-[#2F684E]/25 text-[#2F684E] text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {step === 'request' ? (
            <form onSubmit={handleRequestCode} className="space-y-2.5">
              <div className="rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] p-2.5 text-[11px] text-[#6E675F] flex items-start gap-2 leading-5">
                <Mail className="w-4 h-4 text-[#9C7A54] shrink-0 mt-0.5" />
                <span>
                  {isFa ? (
                    <>
                      برای امنیت حساب، ابتدا کد ۶ رقمی به ایمیل <strong dir="ltr" className="font-mono text-[#1C1B18]">{user.email}</strong> ارسال می‌شود تا بتوانید رمز عبور جدید ثبت کنید.
                    </>
                  ) : (
                    <>
                      For security, a 6-digit verification code will be sent to <strong dir="ltr" className="font-mono text-[#1C1B18]">{user.email}</strong> before setting a new password.
                    </>
                  )}
                </span>
              </div>

              {requiresCurrentPassword && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#1C1B18] block">
                    {isFa ? 'رمز عبور فعلی' : 'Current Password'}
                  </label>
                  <div className="relative">
                    <Lock className={`absolute top-3 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      maxLength={INPUT_LIMITS.password}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(sanitizePasswordInput(e.target.value, INPUT_LIMITS.password))}
                      placeholder="••••••••••••"
                      dir="ltr"
                      required
                      className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2 ${isFa ? 'pr-9 pl-9' : 'pl-9 pr-9'} text-sm text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((v) => !v)}
                      aria-label={isFa ? 'نمایش یا مخفی کردن رمز' : 'Toggle password visibility'}
                      className={`absolute top-2.5 ${isFa ? 'left-2.5' : 'right-2.5'} text-[#8A8177] hover:text-[#1C1B18] p-0.5`}
                    >
                      {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-10 py-2.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Mail className="w-3.5 h-3.5" />
                    <span>
                      {isFa ? 'ارسال کد تایید تغییر رمز به ایمیل' : 'Send Password Change Code'}
                    </span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifySubmit} className="space-y-2.5">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#FAF8F4] border border-[#E2DBD0] text-[11px]">
                <div>
                  <span className="text-[#6E675F] block text-[10px]">
                    {isFa ? 'کد تغییر رمز ارسال شد به:' : 'Verification code sent to:'}
                  </span>
                  <span className="font-mono font-bold text-[#1C1B18]" dir="ltr">
                    {maskedEmail || user.email}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setVerificationCode('');
                    setError(null);
                  }}
                  className="flex items-center gap-1 font-bold text-[#9C7A54] hover:underline cursor-pointer"
                >
                  <ArrowRight className="w-3 h-3" />
                  <span>{isFa ? 'بازگشت' : 'Back'}</span>
                </button>
              </div>

              {devCodeHint && (
                <div className="p-2 rounded-lg bg-[#FAF1E2] border border-[#A66E24]/30 text-[#1C1B18] text-[11px] flex items-center justify-between gap-2">
                  <span>{isFa ? 'کد آزمایشی تغییر رمز (Dev Mode):' : 'Dev Verification Code:'}</span>
                  <span className="font-mono font-black tracking-widest bg-white px-2 py-0.5 rounded border border-[#D6CEC1]" dir="ltr">
                    {devCodeHint}
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#1C1B18] block">
                  {isFa ? 'کد تایید ۶ رقمی ایمیل' : '6-Digit Email Code'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  dir="ltr"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(toAsciiDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
                  placeholder="— — — — — —"
                  required
                  className="w-full bg-white border border-[#E2DBD0] rounded-xl py-2 px-3 text-center text-base font-mono font-black tracking-[0.4em] text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#1C1B18] block">
                  {isFa ? 'رمز عبور جدید (حداقل ۸ کاراکتر)' : 'New Password (min 8 characters)'}
                </label>
                <div className="relative">
                  <KeyRound className={`absolute top-3 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    minLength={8}
                    maxLength={INPUT_LIMITS.password}
                    value={newPassword}
                    onChange={(e) => setNewPassword(sanitizePasswordInput(e.target.value, INPUT_LIMITS.password))}
                    placeholder="••••••••"
                    dir="ltr"
                    required
                    className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2 ${isFa ? 'pr-9 pl-9' : 'pl-9 pr-9'} text-sm text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    aria-label={isFa ? 'نمایش یا مخفی کردن رمز' : 'Toggle password visibility'}
                    className={`absolute top-2.5 ${isFa ? 'left-2.5' : 'right-2.5'} text-[#8A8177] hover:text-[#1C1B18] p-0.5`}
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#1C1B18] block">
                  {isFa ? 'تکرار رمز عبور جدید' : 'Confirm New Password'}
                </label>
                <div className="relative">
                  <KeyRound className={`absolute top-3 ${isFa ? 'right-3' : 'left-3'} w-4 h-4 text-[#8A8177]`} />
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    minLength={8}
                    maxLength={INPUT_LIMITS.password}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(sanitizePasswordInput(e.target.value, INPUT_LIMITS.password))}
                    placeholder="••••••••"
                    dir="ltr"
                    required
                    className={`w-full bg-white border border-[#E2DBD0] rounded-xl py-2 ${isFa ? 'pr-9 pl-4' : 'pl-9 pr-4'} text-sm text-[#1C1B18] focus:outline-none focus:border-[#9C7A54]`}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-10 py-2.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-[#F7F4EE] font-bold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {isFa ? 'تایید کد و تغییر رمز عبور' : 'Verify Code & Update Password'}
                    </span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-[#6E675F]">
                  {resendSeconds > 0
                    ? isFa ? `ارسال مجدد تا ${formatCountdown(resendSeconds)}` : `Resend in ${formatCountdown(resendSeconds)}`
                    : isFa ? 'کد را دریافت نکردید؟' : 'Did not receive the code?'}
                </span>
                <button
                  type="button"
                  disabled={resendSeconds > 0 || loading}
                  onClick={() => handleRequestCode()}
                  className="flex items-center gap-1 font-bold text-[#9C7A54] disabled:opacity-40 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{isFa ? 'ارسال مجدد کد' : 'Resend Code'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
