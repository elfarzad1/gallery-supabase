import { logger } from './logger';
import { normalizeIranMobile } from '../src/utils/orderValidation';

export interface OrderSmsInput {
  phone: string;
  invoiceNumber: string;
  message: string;
  event: 'order_confirmation' | 'order_status_update';
}

export interface OrderSmsResult {
  delivered: boolean;
  skipped: boolean;
  provider: 'kavenegar' | 'smsir' | 'webhook' | 'none';
}

function maskPhone(phone: string): string {
  if (phone.length < 7) return '***';
  return `${phone.slice(0, 4)}***${phone.slice(-3)}`;
}

export async function dispatchOrderSms(input: OrderSmsInput): Promise<OrderSmsResult> {
  const normalizedPhone = normalizeIranMobile(input.phone);
  if (!normalizedPhone) {
    return { delivered: false, skipped: true, provider: 'none' };
  }

  const smsApiKey = (process.env.SMS_API_KEY || '').trim();
  const smsProvider = (process.env.SMS_PROVIDER || 'kavenegar').trim().toLowerCase();
  const smsOrderTemplate = (process.env.SMS_ORDER_TEMPLATE || '').trim();
  const smsApiUrl = (process.env.SMS_API_URL || '').trim();

  if (!smsApiKey) {
    logger.info('sms.order_dev_skipped', 'Order SMS skipped because SMS_API_KEY is not configured', {
      event: input.event,
      invoiceNumber: input.invoiceNumber,
      phone: maskPhone(normalizedPhone),
    });
    return { delivered: false, skipped: true, provider: 'none' };
  }

  try {
    if (smsProvider === 'kavenegar') {
      const endpoint = smsOrderTemplate
        ? `https://api.kavenegar.com/v1/${encodeURIComponent(smsApiKey)}/verify/lookup.json`
        : `https://api.kavenegar.com/v1/${encodeURIComponent(smsApiKey)}/sms/send.json`;
      const params = new URLSearchParams();
      params.set('receptor', normalizedPhone);
      if (smsOrderTemplate) {
        params.set('token', input.invoiceNumber);
        params.set('template', smsOrderTemplate);
      } else {
        params.set('message', input.message);
        if (process.env.SMS_SENDER) params.set('sender', process.env.SMS_SENDER.trim());
      }
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
        signal: AbortSignal.timeout(8_000),
      });
      if (!resp.ok) {
        throw new Error(`Kavenegar SMS failed (${resp.status})`);
      }
      return { delivered: true, skipped: false, provider: 'kavenegar' };
    }

    if (smsProvider === 'smsir') {
      const resp = await fetch(smsApiUrl || 'https://api.sms.ir/v1/send/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': smsApiKey,
        },
        body: JSON.stringify({
          mobile: normalizedPhone,
          templateId: smsOrderTemplate ? Number(smsOrderTemplate) || smsOrderTemplate : 100000,
          parameters: [{ name: 'INVOICE', value: input.invoiceNumber }],
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!resp.ok) {
        throw new Error(`SMS.ir request failed (${resp.status})`);
      }
      return { delivered: true, skipped: false, provider: 'smsir' };
    }

    if (!smsApiUrl) {
      logger.warn('sms.webhook_missing', 'SMS_API_URL is missing for custom SMS provider', {
        invoiceNumber: input.invoiceNumber,
      });
      return { delivered: false, skipped: true, provider: 'none' };
    }

    const resp = await fetch(smsApiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${smsApiKey}`,
      },
      body: JSON.stringify({
        phoneLocal: normalizedPhone,
        invoiceNumber: input.invoiceNumber,
        event: input.event,
        message: input.message,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!resp.ok) {
      throw new Error(`SMS webhook failed (${resp.status})`);
    }
    return { delivered: true, skipped: false, provider: 'webhook' };
  } catch (err) {
    logger.warn('sms.order_dispatch_failed', 'Failed to send transactional order SMS', err, {
      event: input.event,
      invoiceNumber: input.invoiceNumber,
      phone: maskPhone(normalizedPhone),
    });
    return { delivered: false, skipped: false, provider: 'none' };
  }
}
