import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Send,
  ShieldCheck,
  Store,
  Package,
  Sparkles,
  Check,
  ImagePlus,
  X,
  Megaphone,
  Ban,
  ArrowRight,
  ArrowLeft,
  MessageSquare,
  ExternalLink,
  Lock,
} from 'lucide-react';
import { useContactMessages } from '../../contexts/ContactMessagesContext';
import { useAuth } from '../../contexts/AuthContext';
import { Language } from '../../types';
import { ChatMessage } from '../../types/database';
import { showAppToast } from '../common/Toast';
import { uploadImageToStorage } from '../../utils/storageUploader';
import ChatAttachmentImage from './ChatAttachmentImage';
import { INPUT_LIMITS, sanitizeTextInput } from '../../utils/inputSanitizer';

interface FloatingChatWidgetProps {
  language: Language;
}

interface PendingChatProductRef {
  id: string;
  title: string;
  sellerName?: string;
  sellerId?: string;
  imageUrl?: string;
}

interface OpenChatEventDetail {
  productRef?: PendingChatProductRef;
  requestedSellerId?: string;
  requestedSellerName?: string;
  requestedSellerMode?: boolean;
}

export default function FloatingChatWidget({ language }: FloatingChatWidgetProps) {
  const isFa = language === 'fa';
  const { user, allUserProfiles, openAuthModal } = useAuth();
  const {
    chatMessages,
    customerChatTarget,
    setCustomerChatTarget,
    canSellerDirectChat,
    activeThreadId,
    sendChatMessage,
    unreadUserChatCount,
    markChatAsRead,
    broadcastMessages,
    markBroadcastsSeen,
    registerChatActivity,
    adminConversations,
    sellerConversations,
    loadThreadMessages,
    sendAdminReply,
    sendSellerReply,
  } = useContactMessages();

  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState<string | null>(null);
  const [pendingProductRef, setPendingProductRef] = useState<PendingChatProductRef | null>(null);
  const [silentSellerName, setSilentSellerName] = useState<string | null>(null);

  // Admin / Seller direct drawer thread state
  const [selectedRoleThreadId, setSelectedRoleThreadId] = useState<string | null>(null);
  const [roleThreadMessages, setRoleThreadMessages] = useState<ChatMessage[]>([]);
  const [roleThreadLoading, setRoleThreadLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const userRef = useRef(user);
  userRef.current = user;
  const openAuthModalRef = useRef(openAuthModal);
  openAuthModalRef.current = openAuthModal;
  const canSellerDirectChatRef = useRef(canSellerDirectChat);
  canSellerDirectChatRef.current = canSellerDirectChat;
  const setCustomerChatTargetRef = useRef(setCustomerChatTarget);
  setCustomerChatTargetRef.current = setCustomerChatTarget;

  const isAdmin = user?.role === 'admin';
  const isSeller = user?.role === 'seller';
  const isManagementRole = isAdmin || isSeller;

  useEffect(() => {
    registerChatActivity('floating-widget', Boolean(user && isOpen));
    return () => {
      registerChatActivity('floating-widget', false);
    };
  }, [isOpen, user, registerChatActivity]);

  useEffect(() => {
    if (!user && isOpen) {
      setIsOpen(false);
      setSelectedRoleThreadId(null);
    }
  }, [user, isOpen]);

  useEffect(() => {
    const open = (event: Event) => {
      if (!userRef.current) {
        openAuthModalRef.current(
          isFa
            ? 'برای گفت‌وگوی آنلاین و ارسال پیام ابتدا وارد حساب کاربری شوید.'
            : 'Please sign in to open live chat.'
        );
        return;
      }

      const role = userRef.current.role;
      const detail = (event as CustomEvent<OpenChatEventDetail>)?.detail;

      if (role !== 'admin' && role !== 'seller') {
        if (detail?.productRef) {
          setPendingProductRef(detail.productRef);
        }

        if (detail?.requestedSellerMode && detail.requestedSellerId) {
          if (canSellerDirectChatRef.current(detail.requestedSellerId)) {
            setSilentSellerName(null);
            setCustomerChatTargetRef.current({
              targetRole: 'seller',
              sellerId: detail.requestedSellerId,
              sellerName: detail.requestedSellerName,
            });
          } else {
            // Silent oversight routing to admin without revealing to customer
            setSilentSellerName(
              detail.requestedSellerName || (isFa ? 'گالری / هنرمند' : 'Partner Gallery / Artist')
            );
            setCustomerChatTargetRef.current({ targetRole: 'admin' });
          }
        } else {
          setSilentSellerName(null);
        }
      }

      setIsOpen(true);
    };

    window.addEventListener('npv-open-chat', open);
    return () => window.removeEventListener('npv-open-chat', open);
  }, [isFa]);

  useEffect(() => {
    return () => {
      if (attachmentPreviewUrl && attachmentPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(attachmentPreviewUrl);
      }
    };
  }, [attachmentPreviewUrl]);

  // Load selected Admin/Seller thread when inside FloatingChatWidget
  useEffect(() => {
    if (!isOpen || !isManagementRole || !selectedRoleThreadId) return;
    let active = true;
    const viewerRole = isAdmin ? 'admin' : 'seller';
    setRoleThreadLoading(true);
    loadThreadMessages(selectedRoleThreadId, viewerRole)
      .then((msgs) => {
        if (active) setRoleThreadMessages(msgs);
      })
      .finally(() => {
        if (active) setRoleThreadLoading(false);
      });
    markChatAsRead(selectedRoleThreadId, viewerRole).catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, isManagementRole, isAdmin, selectedRoleThreadId]);

  const activeSellers = useMemo(
    () =>
      allUserProfiles.filter(
        (p) => p.role === 'seller' && !p.isSuspended && p.allowDirectChat === true && p.displayName
      ),
    [allUserProfiles]
  );

  const customerBroadcasts = useMemo(
    () =>
      broadcastMessages.filter((b) => {
        if (isSeller) return b.broadcastScope === 'sellers' || b.broadcastScope === 'all';
        if (isAdmin) return true;
        return b.broadcastScope === 'customers' || b.broadcastScope === 'all';
      }),
    [broadcastMessages, isSeller, isAdmin]
  );

  const roleConversations = isAdmin ? adminConversations : isSeller ? sellerConversations : [];
  const selectedRoleConversation = roleConversations.find(
    (c) => c.threadId === selectedRoleThreadId
  );

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!isOpen || !user) return;
    scrollToBottom();
    if (!isManagementRole && activeThreadId) {
      markChatAsRead(activeThreadId, 'user');
    }
    if (customerBroadcasts.length > 0) {
      markBroadcastsSeen();
    }
  }, [
    isOpen,
    user,
    isManagementRole,
    chatMessages.length,
    roleThreadMessages.length,
    activeThreadId,
    customerBroadcasts.length,
  ]);

  useEffect(() => {
    if (!isManagementRole && unreadUserChatCount > 0 && !isOpen) {
      const originalTitle = document.title;
      let toggle = false;
      const interval = setInterval(() => {
        document.title = toggle
          ? `(${unreadUserChatCount}) ${isFa ? 'پیام جدید در گفت‌وگو' : 'New Message'}`
          : originalTitle;
        toggle = !toggle;
      }, 1400);

      return () => {
        clearInterval(interval);
        document.title = originalTitle;
      };
    }
  }, [isManagementRole, unreadUserChatCount, isOpen, isFa]);

  const clearAttachment = () => {
    setAttachmentFile(null);
    setAttachmentPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showAppToast({
        type: 'warning',
        title: isFa ? 'فرمت نامعتبر' : 'Invalid format',
        message: isFa ? 'لطفاً فقط فایل تصویری (عکس) انتخاب کنید.' : 'Please select an image file.',
      });
      return;
    }

    setAttachmentFile(file);
    setAttachmentPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });

    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleOpenProductFromChat = (productId?: string) => {
    if (!productId) return;
    window.dispatchEvent(new CustomEvent('npv-open-product', { detail: { productId } }));
    setIsOpen(false);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای ارسال پیام ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in before sending a message.'
      );
      return;
    }

    const trimmed = inputText.trim();
    if ((!trimmed && !attachmentFile) || isSending) return;

    // Role-based sending (Admin / Seller inside widget)
    if (isManagementRole) {
      if (!selectedRoleThreadId) return;
      if (isSeller && (!user.allowDirectChat || user.isSuspended)) {
        showAppToast({
          type: 'warning',
          title: isFa ? 'پاسخ مستقیم غیرفعال است' : 'Direct reply disabled',
        });
        return;
      }

      setIsSending(true);
      const textToSend = trimmed;
      const fileToUpload = attachmentFile;
      setInputText('');
      clearAttachment();

      try {
        let uploadedUrl: string | undefined;
        if (fileToUpload) {
          uploadedUrl = await uploadImageToStorage(fileToUpload, 'chat-attachment', {
            category: 'chat-attachment',
            maxDimension: 1280,
            maxBytes: 1024 * 1024,
          });
        }
        const ok = isAdmin
          ? await sendAdminReply(selectedRoleThreadId, textToSend, uploadedUrl)
          : await sendSellerReply(selectedRoleThreadId, textToSend, uploadedUrl);
        if (ok) {
          const updated = await loadThreadMessages(
            selectedRoleThreadId,
            isAdmin ? 'admin' : 'seller'
          );
          setRoleThreadMessages(updated);
          setTimeout(scrollToBottom, 100);
        } else {
          throw new Error(isFa ? 'ارسال پاسخ انجام نشد.' : 'Failed to send reply.');
        }
      } catch (err: any) {
        showAppToast({
          type: 'error',
          title: isFa ? 'خطا در ارسال پیام یا تصویر' : 'Failed to send message',
          message: err?.message || undefined,
        });
      } finally {
        setIsSending(false);
      }
      return;
    }

    // Buyer sending
    setIsSending(true);
    const textToSend = trimmed;
    const fileToUpload = attachmentFile;
    const productRefToSend = pendingProductRef || undefined;

    setInputText('');
    clearAttachment();
    setPendingProductRef(null);

    try {
      let uploadedUrl: string | undefined;
      if (fileToUpload) {
        uploadedUrl = await uploadImageToStorage(fileToUpload, 'chat-attachment', {
          category: 'chat-attachment',
          maxDimension: 1280,
          maxBytes: 1024 * 1024,
        });
      }
      await sendChatMessage(textToSend, 'chat', productRefToSend, uploadedUrl);
      setTimeout(scrollToBottom, 100);
    } catch (err: any) {
      console.error('Failed to send chat message:', err);
      showAppToast({
        type: 'error',
        title: isFa ? 'خطا در ارسال پیام یا تصویر' : 'Failed to send message',
        message: err?.message || undefined,
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!user || !isOpen) {
    return null;
  }

  const selectedSeller = customerChatTarget.sellerId
    ? activeSellers.find((s) => s.uid === customerChatTarget.sellerId)
    : undefined;
  const isTalkingToSeller =
    customerChatTarget.targetRole === 'seller' && Boolean(selectedSeller);
  const displaySellerLabel = isTalkingToSeller
    ? customerChatTarget.sellerName || (isFa ? 'نگارخانه همکار' : 'Partner Gallery')
    : silentSellerName;
  const isStoreContext = isTalkingToSeller || Boolean(silentSellerName);

  const canSendRoleReply = isAdmin || (isSeller && Boolean(user.allowDirectChat) && !user.isSuspended);

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] inset-x-3 sm:inset-x-auto sm:bottom-20 sm:start-6 z-[70] select-none font-sans"
    >
      <div className="flex h-[560px] max-h-[calc(100dvh-6.75rem-env(safe-area-inset-bottom))] sm:max-h-[82dvh] w-full sm:w-[410px] flex-col overflow-hidden rounded-[26px] border border-[#E2DBD0] bg-white shadow-2xl">
        {/* Header */}
        <div className="border-b border-[#2E2924] bg-gradient-to-r from-[#2B2623] to-[#181614] p-4 text-[#F7F4EE] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {isManagementRole && selectedRoleThreadId && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRoleThreadId(null);
                    setRoleThreadMessages([]);
                    clearAttachment();
                    setInputText('');
                  }}
                  aria-label={isFa ? 'بازگشت به فهرست گفتگوها' : 'Back to conversations'}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 text-[#F7F4EE] transition cursor-pointer"
                >
                  {isFa ? <ArrowRight size={16} /> : <ArrowLeft size={16} />}
                </button>
              )}
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#9C7A54]/25 text-[#C4A47C]">
                {isManagementRole ? (
                  isAdmin ? <ShieldCheck size={20} /> : <Store size={19} />
                ) : isStoreContext ? (
                  <Store size={19} />
                ) : (
                  <ShieldCheck size={20} />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-black tracking-tight truncate">
                  {isManagementRole
                    ? selectedRoleThreadId
                      ? selectedRoleConversation?.userName || (isFa ? 'مجموعه‌دار' : 'Collector')
                      : isAdmin
                      ? isFa
                        ? 'گفت‌وگوهای گالری هنر dotVisionX'
                        : 'dotVisionX Curatorial Inbox'
                      : isFa
                      ? `صندوق گفت‌وگوی ${user.displayName}`
                      : `${user.displayName} Chat Inbox`
                    : displaySellerLabel ||
                      (isFa ? 'مشاوره و پشتیبانی گالری dotVisionX' : 'dotVisionX Gallery Support')}
                </h3>
                <p className="text-[11px] text-[#C4A47C] truncate">
                  {isManagementRole
                    ? selectedRoleThreadId
                      ? selectedRoleConversation?.targetRole === 'seller' && selectedRoleConversation?.sellerName
                        ? `${isFa ? 'نگارخانه:' : 'Gallery:'} ${selectedRoleConversation.sellerName}`
                        : isFa
                        ? 'گفت‌وگوی مستقیم مجموعه‌دار'
                        : 'Direct collector chat'
                      : isFa
                      ? `${roleConversations.length.toLocaleString('fa-IR')} گفت‌وگوی فعال`
                      : `${roleConversations.length} active threads`
                    : isStoreContext
                    ? isFa
                      ? 'گفت‌وگو با نگارخانه و مشاوره اثر'
                      : 'Gallery & Artwork Inquiry'
                    : isFa
                    ? 'پاسخگویی کیوریتورها و کارشناسان dotVisionX'
                    : 'dotVisionX Curatorial Desk'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={isFa ? 'بستن پنجره گفتگو' : 'Close chat'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition text-[#F7F4EE] cursor-pointer"
            >
              <X size={17} />
            </button>
          </div>

          {/* Buyer Switcher: Clear segmented cards for dotVisionX Support vs Galleries */}
          {!isManagementRole && !silentSellerName && activeSellers.length > 0 && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCustomerChatTarget({ targetRole: 'admin' })}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-start transition cursor-pointer ${
                    !isTalkingToSeller
                      ? 'border-[#F7F4EE] bg-[#F7F4EE] text-[#1C1B18] shadow-sm'
                      : 'border-white/20 bg-white/10 text-[#F7F4EE] hover:bg-white/15'
                  }`}
                >
                  <ShieldCheck size={16} className="shrink-0" />
                  <div className="min-w-0">
                    <span className="block truncate text-[11px] font-black">
                      {isFa ? 'کیوریتور و پشتیبانی' : 'Curatorial Support'}
                    </span>
                    <span className={`block truncate text-[9.5px] ${!isTalkingToSeller ? 'text-[#6E675F]' : 'text-[#F7F4EE]/75'}`}>
                      {isFa ? 'مدیریت گالری dotVisionX' : 'dotVisionX Admin'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const first = activeSellers[0];
                    if (first) {
                      setCustomerChatTarget({
                        targetRole: 'seller',
                        sellerId: first.uid,
                        sellerName: first.displayName,
                      });
                    }
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-start transition cursor-pointer ${
                    isTalkingToSeller
                      ? 'border-[#F7F4EE] bg-[#F7F4EE] text-[#1C1B18] shadow-sm'
                      : 'border-white/20 bg-white/10 text-[#F7F4EE] hover:bg-white/15'
                  }`}
                >
                  <Store size={16} className="shrink-0" />
                  <div className="min-w-0">
                    <span className="block truncate text-[11px] font-black">
                      {isFa ? 'نگارخانه‌ها' : 'Partner Galleries'}
                    </span>
                    <span className={`block truncate text-[9.5px] ${isTalkingToSeller ? 'text-[#6E675F]' : 'text-[#F7F4EE]/75'}`}>
                      {isFa
                        ? `${activeSellers.length.toLocaleString('fa-IR')} نگارخانه فعال`
                        : `${activeSellers.length} active galleries`}
                    </span>
                  </div>
                </button>
              </div>

              {isTalkingToSeller && (
                <select
                  value={customerChatTarget.sellerId || ''}
                  onChange={(e) => {
                    const found = activeSellers.find((s) => s.uid === e.target.value);
                    if (found) {
                      setCustomerChatTarget({
                        targetRole: 'seller',
                        sellerId: found.uid,
                        sellerName: found.displayName,
                      });
                    }
                  }}
                  className="w-full rounded-xl bg-white/95 px-3 py-1.5 text-xs font-bold text-[#1C1B18] outline-none"
                >
                  {activeSellers.map((seller) => (
                    <option key={seller.uid} value={seller.uid}>
                      {seller.displayName}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        {/* Body */}
        {isManagementRole ? (
          selectedRoleThreadId ? (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAF8F4] p-4 text-xs">
                {roleThreadLoading ? (
                  <div className="py-10 text-center text-[#6E675F]">
                    {isFa ? 'در حال دریافت پیام‌ها...' : 'Loading messages...'}
                  </div>
                ) : roleThreadMessages.length === 0 ? (
                  <div className="py-10 text-center text-[#6E675F]">
                    {isFa ? 'هنوز پیامی در این گفتگو ثبت نشده است.' : 'No messages yet.'}
                  </div>
                ) : (
                  roleThreadMessages.map((msg) => {
                    const isSelf = isAdmin ? msg.senderRole === 'admin' : msg.senderRole === 'seller';
                    const isStaff = msg.senderRole === 'admin' || msg.senderRole === 'seller';
                    return (
                      <div key={msg.id} className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl p-3 border shadow-2xs ${
                            isSelf
                              ? 'bg-[#2B2623] border-[#2B2623] text-[#F7F4EE] rounded-ee-xs'
                              : isStaff
                              ? 'bg-[#EFE5D8] border-[#D6CEC1] text-[#1C1B18]'
                              : 'bg-white border-[#E2DBD0] text-[#1C1B18] rounded-es-xs'
                          }`}
                        >
                          <p className={`mb-1 text-[10px] font-bold ${isSelf ? 'text-[#C4A47C]' : 'text-[#6E675F]'}`}>
                            {msg.senderRole === 'admin'
                              ? isFa
                                ? 'مدیریت گالری dotVisionX'
                                : 'dotVisionX Curatorial Admin'
                              : msg.senderRole === 'seller'
                              ? `${isFa ? 'هنرمند / نگارخانه:' : 'Gallery:'} ${msg.sellerName || msg.senderName}`
                              : msg.senderName}
                          </p>

                          {msg.productRef && (
                            <button
                              type="button"
                              onClick={() => handleOpenProductFromChat(msg.productRef?.id)}
                              className={`mb-2 w-full flex items-center gap-2.5 rounded-xl p-2 text-start text-[11px] transition cursor-pointer ${
                                isSelf
                                  ? 'bg-white/15 text-[#F7F4EE] hover:bg-white/25'
                                  : 'bg-[#FAF8F4] text-[#1C1B18] border border-[#E2DBD0] hover:border-[#9C7A54]'
                              }`}
                            >
                              {msg.productRef.imageUrl ? (
                                <img
                                  src={msg.productRef.imageUrl}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                  className="h-10 w-10 shrink-0 rounded-lg object-cover"
                                />
                              ) : (
                                <Package size={18} className="shrink-0 text-[#9C7A54]" />
                              )}
                              <div className="min-w-0 flex-1">
                                <span className="block truncate font-bold">{msg.productRef.title}</span>
                                <span className="block truncate text-[10px] opacity-80">
                                  {isFa ? 'مشاهده شناسنامه اثر ←' : 'Open artwork →'}
                                </span>
                              </div>
                              <ExternalLink size={13} className="shrink-0 opacity-75" />
                            </button>
                          )}

                          {(msg.attachmentUrl || msg.attachmentExpiresAt) && (
                            <ChatAttachmentImage
                              attachmentUrl={msg.attachmentUrl}
                              attachmentExpiresAt={msg.attachmentExpiresAt}
                              createdAt={msg.createdAt}
                              isFa={isFa}
                              inverted={isSelf}
                            />
                          )}

                          {msg.text && <p className="whitespace-pre-wrap leading-5">{msg.text}</p>}

                          <span
                            className={`mt-1.5 block text-[10px] tabular-nums ${
                              isSelf ? 'text-[#F7F4EE]/75' : 'text-[#8A8177]'
                            }`}
                          >
                            {new Date(msg.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {canSendRoleReply ? (
                <>
                  {attachmentPreviewUrl && (
                    <div className="flex items-center justify-between border-t border-[#E2DBD0] bg-[#EFEAE0] px-3.5 py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={attachmentPreviewUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-lg object-cover border border-[#D6CEC1]"
                        />
                        <span className="truncate text-[11px] font-bold text-[#2B2623]">
                          {isFa ? 'تصویر پیوست آماده ارسال' : 'Image ready to send'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={clearAttachment}
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#9E3333] text-white hover:bg-[#822626] transition cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}

                  <form
                    onSubmit={handleSend}
                    className="flex items-center gap-2 border-t border-[#E2DBD0] bg-white p-3"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title={isFa ? 'پیوست عکس' : 'Attach image'}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
                    >
                      <ImagePlus size={18} />
                    </button>
                    <textarea
                      maxLength={INPUT_LIMITS.message}
                      value={inputText}
                      onChange={(e) => setInputText(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.message, multiline: true }))}
                      onKeyDown={handleKeyDown}
                      rows={1}
                      placeholder={isFa ? 'پاسخ خود را بنویسید...' : 'Write a reply...'}
                      className="max-h-24 min-h-10 flex-1 resize-none rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs text-[#1C1B18] outline-none focus:border-[#9C7A54]"
                    />
                    <button
                      type="submit"
                      disabled={(!inputText.trim() && !attachmentFile) || isSending}
                      aria-label={isFa ? 'ارسال پاسخ' : 'Send reply'}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2B2623] text-[#F7F4EE] hover:bg-[#171412] disabled:opacity-40 transition cursor-pointer"
                    >
                      <Send size={16} className={isFa ? '-scale-x-100' : ''} />
                    </button>
                  </form>
                </>
              ) : (
                <div className="border-t border-[#E2DBD0] bg-[#FAF1E2] p-3 text-[11px] font-bold text-[#A66E24] flex items-center gap-2">
                  <Lock size={14} className="shrink-0" />
                  <span>
                    {isFa
                      ? 'امکان پاسخ مستقیم برای نگارخانه شما توسط مدیر غیرفعال است (مشاهده فقط خواندنی).'
                      : 'Direct replies are disabled for your gallery by Admin.'}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 overflow-y-auto bg-[#FAF8F4] p-3 space-y-2.5 text-xs">
              {customerBroadcasts.length > 0 && (
                <div className="rounded-2xl border border-[#D6CEC1] bg-[#EFE5D8] p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-[#2B2623]">
                    <Megaphone size={13} className="shrink-0 text-[#9C7A54]" />
                    <span>{isFa ? 'اطلاعیه‌های گالری dotVisionX' : 'dotVisionX Announcements'}</span>
                  </div>
                  {customerBroadcasts.slice(0, 2).map((b) => (
                    <div key={b.id} className="rounded-xl bg-white/95 border border-[#E2DBD0] p-2 text-[11px]">
                      {b.broadcastTitle && <div className="font-black text-[#1C1B18]">{b.broadcastTitle}</div>}
                      <p className="text-[#6E675F] line-clamp-2">{b.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {roleConversations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center text-[#6E675F] space-y-2">
                  <MessageSquare size={28} className="text-[#9C7A54]" />
                  <p>{isFa ? 'هنوز گفت‌وگویی ثبت نشده است.' : 'No active conversations yet.'}</p>
                </div>
              ) : (
                roleConversations.map((conv) => {
                  const unread = isAdmin ? conv.unreadByAdminCount : conv.unreadBySellerCount;
                  return (
                    <button
                      key={conv.threadId}
                      type="button"
                      onClick={() => setSelectedRoleThreadId(conv.threadId)}
                      className="w-full rounded-2xl border border-[#E2DBD0] bg-white p-3.5 text-start hover:border-[#9C7A54] transition cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-xs text-[#1C1B18] truncate">
                          {conv.userName}
                        </span>
                        {unread > 0 && (
                          <span className="rounded-full bg-[#9E3333] px-2 py-0.5 text-[10px] font-black text-white tabular-nums">
                            {unread} {isFa ? 'جدید' : 'new'}
                          </span>
                        )}
                      </div>
                      {isAdmin && conv.targetRole === 'seller' && conv.sellerName && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#9C7A54]">
                          <Store size={11} />
                          <span>{conv.sellerName}</span>
                        </span>
                      )}
                      <p className="text-[11px] text-[#6E675F] truncate">
                        {conv.lastMessage?.text || '...'}
                      </p>
                      <span className="block text-[10px] text-[#8A8177] tabular-nums">
                        {new Date(conv.lastMessage.createdAt).toLocaleTimeString(
                          isFa ? 'fa-IR' : 'en-US',
                          { hour: '2-digit', minute: '2-digit' }
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )
        ) : (
          <>
            {/* Buyer Messages Body */}
            <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#FAF8F4] p-4 text-xs">
              <div className="rounded-2xl border border-[#E2DBD0] bg-white p-3.5 text-[#6E675F] shadow-2xs">
                <p className="flex items-center gap-1.5 font-bold text-[#1C1B18] mb-1">
                  <Sparkles size={14} className="text-[#9C7A54]" />
                  <span>
                    {displaySellerLabel
                      ? isFa
                        ? `گفت‌وگو با نگارخانه ${displaySellerLabel}`
                        : `Chat with ${displaySellerLabel}`
                      : isFa
                      ? 'به میز مشاوره گالری هنر dotVisionX خوش آمدید'
                      : 'Welcome to dotVisionX Curatorial Desk'}
                  </span>
                </p>
                <p className="leading-5 text-[11px] text-[#6E675F]">
                  {isStoreContext
                    ? isFa
                      ? 'سوالات خود درباره اصالت، ابعاد، قیمت و وضعیت این اثر هنری یا نگارخانه را همین‌جا مطرح کنید.'
                      : 'Ask directly about provenance, sizing, pricing, and availability for this artwork or gallery.'
                    : isFa
                    ? 'هرگونه پرسش درباره آثار، مشاوره کیوریشن یا نمایش در فضا (AR) دارید، همین‌جا پیام یا تصویر فضا ارسال کنید (عکس‌ها حداکثر ۱ مگابایت و با ماندگاری ۷ روز).'
                    : 'Ask about artworks, pricing, or AR placement and attach room photos (max 1 MB, stored 7 days).'}
                </p>
              </div>

              {customerBroadcasts.length > 0 && (
                <div className="rounded-2xl border border-[#D6CEC1] bg-[#EFE5D8] p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-[#2B2623]">
                    <Megaphone size={13} className="text-[#9C7A54] shrink-0" />
                    <span>{isFa ? 'اطلاعیه‌های گالری dotVisionX' : 'Gallery Announcements'}</span>
                  </div>
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {customerBroadcasts.slice(0, 3).map((b) => (
                      <div
                        key={b.id}
                        className="rounded-xl bg-white/95 border border-[#E2DBD0] p-2.5 text-[11px] space-y-0.5"
                      >
                        {b.broadcastTitle && (
                          <div className="font-black text-[#1C1B18]">{b.broadcastTitle}</div>
                        )}
                        <p className="text-[#6E675F] leading-5 whitespace-pre-wrap">{b.text}</p>
                        <span className="block text-[10px] text-[#8A8177] tabular-nums">
                          {new Date(b.createdAt).toLocaleDateString(isFa ? 'fa-IR' : 'en-US')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {user?.isSuspended && (
                <div className="rounded-2xl border border-[#9E3333]/25 bg-[#FAEAEA] p-3 text-[11px] text-[#9E3333] flex items-start gap-2">
                  <Ban size={15} className="shrink-0 mt-0.5" />
                  <div>
                    <div className="font-black">
                      {isFa ? 'حساب کاربری شما مسدود شده است' : 'Your account is suspended'}
                    </div>
                    {user.banReason && (
                      <p className="mt-0.5">
                        {isFa ? `دلیل: ${user.banReason}` : `Reason: ${user.banReason}`}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {chatMessages.map((msg) => {
                const isUser = msg.senderRole === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl p-3 shadow-2xs ${
                        isUser
                          ? 'bg-[#2B2623] text-[#F7F4EE] rounded-ee-xs'
                          : 'bg-white border border-[#E2DBD0] text-[#1C1B18] rounded-es-xs'
                      }`}
                    >
                      {!isUser && (
                        <p className="mb-1 text-[10px] font-bold text-[#6E675F]">
                          {msg.senderName}
                        </p>
                      )}

                      {msg.productRef && (
                        <button
                          type="button"
                          onClick={() => handleOpenProductFromChat(msg.productRef?.id)}
                          className={`mb-2.5 w-full flex items-center gap-2.5 rounded-xl p-2 text-start text-[11px] transition cursor-pointer ${
                            isUser
                              ? 'bg-white/15 text-[#F7F4EE] hover:bg-white/25'
                              : 'bg-[#FAF8F4] text-[#1C1B18] border border-[#E2DBD0] hover:border-[#9C7A54]'
                          }`}
                        >
                          {msg.productRef.imageUrl ? (
                            <img
                              src={msg.productRef.imageUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <Package size={20} className="shrink-0 text-[#9C7A54]" />
                          )}
                          <div className="min-w-0 flex-1">
                            <span className="block truncate font-bold">{msg.productRef.title}</span>
                            {msg.productRef.sellerName && (
                              <span className="block truncate text-[10px] opacity-80">
                                {msg.productRef.sellerName}
                              </span>
                            )}
                          </div>
                          <ExternalLink size={13} className="shrink-0 opacity-75" />
                        </button>
                      )}

                      {(msg.attachmentUrl || msg.attachmentExpiresAt) && (
                        <ChatAttachmentImage
                          attachmentUrl={msg.attachmentUrl}
                          attachmentExpiresAt={msg.attachmentExpiresAt}
                          createdAt={msg.createdAt}
                          isFa={isFa}
                          inverted={isUser}
                        />
                      )}

                      {msg.text && <p className="whitespace-pre-wrap leading-5">{msg.text}</p>}

                      <div
                        className={`mt-1.5 flex items-center gap-1 text-[10px] ${
                          isUser ? 'text-[#C4A47C] justify-end' : 'text-[#8A8177]'
                        }`}
                      >
                        <span className="tabular-nums">
                          {new Date(msg.createdAt).toLocaleTimeString(isFa ? 'fa-IR' : 'en-US', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isUser && <Check size={12} className="opacity-75" />}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>

            {pendingProductRef && (
              <div className="flex items-center justify-between gap-2 border-t border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  {pendingProductRef.imageUrl ? (
                    <img
                      src={pendingProductRef.imageUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded-lg object-cover border border-[#D6CEC1]"
                    />
                  ) : (
                    <Package size={16} className="shrink-0 text-[#9C7A54]" />
                  )}
                  <div className="min-w-0">
                    <span className="block truncate text-[11px] font-bold text-[#1C1B18]">
                      {pendingProductRef.title}
                    </span>
                    <span className="block truncate text-[10px] text-[#6E675F]">
                      {isFa
                        ? 'پیام درباره این اثر هنری ثبت می‌شود'
                        : 'Inquiry attached to this artwork'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingProductRef(null)}
                  aria-label={isFa ? 'حذف ارجاع اثر' : 'Detach artwork'}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFEAE0] text-[#2B2623] hover:bg-[#E2DBD0] transition cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>
            )}

            {attachmentPreviewUrl && (
              <div className="flex items-center justify-between border-t border-[#E2DBD0] bg-[#EFEAE0] px-3.5 py-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={attachmentPreviewUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 shrink-0 rounded-lg object-cover border border-[#D6CEC1]"
                  />
                  <div className="min-w-0">
                    <span className="block truncate text-[11px] font-bold text-[#2B2623]">
                      {isFa ? 'تصویر فضا / اثر پیوست شد' : 'Image attached'}
                    </span>
                    <span className="block truncate text-[10px] text-[#6E675F]">
                      {isFa
                        ? 'فشرده‌سازی خودکار تا ۱ مگابایت · حذف پس از ۷ روز'
                        : 'Auto-compressed ≤ 1 MB · Expires in 7 days'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearAttachment}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#9E3333] text-white hover:bg-[#822626] transition cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-[#E2DBD0] bg-white p-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title={
                  isFa
                    ? 'پیوست عکس (حداکثر ۱ مگابایت · حذف خودکار بعد از ۷ روز)'
                    : 'Attach photo (max 1 MB)'
                }
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] text-[#2B2623] hover:bg-[#EFEAE0] transition cursor-pointer"
              >
                <ImagePlus size={18} />
              </button>

              <textarea
                maxLength={INPUT_LIMITS.message}
                value={inputText}
                onChange={(e) => setInputText(sanitizeTextInput(e.target.value, { maxLength: INPUT_LIMITS.message, multiline: true }))}
                onKeyDown={handleKeyDown}
                disabled={Boolean(user?.isSuspended)}
                rows={1}
                placeholder={
                  user?.isSuspended
                    ? isFa
                      ? 'ارسال پیام برای حساب مسدود غیرفعال است'
                      : 'Messaging disabled for banned account'
                    : isFa
                    ? 'پیام خود را بنویسید...'
                    : 'Type a message...'
                }
                className="max-h-24 min-h-10 flex-1 resize-none rounded-xl border border-[#E2DBD0] bg-[#FAF8F4] px-3.5 py-2 text-xs text-[#1C1B18] outline-none focus:border-[#9C7A54] transition placeholder:text-[#8A8177] disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={
                  Boolean(user?.isSuspended) || (!inputText.trim() && !attachmentFile) || isSending
                }
                aria-label={isFa ? 'ارسال پیام' : 'Send message'}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2B2623] text-[#F7F4EE] hover:bg-[#171412] disabled:opacity-40 transition cursor-pointer"
              >
                <Send size={16} className={isFa ? '-scale-x-100' : ''} />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
