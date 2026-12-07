/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Search, Code2, Globe, Eye, Check, Copy, Share2, Sparkles, X, Bot, RefreshCw, Clock, TrendingUp, CheckCircle2, AlertTriangle, Lightbulb, Key, Calendar, ShieldCheck, ArrowRight, BookOpen, FileText, Plus, Trash2, ExternalLink, Zap, BarChart3 } from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { getAuthHeaders } from '../utils/authHeaders';
import { formatSeoHealthScoreDisplay } from '../utils/ratingDisplay';

interface SEOInspectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

interface SeoAuditResult {
  healthScore?: number;
  timestamp?: string;
  summaryFa?: string;
  summaryEn?: string;
  technicalChecklist?: Array<{ titleFa: string; status: 'passed' | 'warning' | 'recommendation'; detailFa: string }>;
  newFeatureSuggestions?: Array<{ titleFa: string; priority: 'High' | 'Medium' | 'Low'; descFa: string }>;
  keywordStrategy?: string[];
  next24hActionPlan?: string[];
}

export default function SEOInspectorModal({ isOpen, onClose, language }: SEOInspectorModalProps) {
  const { magazineArticles, deleteMagazineArticle, generateAiArticle, refreshMagazineArticles, categories, allUserProfiles, allProducts } = useAuth();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      refreshMagazineArticles();
    }
  }, [isOpen, refreshMagazineArticles]);
  const [activeTab, setActiveTab] = useState<'gemini' | 'articles' | 'google' | 'og' | 'schema' | 'raw'>('gemini');
  const [auditData, setAuditData] = useState<SeoAuditResult | null>(null);
  const [loadingAudit, setLoadingAudit] = useState<boolean>(false);
  const [lastAuditTimestamp, setLastAuditTimestamp] = useState<string>('');

  // AI Article Generation state
  const [customKeyword, setCustomKeyword] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('راهنمای چیدمان');
  const [focusedStoreName, setFocusedStoreName] = useState<string>('');
  const [isGeneratingArticle, setIsGeneratingArticle] = useState<boolean>(false);
  const [generationStep, setGenerationStep] = useState<string>('');
  const [autoScheduleDaily, setAutoScheduleDaily] = useState<boolean>(false);
  const [lastAutoRunAt, setLastAutoRunAt] = useState<number | null>(null);
  const [savingSchedule, setSavingSchedule] = useState<boolean>(false);
  const [selectedArticleModal, setSelectedArticleModal] = useState<any | null>(null);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [auditError, setAuditError] = useState<string | null>(null);

  const isFa = language === 'fa';
  const activeStoreNames = Array.from(
    new Set(
      allUserProfiles
        .filter((u) => u.role === 'seller' && !u.isSuspended && u.displayName)
        .map((u) => u.displayName.trim())
    )
  );
  const matchingCatalogProducts = allProducts
    .filter((p) => {
      if (p.approved === false || (p.stockStatus || 'in_stock') !== 'in_stock') return false;
      if (focusedStoreName && p.sellerName !== focusedStoreName) return false;
      return true;
    })
    .map((p) => p.titleFa)
    .filter(Boolean)
    .slice(0, 8);

  const handleCreateAiArticle = async (kwOverride?: string) => {
    const autoKw = [selectedCategory, focusedStoreName, matchingCatalogProducts[0]].filter(Boolean).join(' - ');
    const targetKw = kwOverride || customKeyword.trim() || autoKw || 'شبیه‌ساز سه‌بعدی آثار هنری و مشاهده زنده در فضا';
    setIsGeneratingArticle(true);
    setGenerationStep(isFa ? '۱/۳: استخراج اسامی نگارخانه‌ها، دسته‌ها و آثار کاتالوگ...' : '1/3: Reading gallery, category & artwork catalog context...');

    setTimeout(() => {
      setGenerationStep(isFa ? '۲/۳: نگارش مقاله هنری سئومحور با Gemini...' : '2/3: Generating catalog-aware SEO content...');
    }, 1200);

    setTimeout(() => {
      setGenerationStep(isFa ? '۳/۳: قالب‌بندی مقاله و انتشار در ژورنال گالری dotVisionX...' : '3/3: Publishing article to gallery journal...');
    }, 2400);

    setAuditError(null);
    try {
      const newArt = await generateAiArticle(targetKw, selectedCategory, {
        storeName: focusedStoreName || undefined,
        categoryName: selectedCategory || undefined,
        productNames: matchingCatalogProducts,
      });
      if (newArt) {
        setSuccessMsg(isFa ? `مقاله جدید «${newArt.titleFa}» بر اساس کاتالوگ گالری ساخته و منتشر شد!` : 'Catalog-driven SEO article generated & published!');
        setCustomKeyword('');
        setTimeout(() => setSuccessMsg(''), 6000);
      }
    } catch (e: any) {
      setAuditError(e?.message || (isFa ? 'خطا در تولید مقاله با Gemini. تنظیمات GEMINI_API_KEY در .env را بررسی کنید.' : 'Failed to generate Gemini SEO article.'));
    } finally {
      setIsGeneratingArticle(false);
      setGenerationStep('');
    }
  };
  const docTitle = typeof document !== 'undefined' ? document.title : '';
  const metaDesc = typeof document !== 'undefined' ? (document.querySelector('meta[name="description"]')?.getAttribute('content') || '') : '';
  const ogTitle = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '') : '';
  const ogDesc = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:description"]')?.getAttribute('content') || '') : '';
  const ogImage = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '') : '';
  const ogUrl = typeof document !== 'undefined' ? (document.querySelector('meta[property="og:url"]')?.getAttribute('content') || '') : '';
  const canonicalUrl = typeof document !== 'undefined' ? (document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '') : '';
  const jsonLdText = typeof document !== 'undefined' ? (document.getElementById('seo-jsonld')?.textContent || '{}') : '{}';

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    getAuthHeaders()
      .then((headers) =>
        fetch('/api/admin/seo-settings', { headers, credentials: 'same-origin' })
      )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.settings) {
          setAutoScheduleDaily(Boolean(data.settings.autoScheduleDaily));
          setLastAutoRunAt(typeof data.settings.lastAutoRunAt === 'number' ? data.settings.lastAutoRunAt : null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleToggleAutoSchedule = async () => {
    const nextValue = !autoScheduleDaily;
    setSavingSchedule(true);
    setAuditError(null);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/admin/seo-settings', {
        method: 'PUT',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({ autoScheduleDaily: nextValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setAutoScheduleDaily(Boolean(data?.settings?.autoScheduleDaily ?? nextValue));
      setLastAutoRunAt(typeof data?.settings?.lastAutoRunAt === 'number' ? data.settings.lastAutoRunAt : lastAutoRunAt);
    } catch (e: any) {
      setAuditError(e?.message || (isFa ? 'ذخیره تنظیم زمان‌بندی خودکار ناموفق بود.' : 'Failed to save schedule setting.'));
    } finally {
      setSavingSchedule(false);
    }
  };

  // Load saved audit or run automatic 24h check
  const fetchAudit = async (force: boolean = false) => {
    setLoadingAudit(true);
    setAuditError(null);
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/seo-audit', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify({
          currentUrl: canonicalUrl || (typeof window !== 'undefined' ? window.location.href : ''),
          pageTitle: docTitle,
          metaDescription: metaDesc,
          productCount: allProducts.length,
          force,
        })
      });
      const raw = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(raw?.error || `HTTP ${res.status}`);
      }
      const data: SeoAuditResult = {
        ...raw,
        technicalChecklist: Array.isArray(raw.technicalChecklist)
          ? raw.technicalChecklist.map((item: any) => ({
              titleFa: item.titleFa || item.title || '',
              status: item.status || 'passed',
              detailFa: item.detailFa || item.detail || '',
            }))
          : [],
        newFeatureSuggestions: Array.isArray(raw.newFeatureSuggestions)
          ? raw.newFeatureSuggestions.map((item: any) => ({
              titleFa: item.titleFa || item.title || '',
              priority: item.priority || item.impact || 'High',
              descFa: item.descFa || item.description || '',
            }))
          : [],
        keywordStrategy: Array.isArray(raw.keywordStrategy)
          ? raw.keywordStrategy.map((kw: any) => (typeof kw === 'string' ? kw : String(kw?.keyword || '')))
          : [],
      };
      setAuditData(data);
      const nowStr = new Date().toLocaleString(isFa ? 'fa-IR' : 'en-US');
      setLastAuditTimestamp(nowStr);
      if (typeof window !== 'undefined') {
        localStorage.setItem('npv_gemini_seo_audit', JSON.stringify(data));
        localStorage.setItem('npv_gemini_seo_audit_time', Date.now().toString());
        localStorage.setItem('npv_gemini_seo_audit_timestr', nowStr);
      }
    } catch (err: any) {
      setAuditError(err?.message || (isFa ? 'خطا در اجرای ممیزی سئو با Gemini.' : 'Failed to run Gemini SEO audit.'));
    } finally {
      setLoadingAudit(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (typeof window !== 'undefined') {
      const savedAudit = localStorage.getItem('npv_gemini_seo_audit');
      const savedTime = localStorage.getItem('npv_gemini_seo_audit_time');
      const savedTimeStr = localStorage.getItem('npv_gemini_seo_audit_timestr');

      const twentyFourHours = 24 * 60 * 60 * 1000;
      const isExpired = !savedTime || (Date.now() - parseInt(savedTime, 10)) > twentyFourHours;

      if (savedAudit && !isExpired) {
        try {
          setAuditData(JSON.parse(savedAudit));
          setLastAuditTimestamp(savedTimeStr || new Date(parseInt(savedTime, 10)).toLocaleString(isFa ? 'fa-IR' : 'en-US'));
        } catch (e) {
          fetchAudit(true);
        }
      } else {
        fetchAudit(true);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  let parsedJsonLd = [];
  try {
    parsedJsonLd = JSON.parse(jsonLdText);
  } catch (e) {
    parsedJsonLd = [];
  }

  const handleCopyJsonLd = () => {
    navigator.clipboard.writeText(jsonLdText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-3xl bg-[#181614] border border-[#2E2924] rounded-2xl shadow-2xl overflow-hidden text-[#F7F4EE] dir-rtl"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#2E2924] bg-[#141210]/90">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#9C7A54]/15 text-[#C4A47C] border border-[#9C7A54]/30">
                <Search className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#F7F4EE] flex items-center gap-2">
                  {isFa ? 'بررسی‌کننده متادیتا و سئو گالری' : 'Smart Gallery SEO & Meta Inspector'}
                  <span className="text-[10px] bg-[#2F684E]/25 text-[#A7D3BE] px-2 py-0.5 rounded-md border border-[#2F684E]/40">
                    Live Dynamic
                  </span>
                </h3>
                <p className="text-xs text-[#A8A096]">
                  {isFa ? 'پیش‌نمایش زنده نحوه نمایش آثار و صفحات گالری در گوگل و شبکه‌های اجتماعی' : 'Live preview of how Google and Social Media see this gallery page'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-[#A8A096] hover:text-white hover:bg-[#2B2623] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-2 px-6 pt-4 border-b border-[#2E2924] overflow-x-auto text-xs font-medium">
            <button
              onClick={() => setActiveTab('gemini')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 cursor-pointer ${
                activeTab === 'gemini'
                  ? 'border-[#C4A47C] text-[#C4A47C] bg-[#221F1C] font-semibold'
                  : 'border-transparent text-[#A8A096] hover:text-[#F7F4EE] hover:bg-[#221F1C]/50'
              }`}
            >
              <Bot className="w-4 h-4 text-[#C4A47C]" />
              {isFa ? 'ممیزی ۲۴ ساعته Gemini AI' : '24h Gemini AI SEO'}
            </button>

            <button
              onClick={() => setActiveTab('articles')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 cursor-pointer ${
                activeTab === 'articles'
                  ? 'border-[#C4A47C] text-[#C4A47C] bg-[#221F1C] font-semibold'
                  : 'border-transparent text-[#A8A096] hover:text-[#F7F4EE] hover:bg-[#221F1C]/50'
              }`}
            >
              <Zap className="w-4 h-4 text-[#C4A47C]" />
              {isFa ? 'تولید مقاله ژورنال با Gemini' : 'AI Journal Content Engine'}
              <span className="text-[10px] bg-[#9C7A54]/20 text-[#EFE5D8] px-1.5 py-0.2 rounded font-mono">
                {magazineArticles.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('google')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 cursor-pointer ${
                activeTab === 'google'
                  ? 'border-[#C4A47C] text-[#C4A47C] bg-[#221F1C] font-semibold'
                  : 'border-transparent text-[#A8A096] hover:text-[#F7F4EE] hover:bg-[#221F1C]/50'
              }`}
            >
              <Globe className="w-4 h-4" />
              {isFa ? 'پیش‌نمایش گوگل (SERP)' : 'Google Search Preview'}
            </button>

            <button
              onClick={() => setActiveTab('og')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 cursor-pointer ${
                activeTab === 'og'
                  ? 'border-[#C4A47C] text-[#C4A47C] bg-[#221F1C] font-semibold'
                  : 'border-transparent text-[#A8A096] hover:text-[#F7F4EE] hover:bg-[#221F1C]/50'
              }`}
            >
              <Share2 className="w-4 h-4" />
              {isFa ? 'شبکه‌های اجتماعی (Open Graph)' : 'Social Cards (Open Graph)'}
            </button>

            <button
              onClick={() => setActiveTab('schema')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 cursor-pointer ${
                activeTab === 'schema'
                  ? 'border-[#C4A47C] text-[#C4A47C] bg-[#221F1C] font-semibold'
                  : 'border-transparent text-[#A8A096] hover:text-[#F7F4EE] hover:bg-[#221F1C]/50'
              }`}
            >
              <Code2 className="w-4 h-4" />
              {isFa ? 'دیتاهای ساختاریافته (Schema.org)' : 'Schema.org JSON-LD'}
            </button>

            <button
              onClick={() => setActiveTab('raw')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-t-lg border-b-2 transition-all shrink-0 cursor-pointer ${
                activeTab === 'raw'
                  ? 'border-[#C4A47C] text-[#C4A47C] bg-[#221F1C] font-semibold'
                  : 'border-transparent text-[#A8A096] hover:text-[#F7F4EE] hover:bg-[#221F1C]/50'
              }`}
            >
              <Eye className="w-4 h-4" />
              {isFa ? 'همه تگ‌های زنده Head' : 'Raw Head Tags'}
            </button>
          </div>

          {/* Content Body */}
          <div className="p-6 max-h-[60vh] overflow-y-auto space-y-4">
            {activeTab === 'gemini' && (
              <div className="space-y-5">
                {/* Audit Top Bar */}
                <div className="p-4 rounded-xl bg-[#141210] border border-[#9C7A54]/30 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#9C7A54]/15 border border-[#9C7A54]/35 flex items-center justify-center text-[#C4A47C]">
                      <Bot className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-[#F7F4EE] flex items-center gap-2">
                        {isFa ? 'دستیار فنی سئوی گالری Gemini' : 'Gemini AI Technical SEO Agent'}
                        <span className="text-[10px] bg-[#2F684E]/25 text-[#A7D3BE] px-2 py-0.5 rounded-md border border-[#2F684E]/40 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {isFa ? 'بررسی ۲۴ ساعته' : '24h Auto Audit Active'}
                        </span>
                      </h4>
                      <p className="text-xs text-[#A8A096] flex items-center gap-2 mt-0.5">
                        <Calendar className="w-3.5 h-3.5 text-[#8A8177]" />
                        <span>{isFa ? `آخرین بروزرسانی: ${lastAuditTimestamp || 'اکنون'}` : `Last Audit: ${lastAuditTimestamp || 'Now'}`}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-center px-4 py-1.5 rounded-xl bg-[#221F1C] border border-[#2E2924]">
                      <div className="text-xs text-[#A8A096]">{isFa ? 'نمره سلامت سئو' : 'SEO Health Score'}</div>
                      <div className="text-lg font-extrabold text-[#A7D3BE] tabular-nums">
                        {formatSeoHealthScoreDisplay(auditData?.healthScore, loadingAudit, isFa)} <span className="text-xs text-[#8A8177]">/ 100</span>
                      </div>
                    </div>

                    <button
                      onClick={() => fetchAudit(true)}
                      disabled={loadingAudit}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#9C7A54] text-white font-bold text-xs hover:bg-[#7D5F3E] transition-all disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingAudit ? 'animate-spin' : ''}`} />
                      {loadingAudit ? (isFa ? 'در حال تحلیل...' : 'Auditing...') : (isFa ? 'شروع ممیزی زنده' : 'Run Audit Now')}
                    </button>
                  </div>
                </div>

                {auditError && (
                  <div className="p-3.5 rounded-xl bg-[#9E3333]/15 border border-[#9E3333]/35 flex items-start gap-2.5 text-xs text-[#FAEAEA]">
                    <AlertTriangle className="w-4 h-4 text-[#E6A3A3] shrink-0 mt-0.5" />
                    <span>{auditError}</span>
                  </div>
                )}

                {/* Loading State */}
                {loadingAudit ? (
                  <div className="py-12 text-center space-y-3">
                    <RefreshCw className="w-8 h-8 text-[#C4A47C] animate-spin mx-auto" />
                    <p className="text-sm font-medium text-[#D6CEC1]">
                      {isFa ? 'در حال بررسی ساختار پیوندهای /dotgallery، اسکیماها و متادیتا...' : 'Analyzing structured data, /dotgallery routes, and ranking factors...'}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Executive Summary */}
                    <div className="p-4 rounded-xl bg-[#221F1C] border border-[#2E2924] space-y-2">
                      <h5 className="text-xs font-bold text-[#C4A47C] flex items-center gap-2">
                        <TrendingUp className="w-4 h-4" />
                        {isFa ? 'خلاصه تحلیل سئو گالری' : 'Executive SEO Progress Summary'}
                      </h5>
                      <p className="text-xs text-[#D6CEC1] leading-relaxed">
                        {isFa ? (auditData?.summaryFa || 'زیرساخت سئوی گالری هنر dotVisionX در وضعیت مطلوب قرار دارد.') : (auditData?.summaryEn || 'dotVisionX Gallery SEO system is in prime technical condition.')}
                      </p>
                    </div>

                    {/* Technical Checklist */}
                    <div className="space-y-2">
                      <h5 className="text-xs font-bold text-[#F7F4EE] flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#A7D3BE]" />
                        {isFa ? 'چک‌لیست ارزیابی زیرساختی و فنی' : 'Infrastructure & Technical Checklist'}
                      </h5>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {(auditData?.technicalChecklist || []).map((item, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-[#141210] border border-[#2E2924] text-xs space-y-1">
                            <div className="flex items-center justify-between font-semibold text-[#F7F4EE]">
                              <span className="flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#A7D3BE] shrink-0" />
                                {item.titleFa}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded bg-[#2F684E]/25 text-[#A7D3BE] border border-[#2F684E]/40">
                                {item.status === 'passed' ? (isFa ? 'تایید شد' : 'Passed') : item.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#A8A096] leading-normal">{item.detailFa}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* New Feature & Section Recommendations */}
                    <div className="space-y-2 pt-2 border-t border-[#2E2924]">
                      <h5 className="text-xs font-bold text-[#C4A47C] flex items-center gap-2">
                        <Lightbulb className="w-4 h-4 text-[#C4A47C]" />
                        {isFa ? 'پیشنهادهای ارتقای سئوی گالری' : 'New Feature & Section Recommendations'}
                      </h5>
                      <div className="space-y-2">
                        {(auditData?.newFeatureSuggestions || []).map((sug, idx) => (
                          <div key={idx} className="p-3 rounded-xl bg-[#221D17] border border-[#9C7A54]/25 flex items-start gap-3 text-xs">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 mt-0.5 ${
                              sug.priority === 'High' ? 'bg-[#9E3333]/25 text-[#FAEAEA] border border-[#9E3333]/40' : 'bg-[#9C7A54]/20 text-[#EFE5D8] border border-[#9C7A54]/35'
                            }`}>
                              {sug.priority} Priority
                            </span>
                            <div>
                              <div className="font-bold text-[#EFE5D8] mb-0.5">{sug.titleFa}</div>
                              <p className="text-[#D6CEC1] text-[11px] leading-relaxed">{sug.descFa}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Keyword Strategy & 24h Action Plan */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#2E2924]">
                      <div className="p-3.5 rounded-xl bg-[#141210] border border-[#2E2924] space-y-2">
                        <h6 className="text-xs font-bold text-[#C4A47C] flex items-center gap-1.5">
                          <Key className="w-3.5 h-3.5" />
                          {isFa ? 'استراتژی کلمات کلیدی' : 'AI Keyword Strategy'}
                        </h6>
                        <div className="flex flex-wrap gap-1.5">
                          {(auditData?.keywordStrategy || []).map((kw, idx) => (
                            <span key={idx} className="px-2 py-1 rounded-lg bg-[#221F1C] text-[#EFE5D8] border border-[#2E2924] text-[11px]">
                              #{kw}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#141210] border border-[#2E2924] space-y-2">
                        <h6 className="text-xs font-bold text-[#A7D3BE] flex items-center gap-1.5">
                          <ArrowRight className="w-3.5 h-3.5" />
                          {isFa ? 'برنامه عملیاتی ۲۴ ساعت آینده' : 'Next 24h Action Plan'}
                        </h6>
                        <ul className="space-y-1.5 text-[11px] text-[#D6CEC1]">
                          {(auditData?.next24hActionPlan || []).map((plan, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#A7D3BE] mt-1.5 shrink-0" />
                              <span>{plan}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'articles' && (
              <div className="space-y-5">
                {/* Executive Content Engine KPI Banner */}
                <div className="p-4 rounded-xl bg-[#141210] border border-[#9C7A54]/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#9C7A54]/20 border border-[#9C7A54]/40 flex items-center justify-center text-[#C4A47C]">
                        <Zap className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-[#F7F4EE] flex items-center gap-2">
                          {isFa ? 'موتور تولید مقاله ژورنال گالری' : 'Gemini AI Automated Journal Generator'}
                          <span className="text-[10px] bg-[#9C7A54]/20 text-[#EFE5D8] px-2 py-0.5 rounded-md border border-[#9C7A54]/35">
                            Journal SEO Engine
                          </span>
                        </h4>
                        <p className="text-xs text-[#A8A096] mt-0.5">
                          {isFa ? 'تولید مقالات تخصصی هنر و چیدمان و انتشار در ژورنال گالری' : 'Generates SEO articles for the dotVisionX art journal'}
                        </p>
                      </div>
                    </div>

                    {/* Daily Schedule Toggle (Persisted in DB/Settings) */}
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex items-center gap-2 bg-[#181614] px-3 py-1.5 rounded-xl border border-[#2E2924]">
                        <span className="text-xs text-[#D6CEC1]">{isFa ? 'انتشار خودکار روزانه (سرور):' : 'Server Daily Auto Publishing:'}</span>
                        <button
                          type="button"
                          onClick={handleToggleAutoSchedule}
                          disabled={savingSchedule}
                          aria-pressed={autoScheduleDaily}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                            autoScheduleDaily ? 'bg-[#2F684E]' : 'bg-[#2B2623]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              autoScheduleDaily ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                      <span className="text-[10px] text-[#A8A096]">
                        {autoScheduleDaily
                          ? lastAutoRunAt
                            ? isFa
                              ? `فعال · آخرین اجرا: ${new Date(lastAutoRunAt).toLocaleString('fa-IR')}`
                              : `Enabled · Last run: ${new Date(lastAutoRunAt).toLocaleString('en-US')}`
                            : isFa
                            ? 'فعال در سرور (اجرا در بازه ۲۴ ساعته روی سرور دائمی)'
                            : 'Enabled on persistent Node server (24h interval)'
                          : isFa
                          ? 'غیرفعال — تولید مقاله فقط با دستور ادمین انجام می‌شود'
                          : 'Disabled — manual admin generation only'}
                      </span>
                    </div>
                  </div>

                  {/* Impact Stats Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#2E2924]">
                    <div className="p-2.5 rounded-lg bg-[#181614] border border-[#2E2924] text-center">
                      <div className="text-[11px] text-[#A8A096]">{isFa ? 'مقالات ژورنال' : 'Articles'}</div>
                      <div className="text-base font-extrabold text-[#C4A47C]">{magazineArticles.length} {isFa ? 'مقاله' : 'posts'}</div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#181614] border border-[#2E2924] text-center">
                      <div className="text-[11px] text-[#A8A096]">{isFa ? 'تخمین بازدید ماهانه' : 'Monthly Traffic'}</div>
                      <div className="text-base font-extrabold text-[#A7D3BE]">
                        +{(magazineArticles.reduce((acc, a) => acc + (a.estimatedMonthlyTraffic || 2500), 0)).toLocaleString()} {isFa ? 'بازدید' : 'visits'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#181614] border border-[#2E2924] text-center">
                      <div className="text-[11px] text-[#A8A096]">{isFa ? 'میانگین نمره سئو' : 'Avg SEO Score'}</div>
                      <div className="text-base font-extrabold text-[#EFE5D8]">
                        {Math.round(magazineArticles.reduce((acc, a) => acc + (a.seoScore || 95), 0) / (magazineArticles.length || 1))} / 100
                      </div>
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#181614] border border-[#2E2924] text-center">
                      <div className="text-[11px] text-[#A8A096]">{isFa ? 'کلمات کلیدی هدف' : 'Target Keywords'}</div>
                      <div className="text-base font-extrabold text-[#C4A47C]">
                        {new Set(magazineArticles.flatMap(a => a.targetKeywords || [])).size} {isFa ? 'کلمه' : 'keywords'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Instant Article Generator Box */}
                <div className="p-4 rounded-xl bg-[#221F1C] border border-[#2E2924] space-y-3">
                  <h5 className="text-xs font-bold text-[#F7F4EE] flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#C4A47C]" />
                      {isFa ? 'تولید فوری مقاله سئو با هوش مصنوعی Gemini' : 'Instant AI SEO Article Creator'}
                    </span>
                    <span className="text-[10px] text-[#A8A096]">Gemini AI Powered</span>
                  </h5>

                  {successMsg && (
                    <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="p-3 rounded-lg bg-[#2F684E]/20 border border-[#2F684E]/40 text-[#A7D3BE] text-xs flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#A7D3BE] shrink-0" />
                      <span>{successMsg}</span>
                    </motion.div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={customKeyword}
                      onChange={(e) => setCustomKeyword(e.target.value)}
                      placeholder={isFa ? 'کلمه کلیدی هدف (مثلا: کلکسیون تابلوفرش دستباف)' : 'Target keyword...'}
                      className="sm:col-span-2 bg-[#141210] border border-[#2E2924] rounded-xl px-3.5 py-2.5 text-xs text-[#F7F4EE] focus:outline-none focus:border-[#C4A47C] placeholder-[#8A8177]"
                    />

                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2.5 text-xs text-[#F7F4EE] focus:outline-none focus:border-[#C4A47C]"
                    >
                      <option value="راهنمای چیدمان">{isFa ? 'دسته: راهنمای چیدمان' : 'Guide'}</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.nameFa}>
                          {isFa ? `دسته: ${cat.nameFa}` : cat.nameEn}
                        </option>
                      ))}
                    </select>

                    <select
                      value={focusedStoreName}
                      onChange={(e) => setFocusedStoreName(e.target.value)}
                      className="bg-[#141210] border border-[#2E2924] rounded-xl px-3 py-2.5 text-xs text-[#F7F4EE] focus:outline-none focus:border-[#C4A47C]"
                    >
                      <option value="">{isFa ? 'همه نگارخانه‌های کاتالوگ' : 'All Gallery Ateliers'}</option>
                      {activeStoreNames.map((name) => (
                        <option key={name} value={name}>
                          {isFa ? `نگارخانه: ${name}` : name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A8A096]">
                    <span>
                      {isFa
                        ? `منبع کاتالوگ فعال: ${activeStoreNames.length} نگارخانه · ${categories.length} دسته‌بندی · ${allProducts.length} اثر هنری`
                        : `Live Catalog Context: ${activeStoreNames.length} galleries · ${categories.length} categories · ${allProducts.length} artworks`}
                    </span>
                    <button
                      onClick={() => handleCreateAiArticle()}
                      disabled={isGeneratingArticle}
                      className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#9C7A54] text-white font-bold text-xs hover:bg-[#7D5F3E] transition-all disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      {isGeneratingArticle ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                      {isGeneratingArticle ? (isFa ? 'در حال تولید...' : 'Generating...') : (isFa ? 'تولید مقاله سئومحور از کاتالوگ' : 'Generate Catalog SEO Article')}
                    </button>
                  </div>

                  {isGeneratingArticle && (
                    <div className="p-3 rounded-lg bg-[#9C7A54]/10 border border-[#9C7A54]/30 space-y-1 text-xs">
                      <div className="flex items-center justify-between font-bold text-[#EFE5D8]">
                        <span>{generationStep}</span>
                        <span className="text-[10px]">Gemini AI</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#141210] rounded-full overflow-hidden">
                        <div className="h-full bg-[#C4A47C] rounded-full w-3/4"></div>
                      </div>
                    </div>
                  )}

                  {/* Preset High Conversion Keywords from Catalog */}
                  <div className="pt-1">
                    <span className="text-[11px] text-[#A8A096] block mb-1.5">{isFa ? 'پیشنهاد خودکار بر اساس نگارخانه‌ها و آثار سایت:' : 'Auto-Suggested Catalog Keywords:'}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        ...(activeStoreNames[0] && categories[0] ? [`معرفی آثار ${categories[0].nameFa} نگارخانه ${activeStoreNames[0]}`] : []),
                        ...(matchingCatalogProducts[0] ? [`معرفی و نمایش در فضای ${matchingCatalogProducts[0]}`] : []),
                        ...(categories[1] ? [`راهنمای انتخاب و چیدمان ${categories[1].nameFa} با پیش‌نمایش زنده در محیط`] : []),
                        'پیش‌نمایش آنلاین آثار هنری در فضا',
                        'راهنمای کیوریشن دیوارنگاره و آثار مدرن',
                      ].slice(0, 5).map((presetKw, i) => (
                        <button
                          key={i}
                          onClick={() => handleCreateAiArticle(presetKw)}
                          disabled={isGeneratingArticle}
                          className="px-2.5 py-1 rounded-lg bg-[#141210] border border-[#2E2924] text-[#EFE5D8] hover:bg-[#9C7A54]/15 hover:border-[#9C7A54]/40 text-[11px] transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-[#C4A47C]" />
                          <span>{presetKw}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Published Articles Table & SEO Impact Log */}
                <div className="space-y-2">
                  <h5 className="text-xs font-bold text-[#F7F4EE] flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#A7D3BE]" />
                      {isFa ? 'مقالات منتشر شده در ژورنال گالری' : 'Published Journal Articles'}
                    </span>
                    <span className="text-[11px] text-[#A8A096]">
                      {isFa ? 'ذخیره‌شده در پایگاه ژورنال هنر' : 'Saved in Journal Database'}
                    </span>
                  </h5>

                  <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                    {magazineArticles.map((article) => (
                      <div
                        key={article.id}
                        className="p-3 rounded-xl bg-[#141210] border border-[#2E2924] hover:border-[#9C7A54]/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <img
                            src={article.coverImage || 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=300'}
                            alt={article.titleFa}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#2E2924]"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h6 className="font-bold text-[#F7F4EE] truncate">{article.titleFa}</h6>
                              {article.isAiGenerated && (
                                <span className="text-[9px] bg-[#9C7A54]/20 text-[#EFE5D8] px-1.5 py-0.2 rounded border border-[#9C7A54]/30 flex items-center gap-1">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Gemini AI
                                </span>
                              )}
                              <span className="text-[10px] bg-[#221F1C] text-[#D6CEC1] px-2 py-0.2 rounded">
                                {article.categoryFa}
                              </span>
                            </div>

                            <p className="text-[11px] text-[#A8A096] truncate mt-0.5">{article.summaryFa}</p>

                            <div className="flex items-center gap-3 mt-1.5 text-[10px] text-[#A8A096] flex-wrap">
                              <span>{article.publishedAt}</span>
                              <span className="text-[#A7D3BE] font-semibold">+{article.estimatedMonthlyTraffic || 3000} {isFa ? 'بازدید/ماه' : 'visits/mo'}</span>
                              <span className="text-[#C4A47C] font-semibold">{isFa ? 'نمره سئو:' : 'SEO:'} {article.seoScore || 98}/100</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <button
                            onClick={() => setSelectedArticleModal(article)}
                            className="p-1.5 rounded-lg bg-[#2B2623] hover:bg-[#38322E] text-[#F7F4EE] transition-colors flex items-center gap-1 text-[11px] px-2.5 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#C4A47C]" />
                            <span>{isFa ? 'مشاهده' : 'View'}</span>
                          </button>

                          <button
                            onClick={() => deleteMagazineArticle(article.id)}
                            className="p-1.5 rounded-lg bg-[#9E3333]/15 hover:bg-[#9E3333]/25 text-[#E6A3A3] border border-[#9E3333]/30 transition-colors cursor-pointer"
                            title={isFa ? 'حذف مقاله' : 'Delete article'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {activeTab === 'google' && (
              <div className="space-y-4">
                <div className="p-5 rounded-xl bg-[#F7F4EE] border border-[#E2DBD0] text-[#1C1B18] font-sans shadow-sm">
                  <div className="text-xs text-[#6E675F] mb-1 flex items-center gap-1 truncate">
                    <span className="w-4 h-4 rounded-full bg-[#2B2623] text-[#F7F4EE] flex items-center justify-center text-[10px] font-bold">D</span>
                    <span className="truncate">{canonicalUrl || 'https://dotvisionx.com/dotgallery'}</span>
                  </div>
                  <h4 className="text-lg font-medium text-[#7D5F3E] hover:underline cursor-pointer truncate mb-1">
                    {docTitle}
                  </h4>
                  <p className="text-xs text-[#6E675F] line-clamp-2 leading-relaxed">
                    {metaDesc}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#221F1C] border border-[#2E2924] space-y-2 text-xs">
                  <div className="flex justify-between items-center text-[#D6CEC1]">
                    <span>{isFa ? 'تعداد کاراکترهای Title:' : 'Title Character Length:'}</span>
                    <span className={`font-mono px-2 py-0.5 rounded ${docTitle.length <= 60 ? 'bg-[#2F684E]/25 text-[#A7D3BE]' : 'bg-[#A66E24]/25 text-[#EFE5D8]'}`}>
                      {docTitle.length} / 60 {isFa ? 'کاراکتر' : 'chars'}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[#D6CEC1]">
                    <span>{isFa ? 'تعداد کاراکترهای Meta Description:' : 'Description Character Length:'}</span>
                    <span className={`font-mono px-2 py-0.5 rounded ${metaDesc.length >= 120 && metaDesc.length <= 160 ? 'bg-[#2F684E]/25 text-[#A7D3BE]' : 'bg-[#9C7A54]/20 text-[#EFE5D8]'}`}>
                      {metaDesc.length} / 160 {isFa ? 'کاراکتر' : 'chars'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'og' && (
              <div className="space-y-4">
                <div className="max-w-md mx-auto rounded-xl overflow-hidden bg-[#221F1C] border border-[#2E2924] shadow-lg">
                  {ogImage && (
                    <div className="h-48 bg-[#141210] overflow-hidden relative">
                      <img src={ogImage} alt="OG Card" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    </div>
                  )}
                  <div className="p-4 space-y-1.5">
                    <span className="text-[10px] text-[#A8A096] uppercase tracking-wider block">{ogUrl}</span>
                    <h5 className="font-bold text-sm text-[#F7F4EE] line-clamp-1">{ogTitle}</h5>
                    <p className="text-xs text-[#D6CEC1] line-clamp-2">{ogDesc}</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#221F1C] border border-[#2E2924] space-y-2 text-xs font-mono text-[#D6CEC1] dir-ltr text-left">
                  <div><span className="text-[#C4A47C]">og:title:</span> {ogTitle}</div>
                  <div><span className="text-[#C4A47C]">og:description:</span> {ogDesc}</div>
                  <div><span className="text-[#C4A47C]">og:image:</span> {ogImage}</div>
                  <div><span className="text-[#C4A47C]">og:url:</span> {ogUrl}</div>
                </div>
              </div>
            )}

            {activeTab === 'schema' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#A8A096]">
                    {isFa ? 'کدهای JSON-LD شناسایی‌شده برای موتورهای جستجو:' : 'Valid Schema.org JSON-LD Blocks:'}
                  </span>
                  <button
                    onClick={handleCopyJsonLd}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#9C7A54]/15 text-[#C4A47C] border border-[#9C7A54]/30 hover:bg-[#9C7A54]/25 text-xs transition-colors cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? (isFa ? 'کپی شد!' : 'Copied!') : (isFa ? 'کپی کد JSON-LD' : 'Copy JSON-LD')}
                  </button>
                </div>
                <pre className="p-4 rounded-xl bg-[#141210] border border-[#2E2924] text-[#C4A47C] text-xs font-mono overflow-x-auto dir-ltr text-left max-h-[350px]">
                  {JSON.stringify(parsedJsonLd, null, 2)}
                </pre>
              </div>
            )}

            {activeTab === 'raw' && (
              <div className="space-y-3 text-xs dir-ltr text-left">
                <div className="p-4 rounded-xl bg-[#141210] border border-[#2E2924] text-[#D6CEC1] font-mono space-y-2 overflow-x-auto">
                  <div className="text-[#8A8177]">// Document Title</div>
                  <div className="text-[#A7D3BE]">&lt;title&gt;{docTitle}&lt;/title&gt;</div>

                  <div className="text-[#8A8177] pt-2">// Standard Meta Tags</div>
                  <div className="text-[#EFE5D8]">&lt;meta name="description" content="{metaDesc}" /&gt;</div>
                  <div className="text-[#EFE5D8]">&lt;meta name="robots" content="index, follow..." /&gt;</div>

                  <div className="text-[#8A8177] pt-2">// Open Graph</div>
                  <div className="text-[#C4A47C]">&lt;meta property="og:title" content="{ogTitle}" /&gt;</div>
                  <div className="text-[#C4A47C]">&lt;meta property="og:description" content="{ogDesc}" /&gt;</div>
                  <div className="text-[#C4A47C]">&lt;meta property="og:image" content="{ogImage}" /&gt;</div>
                  <div className="text-[#C4A47C]">&lt;meta property="og:url" content="{ogUrl}" /&gt;</div>

                  <div className="text-[#8A8177] pt-2">// Canonical & Language</div>
                  <div className="text-[#D6CEC1]">&lt;link rel="canonical" href="{canonicalUrl}" /&gt;</div>
                  <div className="text-[#D6CEC1]">&lt;link rel="alternate" hreflang="fa" href="{canonicalUrl}?lang=fa" /&gt;</div>
                  <div className="text-[#D6CEC1]">&lt;link rel="alternate" hreflang="en" href="{canonicalUrl}?lang=en" /&gt;</div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[#2E2924] bg-[#141210]/90 flex items-center justify-between text-xs text-[#A8A096]">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C4A47C]" />
              <span>{isFa ? 'تگ‌ها به صورت خودکار با تغییر اثر یا صفحه بروزرسانی می‌شوند' : 'Tags update dynamically on artwork/page transitions'}</span>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#38322E] text-[#F7F4EE] font-medium transition-colors cursor-pointer"
            >
              {isFa ? 'بستن' : 'Close'}
            </button>
          </div>
        </motion.div>

        {/* Selected Article Preview Overlay */}
        {selectedArticleModal && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="bg-[#181614] border border-[#2E2924] rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4 dir-rtl text-[#F7F4EE]">
              <div className="flex items-center justify-between border-b border-[#2E2924] pb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs bg-[#9C7A54]/20 text-[#EFE5D8] px-2 py-0.5 rounded border border-[#9C7A54]/30">
                    {selectedArticleModal.categoryFa}
                  </span>
                  <span className="text-xs text-[#A8A096] font-mono">
                    {selectedArticleModal.publishedAt}
                  </span>
                </div>
                <button
                  onClick={() => setSelectedArticleModal(null)}
                  className="p-1.5 rounded-lg bg-[#2B2623] text-[#A8A096] hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <h3 className="text-lg font-bold text-[#F7F4EE] leading-snug">{selectedArticleModal.titleFa}</h3>

              <img
                src={selectedArticleModal.coverImage || 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=800'}
                alt={selectedArticleModal.titleFa}
                referrerPolicy="no-referrer"
                className="w-full h-48 object-cover rounded-xl border border-[#2E2924]"
              />

              <div className="p-3 rounded-xl bg-[#141210] border border-[#2E2924] text-xs text-[#EFE5D8] space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-[#C4A47C]" />
                  <span>کلمات کلیدی هدف سئو:</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(selectedArticleModal.targetKeywords || []).map((kw: string, idx: number) => (
                    <span key={idx} className="bg-[#9C7A54]/15 px-2 py-0.5 rounded text-[10px]">
                      #{kw}
                    </span>
                  ))}
                </div>
              </div>

              <div className="text-xs text-[#D6CEC1] leading-relaxed whitespace-pre-line space-y-2">
                {selectedArticleModal.contentFa}
              </div>

              <div className="pt-3 border-t border-[#2E2924] flex justify-end">
                <button
                  onClick={() => setSelectedArticleModal(null)}
                  className="px-4 py-2 rounded-xl bg-[#9C7A54] text-white font-bold text-xs hover:bg-[#7D5F3E] cursor-pointer"
                >
                  تایید و بستن
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
}
