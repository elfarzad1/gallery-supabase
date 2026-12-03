import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Box, ImageOff, Search, ShoppingBag, Sparkles, UserRound } from 'lucide-react';
import type { ProductItem, UserProfile } from '../types/database';
import { getEffectiveProductCategorySlug, isGalleryArtwork, resolveBaseType } from '../utils/productCategories';
import { formatGlbSizeMb } from '../utils/storageUploader';
import { useAuth } from '../contexts/AuthContext';
import type { Category } from '../types';
import DecorHero from './DecorHero';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import {
  buildArtworkCountBySeller,
  getEligibleGalleryArtists,
  getHomeArtistsWithArtworks,
} from '../utils/artistDirectory';

interface ArtGalleryProps {
  products: ProductItem[];
  loading: boolean;
  artistsPage: boolean;
  onHome: () => void;
  onArtists: () => void;
  onArtist: (artistId: string) => void;
  onPreview: (product: ProductItem) => void;
  onProduct: (product: ProductItem) => void;
  onAccount: () => void;
  onCart: () => void;
  onSelectCategory: (category: Category) => void;
  onOpenStudio: () => void;
}

const PAGE_SIZE = 12;
const HOME_ARTIST_LIMIT = 6;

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
    <button type="button" onClick={onOpen} className="group flex w-full min-w-0 flex-col items-center gap-3 text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9C7A54] cursor-pointer">
      <span className="relative flex aspect-square w-full max-w-36 items-center justify-center overflow-hidden rounded-full bg-[#EFEAE0] ring-1 ring-[#E2DBD0] ring-offset-4 ring-offset-[#F7F4EE] transition group-hover:ring-[#9C7A54]">
        {artist.companyLogo && !imageFailed ? <img src={artist.companyLogo} alt={artist.displayName} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : <UserRound size={38} strokeWidth={1} className="text-[#8A8177]" aria-hidden="true" />}
      </span>
      <span className="w-full truncate text-sm font-bold text-[#1C1B18]">{artist.displayName}</span>
      <span className="text-xs text-[#6E675F]">{count.toLocaleString('fa-IR')} اثر</span>
    </button>
  );
}

