export type TransactionalEmailPurpose =
  | 'verification'
  | 'email_change'
  | 'recovery'
  | 'password_change_code'
  | 'password_changed';

export interface NormalizedEmailInfo {
  email: string;
  masked: string;
  challengeKey: string;
}

export interface DispatchTransactionalEmailInput {
  to: string;
  maskedTo?: string;
  purpose: TransactionalEmailPurpose;
  code?: string;
  ttlMinutes?: number;
  userName?: string;
}

export interface DispatchTransactionalEmailResult {
  delivered: boolean;
  devMode: boolean;
  provider: 'resend' | 'webhook' | 'dev';
}

export function normalizeEmailAddress(rawInput: string): NormalizedEmailInfo | null {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const cleaned = rawInput.trim().toLowerCase();
  if (!cleaned || cleaned.length > 254 || cleaned.endsWith('@otp.npv.local')) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return null;
  const [localPart, domainPart] = cleaned.split('@');
  const maskedLocal =
    localPart.length <= 2 ? `${localPart[0] || '*'}*` : `${localPart.slice(0, 2)}***${localPart.slice(-1)}`;
  return {
    email: cleaned,
    masked: `${maskedLocal}@${domainPart}`,
    challengeKey: `email:${cleaned}`,
  };
}

export function getResendApiKey(): string {
  return (process.env.RESEND_API_KEY || '').trim();
}

export function getEmailWebhookUrl(): string {
  return (process.env.EMAIL_WEBHOOK_URL || '').trim();
}

export function getEmailFromAddress(): string {
  return (process.env.EMAIL_FROM || 'dotVisionX <no-reply@mail.dotvisionx.com>').trim();
}

export function getEmailReplyToAddress(): string {
  return (process.env.EMAIL_REPLY_TO || '').trim();
}

export function hasEmailSenderConfigured(): boolean {
  return Boolean(getResendApiKey() || getEmailWebhookUrl());
}

