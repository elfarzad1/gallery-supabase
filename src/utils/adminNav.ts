export type AdminSectionId = 'operations' | 'catalog';

export type AdminGroupId = 'overview_ops' | 'content_catalog' | 'seo_settings' | 'comms_logs';

export type AdminTabKey =
  | 'overview'
  | 'sellers'
  | 'users'
  | 'customers'
  | 'orders'
  | 'coupons'
  | 'questions'
  | 'moderation'
  | 'exhibitions'
  | 'catalog'
  | 'stock'
  | 'categories'
  | 'banners'
  | 'upload'
  | 'seo'
  | 'site-cms'
  | 'maintenance'
  | 'messages'
  | 'oversight'
  | 'reviews'
  | 'analytics'
  | 'visitor-logs'
  | 'logs';

export interface AdminNavItem {
  key: AdminTabKey;
  group: AdminGroupId;
  section: AdminSectionId;
  subTab: string;
  labelFa: string;
  labelEn: string;
  keywords: string[];
}

export interface AdminNavGroup {
  id: AdminGroupId;
  labelFa: string;
  labelEn: string;
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  { id: 'overview_ops', labelFa: 'نمای کلی و عملیات', labelEn: 'Overview & Ops' },
  { id: 'content_catalog', labelFa: 'محتوا و کاتالوگ', labelEn: 'Content & Catalog' },
  { id: 'comms_logs', labelFa: 'ارتباطات و تحلیل', labelEn: 'Comms & Analytics' },
  { id: 'seo_settings', labelFa: 'سئو و تنظیمات سایت', labelEn: 'SEO & Site Settings' },
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { key: 'overview', group: 'overview_ops', section: 'operations', subTab: 'overview', labelFa: 'نمای کلی و اقدامات', labelEn: 'Overview & Actions', keywords: ['dashboard', 'summary', 'kpi', 'داشبورد', 'خلاصه', 'کارها', 'در انتظار'] },
  { key: 'sellers', group: 'overview_ops', section: 'operations', subTab: 'sellers', labelFa: 'هنرمندان و نگارخانه‌ها', labelEn: 'Artists & Galleries', keywords: ['artist', 'seller', 'studio', 'gallery', 'فروشنده', 'هنرمند', 'نگارخانه'] },
  { key: 'users', group: 'overview_ops', section: 'operations', subTab: 'users', labelFa: 'مدیریت کاربران', labelEn: 'Users & Roles', keywords: ['user', 'role', 'ban', 'کاربر', 'نقش', 'مسدود'] },
  { key: 'customers', group: 'overview_ops', section: 'operations', subTab: 'customers', labelFa: 'مجموعه‌داران و خریداران', labelEn: 'Collectors & Buyers', keywords: ['customer', 'buyer', 'خریدار', 'مشتری', 'مجموعه‌دار'] },
  { key: 'orders', group: 'overview_ops', section: 'operations', subTab: 'orders', labelFa: 'سفارش‌ها', labelEn: 'Orders', keywords: ['order', 'payment', 'سفارش', 'پرداخت', 'مرجوعی'] },
  { key: 'coupons', group: 'overview_ops', section: 'operations', subTab: 'coupons', labelFa: 'کدهای تخفیف', labelEn: 'Coupons', keywords: ['coupon', 'discount', 'تخفیف', 'کد'] },
  { key: 'questions', group: 'overview_ops', section: 'operations', subTab: 'questions', labelFa: 'پرسش و پاسخ آثار', labelEn: 'Product Q&A', keywords: ['qa', 'question', 'سوال', 'پرسش', 'پاسخ'] },