function ArtworkCard({ product, onProduct, onPreview }: { product: ProductItem; onProduct: () => void; onPreview: () => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className="group min-w-0">
      <button type="button" onClick={onProduct} aria-label={`شناسنامه اثر ${product.titleFa}`} className="relative flex aspect-[4/5] w-full items-center justify-center overflow-hidden bg-[#EFEAE0] p-6 sm:p-8 cursor-pointer">
        {product.glbFileUrl && (
          <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 bg-[#1C1B18]/85 px-2.5 py-1 text-[10px] font-bold text-[#F7F4EE]">
            <Box size={12} aria-hidden="true" />
            <span>۳بعدی · AR</span>
          </span>
        )}
        {product.imageUrl && !imageFailed ? <img src={product.imageUrl} alt={product.titleFa} loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="max-h-full max-w-full object-contain shadow-[0_12px_30px_rgba(28,27,24,.14)] transition-transform duration-500 group-hover:scale-105" /> : <ImageOff className="text-[#8A8177]" size={36} strokeWidth={1} aria-hidden="true" />}
      </button>
      <div className="mt-4 flex items-start justify-between gap-3">
        <div className="min-w-0"><button type="button" onClick={onProduct} className="text-right text-sm font-bold leading-6 text-[#1C1B18] hover:text-[#9C7A54] cursor-pointer">{product.titleFa}</button><p className="mt-1 text-xs text-[#6E675F]">{product.sellerName}</p>{product.price != null && <p className="mt-3 text-sm font-medium text-[#1C1B18]">{product.price.toLocaleString('fa-IR')} تومان</p>}</div>
        <button type="button" onClick={onPreview} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">{product.glbFileUrl ? 'نمای سه‌بعدی / AR' : 'نمایش در فضا'} <ArrowLeft size={15} /></button>
      </div>
    </article>
  );
}

export function ArtistProfile({ artist, products, onHome, onArtists, onProduct, onPreview, onAccount, onCart }: {
  artist: UserProfile;
  products: ProductItem[];
  onHome: () => void;
  onArtists: () => void;
  onProduct: (product: ProductItem) => void;
  onPreview: (product: ProductItem) => void;
  onAccount: () => void;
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
    <main dir="rtl" className="min-h-screen bg-[#F7F4EE] pb-20 text-[#1C1B18] selection:bg-[#EFE5D8]">
      <header className={`sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-10">
          <button type="button" onClick={onHome} className="text-right cursor-pointer"><span dir="ltr" className="block text-sm font-bold tracking-[.24em]">DOTVISIONX <span className="text-[#9C7A54]">ART</span></span><span className="mt-1 block text-[10px] tracking-wide text-[#6E675F]">خانه هنر و هنرمندان</span></button>
          <nav aria-label="منوی اصلی گالری" className="hidden items-center gap-8 text-xs font-bold text-[#6E675F] sm:flex"><button type="button" onClick={onHome} className="hover:text-[#9C7A54] cursor-pointer">خانه</button><button type="button" onClick={onArtists} className="hover:text-[#9C7A54] cursor-pointer">هنرمندان</button><a href="#artist-artworks" className="hover:text-[#9C7A54]">آثار هنرمند</a></nav>
          <div className="flex items-center gap-2 sm:gap-3"><button type="button" onClick={onAccount} aria-label="حساب کاربری" className="rounded-full p-2.5 text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"><UserRound size={19} /></button><button type="button" onClick={onCart} aria-label="سبد انتخاب آثار" className="rounded-full p-2.5 text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"><ShoppingBag size={19} /></button></div>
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

export default function ArtGallery({ products, loading, artistsPage, onHome, onArtists, onArtist, onPreview, onProduct, onAccount, onCart, onSelectCategory, onOpenStudio }: ArtGalleryProps) {
  const { categories, allUserProfiles, activeHeroSlides } = useAuth();
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [artistQuery, setArtistQuery] = useState('');
  const [selectedSculptureId, setSelectedSculptureId] = useState<string>('');
  const isHeaderVisible = useScrollHeaderVisible(artistsPage);

  const artworks = useMemo(() => products.filter(product => isGalleryArtwork(product, categories)), [products, categories]);
  const sculptures = useMemo(
    () =>
      artworks.filter(
        product =>
          resolveBaseType(getEffectiveProductCategorySlug(product, categories), categories) === 'sculpture' &&
          Boolean(product.glbFileUrl)
      ),
    [artworks, categories]
  );
  const activeSculpture = useMemo(
    () => sculptures.find(item => item.id === selectedSculptureId) || sculptures[0] || null,
    [sculptures, selectedSculptureId]
  );

  useEffect(() => {
    if (sculptures.length > 0) {
      import('@google/model-viewer').catch(() => {});
    }
  }, [sculptures.length]);
  const artists = useMemo(() => getEligibleGalleryArtists(allUserProfiles), [allUserProfiles]);
  const artworkCounts = useMemo(() => buildArtworkCountBySeller(artworks), [artworks]);
  const homeArtists = useMemo(
    () => getHomeArtistsWithArtworks(artists, artworkCounts, HOME_ARTIST_LIMIT),
    [artists, artworkCounts]
  );
  const filteredArtworks = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return term ? artworks.filter(product => [product.titleFa, product.titleEn, product.sellerName, ...(product.tags || [])].some(value => value?.toLocaleLowerCase().includes(term))) : artworks;
  }, [artworks, query]);
  const filteredArtists = useMemo(() => {
    const term = artistQuery.trim().toLocaleLowerCase();
    return term ? artists.filter(artist => [artist.displayName, artist.displayNameEn].some(value => value?.toLocaleLowerCase().includes(term))) : artists;
  }, [artists, artistQuery]);

  return (
    <main dir="rtl" className="min-h-screen bg-[#F7F4EE] pb-20 text-[#1C1B18] selection:bg-[#EFE5D8]">
      <header className={`sticky top-0 z-30 border-b border-[#E2DBD0] bg-[#F7F4EE]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-10">
          <button type="button" onClick={onHome} className="text-right cursor-pointer"><span dir="ltr" className="block text-sm font-bold tracking-[.24em]">DOTVISIONX <span className="text-[#9C7A54]">ART</span></span><span className="mt-1 block text-[10px] tracking-wide text-[#6E675F]">خانه هنر و هنرمندان</span></button>
          <nav aria-label="منوی اصلی گالری" className="hidden items-center gap-8 text-xs font-bold text-[#6E675F] sm:flex">
            <button type="button" onClick={onHome} className="hover:text-[#9C7A54] cursor-pointer">خانه</button>
            <button type="button" onClick={onArtists} className="hover:text-[#9C7A54] cursor-pointer">هنرمندان</button>
            {sculptures.length > 0 && <a href={artistsPage ? '/#sculptures-ar' : '#sculptures-ar'} className="hover:text-[#9C7A54]">مجسمه‌های AR</a>}
            <a href={artistsPage ? '/#artworks' : '#artworks'} className="hover:text-[#9C7A54]">آثار هنری</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3"><button type="button" onClick={onAccount} aria-label="حساب کاربری" className="rounded-full p-2.5 text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"><UserRound size={19} /></button><button type="button" onClick={onCart} aria-label="سبد انتخاب آثار" className="rounded-full p-2.5 text-[#2B2623] hover:bg-[#EFEAE0] cursor-pointer"><ShoppingBag size={19} /></button></div>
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

        {activeSculpture && (
          <section id="sculptures-ar" aria-label="تالار مجسمه‌های سه‌بعدی و واقعیت افزوده" className="mx-auto max-w-7xl border-b border-[#E2DBD0] px-5 py-14 sm:px-10 sm:py-20">
            <div className="mb-9 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">SCULPTURE &amp; 3D AR GALLERY</p>
                <h2 className="text-2xl font-black sm:text-3xl">تالار مجسمه‌های سه‌بعدی و واقعیت افزوده</h2>
                <p className="mt-3 text-xs leading-6 text-[#6E675F]">مجسمه‌ها و آثار حجمی معاصر را از تمام زوایا بچرخانید و به‌صورت زنده در فضای خود امتحان کنید.</p>
              </div>
              <button
                type="button"
                onClick={() => onSelectCategory('sculpture')}
                className="inline-flex shrink-0 items-center gap-2 border-b border-[#9C7A54] pb-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer"
              >
                مشاهده تالار مجسمه‌ها (AR) <ArrowLeft size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7 overflow-hidden border border-[#E2DBD0] bg-[#221F1C]">
                <div className="relative h-[380px] sm:h-[440px] w-full">
                  {React.createElement('model-viewer', {
                    src: activeSculpture.glbFileUrl,
                    poster: activeSculpture.imageUrl || undefined,
                    alt: activeSculpture.titleFa,
                    'camera-controls': true,
                    'auto-rotate': true,
                    ar: true,
                    'ar-modes': 'webxr scene-viewer quick-look',
                    'shadow-intensity': '1.1',
                    style: { width: '100%', height: '100%' },
                  })}
                  <div className="pointer-events-none absolute top-4 right-4 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 bg-[#181614]/85 px-3 py-1.5 text-[11px] font-bold text-[#F7F4EE]">
                      <Box size={14} className="text-[#C4A47C]" aria-hidden="true" />
                      <span>نمای ۳۶۰° تعاملی GLB</span>
                    </span>
                    {activeSculpture.glbFileSizeBytes != null && activeSculpture.glbFileSizeBytes > 0 && (
                      <span dir="ltr" className="bg-[#181614]/85 px-2.5 py-1.5 text-[10px] font-mono font-bold text-[#D6CEC1] tabular-nums">
                        {formatGlbSizeMb(activeSculpture.glbFileSizeBytes)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#342F2A] bg-[#1C1B18] px-5 py-4 text-[#F7F4EE]">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-black">{activeSculpture.titleFa}</h3>
                    <p className="mt-0.5 text-xs text-[#B6ACA0]">
                      {activeSculpture.sellerName}
                      {activeSculpture.price != null && ` · ${activeSculpture.price.toLocaleString('fa-IR')} تومان`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPreview(activeSculpture)}
                      className="inline-flex min-h-10 items-center gap-1.5 bg-[#9C7A54] px-4 py-2 text-xs font-bold text-[#F7F4EE] hover:bg-[#7D5F3E] transition-colors cursor-pointer"
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>تجربه واقعیت افزوده (AR)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onProduct(activeSculpture)}
                      className="inline-flex min-h-10 items-center gap-1.5 border border-[#49423B] px-4 py-2 text-xs font-bold text-[#EFEAE0] hover:border-[#9C7A54] transition-colors cursor-pointer"
                    >
                      <span>شناسنامه اثر</span>
                      <ArrowLeft size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  {sculptures.slice(0, 6).map(item => {
                    const isSelected = item.id === activeSculpture.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedSculptureId(item.id)}
                        className={`w-full flex items-center gap-3.5 border p-3 text-right transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#2B2623] bg-[#EFE5D8]'
                            : 'border-[#E2DBD0] bg-white hover:border-[#9C7A54]'
                        }`}
                      >
                        <div className="h-16 w-16 shrink-0 overflow-hidden bg-[#EFEAE0] border border-[#E2DBD0]">
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt={item.titleFa} loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center"><Box size={20} className="text-[#8A8177]" /></div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-bold text-[#1C1B18]">{item.titleFa}</span>
                            {isSelected && <span className="shrink-0 text-[10px] font-bold text-[#7D5F3E]">در حال نمایش</span>}
                          </div>
                          <p className="mt-1 text-xs text-[#6E675F]">{item.sellerName}</p>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#1C1B18] tabular-nums">
                              {item.price != null ? `${item.price.toLocaleString('fa-IR')} تومان` : 'استعلام قیمت'}
                            </span>
                            <span className="text-[11px] font-bold text-[#9C7A54]">۳بعدی GLB</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="border border-[#E2DBD0] bg-[#EFEAE0]/70 p-4 text-xs leading-6 text-[#6E675F]">
                  برای چرخش مجسمه تصویر سه‌بعدی را بکشید و برای مشاهده اثر در ابعاد واقعی داخل اتاق خود روی دکمه «تجربه واقعیت افزوده (AR)» بزنید.
                </div>
              </div>
            </div>
          </section>
        )}

        <section id="artists" className="mx-auto max-w-7xl px-5 py-14 sm:px-10 sm:py-20">
          <div className="mb-9 flex items-end justify-between gap-4"><div><p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">THE ARTISTS</p><h2 className="text-2xl font-black sm:text-3xl">هنرمندان گالری</h2><p className="mt-3 text-xs leading-6 text-[#6E675F]">هنرمندان پشت هر اثر را بشناسید.</p></div><button type="button" onClick={onArtists} className="inline-flex shrink-0 items-center gap-2 border-b border-[#9C7A54] pb-2 text-xs font-bold text-[#7D5F3E] hover:text-[#2B2623] cursor-pointer">دیدن صفحه هنرمندان <ArrowLeft size={15} /></button></div>
          {homeArtists.length ? <div className="grid grid-cols-3 gap-x-4 gap-y-8 sm:grid-cols-4 sm:gap-x-8 lg:grid-cols-6">{homeArtists.map(artist => <div key={artist.uid}><ArtistCard artist={artist} count={artworkCounts.get(artist.uid) || 0} onOpen={() => onArtist(artist.uid)} /></div>)}</div> : <p role="status" className="py-10 text-sm text-[#6E675F]">{loading ? 'در حال دریافت هنرمندان...' : 'هنوز هنرمندی با اثر منتشرشده ثبت نشده است.'}</p>}
        </section>

        <section id="artworks" className="mx-auto max-w-7xl border-t border-[#E2DBD0] px-5 pb-24 pt-14 sm:px-10 sm:pt-20">
          <div className="mb-9 flex flex-wrap items-end justify-between gap-6"><div><p dir="ltr" className="mb-3 text-right text-[10px] font-bold tracking-[.2em] text-[#9C7A54]">THE COLLECTION</p><h2 className="text-2xl font-black sm:text-3xl">آثار گالری</h2><p className="mt-3 text-xs text-[#6E675F]">{loading ? 'در حال دریافت آثار...' : `${filteredArtworks.length.toLocaleString('fa-IR')} اثر برای کشف`}</p></div><label className="flex w-full max-w-xs items-center gap-2 border-b border-[#D6CEC1] py-3 focus-within:border-[#2B2623]"><Search size={17} aria-hidden="true" className="text-[#6E675F]" /><span className="sr-only">جست‌وجوی آثار</span><input value={query} onChange={event => { setQuery(event.target.value); setVisibleCount(PAGE_SIZE); }} placeholder="جست‌وجوی اثر یا هنرمند" className="w-full bg-transparent text-sm outline-none placeholder:text-[#8A8177]" /></label></div>
          {filteredArtworks.length ? <><div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-3">{filteredArtworks.slice(0, visibleCount).map(product => <div key={product.id}><ArtworkCard product={product} onProduct={() => onProduct(product)} onPreview={() => onPreview(product)} /></div>)}</div>{visibleCount < filteredArtworks.length && <div className="mt-14 text-center"><button type="button" onClick={() => setVisibleCount(count => count + PAGE_SIZE)} className="inline-flex min-h-12 items-center justify-center gap-3 border border-[#9C7A54] px-8 py-3 text-sm font-bold text-[#2B2623] transition hover:bg-[#2B2623] hover:text-[#F7F4EE] cursor-pointer">دیدن آثار بیشتر <ArrowDown size={16} /></button></div>}</> : <p role="status" className="py-20 text-center text-sm text-[#6E675F]">{loading ? 'در حال بارگذاری آثار...' : query ? 'اثری با این عبارت پیدا نشد.' : 'هنوز اثری در گالری منتشر نشده است.'}</p>}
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
    </main>
  );
}
