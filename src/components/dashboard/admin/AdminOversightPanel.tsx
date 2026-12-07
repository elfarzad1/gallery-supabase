import React, { useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  FolderKanban,
  Percent,
  Sparkles,
  Store,
} from 'lucide-react';
import type {
  CategoryDefinition,
  ProductItem,
  StoreCollection,
  UserInteraction,
  UserProfile,
} from '../../../types/database';
import { getDiscountScheduleState, normalizeDiscountPercent, resolveEffectiveDiscount } from '../../../utils/discount';
import { getEffectiveProductCategorySlug } from '../../../utils/productCategories';
import { getEffectiveStockStatus } from '../../../utils/productVisibility';

interface AdminOversightPanelProps {
  isFa: boolean;
  products: ProductItem[];
  interactions: UserInteraction[];
  categories: CategoryDefinition[];
  storeCollections: StoreCollection[];
  sellersList: UserProfile[];
  customersList: UserProfile[];
  outOfStockCount: number;
  expiredRenewableCount: number;
  onNavigateSeo: () => void;
  onInspectSeller: (sellerUid: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export default function AdminOversightPanel({
  isFa,
  products,
  interactions,
  categories,
  storeCollections,
  sellersList,
  customersList,
  outOfStockCount,
  expiredRenewableCount,
  onNavigateSeo,
  onInspectSeller,
  onNotify,
}: AdminOversightPanelProps) {
  const [oversightStoreQuery, setOversightStoreQuery] = useState('');

  const approvedCount = products.filter((p) => p.approved !== false).length;
  const pendingCount = products.filter((p) => p.approved === false).length;
  const activeSellers = sellersList.filter(
    (s) => !s.isSuspended && (!s.membershipExpiresAt || s.membershipExpiresAt >= Date.now())
  );
  const suspendedOrExpiredSellers = sellersList.filter(
    (s) => s.isSuspended || (s.membershipExpiresAt != null && s.membershipExpiresAt < Date.now())
  );
  const expiringSoonSellers = activeSellers.filter(
    (s) => s.membershipExpiresAt != null && s.membershipExpiresAt - Date.now() <= 7 * 24 * 60 * 60 * 1000
  );

  const activeColDiscounts = storeCollections.filter((c) => {
    const pct = normalizeDiscountPercent(c.discountPercent);
    return pct > 0 && getDiscountScheduleState(pct, c.discountStartsAt, c.discountEndsAt) === 'active';
  });
  const scheduledColDiscounts = storeCollections.filter((c) => {
    const pct = normalizeDiscountPercent(c.discountPercent);
    return pct > 0 && getDiscountScheduleState(pct, c.discountStartsAt, c.discountEndsAt) === 'scheduled';
  });
  const activeProdDiscounts = products.filter((p) => {
    const pct = normalizeDiscountPercent(p.discountPercent);
    return pct > 0 && getDiscountScheduleState(pct, p.discountStartsAt, p.discountEndsAt) === 'active';
  });

  const discountedPublicProducts = products.filter(
    (p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount
  );

  const storeReportRows = sellersList
    .filter((s) => {
      const q = oversightStoreQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        (s.displayName || '').toLowerCase().includes(q) ||
        (s.displayNameEn || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
      );
    })
    .map((sel) => {
      const sProds = products.filter((p) => p.sellerId === sel.uid);
      const sProdIds = new Set(sProds.map((p) => p.id));
      const sInteractions = interactions.filter((i) => sProdIds.has(i.productId));
      const sCols = storeCollections.filter((c) => c.sellerId === sel.uid);
      const sDiscProds = sProds.filter((p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount);
      const sActiveCols = sCols.filter(
        (c) => getDiscountScheduleState(c.discountPercent, c.discountStartsAt, c.discountEndsAt) === 'active'
      );
      return {
        seller: sel,
        totalProducts: sProds.length,
        approvedProducts: sProds.filter((p) => p.approved !== false).length,
        pendingProducts: sProds.filter((p) => p.approved === false).length,
        outOfStockProducts: sProds.filter((p) => getEffectiveStockStatus(p) !== 'in_stock').length,
        collectionsCount: sCols.length,
        discountedItemsCount: sDiscProds.length,
        activeCollectionDiscountsCount: sActiveCols.length,
        clicks: sInteractions.filter((i) => i.action === 'click').length,
        sims: sInteractions.filter((i) => i.action === 'simulate').length,
        favs: sInteractions.filter((i) => i.action === 'favorite').length,
      };
    });

  const categoryReportRows = categories.map((cat) => {
    const catProds = products.filter((p) => getEffectiveProductCategorySlug(p, categories) === cat.slug);
    const catIds = new Set(catProds.map((p) => p.id));
    const catHits = interactions.filter((i) => catIds.has(i.productId)).length;
    const catDiscounts = catProds.filter((p) => resolveEffectiveDiscount(p, storeCollections).hasDiscount).length;
    return {
      cat,
      prodCount: catProds.length,
      approvedCount: catProds.filter((p) => p.approved !== false).length,
      catDiscounts,
      catHits,
    };
  });

  const exportCsvReport = () => {
    const header = [
      'Store Name (FA)',
      'Store Name (EN)',
      'Email',
      'Status',
      'Quota Limit',
      'Total Products',
      'Approved',
      'Pending',
      'Out Of Stock',
      'Collections',
      'Discounted Products',
      'Views',
      'AR Simulations',
      'Favorites',
    ];
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      header.map(escapeCsv).join(','),
      ...storeReportRows.map((r) =>
        [
          r.seller.displayName || '',
          r.seller.displayNameEn || '',
          r.seller.email || '',
          r.seller.isSuspended
            ? 'Suspended'
            : r.seller.membershipExpiresAt && r.seller.membershipExpiresAt < Date.now()
            ? 'Expired'
            : 'Active',
          r.seller.uploadLimit ?? 10,
          r.totalProducts,
          r.approvedProducts,
          r.pendingProducts,
          r.outOfStockProducts,
          r.collectionsCount,
          r.discountedItemsCount,
          r.clicks,
          r.sims,
          r.favs,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `npv-oversight-stores-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(isFa ? 'فایل گزارش CSV گالری‌ها دانلود شد.' : 'Gallery oversight CSV report downloaded.');
  };

  const exportJsonReport = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      summary: {
        storesTotal: sellersList.length,
        storesActive: activeSellers.length,
        storesSuspendedOrExpired: suspendedOrExpiredSellers.length,
        customersTotal: customersList.length,
        productsTotal: products.length,
        productsApproved: approvedCount,
        productsPending: pendingCount,
        productsOutOfStock: outOfStockCount,
        activeCollectionDiscounts: activeColDiscounts.length,
        activeProductDiscounts: activeProdDiscounts.length,
        totalEffectiveDiscountedProducts: discountedPublicProducts.length,
        totalInteractions: interactions.length,
      },
      stores: storeReportRows.map((r) => ({
        uid: r.seller.uid,
        displayName: r.seller.displayName,
        displayNameEn: r.seller.displayNameEn,
        email: r.seller.email,
        totalProducts: r.totalProducts,
        approvedProducts: r.approvedProducts,
        pendingProducts: r.pendingProducts,
        outOfStockProducts: r.outOfStockProducts,
        collectionsCount: r.collectionsCount,
        discountedItemsCount: r.discountedItemsCount,
        clicks: r.clicks,
        sims: r.sims,
        favs: r.favs,
      })),
      categories: categoryReportRows.map((c) => ({
        id: c.cat.id,
        slug: c.cat.slug,
        nameFa: c.cat.nameFa,
        nameEn: c.cat.nameEn,
        baseType: c.cat.baseType,
        isActive: c.cat.isActive,
        productsCount: c.prodCount,
        discountedCount: c.catDiscounts,
        interactions: c.catHits,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `npv-oversight-report-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(isFa ? 'فایل JSON گزارش جامع دانلود شد.' : 'Full JSON oversight report downloaded.');
  };

  return (
    <div className="space-y-5">
      {/* Executive Summary Header & Export Controls */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#E2DBD0]">
          <div>
            <h3 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#9C7A54]" />
              <span>{isFa ? 'مرکز نظارت جامع، تخفیف‌ها و گزارش‌دهی کل سیستم' : 'Platform Oversight & Executive Reporting'}</span>
            </h3>
            <p className="text-xs text-[#6E675F] mt-0.5">
              {isFa
                ? 'پایش لحظه‌ای وضعیت گالری‌ها، سهمیه آثار، دسته‌بندی‌ها، تخفیف‌های زمان‌دار و خروجی گزارش رسمی.'
                : 'Live monitoring of partner galleries, quotas, category health, active discounts, and exportable reports.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onNavigateSeo}
              className="min-h-9 px-3.5 py-1.5 rounded-xl bg-[#EFE5D8] border border-[#E2DBD0] text-xs font-bold text-[#2F684E] hover:bg-[#EFE5D8] flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isFa ? 'مرکز تخصصی SEO' : 'SEO Workspace'}</span>
            </button>

            <button
              type="button"
              onClick={exportCsvReport}
              className="min-h-9 px-3.5 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#171412] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isFa ? 'خروجی اکسل (CSV)' : 'Export CSV'}</span>
            </button>

            <button
              type="button"
              onClick={exportJsonReport}
              className="min-h-9 px-3.5 py-1.5 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] hover:bg-[#EFEAE0] text-xs font-bold text-[#1C1B18] flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Top Oversight KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <div className="text-[11px] text-[#6E675F]">{isFa ? 'گالری‌های فعال' : 'Active Galleries'}</div>
            <div className="text-xl font-black text-[#9C7A54] mt-1 tabular-nums">{activeSellers.length}</div>
            <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
              {suspendedOrExpiredSellers.length} {isFa ? 'مسدود/منقضی' : 'inactive'} · {expiringSoonSellers.length} {isFa ? 'در آستانه انقضا' : 'expiring'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <div className="text-[11px] text-[#6E675F]">{isFa ? 'آثار تاییدشده' : 'Approved Items'}</div>
            <div className="text-xl font-black text-[#2F684E] mt-1 tabular-nums">{approvedCount}</div>
            <div className="text-[10px] text-[#A66E24] font-bold mt-0.5 tabular-nums">
              {pendingCount} {isFa ? 'در صف تایید' : 'pending'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <div className="text-[11px] text-[#6E675F]">{isFa ? 'آثار ناموجود' : 'Out of Stock'}</div>
            <div className="text-xl font-black text-[#9E3333] mt-1 tabular-nums">{outOfStockCount}</div>
            <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
              {expiredRenewableCount} {isFa ? 'مهلت ۳۰ روزه منقضی' : 'expired'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <div className="text-[11px] text-[#6E675F]">{isFa ? 'تخفیف‌های فعال' : 'Active Discounts'}</div>
            <div className="text-xl font-black text-[#9E3333] mt-1 tabular-nums">
              {discountedPublicProducts.length}
            </div>
            <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
              {activeColDiscounts.length} {isFa ? 'کالکشن' : 'col'} · {activeProdDiscounts.length} {isFa ? 'اثر' : 'prod'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <div className="text-[11px] text-[#6E675F]">{isFa ? 'مجموعه‌داران عضو' : 'Registered Collectors'}</div>
            <div className="text-xl font-black text-[#1C1B18] mt-1 tabular-nums">{customersList.length}</div>
            <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
              {customersList.filter((c) => c.isSuspended).length} {isFa ? 'مسدود' : 'banned'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0]">
            <div className="text-[11px] text-[#6E675F]">{isFa ? 'کل تعاملات و AR' : 'Total Engagement'}</div>
            <div className="text-xl font-black text-[#9C7A54] mt-1 tabular-nums">{interactions.length}</div>
            <div className="text-[10px] text-[#6E675F] mt-0.5 tabular-nums">
              {interactions.filter((i) => i.action === 'simulate').length} AR
            </div>
          </div>
        </div>
      </div>

      {/* Per-Store Oversight Table */}
      <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
            <Store className="w-4 h-4 text-[#9C7A54]" />
            <span>{isFa ? 'گزارش نظارتی عملکرد و سهمیه گالری‌ها' : 'Gallery Performance & Compliance Ledger'}</span>
          </h4>
          <input
            type="search"
            value={oversightStoreQuery}
            onChange={(e) => setOversightStoreQuery(e.target.value)}
            placeholder={isFa ? 'فیلتر نام گالری یا ایمیل...' : 'Filter gallery...'}
            className="min-h-9 w-full sm:w-64 rounded-xl border border-[#E2DBD0] bg-[#F7F4EE] px-3 text-xs text-[#1C1B18]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start border-collapse">
            <thead>
              <tr className="border-b border-[#E2DBD0] text-[#6E675F] bg-[#F7F4EE]">
                <th className="py-2.5 px-3 font-bold text-start">{isFa ? 'نام گالری' : 'Gallery'}</th>
                <th className="py-2.5 px-3 font-bold text-start">{isFa ? 'وضعیت' : 'Status'}</th>
                <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'سهمیه اثر' : 'Quota'}</th>
                <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'در انتظار' : 'Pending'}</th>
                <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'ناموجود' : 'OOS'}</th>
                <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'کالکشن / تخفیف' : 'Col / Disc'}</th>
                <th className="py-2.5 px-3 font-bold text-center">{isFa ? 'بازدید / AR / علاقه‌مندی' : 'Views / AR / Fav'}</th>
                <th className="py-2.5 px-3 font-bold text-end">{isFa ? 'مدیریت' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DBD0] tabular-nums">
              {storeReportRows.map((row) => {
                const sExpired = row.seller.membershipExpiresAt != null && row.seller.membershipExpiresAt < Date.now();
                return (
                  <tr key={row.seller.uid} className="hover:bg-[#FAF8F4]">
                    <td className="py-2.5 px-3">
                      <div className="font-black text-[#1C1B18]">{row.seller.displayName || row.seller.email}</div>
                      <div className="text-[10px] text-[#6E675F] font-mono" dir="ltr">
                        {row.seller.displayNameEn || row.seller.email}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      {row.seller.isSuspended || sExpired ? (
                        <span className="px-2 py-0.5 rounded-md bg-[#FAEAEA] text-[#9E3333] font-bold text-[11px]">
                          {row.seller.isSuspended ? (isFa ? 'مسدود' : 'Suspended') : isFa ? 'منقضی' : 'Expired'}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md bg-[#E8F2EC] text-[#2F684E] font-bold text-[11px]">
                          {isFa ? 'فعال' : 'Active'}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-[#1C1B18]">
                      {row.totalProducts} / {row.seller.uploadLimit ?? 10}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-[#A66E24]">
                      {row.pendingProducts}
                    </td>
                    <td className="py-2.5 px-3 text-center font-bold text-[#9E3333]">
                      {row.outOfStockProducts}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="font-bold text-[#9C7A54]">{row.collectionsCount}</span>
                      <span className="mx-1 text-[#8A8177]">/</span>
                      <span className="font-bold text-[#9E3333]">{row.discountedItemsCount}</span>
                    </td>
                    <td className="py-2.5 px-3 text-center text-[#6E675F]">
                      <strong className="text-[#1C1B18]">{row.clicks}</strong> /{' '}
                      <strong className="text-[#9C7A54]">{row.sims}</strong> /{' '}
                      <strong>{row.favs}</strong>
                    </td>
                    <td className="py-2.5 px-3 text-end">
                      <button
                        type="button"
                        onClick={() => onInspectSeller(row.seller.uid)}
                        className="px-2.5 py-1 rounded-lg border border-[#E2DBD0] bg-white text-[11px] font-bold text-[#9C7A54] hover:border-[#9C7A54] cursor-pointer"
                      >
                        {isFa ? 'بررسی گالری' : 'Inspect'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Health & Active Discounts Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
          <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-[#9C7A54]" />
            <span>{isFa ? 'گزارش سلامت و آدرس‌دهی دسته‌بندی‌ها' : 'Category URL & Catalog Health'}</span>
          </h4>
          <div className="space-y-2">
            {categoryReportRows.map((row) => (
              <div
                key={row.cat.id}
                className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex items-center justify-between gap-3 text-xs tabular-nums"
              >
                <div className="min-w-0">
                  <div className="font-black text-[#1C1B18]">
                    {isFa ? row.cat.nameFa : row.cat.nameEn}
                    {!row.cat.isActive && (
                      <span className="ms-2 text-[10px] text-[#A66E24] font-bold">
                        ({isFa ? 'غیرفعال' : 'Inactive'})
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#6E675F] truncate" dir="ltr">
                    /dotgallery/dotvisionx/{row.cat.slug} · engine:{row.cat.baseType}
                  </div>
                </div>
                <div className="text-end shrink-0 space-y-0.5">
                  <div className="font-bold text-[#9C7A54]">
                    {row.prodCount} {isFa ? 'اثر' : 'items'} ({row.catDiscounts} {isFa ? 'تخفیف‌دار' : 'disc'})
                  </div>
                  <div className="text-[10px] text-[#6E675F]">
                    {row.catHits} {isFa ? 'تعامل' : 'hits'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DBD0] bg-white p-5 space-y-3">
          <h4 className="text-sm font-black text-[#1C1B18] flex items-center gap-2">
            <Percent className="w-4 h-4 text-[#9E3333]" />
            <span>
              {isFa
                ? `دفتر نظارت تخفیف‌های زمان‌دار (${activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length})`
                : `Timed Discounts Ledger (${activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length})`}
            </span>
          </h4>

          <div className="space-y-2 max-h-80 overflow-y-auto">
            {activeColDiscounts.length + scheduledColDiscounts.length + activeProdDiscounts.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6E675F] border border-dashed border-[#E2DBD0] rounded-xl">
                {isFa
                  ? 'در حال حاضر هیچ تخفیف فعال یا زمان‌بندی‌شده‌ای ثبت نشده است.'
                  : 'No active or scheduled discounts right now.'}
              </div>
            ) : (
              <>
                {[...activeColDiscounts, ...scheduledColDiscounts].map((col) => {
                  const owner = sellersList.find((s) => s.uid === col.sellerId);
                  const state = getDiscountScheduleState(col.discountPercent, col.discountStartsAt, col.discountEndsAt);
                  return (
                    <div
                      key={`col-${col.id}`}
                      className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex items-center justify-between gap-2 text-xs tabular-nums"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#1C1B18] truncate">
                          [{isFa ? 'کالکشن' : 'Collection'}] {col.nameFa}
                        </div>
                        <div className="text-[10px] text-[#6E675F]">
                          {owner?.displayName || col.sellerId}
                          {col.discountEndsAt &&
                            ` · ${isFa ? 'پایان' : 'Ends'}: ${new Date(col.discountEndsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}`}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md font-black text-[11px] shrink-0 ${
                          state === 'active' ? 'bg-[#9E3333] text-white' : 'bg-[#FAF1E2] text-[#A66E24]'
                        }`}
                      >
                        {col.discountPercent}% · {state === 'active' ? (isFa ? 'فعال' : 'Active') : isFa ? 'زمان‌بندی' : 'Scheduled'}
                      </span>
                    </div>
                  );
                })}

                {activeProdDiscounts.map((prod) => (
                  <div
                    key={`prod-${prod.id}`}
                    className="p-3 rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] flex items-center justify-between gap-2 text-xs tabular-nums"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#1C1B18] truncate">
                        [{isFa ? 'اثر' : 'Artwork'}] {isFa ? prod.titleFa : prod.titleEn}
                      </div>
                      <div className="text-[10px] text-[#6E675F]">
                        {prod.sellerName}
                        {prod.discountEndsAt &&
                          ` · ${isFa ? 'پایان' : 'Ends'}: ${new Date(prod.discountEndsAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}`}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-[#9E3333] text-white font-black text-[11px] shrink-0">
                      {prod.discountPercent}%
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
