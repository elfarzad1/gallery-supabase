import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Box, ChevronLeft, ChevronRight, ImageOff, Search, SlidersHorizontal, UserRound } from 'lucide-react';
import type { BaseProductType, ProductItem, UserProfile } from '../types/database';
import { getEffectiveProductCategorySlug, isGalleryArtwork, resolveBaseType } from '../utils/productCategories';
import { useAuth } from '../contexts/AuthContext';
import type { Category, Language } from '../types';
import DecorHero from './DecorHero';
import TopHeaderTools from './TopHeaderTools';
import SculptureShowcaseSection from './gallery/SculptureShowcaseSection';
import RecentlyViewedSection from './gallery/RecentlyViewedSection';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import {
  buildArtworkCountBySeller,
  getEligibleGalleryArtists,
  getHomeArtistsWithArtworks,
} from '../utils/artistDirectory';
import {
  ArtworkSortMode,
  exclude3DFromStandardGallery,
  filterAndSortArtworks,
  resolveProductDescription,
  selectSculptureAnd3DArtworks,
} from '../utils/galleryFilters';
import { INPUT_LIMITS, sanitizeSearchQuery } from '../utils/inputSanitizer';
import { resolveSiteLogo } from '../utils/siteSettings';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';

interface ArtGalleryProps {
  language?: Language;
  products: ProductItem[];
  loading: boolean;
  artistsPage: boolean;
  onHome: () => void;
  onArtists: () => void;
  onArtist: (artistId: string) => void;
  onPreview: (product: ProductItem) => void;
  onProduct: (product: ProductItem) => void;
  onAccount?: () => void;
  onCart: () => void;
  onSelectCategory: (category: Category) => void;
  onOpenStudio: () => void;
}

const PAGE_SIZE = 12;
const HOME_ARTIST_LIMIT = 16;

function scrollToHashTarget(hashId: string) {
  if (typeof document === 'undefined' || !hashId) return;
  const attemptScroll = () => {
    const el = document.getElementById(hashId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    }
    return false;
  };
  if (!attemptScroll()) {
    window.requestAnimationFrame(() => {
      if (!attemptScroll()) {
        window.setTimeout(attemptScroll, 120);
      }
    });
  }
}

