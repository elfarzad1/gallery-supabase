export function toAsciiDigits(str: string): string {
  return String(str || '')
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

export function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function isValidEmailFormat(email: string): boolean {
  const trimmed = String(email || '').trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export interface FriendlyAuthError {
  farsi: string;
  english: string;
}

export function getFriendlyErrorMessage(rawError: string): FriendlyAuthError {
  const lower = String(rawError || '').toLowerCase();

  if (lower.includes('invalid login credentials') || lower.includes('invalid credentials')) {
    return {
      farsi: 'ایمیل یا رمز عبور اشتباه است. لطفاً اطلاعات ورود خود را بررسی کنید.',
      english: 'Invalid login credentials. Please check your email or password.',
    };
  }
  if (lower.includes('email not confirmed')) {
    return {
      farsi: 'ایمیل شما هنوز تأیید نشده است. لطفاً صندوق ورودی ایمیل خود را برای لینک فعال‌سازی بررسی کنید.',
      english: 'Email is not confirmed yet. Please check your inbox for the activation link.',
    };
  }
  if (lower.includes('user not found')) {
    return {
      farsi: 'کاربری با این آدرس ایمیل یافت نشد.',
      english: 'No user found with this email address.',
    };
  }
  if (lower.includes('password must contain at least 8') || lower.includes('password must contain at least 12')) {
    return {
      farsi: 'رمز عبور باید حداقل ۸ کاراکتر داشته باشد.',
      english: 'Password must contain at least 8 characters.',
    };
  }
  if (lower.includes('password is too short')) {
    return {
      farsi: 'رمز عبور بسیار کوتاه است. حداقل باید شامل ۸ کاراکتر باشد.',
      english: 'Password is too short. It must be at least 8 characters long.',
    };
  }
  if (
    lower.includes('email already in use') ||
    lower.includes('user already exists') ||
    lower.includes('already registered') ||
    lower.includes('قبلا ثبت شده') ||
    lower.includes('قبلاً ثبت')
  ) {
    return {
      farsi: 'این ایمیل قبلاً ثبت نام شده است. لطفاً به حساب خود وارد شوید.',
      english: 'This email is already registered. Please sign in instead.',
    };
  }
  if (lower.includes('reserved for administrator')) {
    return {
      farsi: 'این ایمیل متعلق به حساب مدیریت است. لطفاً از بخش ورود استفاده کنید.',
      english: 'This email is reserved for the administrator account. Please sign in instead.',
    };
  }
  if (lower.includes('invalid email')) {
    return {
      farsi: 'فرمت آدرس ایمیل وارد شده معتبر نمی‌باشد.',
      english: 'The email address format is invalid.',
    };
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return {
      farsi: 'خطا در اتصال به شبکه. لطفاً اتصال اینترنت خود را بررسی کنید.',
      english: 'Network connection error. Please check your internet connection.',
    };
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      farsi: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد مجدداً تلاش کنید.',
      english: 'Too many requests. Please wait a few minutes before trying again.',
    };
  }

  return {
    farsi: rawError,
    english: rawError,
  };
}

export function validateLoginFields(input: {
  email: string;
  password: string;
  isFa: boolean;
}): { ok: true; email: string } | { ok: false; error: string } {
  const normalizedEmail = String(input.email || '').trim().toLowerCase();
  if (!isValidEmailFormat(normalizedEmail)) {
    return {
      ok: false,
      error: input.isFa ? 'لطفاً یک آدرس ایمیل معتبر وارد کنید.' : 'Please enter a valid email address.',
    };
  }
  if (!input.password) {
    return {
      ok: false,
      error: input.isFa ? 'لطفاً رمز عبور خود را وارد کنید.' : 'Please enter your password.',
    };
  }
  return { ok: true, email: normalizedEmail };
}

export function validateSignupFields(input: {
  displayName: string;
  email: string;
  password: string;
  acceptedTerms: boolean;
  isFa: boolean;
}): { ok: true; email: string; displayName: string } | { ok: false; error: string } {
  const displayName = String(input.displayName || '').trim();
  const normalizedEmail = String(input.email || '').trim().toLowerCase();

  if (!displayName) {
    return {
      ok: false,
      error: input.isFa ? 'لطفاً نام و نام خانوادگی خود را وارد کنید.' : 'Full name is required.',
    };
  }
  if (displayName.length > 120) {
    return {
      ok: false,
      error: input.isFa ? 'نام واردشده نباید بیشتر از ۱۲۰ کاراکتر باشد.' : 'Display name must be 120 characters or fewer.',
    };
  }
  if (!isValidEmailFormat(normalizedEmail)) {
    return {
      ok: false,
      error: input.isFa ? 'فرمت آدرس ایمیل وارد شده معتبر نمی‌باشد.' : 'The email address format is invalid.',
    };
  }
  if (!input.password || input.password.length < 8) {
    return {
      ok: false,
      error: input.isFa ? 'رمز عبور باید حداقل ۸ کاراکتر داشته باشد.' : 'Password must contain at least 8 characters.',
    };
  }
  if (!input.acceptedTerms) {
    return {
      ok: false,
      error: input.isFa
        ? 'مطالعه و تایید قوانین و مقررات dotVisionX برای ساخت اکانت الزامی است.'
        : 'You must read and accept the dotVisionX Terms & Rules to create an account.',
    };
  }
  return { ok: true, email: normalizedEmail, displayName };
}

export function validateRecoveryVerifyFields(input: {
  code: string;
  newPassword: string;
  confirmPassword: string;
  isFa: boolean;
}): { ok: true; digits: string } | { ok: false; error: string } {
  const digits = toAsciiDigits(input.code).replace(/\D/g, '');
  if (digits.length !== 6) {
    return {
      ok: false,
      error: input.isFa
        ? 'لطفاً کد ۶ رقمی ارسال‌شده به ایمیل را وارد کنید.'
        : 'Please enter the 6-digit recovery code.',
    };
  }
  if (!input.newPassword || input.newPassword.length < 8) {
    return {
      ok: false,
      error: input.isFa ? 'رمز عبور جدید باید حداقل ۸ کاراکتر داشته باشد.' : 'Password must contain at least 8 characters.',
    };
  }
  if (input.newPassword !== input.confirmPassword) {
    return {
      ok: false,
      error: input.isFa
        ? 'تکرار رمز عبور جدید با رمز عبور جدید مطابقت ندارد.'
        : 'New password confirmation does not match.',
    };
  }
  return { ok: true, digits };
}