function isDevModeAllowed(): boolean {
  return process.env.OTP_DEV_MODE === 'true' || process.env.NODE_ENV !== 'production';
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildTransactionalEmailTemplate(input: DispatchTransactionalEmailInput): {
  subject: string;
  html: string;
  text: string;
} {
  const ttl = input.ttlMinutes ?? 5;
  const greeting = input.userName?.trim()
    ? `سلام ${escapeHtml(input.userName.trim())} عزیز،`
    : 'سلام کاربر گرامی،';

  let subject = 'اعلان امنیتی حساب dotVisionX';
  let heading = 'اطلاع‌رسانی امنیتی حساب کاربری';
  let intro = '';
  let footer = '';

  switch (input.purpose) {
    case 'verification':
      subject = 'تایید ایمیل و فعال‌سازی حساب کاربری dotVisionX';
      heading = 'کد فعال‌سازی حساب کاربری شما';
      intro = 'برای تایید آدرس ایمیل و فعال‌سازی حساب کاربری خود در پلتفرم dotVisionX، کد زیر را وارد کنید. تا پیش از وارد کردن این کد، حساب شما فعال نخواهد شد:';
      footer = `این کد به مدت ${ttl} دقیقه معتبر است. اگر شما این ثبت‌نام را انجام نداده‌اید، این ایمیل را نادیده بگیرید.`;
      break;
    case 'email_change':
      subject = 'تایید تغییر آدرس ایمیل در dotVisionX';
      heading = 'کد تایید ایمیل جدید';
      intro = 'شما درخواست ثبت یا تغییر آدرس ایمیل حساب کاربری خود در dotVisionX را ارسال کرده‌اید. برای نهایی کردن تغییر ایمیل، کد زیر را وارد کنید:';
      footer = `این کد تا ${ttl} دقیقه معتبر است. تا زمانی که این کد را تایید نکنید، ایمیل حساب شما تغییر نخواهد کرد.`;
      break;
    case 'recovery':
      subject = 'کد بازیابی رمز عبور در پلتفرم dotVisionX';
      heading = 'کد بازیابی رمز عبور شما';
      intro = 'برای تنظیم رمز عبور جدید در حساب dotVisionX خود، کد امنیتی زیر را در صفحه بازیابی وارد کنید:';
      footer = `این کد به مدت ${ttl} دقیقه معتبر است. اگر این درخواست توسط شما انجام نشده است، نیازی به هیچ اقدامی نیست.`;
      break;
    case 'password_change_code':
      subject = 'کد تایید تغییر رمز عبور حساب dotVisionX';
      heading = 'کد امنیتی تغییر رمز عبور';
      intro = 'شما درخواست تغییر رمز عبور حساب کاربری خود در پلتفرم dotVisionX را ثبت کرده‌اید. برای ثبت رمز عبور جدید، کد ۶ رقمی زیر را وارد کنید:';
      footer = `این کد به مدت ${ttl} دقیقه معتبر است. اگر این درخواست توسط شما انجام نشده است، فوراً رمز عبور فعلی خود را بررسی کنید.`;
      break;
    case 'password_changed':
      subject = 'رمز عبور حساب dotVisionX شما تغییر یافت';
      heading = 'تغییر موفق رمز عبور';
      intro = 'رمز عبور حساب کاربری شما در پلتفرم dotVisionX با موفقیت به‌روزرسانی شد و تمامی نشست‌های قبلی لغو شدند.';
      footer = 'اگر این تغییر توسط شما انجام نشده است، فوراً از بخش «بازیابی رمز عبور» اقدام به تغییر رمز کنید و با پشتیبانی تماس بگیرید.';
      break;
  }

  const codeBlockHtml = input.code
    ? `<div style="margin:20px 0;padding:16px;border-radius:12px;background:#f4f6f3;border:1px solid #dce4db;text-align:center;">
         <div style="font-size:28px;font-weight:900;letter-spacing:8px;color:#25332d;direction:ltr;">${escapeHtml(input.code)}</div>
       </div>`
    : '';

  const html = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#f7f6f2;padding:24px;color:#25332d;line-height:1.8;">
      <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dce4db;border-radius:16px;padding:24px;">
        <div style="font-size:16px;font-weight:900;color:#304b3d;margin-bottom:12px;">dotVisionX</div>
        <h2 style="margin:0 0 12px;font-size:18px;color:#25332d;">${heading}</h2>
        <p style="margin:0 0 8px;font-size:13px;">${greeting}</p>
        <p style="margin:0 0 12px;font-size:13px;color:#43534b;">${intro}</p>
        ${codeBlockHtml}
        <p style="margin:12px 0 0;font-size:12px;color:#5d6c64;">${footer}</p>
      </div>
    </div>
  `.trim();

  const text = [
    heading,
    '',
    intro,
    input.code ? `\nCode: ${input.code}\n` : '',
    footer,
  ]
    .filter(Boolean)
    .join('\n');

  return { subject, html, text };
}

export async function dispatchTransactionalEmail(
  input: DispatchTransactionalEmailInput
): Promise<DispatchTransactionalEmailResult> {
  const resendKey = getResendApiKey();
  const webhookUrl = getEmailWebhookUrl();
  const fromEmail = getEmailFromAddress();
  const replyTo = getEmailReplyToAddress();
  const ttlMinutes = input.ttlMinutes ?? 5;
  const template = buildTransactionalEmailTemplate(input);

  if (resendKey) {
    const payload: Record<string, unknown> = {
      from: fromEmail,
      to: [input.to],
      subject: template.subject,
      html: template.html,
      text: template.text,
    };
    if (replyTo) {
      payload.reply_to = replyTo;
    }

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });

    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({} as any));
      const detail = typeof errBody?.message === 'string' && errBody.message.trim()
        ? `: ${errBody.message.trim()}`
        : '';
      throw new Error(`خطا در ارسال ایمیل از طریق Resend (${resp.status})${detail}`);
    }

    return { delivered: true, devMode: false, provider: 'resend' };
  }

  if (webhookUrl) {
    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: input.to,
        purpose: input.purpose,
        subject: template.subject,
        html: template.html,
        text: template.text,
        code: input.code,
        ttlSeconds: ttlMinutes * 60,
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!resp.ok) {
      throw new Error(`خطا در وب‌هوک ارسال ایمیل (${resp.status})`);
    }

    return { delivered: true, devMode: false, provider: 'webhook' };
  }

  if (!isDevModeAllowed()) {
    throw new Error('سرویس ارسال ایمیل (RESEND_API_KEY) روی سرور پیکربندی نشده است.');
  }

  console.warn(
    `[EMAIL DEV MODE:${input.purpose}] RESEND_API_KEY not configured. Simulated email prepared for ${input.maskedTo || input.to}.`
  );
  return { delivered: false, devMode: true, provider: 'dev' };
}
