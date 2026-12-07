import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Language } from '../types';

export interface LanguageOption {
  code: string;
  label: string;
  shortLabel: string;
  dir: 'rtl' | 'ltr';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'fa', label: 'فارسی', shortLabel: 'فا', dir: 'rtl' },
  { code: 'en', label: 'English', shortLabel: 'EN', dir: 'ltr' },
];

const resources: Record<string, { translation: Record<string, any> }> = {
  fa: {
    translation: {
      brand: 'dotVisionX',
      language: {
        label: 'زبان نمایش',
        switchTo: 'English',
        current: 'فارسی',
      },
      common: {
        backToGallery: 'بازگشت به گالری',
        gallery: 'گالری هنر',
        search: 'جستجو در گالری، هنرمند یا سبک...',
        cart: 'سبد انتخاب',
        account: 'حساب کاربری',
        allCategories: 'همه دسته‌ها',
      },
      liveView: {
        cta: 'مشاهده زنده در محیط',
        ctaShort: 'مشاهده در محیط',
        view360: 'نمای ۳۶۰°',
        badge3D: '۳بعدی · ۳۶۰°',
        sculpturesBadge: 'مجسمه‌های سه‌بعدی',
        qrScanTitle: 'مشاهده زنده اثر در محیط (با گوشی یا تبلت)',
        qrScanSubtitle:
          'چون دوربین تعاملی در کامپیوتر در دسترس نیست، این کد را با دوربین موبایل یا تبلت اسکن کنید تا اثر را در ابعاد واقعی درون محیط خود ببینید.',
        studioMode: 'شبیه‌ساز محیط و ابعاد',
        liveCameraMode: 'مشاهده زنده در محیط',
        copyLink: 'کپی لینک صفحه اثر',
        copiedLink: 'لینک کپی شد',
      },
      menu: {
        title: 'فهرست جامع گالری',
        categoriesGroup: 'گالری و دسته‌بندی آثار',
        studioGroup: 'استودیو و مشاهده در فضا',
        supportGroup: 'اطلاعات، پشتیبانی و قوانین',
        openMenu: 'منو',
        closeMenu: 'بستن',
        home: 'صفحه نخست گالری',
        artists: 'هنرمندان و نگارخانه‌ها',
        sculptures: 'تالار مجسمه‌های سه‌بعدی',
        compareAtelier: 'آتلیه مقایسه نهایی',
        roomStudio: 'چیدمان در فضای آماده',
        exhibition3D: 'تالار نمایشگاه سه‌بعدی',
        about: 'درباره گالری',
        contact: 'تماس و پشتیبانی',
        journal: 'مجله هنر و کیوریشن',
        terms: 'قوانین و مقررات',
        privacy: 'حریم خصوصی',
        returnPolicy: 'شرایط مرجوعی',
        quickFilter: 'دسترسی سریع',
        artistDirectory: 'گالری‌دارها و هنرمندان',
      },
    },
  },
  en: {
    translation: {
      brand: 'dotVisionX',
      language: {
        label: 'Language',
        switchTo: 'فارسی',
        current: 'English',
      },
      common: {
        backToGallery: 'Back to Gallery',
        gallery: 'Art Gallery',
        search: 'Search artworks, artists, styles...',
        cart: 'Basket',
        account: 'Account',
        allCategories: 'All Categories',
      },
      liveView: {
        cta: 'Live View in Space',
        ctaShort: 'View in Space',
        view360: '360° View',
        badge3D: '3D · 360°',
        sculpturesBadge: '3D Sculptures',
        qrScanTitle: 'Open Live Environment Preview on Phone or Tablet',
        qrScanSubtitle:
          'Scan this code with your mobile or tablet camera to place this artwork inside your real room at true physical scale.',
        studioMode: 'Room & Scale Simulator',
        liveCameraMode: 'Live View in Space',
        copyLink: 'Copy Artwork Link',
        copiedLink: 'Link Copied',
      },
      menu: {
        title: 'Gallery Navigation',
        categoriesGroup: 'Gallery & Art Mediums',
        studioGroup: '3D Studio & Spatial Tools',
        supportGroup: 'Info, Support & Policies',
        openMenu: 'Menu',
        closeMenu: 'Close',
        home: 'Gallery Home',
        artists: 'Artists & Galleries',
        sculptures: '3D Sculptures Pavilion',
        compareAtelier: 'Comparison Atelier',
        roomStudio: 'Room Scene Studio',
        exhibition3D: '3D Exhibition Hall',
        about: 'About Gallery',
        contact: 'Contact & Support',
        journal: 'Curatorial Journal',
        terms: 'Terms & Conditions',
        privacy: 'Privacy Policy',
        returnPolicy: 'Return Policy',
        quickFilter: 'Quick Menu',
        artistDirectory: 'Artists',
      },
    },
  },
};

function detectInitialLanguage(): string {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlLang = params.get('lang');
      if (urlLang && SUPPORTED_LANGUAGES.some((l) => l.code === urlLang)) {
        return urlLang;
      }
      const saved = window.localStorage.getItem('npv_language');
      if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access failures in restricted frames
    }
  }
  return 'fa';
}

if (!i18n.isInitialized) {
  i18n.use(initReactI18next).init({
    resources,
    lng: detectInitialLanguage(),
    fallbackLng: 'fa',
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
}

export function registerLanguagePack(
  option: LanguageOption,
  translationBundle: Record<string, any>
): void {
  if (!SUPPORTED_LANGUAGES.some((l) => l.code === option.code)) {
    SUPPORTED_LANGUAGES.push(option);
  }
  i18n.addResourceBundle(option.code, 'translation', translationBundle, true, true);
}

export function setAppLanguage(lang: Language | string): void {
  const next = SUPPORTED_LANGUAGES.some((l) => l.code === lang) ? lang : 'fa';
  if (i18n.language !== next) {
    void i18n.changeLanguage(next);
  }
  if (typeof document !== 'undefined') {
    const dir = SUPPORTED_LANGUAGES.find((l) => l.code === next)?.dir || 'rtl';
    document.documentElement.lang = next;
    document.documentElement.dir = dir;
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem('npv_language', next);
    } catch {
      // Ignore storage error
    }
    window.dispatchEvent(
      new CustomEvent('npv-request-language-change', { detail: { language: next } })
    );
  }
}

export default i18n;
