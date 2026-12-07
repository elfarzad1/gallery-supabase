import React, { useEffect, useState, useCallback } from 'react';
import { MapPin, Plus, Star, Trash2, Edit3, Check, Phone, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { UserAddress } from '../../types/database';
import { secureGetItem, secureSetItem } from '../../utils/secureStorage';
import { showAppToast, requestAppConfirm } from '../common/Toast';
import AddressLocationMap from '../common/AddressLocationMap';
import { validateShippingDetails } from '../../utils/orderValidation';
import {
  INPUT_LIMITS,
  sanitizeNumericString,
  sanitizePhoneInput,
  sanitizeTextInput,
} from '../../utils/inputSanitizer';

interface AddressBookPanelProps {
  language: 'fa' | 'en';
}

const localAuthMode = import.meta.env.VITE_LOCAL_AUTH === 'true';

const PROVINCES = [
  'تهران',
  'اصفهان',
  'خراسان رضوی',
  'فارس',
  'آذربایجان شرقی',
  'مازندران',
  'گیلان',
  'البرز',
  'خوزستان',
  'قم',
  'سایر',
];

export default function AddressBookPanel({ language }: AddressBookPanelProps) {
  const isFa = language === 'fa';
  const { user, openAuthModal } = useAuth();
  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [label, setLabel] = useState('خانه');
  const [recipientName, setRecipientName] = useState(user?.displayName || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phoneNumber || '');
  const [province, setProvince] = useState('تهران');
  const [city, setCity] = useState('تهران');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isDefault, setIsDefault] = useState(true);

  const previewStorageKey = user ? `npv_addresses_${user.uid}` : '';

  const loadAddresses = useCallback(async () => {
    if (!user) {
      setAddresses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      if (localAuthMode) {
        const res = await fetch('/api/local-addresses');
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
      } else if (previewStorageKey) {
        const saved = await secureGetItem<UserAddress[]>(previewStorageKey, []);
        setAddresses(Array.isArray(saved) ? saved : []);
      }
    } catch {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در دریافت آدرس‌ها' : 'Could not load addresses',
      });
    } finally {
      setLoading(false);
    }
  }, [user, previewStorageKey, isFa]);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const resetForm = () => {
    setEditingId(null);
    setLabel(isFa ? 'خانه' : 'Home');
    setRecipientName(user?.displayName || '');
    setRecipientPhone(user?.phoneNumber || '');
    setProvince('تهران');
    setCity('تهران');
    setAddress('');
    setPostalCode('');
    setLatitude(null);
    setLongitude(null);
    setIsDefault(addresses.length === 0);
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (item: UserAddress) => {
    setEditingId(item.id);
    setLabel(item.label);
    setRecipientName(item.recipientName);
    setRecipientPhone(item.recipientPhone);
    setProvince(item.province);
    setCity(item.city);
    setAddress(item.address);
    setPostalCode(item.postalCode || '');
    setLatitude(typeof item.latitude === 'number' ? item.latitude : null);
    setLongitude(typeof item.longitude === 'number' ? item.longitude : null);
    setIsDefault(item.isDefault);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const validation = validateShippingDetails({
      recipientName,
      recipientPhone,
      province,
      city,
      address,
      postalCode,
      latitude,
      longitude,
    });
    if (!validation.valid) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'اطلاعات آدرس معتبر نیست' : 'Invalid address details',
        message: validation.error,
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        label: label.trim() || (isFa ? 'خانه' : 'Home'),
        recipientName: validation.normalized.recipientName,
        recipientPhone: validation.normalized.recipientPhone,
        province: validation.normalized.province,
        city: validation.normalized.city,
        address: validation.normalized.address,
        postalCode: validation.normalized.postalCode,
        latitude: validation.normalized.latitude,
        longitude: validation.normalized.longitude,
        isDefault,
      };

      if (localAuthMode) {
        const res = await fetch(
          editingId ? `/api/local-addresses/${encodeURIComponent(editingId)}` : '/api/local-addresses',
          {
            method: editingId ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Save failed');
        await loadAddresses();
      } else if (previewStorageKey) {
        const now = Date.now();
        let nextList: UserAddress[];
        if (editingId) {
          nextList = addresses.map((a) => {
            if (a.id === editingId) {
              return { ...a, ...payload, updatedAt: now };
            }
            return payload.isDefault ? { ...a, isDefault: false } : a;
          });
        } else {
          const newAddr: UserAddress = {
            id: `addr-${now}`,
            userId: user.uid,
            ...payload,
            isDefault: payload.isDefault || addresses.length === 0,
            createdAt: now,
            updatedAt: now,
          };
          nextList = [
            newAddr,
            ...(newAddr.isDefault ? addresses.map((a) => ({ ...a, isDefault: false })) : addresses),
          ];
        }
        await secureSetItem(previewStorageKey, nextList, 'persistent');
        setAddresses(nextList);
      }

      setShowForm(false);
      resetForm();
      showAppToast({
        type: 'success',
        title: editingId
          ? isFa
            ? 'آدرس با موفقیت ویرایش شد'
            : 'Address updated'
          : isFa
          ? 'آدرس جدید ذخیره شد'
          : 'Address saved',
      });
    } catch (err: any) {
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ذخیره آدرس' : 'Could not save address',
        message: err?.message || '',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-addresses/${encodeURIComponent(id)}/default`, { method: 'PATCH' });
        if (!res.ok) throw new Error('Failed');
        await loadAddresses();
      } else if (previewStorageKey) {
        const nextList = addresses.map((a) => ({ ...a, isDefault: a.id === id }));
        await secureSetItem(previewStorageKey, nextList, 'persistent');
        setAddresses(nextList);
      }
      showAppToast({
        type: 'success',
        title: isFa ? 'آدرس پیش‌فرض تغییر یافت' : 'Default address updated',
      });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'خطا در تغییر پیش‌فرض' : 'Failed to update default' });
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await requestAppConfirm({
      title: isFa ? 'حذف آدرس' : 'Delete Address',
      message: isFa ? 'آیا از حذف این آدرس از دفترچه آدرس‌ها مطمئن هستید؟' : 'Delete this saved address?',
      confirmLabel: isFa ? 'حذف' : 'Delete',
      cancelLabel: isFa ? 'انصراف' : 'Cancel',
      isDanger: true,
      isFa,
    });
    if (!confirmed) return;
    try {
      if (localAuthMode) {
        const res = await fetch(`/api/local-addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed');
        await loadAddresses();
      } else if (previewStorageKey) {
        const remaining = addresses.filter((a) => a.id !== id);
        if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
          remaining[0] = { ...remaining[0], isDefault: true };
        }
        await secureSetItem(previewStorageKey, remaining, 'persistent');
        setAddresses(remaining);
      }
      showAppToast({ type: 'success', title: isFa ? 'آدرس حذف شد' : 'Address deleted' });
    } catch {
      showAppToast({ type: 'error', title: isFa ? 'خطا در حذف آدرس' : 'Delete failed' });
    }
  };

  if (!user) {
    return (
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-8 text-center space-y-3 text-[#1C1B18]">
        <MapPin className="w-10 h-10 mx-auto text-[#9C7A54]" />
        <h3 className="text-sm font-black">
          {isFa ? 'دفترچه آدرس‌های ذخیره‌شده' : 'Saved Address Book'}
        </h3>
        <p className="text-xs text-[#6E675F]">
          {isFa
            ? 'برای ذخیره آدرس‌های ارسال اثر و انتخاب سریع هنگام ثبت سفارش، ابتدا وارد حساب کاربری شوید.'
            : 'Sign in to save delivery addresses for faster acquisition.'}
        </p>
        <button
          type="button"
          onClick={() => openAuthModal?.()}
          className="min-h-10 rounded-xl bg-[#2B2623] px-5 py-2 text-xs font-bold text-white hover:bg-[#171412] transition cursor-pointer"
        >
          {isFa ? 'ورود به حساب کاربری' : 'Sign In'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-[#1C1B18]" dir={isFa ? 'rtl' : 'ltr'}>
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-black flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[#2B2623]" />
            <span>{isFa ? 'دفترچه آدرس‌های ذخیره‌شده' : 'Saved Address Book'}</span>
          </h3>
          <p className="text-xs text-[#6E675F] mt-0.5">
            {isFa
              ? 'آدرس‌های پرکاربرد خود را ذخیره کنید تا در سبد انتخاب آثار با یک کلیک انتخاب شوند.'
              : 'Manage your saved delivery addresses for 1-click selection.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : openCreateForm())}
          className="min-h-10 inline-flex items-center gap-1.5 rounded-xl bg-[#2B2623] px-4 py-2 text-xs font-bold text-white hover:bg-[#171412] transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? (isFa ? 'بستن فرم' : 'Close Form') : isFa ? 'افزودن آدرس جدید' : 'Add Address'}</span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[#E2DBD0] bg-white p-4 sm:p-5 space-y-3.5 text-xs"
        >
          <h4 className="font-black text-sm text-[#1C1B18]">
            {editingId ? (isFa ? 'ویرایش آدرس' : 'Edit Address') : isFa ? 'ثبت آدرس جدید' : 'Add New Address'}
          </h4>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-bold text-[#2B2623] mb-1">{isFa ? 'عنوان آدرس' : 'Label'}</label>
              <input
                type="text"
                maxLength={INPUT_LIMITS.title}
                value={label}
                onChange={(e) => setLabel(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.title }))}
                placeholder={isFa ? 'مثلاً: خانه، محل کار...' : 'Home, Work...'}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 outline-none focus:border-[#9C7A54]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#2B2623] mb-1">
                {isFa ? 'نام تحویل‌گیرنده *' : 'Recipient Name *'}
              </label>
              <input
                type="text"
                required
                maxLength={INPUT_LIMITS.name}
                value={recipientName}
                onChange={(e) => setRecipientName(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.name }))}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 outline-none focus:border-[#9C7A54]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#2B2623] mb-1">
                {isFa ? 'شماره تماس *' : 'Phone Number *'}
              </label>
              <input
                type="tel"
                required
                maxLength={INPUT_LIMITS.phone}
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(sanitizePhoneInput(e.target.value))}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 outline-none focus:border-[#9C7A54] tabular-nums"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-bold text-[#2B2623] mb-1">{isFa ? 'استان' : 'Province'}</label>
              <select
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 outline-none focus:border-[#9C7A54]"
              >
                {PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#2B2623] mb-1">{isFa ? 'شهر' : 'City'}</label>
              <input
                type="text"
                maxLength={INPUT_LIMITS.name}
                value={city}
                onChange={(e) => setCity(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.name }))}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 outline-none focus:border-[#9C7A54]"
              />
            </div>
            <div>
              <label className="block font-bold text-[#2B2623] mb-1">
                {isFa ? 'کد پستی ۱۰ رقمی *' : '10-Digit Postal Code *'}
              </label>
              <input
                type="text"
                required
                maxLength={INPUT_LIMITS.postalCode}
                value={postalCode}
                onChange={(e) => setPostalCode(sanitizeNumericString(e.target.value, INPUT_LIMITS.postalCode))}
                placeholder={isFa ? '۱۰ رقم بدون خط تیره' : '10-digit code'}
                className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 outline-none focus:border-[#9C7A54] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-[#2B2623] mb-1">
              {isFa ? 'آدرس دقیق پستی، پلاک و واحد * (حداقل ۱۰ کاراکتر)' : 'Full Street Address *'}
            </label>
            <textarea
              rows={2}
              required
              minLength={10}
              maxLength={INPUT_LIMITS.address}
              value={address}
              onChange={(e) => setAddress(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.address, multiline: true }))}
              className="w-full rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] p-2.5 outline-none focus:border-[#9C7A54]"
            />
          </div>

          <AddressLocationMap
            language={language}
            province={province}
            latitude={latitude}
            longitude={longitude}
            onChange={({ latitude: lat, longitude: lng }) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />

          <label className="inline-flex items-center gap-2 font-bold text-[#2B2623] cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="rounded border-[#E2DBD0]"
            />
            <span>{isFa ? 'انتخاب به عنوان آدرس پیش‌فرض ارسال' : 'Set as default shipping address'}</span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E2DBD0]">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-9 rounded-xl border border-[#E2DBD0] px-4 py-1.5 font-bold text-[#6E675F] hover:bg-[#F7F4EE] cursor-pointer"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-9 inline-flex items-center gap-1.5 rounded-xl bg-[#2B2623] px-5 py-1.5 font-bold text-white hover:bg-[#171412] disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? (isFa ? 'در حال ذخیره...' : 'Saving...') : isFa ? 'ذخیره آدرس' : 'Save Address'}</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-10 text-center text-xs text-[#6E675F]">
          {isFa ? 'در حال بارگذاری آدرس‌ها...' : 'Loading addresses...'}
        </div>
      ) : addresses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E2DBD0] bg-white p-10 text-center space-y-2">
          <MapPin className="w-8 h-8 mx-auto text-[#9C7A54]" />
          <p className="text-xs font-bold text-[#6E675F]">
            {isFa ? 'هنوز آدرسی در دفترچه شما ذخیره نشده است.' : 'No addresses saved yet.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {addresses.map((item) => (
            <article
              key={item.id}
              className={`rounded-2xl border p-4 space-y-2.5 transition ${
                item.isDefault ? 'border-[#9C7A54] bg-[#EFE5D8]/50' : 'border-[#E2DBD0] bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[#E2DBD0] pb-2">
                <div className="flex items-center gap-2">
                  <span className="font-black text-xs text-[#1C1B18]">{item.label}</span>
                  {item.isDefault && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#9C7A54] px-2 py-0.5 text-[10px] font-bold text-[#F7F4EE]">
                      <Star className="w-3 h-3 fill-[#F7F4EE] text-[#F7F4EE]" />
                      <span>{isFa ? 'پیش‌فرض' : 'Default'}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {!item.isDefault && (
                    <button
                      type="button"
                      onClick={() => void handleSetDefault(item.id)}
                      className="min-h-8 rounded-lg border border-[#E2DBD0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"
                    >
                      {isFa ? 'پیش‌فرض شود' : 'Set Default'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditForm(item)}
                    aria-label={isFa ? 'ویرایش' : 'Edit'}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DBD0] bg-white text-[#6E675F] hover:text-[#1C1B18] cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(item.id)}
                    aria-label={isFa ? 'حذف' : 'Delete'}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#9E3333]/30 bg-[#FAEAEA] text-[#9E3333] hover:bg-[#9E3333] hover:text-[#F7F4EE] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="text-xs leading-relaxed text-[#1C1B18] font-medium">
                {item.province}، {item.city} — {item.address}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E675F] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <User className="w-3 h-3" />
                  {item.recipientName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {item.recipientPhone}
                </span>
                {item.postalCode && (
                  <span>
                    {isFa ? `کد پستی: ${item.postalCode}` : `Postal: ${item.postalCode}`}
                  </span>
                )}
                {typeof item.latitude === 'number' && typeof item.longitude === 'number' && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${item.latitude}&mlon=${item.longitude}#map=16/${item.latitude}/${item.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#9C7A54] font-bold hover:underline"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>{isFa ? 'موقعیت نقشه ثبت شده' : 'Map pin saved'}</span>
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
