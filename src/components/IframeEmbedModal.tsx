/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Code, Copy, Check, ExternalLink, ShieldCheck, Layers, X, Sparkles, Smartphone, Monitor, Target, Link2, Eye } from 'lucide-react';
import { Language } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { createSlug } from '../utils/seo';

interface IframeEmbedModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
}

export default function IframeEmbedModal({ isOpen, onClose, language }: IframeEmbedModalProps) {
  const { user, products } = useAuth();
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [previewTab, setPreviewTab] = useState<'desktop' | 'mobile' | 'code'>('desktop');
  const [targetView, setTargetView] = useState<'product' | 'final-selection' | 'expo' | 'catalog'>('product');
  const [selectedProductId, setSelectedProductId] = useState<string>(products?.[0]?.id || '');

  if (!isOpen) return null;

  const isFa = language === 'fa';
  const domainUrl = typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com';
  const sellerId = user?.uid || 'guest';
  const uploadLimit = user?.uploadLimit ?? 10;
  const companyName = user?.displayName || 'نگارخانه شما';

  // Filter seller products (up to upload limit)
  const sellerProducts = (products || []).slice(0, uploadLimit);

  // Construct target URL with product slug, category, and repeat type for SEO and exact AR loading
  let iframeQuery = `embed=true&sellerId=${encodeURIComponent(sellerId)}&limit=${uploadLimit}`;
  if (targetView === 'product' && selectedProductId) {
    const activeProd = sellerProducts.find(p => p.id === selectedProductId);
    const prodName = activeProd ? (activeProd.title || activeProd.nameFa || activeProd.nameEn || 'artwork') : 'artwork';
    const prodSlug = createSlug(prodName);
    const cat = activeProd?.category || 'rug';
    const repeat = activeProd?.repeatType || 'repetitive';
    
    iframeQuery += `&category=${cat}&productId=${encodeURIComponent(selectedProductId)}&productName=${encodeURIComponent(prodSlug)}&repeatType=${repeat}`;
  } else if (targetView === 'final-selection') {
    iframeQuery += `&category=final-selection-test&title=${encodeURIComponent('آتلیه-چیدمان-و-مقایسه-آثار-هنری')}`;
  } else if (targetView === 'expo') {
    iframeQuery += `&category=rug-expo&title=${encodeURIComponent('نمایشگاه-مجازی-و-گالری-هوشمند-3D')}`;
  } else if (targetView === 'catalog') {
    iframeQuery += `&seller=${encodeURIComponent(sellerId !== 'guest' ? sellerId : createSlug(companyName))}`;
  }

  const directLink = `${domainUrl}/?${iframeQuery}`;

  const embedCode = `<iframe 
  src="${directLink}" 
  width="100%" 
  height="700" 
  style="border: none; border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,0.15);" 
  allow="camera; microphone; accelerometer; gyroscope; magnetometer; VR" 
  title="نمایش واقعیت افزوده گالری ${companyName}"
></iframe>`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(embedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(directLink);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="relative w-full max-w-3xl bg-[#181614] border border-[#2B2623] rounded-2xl shadow-2xl overflow-hidden text-[#F7F4EE]"
          dir={isFa ? 'rtl' : 'ltr'}
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#2B2623] bg-[#141210]">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-[#9C7A54]/15 text-[#C4A47C] border border-[#9C7A54]/30">
                <Code className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#F7F4EE] flex items-center gap-2">
                  {isFa ? 'کد Embed و پیوند مستقیم واقعیت افزوده (A-Frame)' : 'A-Frame AR Direct Link & iFrame Generator'}
                  <span className="text-[10px] bg-[#9C7A54]/20 text-[#C4A47C] px-2 py-0.5 rounded-full border border-[#9C7A54]/30">
                    Deep Link & AR
                  </span>
                </h3>
                <p className="text-xs text-[#A89F94]">
                  {isFa ? 'پیوند مستقیم AR یا کد آی‌فریم اختصاصی برای قرار دادن در وب‌سایت گالری یا هنرمند' : 'Generate artwork-locked AR links or embed codes for your gallery website'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-[#A89F94] hover:text-[#F7F4EE] hover:bg-[#2B2623] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
            {/* Target Selection Bar */}
            <div className="p-4 rounded-xl bg-[#141210] border border-[#2B2623] space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#C4A47C] flex items-center gap-1.5">
                  <Target className="w-4 h-4" />
                  {isFa ? 'انتخاب مقصد خروجی A-Frame / AR:' : 'Select Target AR/3D View:'}
                </label>
                <div className="px-2.5 py-1 rounded-lg bg-[#9C7A54]/20 border border-[#9C7A54]/40 text-[#EFE5D8] text-[11px] font-mono">
                  {isFa ? `سقف مدیریت: ${uploadLimit} اثر` : `Admin Limit: ${uploadLimit}`}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <button
                  onClick={() => setTargetView('product')}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                    targetView === 'product'
                      ? 'border-[#9C7A54] bg-[#9C7A54]/20 text-[#F7F4EE] font-bold'
                      : 'border-[#2B2623] bg-[#181614] text-[#A89F94] hover:bg-[#2B2623]'
                  }`}
                >
                  <Eye className="w-4 h-4 mx-auto mb-1 text-[#C4A47C]" />
                  {isFa ? 'نمایش اثر خاص (AR)' : 'Single Artwork AR'}
                </button>

                <button
                  onClick={() => setTargetView('final-selection')}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                    targetView === 'final-selection'
                      ? 'border-[#9C7A54] bg-[#9C7A54]/20 text-[#F7F4EE] font-bold'
                      : 'border-[#2B2623] bg-[#181614] text-[#A89F94] hover:bg-[#2B2623]'
                  }`}
                >
                  <Layers className="w-4 h-4 mx-auto mb-1 text-[#C4A47C]" />
                  {isFa ? 'آتلیه مقایسه آثار' : 'Atelier Compare'}
                </button>

                <button
                  onClick={() => setTargetView('expo')}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                    targetView === 'expo'
                      ? 'border-[#9C7A54] bg-[#9C7A54]/20 text-[#F7F4EE] font-bold'
                      : 'border-[#2B2623] bg-[#181614] text-[#A89F94] hover:bg-[#2B2623]'
                  }`}
                >
                  <Sparkles className="w-4 h-4 mx-auto mb-1 text-[#C4A47C]" />
                  {isFa ? 'نمایشگاه هوشمند 3D' : 'Smart 3D Expo'}
                </button>

                <button
                  onClick={() => setTargetView('catalog')}
                  className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                    targetView === 'catalog'
                      ? 'border-[#9C7A54] bg-[#9C7A54]/20 text-[#F7F4EE] font-bold'
                      : 'border-[#2B2623] bg-[#181614] text-[#A89F94] hover:bg-[#2B2623]'
                  }`}
                >
                  <Monitor className="w-4 h-4 mx-auto mb-1 text-[#C4A47C]" />
                  {isFa ? 'آرشیو کامل آثار' : 'Full Gallery'}
                </button>
              </div>

              {/* Product Selector Dropdown if Single Product Mode */}
              {targetView === 'product' && (
                <div className="pt-2 border-t border-[#2B2623] flex items-center gap-3">
                  <span className="text-xs text-[#E2DBD0] whitespace-nowrap">
                    {isFa ? 'انتخاب اثر قفل‌شده:' : 'Select Locked Artwork:'}
                  </span>
                  {sellerProducts.length > 0 ? (
                    <select
                      value={selectedProductId}
                      onChange={(e) => setSelectedProductId(e.target.value)}
                      className="w-full bg-[#181614] border border-[#2B2623] rounded-xl px-3 py-2 text-xs text-[#F7F4EE] focus:outline-none focus:border-[#9C7A54]"
                    >
                      {sellerProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} ({p.id.slice(0, 8)})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs text-[#C4A47C]">
                      {isFa ? 'اثری یافت نشد. ابتدا اثری در آتلیه ثبت کنید.' : 'No artworks found. Add an artwork first.'}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Navigation & Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B2623] pb-3">
              <div className="flex items-center gap-2 text-xs">
                <button
                  onClick={() => setPreviewTab('code')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${previewTab === 'code' ? 'bg-[#9C7A54]/20 text-[#C4A47C] border border-[#9C7A54]/30' : 'text-[#A89F94] hover:bg-[#2B2623]'}`}
                >
                  <Code className="w-3.5 h-3.5 inline ml-1" />
                  {isFa ? 'کد HTML آی‌فریم' : 'HTML Code'}
                </button>
                <button
                  onClick={() => setPreviewTab('desktop')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${previewTab === 'desktop' ? 'bg-[#9C7A54]/20 text-[#C4A47C] border border-[#9C7A54]/30' : 'text-[#A89F94] hover:bg-[#2B2623]'}`}
                >
                  <Monitor className="w-3.5 h-3.5 inline ml-1" />
                  {isFa ? 'پیش‌نمایش دسکتاپ' : 'Desktop Preview'}
                </button>
                <button
                  onClick={() => setPreviewTab('mobile')}
                  className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${previewTab === 'mobile' ? 'bg-[#9C7A54]/20 text-[#C4A47C] border border-[#9C7A54]/30' : 'text-[#A89F94] hover:bg-[#2B2623]'}`}
                >
                  <Smartphone className="w-3.5 h-3.5 inline ml-1" />
                  {isFa ? 'پیش‌نمایش موبایل' : 'Mobile Preview'}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyLink}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2B2623] hover:bg-[#141210] text-[#C4A47C] border border-[#9C7A54]/30 font-medium text-xs transition-all cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                  {copiedLink ? (isFa ? 'پیوند کپی شد!' : 'Link Copied!') : (isFa ? 'کپی پیوند مستقیم AR' : 'Copy Direct Link')}
                </button>
                <button
                  onClick={handleCopyCode}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#9C7A54] hover:bg-[#7D5F3E] text-white font-medium text-xs transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? (isFa ? 'کد کپی شد!' : 'Code Copied!') : (isFa ? 'کپی کد آی‌فریم' : 'Copy iFrame Code')}
                </button>
              </div>
            </div>

            {/* Code Box */}
            {previewTab === 'code' && (
              <div className="space-y-3">
                <div>
                  <span className="text-xs text-[#A89F94] block mb-1">
                    {isFa ? 'کد آی‌فریم برای قرار دادن در وب‌سایت گالری شما:' : 'iFrame Code for your gallery website:'}
                  </span>
                  <pre className="p-4 rounded-xl bg-[#141210] border border-[#2B2623] text-[#C4A47C] text-xs font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed dir-ltr text-left">
                    {embedCode}
                  </pre>
                </div>

                <div>
                  <span className="text-xs text-[#A89F94] block mb-1">
                    {isFa ? 'پیوند مستقیم A-Frame / AR (جهت قرار دادن روی دکمه‌های سایت):' : 'Direct A-Frame AR Deep Link:'}
                  </span>
                  <div className="p-3 rounded-xl bg-[#141210] border border-[#2B2623] text-[#E2DBD0] text-xs font-mono truncate dir-ltr text-left flex justify-between items-center">
                    <span className="truncate">{directLink}</span>
                    <a href={directLink} target="_blank" rel="noopener noreferrer" className="p-1 text-[#A89F94] hover:text-white">
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Live Interactive Frame Preview */}
            {(previewTab === 'desktop' || previewTab === 'mobile') && (
              <div className="flex justify-center bg-[#141210] p-4 rounded-xl border border-[#2B2623]">
                <div className={`transition-all duration-300 ${previewTab === 'mobile' ? 'w-[360px] h-[520px] rounded-3xl border-4 border-[#2B2623] overflow-hidden' : 'w-full h-[400px] rounded-xl border border-[#2B2623] overflow-hidden'}`}>
                  <iframe
                    src={directLink}
                    className="w-full h-full border-none"
                    title="Live iFrame Preview"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[#2B2623] bg-[#141210] flex items-center justify-between text-xs text-[#A89F94]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C4A47C]" />
              <span>
                {isFa 
                  ? `سقف ${uploadLimit} اثر در آی‌فریم اعمال و کنترل می‌شود` 
                  : `Admin cap of ${uploadLimit} artworks is strictly enforced`}
              </span>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#2B2623] hover:bg-[#181614] text-[#F7F4EE] font-medium transition-colors cursor-pointer"
            >
              {isFa ? 'بستن' : 'Close'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