function navigateStaticRoute(path: string, e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  if (typeof window === 'undefined') return;
  const hashIdx = path.indexOf('#');
  const hashId = hashIdx >= 0 ? path.slice(hashIdx + 1) : '';
  const currentFull = window.location.pathname + window.location.search + window.location.hash;
  if (currentFull !== path) {
    window.history.pushState({ npvNavigation: true }, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  if (hashId) {
    scrollToHashTarget(hashId);
  } else {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function ArtistCard({ artist, count, language = 'fa', onOpen }: { artist: UserProfile; count: number; language?: Language; onOpen: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const isFa = language !== 'en';
  return (
    <button type="button" onClick={onOpen} className="group flex w-full min-w-0 flex-col items-center gap-2.5 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9C7A54] cursor-pointer">
      <span className="relative flex aspect-square w-24 sm:w-32 items-center justify-center overflow-hidden rounded-full bg-[#EFEAE0] ring-1 ring-[#E2DBD0] ring-offset-4 ring-offset-[#F7F4EE] transition group-hover:ring-[#9C7A54]">
        {artist.companyLogo && !imageFailed ? <img src={artist.companyLogo} alt={artist.displayName} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <UserRound size={34} strokeWidth={1} className="text-[#8A8177]" aria-hidden="true" />}
      </span>
      <span className="w-full truncate text-xs sm:text-sm font-bold text-[#1C1B18]">
        {isFa ? artist.displayName : artist.displayNameEn || artist.displayName}
      </span>
      <span className="text-[11px] text-[#6E675F] tabular-nums">
        {isFa ? `${count.toLocaleString('fa-IR')} اثر` : `${count} works`}
      </span>
    </button>
  );
}

function ArtworkCard({ product, language = 'fa', onProduct, onPreview }: { product: ProductItem; language?: Language; onProduct: () => void; onPreview: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const isFa = language !== 'en';
  const titleText = isFa ? product.titleFa : product.titleEn || product.titleFa;
  const description = resolveProductDescription(product, language);
  return (
    <article className="group min-w-0 flex flex-col">
      <button type="button" onClick={onProduct} aria-label={isFa ? `شناسنامه اثر ${titleText}` : `Inspect ${titleText}`} className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden bg-[#EFEAE0] p-6 sm:p-8 cursor-pointer">
        {product.glbFileUrl && (
          <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 bg-[#1C1B18]/85 px-2.5 py-1 text-[10px] font-bold text-[#F7F4EE]">
            <Box size={12} aria-hidden="true" />
            <span>{isFa ? '۳بعدی · ۳۶۰°' : '3D · 360°'}</span>
          </span>
        )}
        {product.imageUrl && !imageFailed ? <img src={product.imageUrl} alt={titleText} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="max-h-full max-w-full object-contain shadow-[0_12px_30px_rgba(28,27,24,.14)] transition-transform duration-500 group-hover:scale-105" /> : <ImageOff className="text-[#8A8177]" size={36} strokeWidth={1} aria-hidden="true" />}
      </button>
      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <button type="button" onClick={onProduct} className={`${isFa ? 'text-right' : 'text-left'} text-sm font-bold leading-6 text-[#1C1B18] hover:text-[#9C7A54] cursor-pointer line-clamp-1`}>{titleText}</button>
            <p className="mt-0.5 truncate text-xs text-[#6E675F]">{isFa ? product.sellerName : product.sellerNameEn || product.sellerName}</p>
          </div>
          {product.price != null && Number(product.price) > 0 && (
            <p className="shrink-0 text-xs sm:text-sm font-bold text-[#1C1B18] tabular-nums">
              {Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
            </p>
          )}
        </div>
        {description && (
          <p className="line-clamp-2 text-xs leading-5 text-[#6E675F]">{description}</p>
        )}
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-[#E2DBD0]/70 pt-2">
          <button type="button" onClick={onPreview} className="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">
            <span>{isFa ? 'مشاهده زنده در محیط' : 'Live View in Space'}</span>
            {isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
          </button>
        </div>
      </div>
    </article>
  );
}

export function ArtistProfile({ artist, products, language = 'fa', onHome, onArtists, onProduct, onPreview, onCart }: {
  artist: UserProfile;
  products: ProductItem[];
  language?: Language;
  onHome: () => void;
  onArtists: () => void;
  onProduct: (product: ProductItem) => void;
  onPreview: (product: ProductItem) => void;
  onAccount?: () => void;
  onCart: () => void;
}) {
  const isFa = language !== 'en';
  const { categories, storeCollections, siteSettings } = useAuth();
  const brand = siteSettings.brand;
  const customLogoUrl = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [query, setQuery] = useState('');
  const [selectedCollection, setSelectedCollection] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const isHeaderVisible = useScrollHeaderVisible(artist.uid);
  const artworks = useMemo(() => products.filter(product => isGalleryArtwork(product, categories)), [products, categories]);
  const collections = useMemo(() => {
    const artistCollections = storeCollections.filter(collection => collection.sellerId === artist.uid).sort((first, second) => first.sortOrder - second.sortOrder);
    const result = artistCollections.map(collection => ({
      id: collection.id,
      name: isFa ? collection.nameFa : collection.nameEn || collection.nameFa,
      description: collection.description,
      products: artworks.filter(product => product.collectionId === collection.id || (product.tags || []).some(tag => [collection.nameFa, collection.nameEn].some(name => name && tag.toLocaleLowerCase() === `collection:${name.toLocaleLowerCase()}`))),
    }));
    const names = new Set(artistCollections.flatMap(collection => [collection.nameFa, collection.nameEn].filter(Boolean).map(name => name!.toLocaleLowerCase())));
    for (const product of artworks) {
      for (const tag of product.tags || []) {
        if (!tag.toLocaleLowerCase().startsWith('collection:')) continue;
        const name = tag.slice('collection:'.length).trim();
        if (!name || names.has(name.toLocaleLowerCase())) continue;
        let collection = result.find(item => item.id === `tag:${name.toLocaleLowerCase()}`);
        if (!collection) {
          collection = { id: `tag:${name.toLocaleLowerCase()}`, name, description: undefined, products: [] };
          result.push(collection);
        }
        if (!collection.products.some(item => item.id === product.id)) collection.products.push(product);
      }
    }
    if (result.length === 0) {
      for (const product of artworks) {
        const name = product.material || product.tags?.[0] || (isFa ? 'آثار هنرمند' : 'Curated Works');
        const id = `material:${name}`;
        let collection = result.find(item => item.id === id);
        if (!collection) {
          collection = {
            id,
            name:
              name === 'آثار هنرمند' || name === 'Curated Works'
                ? name
                : isFa
                ? `کالکشن آثار ${name}`
                : `${name} Collection`,
            description: undefined,
            products: [],
          };
          result.push(collection);
        }
        collection.products.push(product);
      }
    }
    return result;
  }, [artist.uid, artworks, storeCollections, isFa]);
  const filteredArtworks = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const selected = collections.find(collection => collection.id === selectedCollection);
    const items = selected ? selected.products : artworks;
    return term ? items.filter(product => [product.titleFa, product.titleEn, ...(product.tags || [])].some(value => value?.toLocaleLowerCase().includes(term))) : items;
  }, [artworks, collections, query, selectedCollection]);

  const artistName = isFa ? artist.displayName : artist.displayNameEn || artist.displayName;

  return (
    <main dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] pb-28 text-[#1C1B18] selection:bg-[#EFE5D8]">
      <header className={`sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-3 px-3.5 py-3.5 sm:px-8">
          <button type="button" onClick={onHome} className={`flex min-w-0 items-center gap-2 sm:gap-2.5 ${isFa ? 'text-right' : 'text-left'} cursor-pointer`}>
            <img
              src={customLogoUrl}
              alt={isFa ? brand.nameFa : brand.nameEn}
              referrerPolicy="no-referrer"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-full object-cover border border-[#E2DBD0] shrink-0"
            />
            <span className="min-w-0">
              <span dir="ltr" className="block truncate text-xs sm:text-sm font-bold tracking-[.14em] sm:tracking-[.24em]">
                {brand.wordmarkPrimary}
                {brand.wordmarkAccent && <> <span className="text-[#9C7A54]">{brand.wordmarkAccent}</span></>}
              </span>
              <span className="mt-0.5 hidden sm:block truncate text-[10px] tracking-wide text-[#6E675F]">{isFa ? brand.taglineFa : brand.taglineEn}</span>
            </span>
          </button>
          <nav aria-label={isFa ? 'منوی اصلی گالری' : 'Primary gallery menu'} className="hidden items-center gap-4 lg:gap-6 text-xs font-bold text-[#6E675F] md:flex whitespace-nowrap">
            <button type="button" onClick={onArtists} className="hover:text-[#9C7A54] cursor-pointer whitespace-nowrap">{isFa ? 'هنرمندان' : 'Artists'}</button>
            <a href="#artist-artworks" className="hover:text-[#9C7A54] whitespace-nowrap">{isFa ? 'آثار هنرمند' : 'Artworks'}</a>
          </nav>
          <TopHeaderTools language={language} onOpenCart={onCart} />
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 sm:px-10">
        <button type="button" onClick={onArtists} className="mt-10 inline-flex items-center gap-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">
          {isFa ? <ArrowRight size={16} /> : <ArrowLeft size={16} />} {isFa ? 'بازگشت به هنرمندان' : 'Back to Artists'}
        </button>
        <section className="grid items-center gap-8 border-b border-[#E2DBD0] py-12 sm:grid-cols-[200px_1fr] sm:gap-14 sm:py-16">
          <div className="flex aspect-square w-40 items-center justify-center overflow-hidden rounded-full bg-[#EFEAE0] ring-1 ring-[#D6CEC1] ring-offset-8 ring-offset-[#F7F4EE] sm:w-full">
            {artist.companyLogo && !imageFailed ? <img src={artist.companyLogo} alt={artistName} referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover" /> : <UserRound size={54} strokeWidth={1} className="text-[#8A8177]" aria-hidden="true" />}
          </div>
          <div className="max-w-2xl">
            <p dir="ltr" className={`mb-4 text-[10px] font-bold tracking-[.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}>THE ARTIST</p>
            <h1 className="text-3xl font-black sm:text-4xl">{artistName}</h1>
            {artist.displayNameEn && isFa && <p dir="ltr" className="mt-2 text-right text-sm tracking-wide text-[#8A8177]">{artist.displayNameEn}</p>}
            {artist.companySlogan && <p className="mt-4 text-sm font-bold leading-7 text-[#7D5F3E]">{artist.companySlogan}</p>}
            {artist.companyDescription && <p className="mt-4 whitespace-pre-line text-sm leading-8 text-[#6E675F]">{artist.companyDescription}</p>}
            <p className="mt-5 text-xs text-[#8A8177]">
              {isFa ? `${artworks.length.toLocaleString('fa-IR')} اثر در گالری` : `${artworks.length} works in gallery`}
            </p>
          </div>
        </section>

        {collections.length > 0 && <section className="border-b border-[#E2DBD0] py-14" aria-label={isFa ? 'کالکشن‌های هنرمند' : 'Artist Collections'}><div className="mb-7"><p dir="ltr" className={`mb-3 text-[10px] font-bold tracking-[.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}>CURATED COLLECTIONS</p><h2 className="text-2xl font-black">{isFa ? `کالکشن‌های ${artistName}` : `${artistName}'s Collections`}</h2><p className="mt-3 text-xs leading-6 text-[#6E675F]">{isFa ? 'مجموعه آثار هنرمند را کشف کنید.' : 'Explore curated collections by this artist.'}</p></div><div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{collections.map(collection => <button key={collection.id} type="button" aria-pressed={selectedCollection === collection.id} onClick={() => { setSelectedCollection(collection.id); setVisibleCount(PAGE_SIZE); document.getElementById('artist-artworks')?.scrollIntoView({ behavior: 'smooth' }); }} className={`group overflow-hidden border bg-white text-start transition hover:border-[#9C7A54] cursor-pointer ${selectedCollection === collection.id ? 'border-[#9C7A54]' : 'border-[#E2DBD0]'}`}><span className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-[#EFEAE0]">{collection.products[0]?.imageUrl ? <img src={collection.products[0].imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain p-4 transition duration-500 group-hover:scale-105" /> : <ImageOff size={28} className="text-[#8A8177]" aria-hidden="true" />}</span><span className="block p-4"><span className="block text-sm font-bold text-[#1C1B18]">{collection.name}</span>{collection.description && <span className="mt-2 block line-clamp-2 text-xs leading-6 text-[#6E675F]">{collection.description}</span>}<span className="mt-2 block text-xs text-[#8A8177]">{isFa ? `${collection.products.length.toLocaleString('fa-IR')} اثر` : `${collection.products.length} works`}</span></span></button>)}</div></section>}
        <section id="artist-artworks" className="scroll-mt-24 pb-24 pt-14 sm:pt-20">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p dir="ltr" className={`mb-3 text-[10px] font-bold tracking-[.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}>THE COLLECTION</p>
              <h2 className="text-2xl font-black sm:text-3xl">{isFa ? `آثار ${artistName}` : `Works by ${artistName}`}</h2>
              <p className="mt-3 text-xs text-[#6E675F]">{isFa ? `${filteredArtworks.length.toLocaleString('fa-IR')} اثر` : `${filteredArtworks.length} works`}</p>
            </div>
            <label className="npv-field-box flex w-full max-w-xs items-center gap-2 rounded-xl border border-[#D6CEC1] bg-white px-3.5 py-2.5">
              <Search size={17} aria-hidden="true" className="text-[#6E675F] shrink-0" />
              <span className="sr-only">{isFa ? 'جست‌وجوی آثار هنرمند' : 'Search artist works'}</span>
              <input
                maxLength={INPUT_LIMITS.search}
                value={query}
                onChange={event => {
                  setQuery(sanitizeSearchQuery(event.target.value));
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder={isFa ? 'جست‌وجو در آثار' : 'Search artworks'}
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#8A8177]"
              />
            </label>
          </div>
          {selectedCollection && <button type="button" onClick={() => { setSelectedCollection(''); setVisibleCount(PAGE_SIZE); }} className="mb-6 border-b border-[#9C7A54] pb-2 text-xs font-bold text-[#7D5F3E] cursor-pointer">{isFa ? 'نمایش همه آثار' : 'Show All Works'}</button>}
          {filteredArtworks.length ? <><div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3">{filteredArtworks.slice(0, visibleCount).map(product => <div key={product.id}><ArtworkCard language={language} product={product} onProduct={() => onProduct(product)} onPreview={() => onPreview(product)} /></div>)}</div>{visibleCount < filteredArtworks.length && <div className="mt-14 text-center"><button type="button" onClick={() => setVisibleCount(count => count + PAGE_SIZE)} className="inline-flex min-h-12 items-center justify-center gap-3 border border-[#9C7A54] px-8 py-3 text-sm font-bold text-[#2B2623] transition hover:bg-[#2B2623] hover:text-[#F7F4EE] cursor-pointer">{isFa ? 'دیدن آثار بیشتر' : 'Load More'} <ArrowDown size={16} /></button></div>}</> : <p role="status" className="py-20 text-center text-sm text-[#6E675F]">{query ? (isFa ? 'اثری با این عبارت پیدا نشد.' : 'No artworks matched your search.') : selectedCollection ? (isFa ? 'هنوز اثری در این کالکشن منتشر نشده است.' : 'No artworks published in this collection yet.') : (isFa ? 'هنوز اثری از این هنرمند در گالری منتشر نشده است.' : 'No artworks published yet.')}</p>}
        </section>
      </div>
      <footer className="border-t border-[#E2DBD0] px-5 py-8 text-xs text-[#6E675F]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <span>{isFa ? brand.footerCaptionFa : brand.footerCaptionEn}</span>
          <nav aria-label={isFa ? 'لینک‌های اطلاع‌رسانی و قوانین' : 'Information & Legal'} className="flex flex-wrap items-center justify-center gap-5 font-bold text-[#2B2623]">
            <a href="/about" onClick={(e) => navigateStaticRoute('/about', e)} className="hover:text-[#9C7A54]">{isFa ? 'درباره گالری' : 'About'}</a>
            <a href="/contact" onClick={(e) => navigateStaticRoute('/contact', e)} className="hover:text-[#9C7A54]">{isFa ? 'تماس با ما' : 'Contact'}</a>
            <a href="/terms" onClick={(e) => navigateStaticRoute('/terms', e)} className="hover:text-[#9C7A54]">{isFa ? 'قوانین و مقررات' : 'Terms'}</a>
            <a href="/privacy" onClick={(e) => navigateStaticRoute('/privacy', e)} className="hover:text-[#9C7A54]">{isFa ? 'حریم خصوصی' : 'Privacy'}</a>
            <a href="/return-policy" onClick={(e) => navigateStaticRoute('/return-policy', e)} className="hover:text-[#9C7A54]">{isFa ? 'شرایط مرجوعی' : 'Returns'}</a>
          </nav>
        </div>
      </footer>
    </main>
  );
}

export default function ArtGallery({ language = 'fa', products, loading, artistsPage, onHome, onArtists, onArtist, onPreview, onProduct, onCart, onSelectCategory, onOpenStudio }: ArtGalleryProps) {
  const isFa = language !== 'en';
  const { categories, allUserProfiles, activeHeroSlides, siteSettings } = useAuth();
  const brand = siteSettings.brand;
  const customLogoUrl = resolveSiteLogo(siteSettings, dotVisionXLogo);
  const [query, setQuery] = useState('');
  const [selectedBaseType, setSelectedBaseType] = useState<BaseProductType | 'all'>('all');
  const [sortMode, setSortMode] = useState<ArtworkSortMode>('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [artistQuery, setArtistQuery] = useState('');
  const artistsRailRef = useRef<HTMLDivElement | null>(null);
  const isHeaderVisible = useScrollHeaderVisible(artistsPage);

  useEffect(() => {
    if (artistsPage || typeof window === 'undefined') return;
    const hashId = window.location.hash.replace(/^#/, '');
    if (hashId) {
      scrollToHashTarget(hashId);
    }
  }, [artistsPage, products.length]);

  const artworks = useMemo(() => products.filter(product => isGalleryArtwork(product, categories)), [products, categories]);
  const sculptures = useMemo(
    () => selectSculptureAnd3DArtworks(artworks, categories),
    [artworks, categories]
  );
  // Keep #artworks focused exclusively on paintings, wall art & floor rugs so 3D sculptures never duplicate below
  const standardArtworks = useMemo(
    () => exclude3DFromStandardGallery(artworks, categories),
    [artworks, categories]
  );

  const availableBaseTypes = useMemo(() => {
    const types = new Set<BaseProductType>();
    for (const p of standardArtworks) {
      types.add(resolveBaseType(getEffectiveProductCategorySlug(p, categories), categories));
    }
    return ([
      { id: 'table-rug' as const, label: isFa ? 'آثار دیواری و تابلو' : 'Wall Art & Paintings' },
      { id: 'rug' as const, label: isFa ? 'هنر کف و فرش' : 'Floor Art & Rugs' },
    ]).filter(item => types.has(item.id));
  }, [standardArtworks, categories, isFa]);

  const artists = useMemo(() => getEligibleGalleryArtists(allUserProfiles), [allUserProfiles]);
  const artworkCounts = useMemo(() => buildArtworkCountBySeller(artworks), [artworks]);
  const homeArtists = useMemo(
    () => getHomeArtistsWithArtworks(artists, artworkCounts, HOME_ARTIST_LIMIT),
    [artists, artworkCounts]
  );
  const filteredArtworks = useMemo(
    () =>
      filterAndSortArtworks(standardArtworks, categories, {
        query,
        baseType: selectedBaseType,
        sort: sortMode,
      }),
    [standardArtworks, categories, query, selectedBaseType, sortMode]
  );
  const filteredArtists = useMemo(() => {
    const term = artistQuery.trim().toLocaleLowerCase();
    return term ? artists.filter(artist => [artist.displayName, artist.displayNameEn].some(value => value?.toLocaleLowerCase().includes(term))) : artists;
  }, [artists, artistQuery]);

  const scrollArtistsRail = (direction: 'next' | 'prev') => {
    const el = artistsRailRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.7));
    el.scrollBy({ left: direction === 'next' ? -step : step, behavior: 'smooth' });
  };

  return (
    <main dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F4EE] pb-28 text-[#1C1B18] selection:bg-[#EFE5D8]">
      <header className={`sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-8 py-3.5">
          <button type="button" onClick={onHome} className={`flex min-w-0 items-center gap-2 sm:gap-2.5 ${isFa ? 'text-right' : 'text-left'} cursor-pointer`}>
            <img
              src={customLogoUrl}
              alt={isFa ? brand.nameFa : brand.nameEn}
              referrerPolicy="no-referrer"
              className="h-8 w-8 sm:h-9 sm:w-9 rounded-full object-cover border border-[#E2DBD0] shrink-0"
            />
            <span className="min-w-0">
              <span dir="ltr" className="block truncate text-xs sm:text-sm font-bold tracking-[.14em] sm:tracking-[.24em]">
                {brand.wordmarkPrimary}
                {brand.wordmarkAccent && <> <span className="text-[#9C7A54]">{brand.wordmarkAccent}</span></>}
              </span>
              <span className="mt-0.5 hidden sm:block truncate text-[10px] tracking-wide text-[#6E675F]">{isFa ? brand.taglineFa : brand.taglineEn}</span>
            </span>
          </button>
          <nav aria-label={isFa ? 'منوی اصلی گالری' : 'Primary gallery menu'} className="hidden items-center gap-3.5 lg:gap-6 text-xs font-bold text-[#6E675F] md:flex whitespace-nowrap">
            <button type="button" onClick={onArtists} className={`hover:text-[#9C7A54] cursor-pointer whitespace-nowrap ${artistsPage ? 'text-[#1C1B18]' : ''}`}>{isFa ? 'هنرمندان' : 'Artists'}</button>
            {sculptures.length > 0 && (
              <a
                href={artistsPage ? '/#sculptures-ar' : '#sculptures-ar'}
                onClick={artistsPage ? (e) => navigateStaticRoute('/#sculptures-ar', e) : undefined}
                className="hover:text-[#9C7A54] whitespace-nowrap"
              >
                {isFa ? 'مجسمه‌های سه‌بعدی' : '3D Sculptures'}
              </a>
            )}
            <a
              href={artistsPage ? '/#artworks' : '#artworks'}
              onClick={artistsPage ? (e) => navigateStaticRoute('/#artworks', e) : undefined}
              className="hover:text-[#9C7A54] whitespace-nowrap"
            >
              {isFa ? 'آثار هنری' : 'Artworks'}
            </a>
          </nav>
          <TopHeaderTools language={language} onOpenCart={onCart} />
        </div>
      </header>

      {artistsPage ? (
        <section className="mx-auto max-w-7xl px-5 pb-24 pt-12 sm:px-10 sm:pt-20">
          <button type="button" onClick={onHome} className="mb-10 inline-flex items-center gap-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">
            {isFa ? <ArrowRight size={16} /> : <ArrowLeft size={16} />} {isFa ? 'بازگشت به گالری' : 'Back to Gallery'}
          </button>
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#E2DBD0] pb-7">
            <div>
              <p className="mb-3 text-xs font-bold tracking-[.18em] text-[#9C7A54]" dir="ltr">MEET THE ARTISTS</p>
              <h1 className="text-3xl font-black sm:text-4xl">{isFa ? 'هنرمندان گالری' : 'Gallery Artists'}</h1>
              <p className="mt-3 text-sm leading-7 text-[#6E675F]">{isFa ? 'با هنرمندان و آثارشان آشنا شوید؛ به ترتیب حروف الفبا.' : 'Discover partner artists and studios, ordered alphabetically.'}</p>
            </div>
            <label className="npv-field-box flex w-full max-w-xs items-center gap-2 rounded-xl border border-[#D6CEC1] bg-white px-3.5 py-2.5">
              <Search size={17} aria-hidden="true" className="text-[#6E675F] shrink-0" />
              <span className="sr-only">{isFa ? 'جست‌وجوی هنرمندان' : 'Search artists'}</span>
              <input
                maxLength={INPUT_LIMITS.search}
                value={artistQuery}
                onChange={event => setArtistQuery(sanitizeSearchQuery(event.target.value))}
                placeholder={isFa ? 'جست‌وجوی هنرمند' : 'Search artist'}
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#8A8177]"
              />
            </label>
          </div>
          {filteredArtists.length ? <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 min-[480px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">{filteredArtists.map(artist => <div key={artist.uid}><ArtistCard language={language} artist={artist} count={artworkCounts.get(artist.uid) || 0} onOpen={() => onArtist(artist.uid)} /></div>)}</div> : <p role="status" className="py-20 text-center text-sm text-[#6E675F]">{loading ? (isFa ? 'در حال دریافت هنرمندان...' : 'Loading artists...') : artistQuery ? (isFa ? 'هنرمندی با این نام پیدا نشد.' : 'No artist matched your search.') : (isFa ? 'هنوز هنرمندی ثبت نشده است.' : 'No artists registered yet.')}</p>}
        </section>
      ) : <>
        <div className="mx-auto max-w-7xl px-5 pt-6 sm:px-10 sm:pt-8">
          <DecorHero onSelectCategory={onSelectCategory} onOpenStudio={onOpenStudio} categoriesSectionId="artworks" />
          {activeHeroSlides.length === 0 && (
            <section className="border-b border-[#E2DBD0] pb-10 pt-6 sm:pb-12 sm:pt-8">
              <p dir="ltr" className={`mb-3 text-[10px] font-bold tracking-[.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}>
                DOTVISIONX ART GALLERY
              </p>
              <h1 className="max-w-3xl text-3xl font-black leading-[1.45] text-[#1C1B18] sm:text-4xl">
                {isFa
                  ? 'گالری هنر dotVisionX؛ کشف آثار اصیل و تماشا در فضای واقعی'
                  : 'dotVisionX Art Gallery: Discover Original Works in Your Space'}
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-8 text-[#6E675F]">
                {isFa
                  ? 'آثار هنری برگزیده هنرمندان معاصر و نگارخانه‌های همکار را در مقیاس واقعی و به‌صورت سه‌بعدی در محیط خود تجربه کنید.'
                  : 'Experience curated contemporary artworks from partner studios at true centimeter scale inside your room.'}
              </p>
            </section>
          )}
        </div>

        <SculptureShowcaseSection
          id="sculptures-ar"
          language={language}
          artworks={artworks}
          categories={categories}
          variant="gallery"
          onPreview={onPreview}
          onProduct={onProduct}
          onViewAllHall={() => onSelectCategory('sculpture')}
        />

        <section id="artists" className="scroll-mt-24 mx-auto max-w-7xl px-5 py-14 sm:px-10 sm:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p dir="ltr" className={`mb-3 text-[10px] font-bold tracking-[.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}>THE ARTISTS</p>
              <h2 className="text-2xl font-black sm:text-3xl">{isFa ? 'هنرمندان گالری' : 'Gallery Artists'}</h2>
              <p className="mt-3 text-xs leading-6 text-[#6E675F]">{isFa ? 'برای دیدن آتلیه‌ها، لیست هنرمندان را به صورت افقی اسکرول کنید.' : 'Scroll horizontally to explore partner studios.'}</p>
            </div>
            <div className="flex items-center gap-3">
              {homeArtists.length > 3 && (
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollArtistsRail('prev')}
                    aria-label={isFa ? 'اسکرول به هنرمندان قبلی' : 'Scroll previous artists'}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                  >
                    {isFa ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollArtistsRail('next')}
                    aria-label={isFa ? 'اسکرول به هنرمندان بعدی' : 'Scroll next artists'}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                  >
                    {isFa ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
                  </button>
                </div>
              )}
              <button type="button" onClick={onArtists} className="inline-flex shrink-0 items-center gap-2 border-b border-[#9C7A54] pb-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">
                {isFa ? `دیدن همه هنرمندان (${artists.length.toLocaleString('fa-IR')})` : `View All Artists (${artists.length})`}{' '}
                {isFa ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
              </button>
            </div>
          </div>

          {homeArtists.length ? (
            <div
              ref={artistsRailRef}
              aria-label={isFa ? 'فهرست اسکرول‌پذیر هنرمندان گالری' : 'Scrollable gallery artists'}
              className="flex gap-5 sm:gap-7 overflow-x-auto pb-4 pt-2 snap-x snap-mandatory touch-pan-x no-scrollbar scroll-smooth"
            >
              {homeArtists.map(artist => (
                <div key={artist.uid} className="w-28 sm:w-36 shrink-0 snap-start">
                  <ArtistCard language={language} artist={artist} count={artworkCounts.get(artist.uid) || 0} onOpen={() => onArtist(artist.uid)} />
                </div>
              ))}
            </div>
          ) : (
            <p role="status" className="py-10 text-sm text-[#6E675F]">{loading ? (isFa ? 'در حال دریافت هنرمندان...' : 'Loading artists...') : (isFa ? 'هنوز هنرمندی با اثر منتشرشده ثبت نشده است.' : 'No published artists yet.')}</p>
          )}
        </section>

        <section id="artworks" className="scroll-mt-24 mx-auto max-w-7xl border-t border-[#E2DBD0] px-5 pb-24 pt-14 sm:px-10 sm:pt-20">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p dir="ltr" className={`mb-3 text-[10px] font-bold tracking-[.2em] text-[#9C7A54] ${isFa ? 'text-right' : 'text-left'}`}>THE COLLECTION</p>
              <h2 className="text-2xl font-black sm:text-3xl">{isFa ? 'آثار گالری' : 'Artworks Collection'}</h2>
              <p className="mt-3 text-xs text-[#6E675F]" aria-live="polite">
                {loading
                  ? isFa
                    ? 'در حال دریافت آثار...'
                    : 'Loading artworks...'
                  : isFa
                  ? `${filteredArtworks.length.toLocaleString('fa-IR')} اثر برای کشف`
                  : `${filteredArtworks.length} artworks to explore`}
              </p>
            </div>
            <label className="npv-field-box flex w-full max-w-xs items-center gap-2 rounded-xl border border-[#D6CEC1] bg-white px-3.5 py-2.5">
              <Search size={17} aria-hidden="true" className="text-[#6E675F] shrink-0" />
              <span className="sr-only">{isFa ? 'جست‌وجوی آثار' : 'Search artworks'}</span>
              <input
                maxLength={INPUT_LIMITS.search}
                value={query}
                onChange={event => {
                  setQuery(sanitizeSearchQuery(event.target.value));
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder={isFa ? 'جست‌وجوی اثر، توضیح یا هنرمند' : 'Search artwork, description, or artist'}
                className="w-full bg-transparent text-sm outline-none placeholder:text-[#8A8177]"
              />
            </label>
          </div>

          {/* Filter & Sort Controls Bar (2D Paintings, Wall Art & Rugs only) */}
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2DBD0] pb-5">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={isFa ? 'فیلتر آثار نقاشی و دیواری' : 'Filter paintings & rugs'}>
              <button
                type="button"
                aria-pressed={selectedBaseType === 'all'}
                onClick={() => {
                  setSelectedBaseType('all');
                  setVisibleCount(PAGE_SIZE);
                }}
                className={`min-h-9 rounded-lg border px-3.5 text-xs font-bold transition cursor-pointer ${
                  selectedBaseType === 'all'
                    ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                    : 'border-[#D6CEC1] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                }`}
              >
                {isFa
                  ? `همه تابلوها و آثار (${standardArtworks.length.toLocaleString('fa-IR')})`
                  : `All Paintings & Art (${standardArtworks.length})`}
              </button>
              {availableBaseTypes.map(typeItem => (
                <button
                  key={typeItem.id}
                  type="button"
                  aria-pressed={selectedBaseType === typeItem.id}
                  onClick={() => {
                    setSelectedBaseType(prev => (prev === typeItem.id ? 'all' : typeItem.id));
                    setVisibleCount(PAGE_SIZE);
                  }}
                  className={`min-h-9 rounded-lg border px-3.5 text-xs font-bold transition cursor-pointer ${
                    selectedBaseType === typeItem.id
                      ? 'border-[#2B2623] bg-[#2B2623] text-[#F7F4EE]'
                      : 'border-[#D6CEC1] bg-white text-[#2B2623] hover:border-[#9C7A54]'
                  }`}
                >
                  {typeItem.label}
                </button>
              ))}
              {sculptures.length > 0 && (
                <a
                  href="#sculptures-ar"
                  className="inline-flex min-h-9 items-center gap-1.5 px-2 text-xs font-bold text-[#7D5F3E] hover:text-[#1C1B18] underline underline-offset-4"
                >
                  <Box size={13} aria-hidden="true" />
                  <span>{isFa ? 'مشاهده مجسمه‌های ۳بعدی در بالا' : 'View 3D Sculptures Above'}</span>
                </a>
              )}
            </div>

            <label className="npv-field-box flex items-center gap-2 rounded-xl border border-[#D6CEC1] bg-white px-3 text-xs text-[#6E675F] shrink-0">
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span className="font-bold">{isFa ? 'مرتب‌سازی:' : 'Sort:'}</span>
              <select
                value={sortMode}
                onChange={e => {
                  setSortMode(e.target.value as ArtworkSortMode);
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-label={isFa ? 'مرتب‌سازی آثار' : 'Sort artworks'}
                className="min-h-9 bg-transparent text-xs font-bold text-[#1C1B18] outline-none"
              >
                <option value="newest">{isFa ? 'جدیدترین آثار' : 'Newest'}</option>
                <option value="price-asc">{isFa ? 'ارزان‌ترین' : 'Price: Low to High'}</option>
                <option value="price-desc">{isFa ? 'گران‌ترین' : 'Price: High to Low'}</option>
                <option value="title">{isFa ? 'حروف الفبا' : 'Alphabetical'}</option>
              </select>
            </label>
          </div>

          {filteredArtworks.length ? (
            <>
              <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3">
                {filteredArtworks.slice(0, visibleCount).map(product => (
                  <div key={product.id}>
                    <ArtworkCard
                      language={language}
                      product={product}
                      onProduct={() => onProduct(product)}
                      onPreview={() => onPreview(product)}
                    />
                  </div>
                ))}
              </div>
              {visibleCount < filteredArtworks.length && (
                <div className="mt-14 text-center">
                  <button type="button" onClick={() => setVisibleCount(count => count + PAGE_SIZE)} className="inline-flex min-h-12 items-center justify-center gap-3 border border-[#9C7A54] px-8 py-3 text-sm font-bold text-[#2B2623] transition hover:bg-[#2B2623] hover:text-[#F7F4EE] cursor-pointer">
                    {isFa ? 'دیدن آثار بیشتر' : 'Load More Artworks'} <ArrowDown size={16} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-16 text-center">
              <p role="status" className="text-sm text-[#6E675F]">
                {loading
                  ? isFa
                    ? 'در حال بارگذاری آثار...'
                    : 'Loading artworks...'
                  : query || selectedBaseType !== 'all'
                  ? isFa
                    ? 'اثری با این فیلتر یا عبارت پیدا نشد.'
                    : 'No artworks matched your filter.'
                  : isFa
                  ? 'هنوز اثری در گالری منتشر نشده است.'
                  : 'No artworks published yet.'}
              </p>
              {(query || selectedBaseType !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedBaseType('all');
                  }}
                  className="mt-4 inline-flex min-h-10 items-center justify-center rounded-full border border-[#D6CEC1] bg-white px-5 text-xs font-bold text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                >
                  {isFa ? 'پاک کردن فیلترها' : 'Reset Filters'}
                </button>
              )}
            </div>
          )}
        </section>

        <RecentlyViewedSection
          products={artworks}
          categories={categories}
          language={language}
          onSelectProduct={onProduct}
          variant="gallery"
        />
      </>}
      <footer className="border-t border-[#E2DBD0] px-5 py-8 text-xs text-[#6E675F]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <span>{isFa ? brand.footerCaptionFa : brand.footerCaptionEn}</span>
          <nav aria-label={isFa ? 'لینک‌های اطلاع‌رسانی و قوانین' : 'Information & Legal'} className="flex flex-wrap items-center justify-center gap-5 font-bold text-[#2B2623]">
            <a href="/about" onClick={(e) => navigateStaticRoute('/about', e)} className="hover:text-[#9C7A54]">{isFa ? 'درباره گالری' : 'About'}</a>
            <a href="/contact" onClick={(e) => navigateStaticRoute('/contact', e)} className="hover:text-[#9C7A54]">{isFa ? 'تماس با ما' : 'Contact'}</a>
            <a href="/terms" onClick={(e) => navigateStaticRoute('/terms', e)} className="hover:text-[#9C7A54]">{isFa ? 'قوانین و مقررات' : 'Terms'}</a>
            <a href="/privacy" onClick={(e) => navigateStaticRoute('/privacy', e)} className="hover:text-[#9C7A54]">{isFa ? 'حریم خصوصی' : 'Privacy'}</a>
            <a href="/return-policy" onClick={(e) => navigateStaticRoute('/return-policy', e)} className="hover:text-[#9C7A54]">{isFa ? 'شرایط مرجوعی' : 'Returns'}</a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
