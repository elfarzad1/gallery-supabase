import React, { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Box, ChevronLeft, ChevronRight, ImageOff, QrCode, Search, SlidersHorizontal, UserRound } from 'lucide-react';
import type { BaseProductType, ProductItem, UserProfile } from '../types/database';
import { getEffectiveProductCategorySlug, isGalleryArtwork, resolveBaseType } from '../utils/productCategories';
import { useAuth } from '../contexts/AuthContext';
import type { Category } from '../types';
import DecorHero from './DecorHero';
import ARQrModal from './common/ARQrModal';
import TopHeaderTools from './TopHeaderTools';
import SculptureShowcaseSection from './gallery/SculptureShowcaseSection';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { productPath } from '../utils/productPath';
import {
  buildArtworkCountBySeller,
  getEligibleGalleryArtists,
  getHomeArtistsWithArtworks,
} from '../utils/artistDirectory';
import {
  ArtworkSortMode,
  buildArtworkQrUrl,
  exclude3DFromStandardGallery,
  filterAndSortArtworks,
  resolveProductDescription,
  selectSculptureAnd3DArtworks,
} from '../utils/galleryFilters';

interface ArtGalleryProps {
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

function navigateStaticRoute(path: string, e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  if (typeof window !== 'undefined' && window.location.pathname + window.location.search !== path) {
    window.history.pushState({ npvNavigation: true }, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function ArtistCard({ artist, count, onOpen }: { artist: UserProfile; count: number; onOpen: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <button type="button" onClick={onOpen} className="group flex w-full min-w-0 flex-col items-center gap-2.5 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9C7A54] cursor-pointer">
      <span className="relative flex aspect-square w-24 sm:w-32 items-center justify-center overflow-hidden rounded-full bg-[#EFEAE0] ring-1 ring-[#E2DBD0] ring-offset-4 ring-offset-[#F7F4EE] transition group-hover:ring-[#9C7A54]">
        {artist.companyLogo && !imageFailed ? <img src={artist.companyLogo} alt={artist.displayName} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <UserRound size={34} strokeWidth={1} className="text-[#8A8177]" aria-hidden="true" />}
      </span>
      <span className="w-full truncate text-xs sm:text-sm font-bold text-[#1C1B18]">{artist.displayName}</span>
      <span className="text-[11px] text-[#6E675F] tabular-nums">{count.toLocaleString('fa-IR')} اثر</span>
    </button>
  );
}

function ArtworkCard({ product, onProduct, onPreview, onShowQr }: { product: ProductItem; onProduct: () => void; onPreview: () => void; onShowQr?: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const description = resolveProductDescription(product, 'fa');
  return (
    <article className="group min-w-0 flex flex-col">
      <button type="button" onClick={onProduct} aria-label={`شناسنامه اثر ${product.titleFa}`} className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden bg-[#EFEAE0] p-6 sm:p-8 cursor-pointer">
        {product.glbFileUrl && (
          <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 bg-[#1C1B18]/85 px-2.5 py-1 text-[10px] font-bold text-[#F7F4EE]">
            <Box size={12} aria-hidden="true" />
            <span>۳بعدی · AR</span>
          </span>
        )}
        {product.imageUrl && !imageFailed ? <img src={product.imageUrl} alt={product.titleFa} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="max-h-full max-w-full object-contain shadow-[0_12px_30px_rgba(28,27,24,.14)] transition-transform duration-500 group-hover:scale-105" /> : <ImageOff className="text-[#8A8177]" size={36} strokeWidth={1} aria-hidden="true" />}
      </button>
      <div className="mt-4 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <button type="button" onClick={onProduct} className="text-right text-sm font-bold leading-6 text-[#1C1B18] hover:text-[#9C7A54] cursor-pointer line-clamp-1">{product.titleFa}</button>
            <p className="mt-0.5 truncate text-xs text-[#6E675F]">{product.sellerName}</p>
          </div>
          {product.price != null && Number(product.price) > 0 && (
            <p className="shrink-0 text-xs sm:text-sm font-bold text-[#1C1B18] tabular-nums">{Number(product.price).toLocaleString('fa-IR')} تومان</p>
          )}
        </div>
        {description && (
          <p className="line-clamp-2 text-xs leading-5 text-[#6E675F]">{description}</p>
        )}
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-[#E2DBD0]/70 pt-2">
          <button type="button" onClick={onPreview} className="inline-flex min-h-9 items-center gap-1 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">
            {product.glbFileUrl ? 'نمای سه‌بعدی / AR' : 'نمایش در فضا'} <ArrowLeft size={14} />
          </button>
          {onShowQr && (
            <button
              type="button"
              onClick={onShowQr}
              aria-label={`نمایش کد QR واقعیت افزوده برای ${product.titleFa}`}
              title="اسکن QR Code برای مشاهده AR در موبایل"
              className="inline-flex h-8 items-center gap-1 rounded-full border border-[#D6CEC1] bg-white px-2.5 text-[11px] font-bold text-[#2B2623] hover:border-[#9C7A54] hover:bg-[#EFEAE0] transition cursor-pointer"
            >
              <QrCode size={13} aria-hidden="true" />
              <span>QR</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ArtistProfile({ artist, products, onHome, onArtists, onProduct, onPreview, onCart }: {
  artist: UserProfile;
  products: ProductItem[];
  onHome: () => void;
  onArtists: () => void;
  onProduct: (product: ProductItem) => void;
  onPreview: (product: ProductItem) => void;
  onAccount?: () => void;
  onCart: () => void;
}) {
  const { categories, storeCollections } = useAuth();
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
      name: collection.nameFa,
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
        const name = product.material || product.tags?.[0] || 'آثار هنرمند';
        const id = `material:${name}`;
        let collection = result.find(item => item.id === id);
        if (!collection) {
          collection = { id, name: name === 'آثار هنرمند' ? name : `کالکشن آثار ${name}`, description: undefined, products: [] };
          result.push(collection);
        }
        collection.products.push(product);
      }
    }
    return result;
  }, [artist.uid, artworks, storeCollections]);
  const filteredArtworks = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const selected = collections.find(collection => collection.id === selectedCollection);
    const items = selected ? selected.products : artworks;
    return term ? items.filter(product => [product.titleFa, product.titleEn, ...(product.tags || [])].some(value => value?.toLocaleLowerCase().includes(term))) : items;
  }, [artworks, collections, query, selectedCollection]);

  return (
    <main dir="rtl" className="min-h-screen bg-[#F7F4EE] pb-28 text-[#1C1B18] selection:bg-[#EFE5D8]">
      <header className={`sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <button type="button" onClick={onHome} className="text-right cursor-pointer shrink-0"><span dir="ltr" className="block text-sm font-bold tracking-[.24em]">DOTVISIONX <span className="text-[#9C7A54]">ART</span></span><span className="mt-0.5 block text-[10px] tracking-wide text-[#6E675F]">خانه هنر و هنرمندان</span></button>
          <nav aria-label="منوی اصلی گالری" className="hidden items-center gap-6 text-xs font-bold text-[#6E675F] md:flex"><button type="button" onClick={onArtists} className="hover:text-[#9C7A54] cursor-pointer">هنرمندان</button><a href="#artist-artworks" className="hover:text-[#9C7A54]">آثار هنرمند</a></nav>
          <TopHeaderTools language="fa" onOpenCart={onCart} />
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 sm:px-10">
        <button type="button" onClick={onArtists} className="mt-10 inline-flex items-center gap-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer"><ArrowRight size={16} /> بازگشت به هنرمندان</button>
        <section className="grid items-center gap-8 border-b border-[#E2DBD0] py-12 sm:grid-cols-[200px_1fr] sm:gap-14 sm:py-16">
          <div className="flex aspect-square w-40 items-center justify-center overflow-hidden rounded-full bg-[#EFEAE0] ring-1 ring-[#D6CEC1] ring-offset-8 ring-offset-[#F7F4EE] sm:w-full">
            {artist.companyLogo && !imageFailed ? <img src={artist.companyLogo} alt={artist.displayName} referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover" /> : <UserRound size={54} strokeWidth={1} className="text-[#8A8177]" aria-hidden="true" />}
          </div>
          <div className="max-w-2xl"><p dir="ltr" className="mb-4 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">THE ARTIST</p><h1 className="text-3xl font-black sm:text-4xl">{artist.displayName}</h1>{artist.displayNameEn && <p dir="ltr" className="mt-2 text-right text-sm tracking-wide text-[#8A8177]">{artist.displayNameEn}</p>}{artist.companySlogan && <p className="mt-4 text-sm font-bold leading-7 text-[#7D5F3E]">{artist.companySlogan}</p>}{artist.companyDescription && <p className="mt-4 whitespace-pre-line text-sm leading-8 text-[#6E675F]">{artist.companyDescription}</p>}<p className="mt-5 text-xs text-[#8A8177]">{artworks.length.toLocaleString('fa-IR')} اثر در گالری</p></div>
        </section>

        {collections.length > 0 && <section className="border-b border-[#E2DBD0] py-14" aria-label="کالکشن‌های هنرمند"><div className="mb-7"><p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">CURATED COLLECTIONS</p><h2 className="text-2xl font-black">کالکشن‌های {artist.displayName}</h2><p className="mt-3 text-xs leading-6 text-[#6E675F]">مجموعه آثار هنرمند را کشف کنید.</p></div><div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{collections.map(collection => <button key={collection.id} type="button" aria-pressed={selectedCollection === collection.id} onClick={() => { setSelectedCollection(collection.id); setVisibleCount(PAGE_SIZE); document.getElementById('artist-artworks')?.scrollIntoView({ behavior: 'smooth' }); }} className={`group overflow-hidden border bg-white text-right transition hover:border-[#9C7A54] cursor-pointer ${selectedCollection === collection.id ? 'border-[#9C7A54]' : 'border-[#E2DBD0]'}`}><span className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-[#EFEAE0]">{collection.products[0]?.imageUrl ? <img src={collection.products[0].imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain p-4 transition duration-500 group-hover:scale-105" /> : <ImageOff size={28} className="text-[#8A8177]" aria-hidden="true" />}</span><span className="block p-4"><span className="block text-sm font-bold text-[#1C1B18]">{collection.name}</span>{collection.description && <span className="mt-2 block line-clamp-2 text-xs leading-6 text-[#6E675F]">{collection.description}</span>}<span className="mt-2 block text-xs text-[#8A8177]">{collection.products.length.toLocaleString('fa-IR')} اثر</span></span></button>)}</div></section>}
        <section id="artist-artworks" className="scroll-mt-24 pb-24 pt-14 sm:pt-20">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-6"><div><p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">THE COLLECTION</p><h2 className="text-2xl font-black sm:text-3xl">آثار {artist.displayName}</h2><p className="mt-3 text-xs text-[#6E675F]">{filteredArtworks.length.toLocaleString('fa-IR')} اثر</p></div><label className="flex w-full max-w-xs items-center gap-2 border-b border-[#D6CEC1] py-3 focus-within:border-[#2B2623]"><Search size={17} aria-hidden="true" className="text-[#6E675F]" /><span className="sr-only">جست‌وجوی آثار هنرمند</span><input value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(PAGE_SIZE); }} placeholder="جست‌وجو در آثار" className="w-full bg-transparent text-sm outline-none placeholder:text-[#8A8177]" /></label></div>
          {selectedCollection && <button type="button" onClick={() => { setSelectedCollection(''); setVisibleCount(PAGE_SIZE); }} className="mb-6 border-b border-[#9C7A54] pb-2 text-xs font-bold text-[#7D5F3E] cursor-pointer">نمایش همه آثار</button>}
          {filteredArtworks.length ? <><div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3">{filteredArtworks.slice(0, visibleCount).map(product => <div key={product.id}><ArtworkCard product={product} onProduct={() => onProduct(product)} onPreview={() => onPreview(product)} /></div>)}</div>{visibleCount < filteredArtworks.length && <div className="mt-14 text-center"><button type="button" onClick={() => setVisibleCount(count => count + PAGE_SIZE)} className="inline-flex min-h-12 items-center justify-center gap-3 border border-[#9C7A54] px-8 py-3 text-sm font-bold text-[#2B2623] transition hover:bg-[#2B2623] hover:text-[#F7F4EE] cursor-pointer">دیدن آثار بیشتر <ArrowDown size={16} /></button></div>}</> : <p role="status" className="py-20 text-center text-sm text-[#6E675F]">{query ? 'اثری با این عبارت پیدا نشد.' : selectedCollection ? 'هنوز اثری در این کالکشن منتشر نشده است.' : 'هنوز اثری از این هنرمند در گالری منتشر نشده است.'}</p>}
        </section>
      </div>
      <footer className="border-t border-[#E2DBD0] px-5 py-8 text-xs text-[#6E675F]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <span>گالری هنر dotVisionX · فضایی برای کشف هنر</span>
          <nav aria-label="لینک‌های اطلاع‌رسانی و قوانین" className="flex flex-wrap items-center justify-center gap-5 font-bold text-[#2B2623]">
            <a href="/about" onClick={(e) => navigateStaticRoute('/about', e)} className="hover:text-[#9C7A54]">درباره گالری</a>
            <a href="/contact" onClick={(e) => navigateStaticRoute('/contact', e)} className="hover:text-[#9C7A54]">تماس با ما</a>
            <a href="/terms" onClick={(e) => navigateStaticRoute('/terms', e)} className="hover:text-[#9C7A54]">قوانین و مقررات</a>
            <a href="/privacy" onClick={(e) => navigateStaticRoute('/privacy', e)} className="hover:text-[#9C7A54]">حریم خصوصی</a>
            <a href="/return-policy" onClick={(e) => navigateStaticRoute('/return-policy', e)} className="hover:text-[#9C7A54]">شرایط مرجوعی</a>
          </nav>
        </div>
      </footer>
    </main>
  );
}

export default function ArtGallery({ products, loading, artistsPage, onHome, onArtists, onArtist, onPreview, onProduct, onCart, onSelectCategory, onOpenStudio }: ArtGalleryProps) {
  const { categories, allUserProfiles, activeHeroSlides } = useAuth();
  const [query, setQuery] = useState('');
  const [selectedBaseType, setSelectedBaseType] = useState<BaseProductType | 'all'>('all');
  const [sortMode, setSortMode] = useState<ArtworkSortMode>('newest');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [artistQuery, setArtistQuery] = useState('');
  const [qrProduct, setQrProduct] = useState<ProductItem | null>(null);
  const artistsRailRef = useRef<HTMLDivElement | null>(null);
  const isHeaderVisible = useScrollHeaderVisible(artistsPage);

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
      { id: 'table-rug' as const, label: 'آثار دیواری و تابلو' },
      { id: 'rug' as const, label: 'هنر کف و فرش' },
    ]).filter(item => types.has(item.id));
  }, [standardArtworks, categories]);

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
    // RTL horizontal scrollLeft decreases or moves negatively depending on browser; direction 'next' advances visually left
    el.scrollBy({ left: direction === 'next' ? -step : step, behavior: 'smooth' });
  };

  const openQrForProduct = (prod: ProductItem) => {
    setQrProduct(prod);
  };

  return (
    <main dir="rtl" className="min-h-screen bg-[#F7F4EE] pb-28 text-[#1C1B18] selection:bg-[#EFE5D8]">
      <header className={`sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-8">
          <button type="button" onClick={onHome} className="text-right cursor-pointer shrink-0"><span dir="ltr" className="block text-sm font-bold tracking-[.24em]">DOTVISIONX <span className="text-[#9C7A54]">ART</span></span><span className="mt-0.5 block text-[10px] tracking-wide text-[#6E675F]">خانه هنر و هنرمندان</span></button>
          <nav aria-label="منوی اصلی گالری" className="hidden items-center gap-6 text-xs font-bold text-[#6E675F] md:flex">
            <button type="button" onClick={onArtists} className={`hover:text-[#9C7A54] cursor-pointer ${artistsPage ? 'text-[#1C1B18]' : ''}`}>هنرمندان</button>
            {sculptures.length > 0 && (
              <a
                href={artistsPage ? '/#sculptures-ar' : '#sculptures-ar'}
                onClick={artistsPage ? (e) => navigateStaticRoute('/#sculptures-ar', e) : undefined}
                className="hover:text-[#9C7A54]"
              >
                مجسمه‌های AR
              </a>
            )}
            <a
              href={artistsPage ? '/#artworks' : '#artworks'}
              onClick={artistsPage ? (e) => navigateStaticRoute('/#artworks', e) : undefined}
              className="hover:text-[#9C7A54]"
            >
              آثار هنری
            </a>
          </nav>
          <TopHeaderTools language="fa" onOpenCart={onCart} />
        </div>
      </header>

      {artistsPage ? (
        <section className="mx-auto max-w-7xl px-5 pb-24 pt-12 sm:px-10 sm:pt-20">
          <button type="button" onClick={onHome} className="mb-10 inline-flex items-center gap-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer"><ArrowRight size={16} /> بازگشت به گالری</button>
          <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[#E2DBD0] pb-7"><div><p className="mb-3 text-xs font-bold tracking-[.18em] text-[#9C7A54]" dir="ltr">MEET THE ARTISTS</p><h1 className="text-3xl font-black sm:text-4xl">هنرمندان گالری</h1><p className="mt-3 text-sm leading-7 text-[#6E675F]">با هنرمندان و آثارشان آشنا شوید؛ به ترتیب حروف الفبا.</p></div><label className="flex w-full max-w-xs items-center gap-2 border-b border-[#D6CEC1] py-3 focus-within:border-[#2B2623]"><Search size={17} aria-hidden="true" className="text-[#6E675F]" /><span className="sr-only">جست‌وجوی هنرمندان</span><input value={artistQuery} onChange={event => setArtistQuery(event.target.value)} placeholder="جست‌وجوی هنرمند" className="w-full bg-transparent text-sm outline-none placeholder:text-[#8A8177]" /></label></div>
          {filteredArtists.length ? <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 min-[480px]:grid-cols-3 sm:grid-cols-4 lg:grid-cols-6">{filteredArtists.map(artist => <div key={artist.uid}><ArtistCard artist={artist} count={artworkCounts.get(artist.uid) || 0} onOpen={() => onArtist(artist.uid)} /></div>)}</div> : <p role="status" className="py-20 text-center text-sm text-[#6E675F]">{loading ? 'در حال دریافت هنرمندان...' : artistQuery ? 'هنرمندی با این نام پیدا نشد.' : 'هنوز هنرمندی ثبت نشده است.'}</p>}
        </section>
      ) : <>
        <div className="mx-auto max-w-7xl px-5 pt-6 sm:px-10 sm:pt-8">
          <DecorHero onSelectCategory={onSelectCategory} onOpenStudio={onOpenStudio} categoriesSectionId="artworks" />
          {activeHeroSlides.length === 0 && (
            <section className="border-b border-[#E2DBD0] pb-10 pt-6 sm:pb-12 sm:pt-8">
              <p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">
                DOTVISIONX ART GALLERY
              </p>
              <h1 className="max-w-3xl text-3xl font-black leading-[1.45] text-[#1C1B18] sm:text-4xl">
                گالری هنر dotVisionX؛ کشف آثار اصیل و تماشا در فضای واقعی
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-8 text-[#6E675F]">
                آثار هنری برگزیده هنرمندان معاصر و نگارخانه‌های همکار را در مقیاس واقعی، به‌صورت سه‌بعدی و واقعیت افزوده (AR) تجربه کنید.
              </p>
            </section>
          )}
        </div>

        <SculptureShowcaseSection
          id="sculptures-ar"
          artworks={artworks}
          categories={categories}
          variant="gallery"
          onPreview={onPreview}
          onProduct={onProduct}
          onOpenQr={openQrForProduct}
          onViewAllHall={() => onSelectCategory('sculpture')}
        />

        <section id="artists" className="mx-auto max-w-7xl px-5 py-14 sm:px-10 sm:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">THE ARTISTS</p>
              <h2 className="text-2xl font-black sm:text-3xl">هنرمندان گالری</h2>
              <p className="mt-3 text-xs leading-6 text-[#6E675F]">برای دیدن آتلیه‌ها، لیست هنرمندان را به صورت افقی اسکرول کنید.</p>
            </div>
            <div className="flex items-center gap-3">
              {homeArtists.length > 3 && (
                <div className="hidden sm:flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollArtistsRail('prev')}
                    aria-label="اسکرول به هنرمندان قبلی"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                  >
                    <ChevronRight size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollArtistsRail('next')}
                    aria-label="اسکرول به هنرمندان بعدی"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D6CEC1] bg-white text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                  >
                    <ChevronLeft size={17} />
                  </button>
                </div>
              )}
              <button type="button" onClick={onArtists} className="inline-flex shrink-0 items-center gap-2 border-b border-[#9C7A54] pb-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">
                دیدن همه هنرمندان ({artists.length.toLocaleString('fa-IR')}) <ArrowLeft size={15} />
              </button>
            </div>
          </div>

          {homeArtists.length ? (
            <div
              ref={artistsRailRef}
              aria-label="فهرست اسکرول‌پذیر هنرمندان گالری"
              className="flex gap-5 sm:gap-7 overflow-x-auto pb-4 pt-2 snap-x snap-mandatory touch-pan-x no-scrollbar scroll-smooth"
            >
              {homeArtists.map(artist => (
                <div key={artist.uid} className="w-28 sm:w-36 shrink-0 snap-start">
                  <ArtistCard artist={artist} count={artworkCounts.get(artist.uid) || 0} onOpen={() => onArtist(artist.uid)} />
                </div>
              ))}
            </div>
          ) : (
            <p role="status" className="py-10 text-sm text-[#6E675F]">{loading ? 'در حال دریافت هنرمندان...' : 'هنوز هنرمندی با اثر منتشرشده ثبت نشده است.'}</p>
          )}
        </section>

        <section id="artworks" className="mx-auto max-w-7xl border-t border-[#E2DBD0] px-5 pb-24 pt-14 sm:px-10 sm:pt-20">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-6">
            <div>
              <p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">THE COLLECTION</p>
              <h2 className="text-2xl font-black sm:text-3xl">آثار گالری</h2>
              <p className="mt-3 text-xs text-[#6E675F]" aria-live="polite">{loading ? 'در حال دریافت آثار...' : `${filteredArtworks.length.toLocaleString('fa-IR')} اثر برای کشف`}</p>
            </div>
            <label className="flex w-full max-w-xs items-center gap-2 border-b border-[#D6CEC1] py-3 focus-within:border-[#2B2623]">
              <Search size={17} aria-hidden="true" className="text-[#6E675F]" />
              <span className="sr-only">جست‌وجوی آثار</span>
              <input value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(PAGE_SIZE); }} placeholder="جست‌وجوی اثر، توضیح یا هنرمند" className="w-full bg-transparent text-sm outline-none placeholder:text-[#8A8177]" />
            </label>
          </div>

          {/* Filter & Sort Controls Bar (2D Paintings, Wall Art & Rugs only) */}
          <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#E2DBD0] pb-5">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="فیلتر آثار نقاشی و دیواری">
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
                همه تابلوها و آثار ({standardArtworks.length.toLocaleString('fa-IR')})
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
                  <span>مشاهده مجسمه‌های ۳بعدی در بالا</span>
                </a>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[#6E675F] shrink-0">
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span className="font-bold">مرتب‌سازی:</span>
              <select
                value={sortMode}
                onChange={e => {
                  setSortMode(e.target.value as ArtworkSortMode);
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-label="مرتب‌سازی آثار"
                className="min-h-9 rounded-xl border border-[#D6CEC1] bg-white px-3 text-xs font-bold text-[#1C1B18] outline-none focus:border-[#2B2623]"
              >
                <option value="newest">جدیدترین آثار</option>
                <option value="price-asc">ارزان‌ترین</option>
                <option value="price-desc">گران‌ترین</option>
                <option value="title">حروف الفبا</option>
              </select>
            </label>
          </div>

          {filteredArtworks.length ? (
            <>
              <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3">
                {filteredArtworks.slice(0, visibleCount).map(product => (
                  <div key={product.id}>
                    <ArtworkCard
                      product={product}
                      onProduct={() => onProduct(product)}
                      onPreview={() => onPreview(product)}
                      onShowQr={() => openQrForProduct(product)}
                    />
                  </div>
                ))}
              </div>
              {visibleCount < filteredArtworks.length && (
                <div className="mt-14 text-center">
                  <button type="button" onClick={() => setVisibleCount(count => count + PAGE_SIZE)} className="inline-flex min-h-12 items-center justify-center gap-3 border border-[#9C7A54] px-8 py-3 text-sm font-bold text-[#2B2623] transition hover:bg-[#2B2623] hover:text-[#F7F4EE] cursor-pointer">
                    دیدن آثار بیشتر <ArrowDown size={16} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="py-16 text-center">
              <p role="status" className="text-sm text-[#6E675F]">
                {loading ? 'در حال بارگذاری آثار...' : query || selectedBaseType !== 'all' ? 'اثری با این فیلتر یا عبارت پیدا نشد.' : 'هنوز اثری در گالری منتشر نشده است.'}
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
                  پاک کردن فیلترها
                </button>
              )}
            </div>
          )}
        </section>
      </>}
      <footer className="border-t border-[#E2DBD0] px-5 py-8 text-xs text-[#6E675F]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:flex-row">
          <span>گالری هنر dotVisionX · فضایی برای کشف هنر</span>
          <nav aria-label="لینک‌های اطلاع‌رسانی و قوانین" className="flex flex-wrap items-center justify-center gap-5 font-bold text-[#2B2623]">
            <a href="/about" onClick={(e) => navigateStaticRoute('/about', e)} className="hover:text-[#9C7A54]">درباره گالری</a>
            <a href="/contact" onClick={(e) => navigateStaticRoute('/contact', e)} className="hover:text-[#9C7A54]">تماس با ما</a>
            <a href="/terms" onClick={(e) => navigateStaticRoute('/terms', e)} className="hover:text-[#9C7A54]">قوانین و مقررات</a>
            <a href="/privacy" onClick={(e) => navigateStaticRoute('/privacy', e)} className="hover:text-[#9C7A54]">حریم خصوصی</a>
            <a href="/return-policy" onClick={(e) => navigateStaticRoute('/return-policy', e)} className="hover:text-[#9C7A54]">شرایط مرجوعی</a>
          </nav>
        </div>
      </footer>

      <ARQrModal
        isOpen={Boolean(qrProduct)}
        onClose={() => setQrProduct(null)}
        title={qrProduct?.titleFa || ''}
        sellerName={qrProduct?.sellerName}
        imageUrl={qrProduct?.imageUrl}
        qrUrl={
          qrProduct
            ? buildArtworkQrUrl(
                typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com',
                productPath(qrProduct, allUserProfiles, products),
                true
              )
            : ''
        }
        language="fa"
        onOpenDirectAR={qrProduct ? () => onPreview(qrProduct) : undefined}
      />
    </main>
  );
}