  { key: 'moderation', group: 'content_catalog', section: 'catalog', subTab: 'moderation', labelFa: 'صف تایید آثار', labelEn: 'Moderation Queue', keywords: ['approve', 'pending', 'تایید', 'صف', 'انتظار'] },
  { key: 'exhibitions', group: 'content_catalog', section: 'catalog', subTab: 'exhibitions', labelFa: 'تایید نمایشگاه‌ها و آثار', labelEn: 'Exhibitions Approval', keywords: ['exhibition', 'event', 'ticket', 'نمایشگاه', 'رویداد', 'بلیط', 'تایید'] },
  { key: 'catalog', group: 'content_catalog', section: 'catalog', subTab: 'catalog', labelFa: 'مدیریت کاتالوگ', labelEn: 'Catalog', keywords: ['product', 'artwork', 'کاتالوگ', 'آثار', 'ویرایش'] },
  { key: 'stock', group: 'content_catalog', section: 'catalog', subTab: 'stock', labelFa: 'موجودی و قیمت‌ها', labelEn: 'Stock & Pricing', keywords: ['stock', 'price', 'موجودی', 'قیمت'] },
  { key: 'categories', group: 'content_catalog', section: 'catalog', subTab: 'categories', labelFa: 'دسته‌بندی‌ها', labelEn: 'Categories', keywords: ['category', 'دسته', 'بخش'] },
  { key: 'banners', group: 'content_catalog', section: 'catalog', subTab: 'banners', labelFa: 'بنرهای صفحه اصلی', labelEn: 'Hero Banners', keywords: ['banner', 'hero', 'بنر', 'اسلاید'] },
  { key: 'upload', group: 'content_catalog', section: 'catalog', subTab: 'upload', labelFa: 'ثبت مستقیم اثر', labelEn: 'Direct Upload', keywords: ['upload', 'new', 'آپلود', 'ثبت اثر', 'جدید'] },

  { key: 'messages', group: 'comms_logs', section: 'operations', subTab: 'messages', labelFa: 'صندوق پیام‌ها و چت', labelEn: 'Inbox & Chat', keywords: ['chat', 'message', 'inbox', 'پیام', 'چت', 'گفتگو'] },
  { key: 'oversight', group: 'comms_logs', section: 'catalog', subTab: 'oversight', labelFa: 'نظارت بر گفت‌وگوها', labelEn: 'Chat Oversight', keywords: ['oversight', 'audit', 'نظارت', 'رصد'] },
  { key: 'reviews', group: 'comms_logs', section: 'operations', subTab: 'reviews', labelFa: 'مدیریت دیدگاه‌ها', labelEn: 'Reviews', keywords: ['review', 'comment', 'نظر', 'دیدگاه', 'امتیاز'] },
  { key: 'analytics', group: 'comms_logs', section: 'catalog', subTab: 'analytics', labelFa: 'تحلیل و آمار', labelEn: 'Analytics', keywords: ['analytics', 'stats', 'kpi', 'آمار', 'تحلیل'] },
  { key: 'visitor-logs', group: 'comms_logs', section: 'catalog', subTab: 'visitor-logs', labelFa: 'گزارش بازدیدکنندگان', labelEn: 'Visitor Logs', keywords: ['visitor', 'device', 'traffic', 'بازدید', 'دیوایس', 'لاگ'] },
  { key: 'logs', group: 'comms_logs', section: 'catalog', subTab: 'logs', labelFa: 'لاگ‌های سامانه', labelEn: 'System Logs', keywords: ['log', 'error', 'سامانه', 'خطا'] },

  { key: 'seo', group: 'seo_settings', section: 'catalog', subTab: 'seo', labelFa: 'سئو و مجله هنر', labelEn: 'SEO & Journal', keywords: ['seo', 'blog', 'article', 'سئو', 'مجله', 'مقاله'] },
  { key: 'site-cms', group: 'seo_settings', section: 'catalog', subTab: 'site-cms', labelFa: 'تنظیمات و محتوای سایت', labelEn: 'Site CMS', keywords: ['cms', 'logo', 'brand', 'تنظیمات', 'لوگو', 'برند', 'درباره'] },
  { key: 'maintenance', group: 'seo_settings', section: 'catalog', subTab: 'maintenance', labelFa: 'نگهداری و پایگاه‌داده', labelEn: 'Maintenance & DB', keywords: ['db', 'database', 'backup', 'نگهداری', 'دیتابیس'] },
];

export function filterAdminNavItems(query: string): AdminNavItem[] {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return ADMIN_NAV_ITEMS;
  return ADMIN_NAV_ITEMS.filter((item) => {
    const hay = [item.labelFa, item.labelEn, item.key, ...item.keywords].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

export function resolveAdminTabKey(section: AdminSectionId, subTab: string): AdminTabKey {
  const matched = ADMIN_NAV_ITEMS.find((item) => item.section === section && item.subTab === subTab);
  return matched ? matched.key : 'overview';
}
