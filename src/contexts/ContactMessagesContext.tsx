import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  BroadcastScope,
  ChatMessage,
  ChatConversationSummary,
  ChatRoutingSettings,
  ContactMessage,
} from '../types/database';
import { useAuth } from './AuthContext';

import { localAuthMode } from '../lib/localAuth';
import { playChatNotificationSound } from '../utils/audioNotification';
import { logServerEvent } from '../utils/serverLogger';
import { getAuthHeaders } from '../utils/authHeaders';
import { secureGetItem, secureSetItem } from '../utils/secureStorage';

function localContactMessage(row: any): ContactMessage {
  return { id: row.id, userId: row.user_id, userName: row.user_name, userEmail: row.user_email,
    senderName: row.sender_name, senderPhone: row.sender_phone, senderEmail: row.sender_email,
    message: row.message, createdAt: Number(row.created_at), status: row.status,
    reply: row.reply || undefined, repliedAt: row.replied_at ? Number(row.replied_at) : undefined,
    type: row.type, productRef: row.product_ref || undefined };
}

async function localContactRequest(path: string, method: string, body?: object): Promise<any> {
  const headers = await getAuthHeaders(body ? { 'Content-Type': 'application/json' } : {});
  const response = await fetch(`/api/local-contact${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new Error('عملیات پیام تماس انجام نشد.');
  return response.json();
}

export interface CustomerChatTarget {
  targetRole: 'admin' | 'seller';
  sellerId?: string;
  sellerName?: string;
}

interface ContactMessagesContextType {
  messages: ContactMessage[];
  loading: boolean;
  loadMessages: (force?: boolean) => Promise<void>;
  registerChatActivity: (source: string, active: boolean) => void;
  sendMessage: (data: {
    name: string;
    phone: string;
    email: string;
    message: string;
    type?: 'contact' | 'price_inquiry';
    productRef?: any;
  }) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;
  replyToMessage: (id: string, replyText: string) => Promise<void>;
  unreadCount: number;

  // Routing Rules & Silent Oversight
  chatSettings: ChatRoutingSettings;
  updateChatSettings: (updates: Partial<ChatRoutingSettings>) => Promise<boolean>;
  canSellerDirectChat: (sellerId?: string) => boolean;

  // Customer Chat
  chatMessages: ChatMessage[];
  chatLoading: boolean;
  customerChatTarget: CustomerChatTarget;
  setCustomerChatTarget: (target: CustomerChatTarget) => void;
  activeThreadId: string;
  sendChatMessage: (
    text: string,
    type?: 'chat' | 'price_inquiry',
    productRef?: any,
    attachmentUrl?: string,
    overrideTarget?: CustomerChatTarget
  ) => Promise<ChatMessage | null>;
  sendPriceInquiry: (product: {
    id: string;
    title: string;
    sellerName?: string;
    sellerId?: string;
    imageUrl?: string;
  }) => Promise<boolean>;
  unreadUserChatCount: number;

  // Admin Silent Oversight, Direct Messaging & Broadcasts
  adminConversations: ChatConversationSummary[];
  sendAdminReply: (threadId: string, replyText: string, attachmentUrl?: string) => Promise<boolean>;
  sendAdminDirectMessage: (params: {
    targetUserId: string;
    targetUserName?: string;
    targetUserEmail?: string;
    text: string;
  }) => Promise<boolean>;
  unreadAdminChatCount: number;

  // Admin Broadcasts (Admin sends, Sellers & Customers receive)
  broadcastMessages: ChatMessage[];
  unreadBroadcastCount: number;
  markBroadcastsSeen: () => void;
  sendAdminBroadcast: (params: {
    scope: BroadcastScope;
    title?: string;
    text: string;
  }) => Promise<ChatMessage | null>;

  // Seller Inbox (history always visible; replying allowed when seller.allowDirectChat is true)
  sellerConversations: ChatConversationSummary[];
  sendSellerReply: (threadId: string, replyText: string, attachmentUrl?: string) => Promise<boolean>;
  unreadSellerChatCount: number;

  loadThreadMessages: (threadId: string, viewerRole?: 'admin' | 'seller' | 'user') => Promise<ChatMessage[]>;
  markChatAsRead: (threadId: string, roleOverride?: 'admin' | 'seller' | 'user') => Promise<void>;
}

const ContactMessagesContext = createContext<ContactMessagesContextType | undefined>(undefined);

let isContactMessagesTableAvailable: boolean | null = null;

export const ContactMessagesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isPreviewMode, allUserProfiles } = useAuth();
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const messagesLoadedRef = useRef<boolean>(false);
  const activeChatSourcesRef = useRef<Set<string>>(new Set());
  const [isChatPollingActive, setIsChatPollingActive] = useState<boolean>(false);

  const [chatSettings, setChatSettings] = useState<ChatRoutingSettings>({
    allowSellerChat: true,
    ccSellerChatsToAdmin: true,
  });

  const [customerChatTarget, setCustomerChatTargetState] = useState<CustomerChatTarget>({
    targetRole: 'admin',
  });

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [adminConversations, setAdminConversations] = useState<ChatConversationSummary[]>([]);
  const [sellerConversations, setSellerConversations] = useState<ChatConversationSummary[]>([]);
  const [broadcastMessages, setBroadcastMessages] = useState<ChatMessage[]>([]);
  const [chatLoading] = useState<boolean>(false);

  const baseUserId = user?.uid || '';
  const seenStorageKey = `npv_broadcasts_seen_at_${baseUserId || 'guest'}`;
  const [broadcastSeenAt, setBroadcastSeenAt] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    try {
      return Number(localStorage.getItem(`npv_broadcasts_seen_at_${user?.uid || 'guest'}`) || 0);
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setBroadcastSeenAt(Number(localStorage.getItem(seenStorageKey) || 0));
    } catch {
      setBroadcastSeenAt(0);
    }
  }, [seenStorageKey]);

  const canSellerDirectChat = useCallback(
    (sellerId?: string): boolean => {
      if (!sellerId) return false;
      const seller = allUserProfiles.find((p) => p.uid === sellerId);
      return Boolean(seller && seller.role === 'seller' && !seller.isSuspended && seller.allowDirectChat === true);
    },
    [allUserProfiles]
  );

  const activeThreadId = !user
    ? ''
    : customerChatTarget.targetRole === 'seller' && canSellerDirectChat(customerChatTarget.sellerId)
    ? `${user.uid}__seller__${customerChatTarget.sellerId}`
    : user.uid;

  const setCustomerChatTarget = useCallback(
    (target: CustomerChatTarget) => {
      if (target.targetRole === 'seller' && !canSellerDirectChat(target.sellerId)) {
        setCustomerChatTargetState({ targetRole: 'admin' });
        return;
      }
      setCustomerChatTargetState(target);
    },
    [canSellerDirectChat]
  );

  // Auto-reset target to admin if selected seller no longer allows direct chat or becomes suspended
  useEffect(() => {
    if (customerChatTarget.targetRole === 'seller' && !canSellerDirectChat(customerChatTarget.sellerId)) {
      setCustomerChatTargetState({ targetRole: 'admin' });
    }
  }, [canSellerDirectChat, customerChatTarget.targetRole, customerChatTarget.sellerId]);

  // 0. Load & update Chat Routing Settings
  const loadChatSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/chat/settings');
      if (res.ok) {
        const data = await res.json();
        if (data?.status === 'success' && data.settings) {
          setChatSettings(data.settings);
        }
      }
    } catch {
      // keep existing settings
    }
  }, []);

  const updateChatSettings = useCallback(
    async (updates: Partial<ChatRoutingSettings>): Promise<boolean> => {
      const next = { ...chatSettings, ...updates, updatedAt: Date.now() };
      setChatSettings(next);
      try {
        const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
        const res = await fetch('/api/chat/settings', {
          method: 'POST',
          headers,
          body: JSON.stringify(updates),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.settings) setChatSettings(data.settings);
          return true;
        }
      } catch {
        // ignore network error
      }
      return false;
    },
    [chatSettings]
  );

  const registerChatActivity = useCallback((source: string, active: boolean) => {
    const set = activeChatSourcesRef.current;
    const prevSize = set.size;
    if (active) {
      set.add(source);
    } else {
      set.delete(source);
    }
    if ((prevSize > 0) !== (set.size > 0)) {
      setIsChatPollingActive(set.size > 0);
    }
  }, []);

  // 1. Load contact messages (admin-only on demand; never dumped on public homepage)
  const loadMessages = useCallback(async (force = false) => {
    if (!force && messagesLoadedRef.current) return;

    if (localAuthMode) {
      if (user?.role !== 'admin') { setMessages([]); return; }
      setLoading(true);
      try {
        const result = await localContactRequest('', 'GET');
        setMessages(result.messages.map(localContactMessage));
        messagesLoadedRef.current = true;
      } catch { setMessages([]); } finally { setLoading(false); }
      return;
    }

    

    setLoading(true);
    try {
      {
        const saved = await secureGetItem<ContactMessage[]>('npv_contact_messages', []);
        setMessages(saved);
        messagesLoadedRef.current = true;
      }
    } catch {
      {
        const saved = await secureGetItem<ContactMessage[]>('npv_contact_messages', []);
        setMessages(saved);
      }
    } finally {
      setLoading(false);
    }
  }, [isPreviewMode, user?.role]);

  const lastIncomingMsgIdRef = useRef<string | null>(null);

  // 2. Load active customer chat thread messages (authenticated users only)
  const loadCurrentChatMessages = useCallback(async () => {
    if (!user || !activeThreadId) {
      setChatMessages([]);
      return;
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/chat/messages?threadId=${encodeURIComponent(activeThreadId)}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && Array.isArray(data.messages)) {
          const incomingMessages = data.messages.filter((m: ChatMessage) => m.senderRole !== 'user');
          const latestIncoming = incomingMessages[incomingMessages.length - 1];
          if (latestIncoming && latestIncoming.id !== lastIncomingMsgIdRef.current) {
            if (lastIncomingMsgIdRef.current !== null && !latestIncoming.readByUser) {
              playChatNotificationSound();
            }
            lastIncomingMsgIdRef.current = latestIncoming.id;
          }

          setChatMessages(data.messages);
          if (!localAuthMode && isPreviewMode) {
            await secureSetItem(
              `npv_chat_thread_${activeThreadId}`,
              data.messages,
              'persistent'
            );
          }
          return;
        }
      }
    } catch {
      // fallback to encrypted preview cache when offline
    }

    if (!localAuthMode && isPreviewMode) {
      const saved = await secureGetItem<ChatMessage[]>(
        `npv_chat_thread_${activeThreadId}`,
        [],
        'persistent'
      );
      setChatMessages(saved);
    } else {
      setChatMessages([]);
    }
  }, [activeThreadId, isPreviewMode, user]);

  // 3. Admin: Load all conversations silently (both admin and seller threads)
  const loadAdminConversations = useCallback(async () => {
    if (user?.role !== 'admin') return;
    if (!localAuthMode && isPreviewMode) {
      const previewConvos = await secureGetItem<ChatConversationSummary[]>(
        'npv_preview_admin_threads',
        [],
        'persistent'
      );
      setAdminConversations(Array.isArray(previewConvos) ? previewConvos : []);
      return;
    }
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/chat/admin/conversations', { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && Array.isArray(data.conversations)) {
          setAdminConversations(data.conversations);
          if (data.settings) setChatSettings(data.settings);
        }
      }
    } catch (e) {
      console.warn('Failed to load admin chat conversations:', e);
    }
  }, [user?.role, isPreviewMode]);

  // 4. Seller: Load only conversations directed to this seller
  const loadSellerConversations = useCallback(async () => {
    if (user?.role !== 'seller') return;
    try {
      const params = new URLSearchParams();
      if (user.uid) params.set('sellerId', user.uid);
      if (user.displayName) params.set('sellerName', user.displayName);
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/chat/seller/conversations?${params.toString()}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && Array.isArray(data.conversations)) {
          setSellerConversations(data.conversations);
        }
      }
    } catch (e) {
      console.warn('Failed to load seller chat conversations:', e);
    }
  }, [user?.role, user?.uid, user?.displayName]);

  // 5. Load Broadcast Announcements filtered by viewer role
  const loadBroadcastMessages = useCallback(async () => {
    const scopeParam =
      user?.role === 'admin'
        ? ''
        : user?.role === 'seller'
        ? 'sellers'
        : 'customers';
    

    try {
      const qs = scopeParam ? `?scope=${encodeURIComponent(scopeParam)}` : '';
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/chat/broadcasts${qs}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && Array.isArray(data.broadcasts)) {
          setBroadcastMessages(data.broadcasts);
          {
            await secureSetItem('npv_broadcast_messages', data.broadcasts, 'persistent');
          }
          return;
        }
      }
    } catch {
      // fallback below
    }

    if (!localAuthMode && isPreviewMode) {
      const saved = await secureGetItem<ChatMessage[]>('npv_broadcast_messages', []);
      setBroadcastMessages(
        saved.filter((m) => {
          if (scopeParam === 'sellers') return m.broadcastScope === 'sellers' || m.broadcastScope === 'all';
          if (scopeParam === 'customers') return m.broadcastScope === 'customers' || m.broadcastScope === 'all';
          return true;
        })
      );
    }
  }, [user?.role, isPreviewMode]);

  // Clear sensitive session messages when user logs out
  useEffect(() => {
    if (!user) {
      messagesLoadedRef.current = false;
      setMessages([]);
      setChatMessages([]);
      setAdminConversations([]);
      setSellerConversations([]);
    }
  }, [user]);

  // Run chat & inbox polling ONLY when a chat widget or admin/seller inbox is active
  useEffect(() => {
    if (!isChatPollingActive) return;

    loadChatSettings();
    loadCurrentChatMessages();
    loadBroadcastMessages();
    if (user?.role === 'admin') {
      loadMessages();
      loadAdminConversations();
    }
    if (user?.role === 'seller') {
      loadSellerConversations();
    }

    const interval = setInterval(() => {
      loadChatSettings();
      loadCurrentChatMessages();
      loadBroadcastMessages();
      if (user?.role === 'admin') loadAdminConversations();
      if (user?.role === 'seller') loadSellerConversations();
    }, 8000);
    return () => clearInterval(interval);
  }, [
    isChatPollingActive,
    loadMessages,
    loadChatSettings,
    loadCurrentChatMessages,
    loadBroadcastMessages,
    loadAdminConversations,
    loadSellerConversations,
    user?.role,
  ]);

  const saveMessagesState = (newList: ContactMessage[]) => {
    setMessages(newList);
    if (!localAuthMode && isPreviewMode) {
      void secureSetItem('npv_contact_messages', newList, 'persistent');
    }
  };

  // Send a traditional contact message
  const sendMessage = async (data: {
    name: string;
    phone: string;
    email: string;
    message: string;
    type?: 'contact' | 'price_inquiry';
    productRef?: any;
  }) => {
    if (user?.isSuspended) {
      throw new Error(
        user.banReason?.trim()
          ? `حساب کاربری شما مسدود شده است و امکان ارسال پیام ندارید. دلیل: ${user.banReason.trim()}`
          : 'حساب کاربری شما مسدود شده است و امکان ارسال پیام ندارید.'
      );
    }

    if (localAuthMode) {
      const result = await localContactRequest('', 'POST', data);
      setMessages(current => [localContactMessage(result.message), ...current]);
      return;
    }

    const newMsg: ContactMessage = {
      id: 'msg-' + Math.random().toString(36).substring(2, 9),
      userId: user?.uid || 'guest',
      userName: user?.displayName || data.name.trim() || 'کاربر مهمان',
      userEmail: user?.email || data.email.trim() || 'guest@dotvisionx.com',
      senderName: data.name.trim() || user?.displayName || 'کاربر',
      senderPhone: data.phone.trim(),
      senderEmail: data.email.trim() || user?.email || '',
      message: data.message.trim(),
      createdAt: Date.now(),
      status: 'unread',
      type: data.type || 'contact',
      productRef: data.productRef,
    };

    const updated = [newMsg, ...messages];
    saveMessagesState(updated);

    sendChatMessage(
      newMsg.message,
      data.type === 'price_inquiry' ? 'price_inquiry' : 'chat',
      data.productRef,
      undefined,
      { targetRole: 'admin' }
    ).catch(() => {});

    

    logServerEvent({
      category: 'chat',
      action: 'CONTACT_MESSAGE_SENT',
      message: `ثبت پیام تماس (${newMsg.type || 'contact'}) توسط ${newMsg.senderName}`,
      actorId: newMsg.userId,
      actorName: newMsg.senderName,
      targetId: newMsg.id,
      targetType: 'contact_message',
    });
  };

  // Send a message inside the live chat widget (authenticated users only)
  const sendChatMessage = async (
    text: string,
    type: 'chat' | 'price_inquiry' = 'chat',
    productRef?: any,
    attachmentUrl?: string,
    overrideTarget?: CustomerChatTarget
  ): Promise<ChatMessage | null> => {
    if (!user) {
      throw new Error('برای ارسال پیام در چت ابتدا وارد حساب کاربری شوید.');
    }
    if (user.isSuspended) {
      throw new Error(
        user.banReason?.trim()
          ? `حساب کاربری شما مسدود شده است و امکان ارسال پیام ندارید. دلیل: ${user.banReason.trim()}`
          : 'حساب کاربری شما مسدود شده است و امکان ارسال پیام ندارید.'
      );
    }

    const chosenTarget = overrideTarget || customerChatTarget;
    const effectiveTargetRole: 'admin' | 'seller' =
      chosenTarget.targetRole === 'seller' && canSellerDirectChat(chosenTarget.sellerId)
        ? 'seller'
        : 'admin';
    const targetThreadId =
      effectiveTargetRole === 'seller'
        ? `${user.uid}__seller__${chosenTarget.sellerId}`
        : user.uid;

    const now = Date.now();
    const attachmentExpiresAt = attachmentUrl ? now + 7 * 24 * 60 * 60 * 1000 : undefined;

    const payload = {
      threadId: targetThreadId,
      userId: user.uid,
      userName: user.displayName || 'کاربر',
      userEmail: user.email || '',
      text: text.trim(),
      type,
      productRef,
      attachmentUrl,
      targetRole: effectiveTargetRole,
      sellerId: effectiveTargetRole === 'seller' ? chosenTarget.sellerId : undefined,
      sellerName: effectiveTargetRole === 'seller' ? chosenTarget.sellerName : undefined,
      sellerAllowDirectChat: effectiveTargetRole === 'seller',
      userSuspended: Boolean(user.isSuspended),
    };

    const optimisticMsg: ChatMessage = {
      id: `chat-${now}-${Math.random().toString(36).substring(2, 6)}`,
      threadId: targetThreadId,
      userId: payload.userId,
      userName: payload.userName,
      userEmail: payload.userEmail,
      senderRole: 'user',
      senderName: payload.userName,
      targetRole: effectiveTargetRole,
      sellerId: payload.sellerId,
      sellerName: payload.sellerName,
      text: payload.text,
      type,
      productRef,
      attachmentUrl,
      attachmentExpiresAt,
      createdAt: now,
      readByAdmin: false,
      readByUser: true,
      readBySeller: false,
    };

    if (targetThreadId === activeThreadId) {
      const updated = [...chatMessages, optimisticMsg];
      setChatMessages(updated);
      if (!localAuthMode && isPreviewMode) {
        void secureSetItem(`npv_chat_thread_${targetThreadId}`, updated, 'persistent');
      }
    }

    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/chat/messages', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'ارسال پیام ناموفق بود.');
      }
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && data.message) {
          if (targetThreadId === activeThreadId) loadCurrentChatMessages();
          return data.message;
        }
      }
    } catch (err: any) {
      setChatMessages(current => current.filter(message => message.id !== optimisticMsg.id));
      throw err;
    }

    setChatMessages(current => current.filter(message => message.id !== optimisticMsg.id));
    throw new Error('ارسال پیام ناموفق بود.');
  };

  // Send Price Inquiry respecting per-seller direct chat permission
  const sendPriceInquiry = async (product: {
    id: string;
    title: string;
    sellerName?: string;
    sellerId?: string;
    imageUrl?: string;
  }): Promise<boolean> => {
    if (!user || user.isSuspended) return false;
    const text = `درخواست استعلام اصالت و قیمت برای اثر «${product.title}» (${
      product.sellerName ? `نگارخانه ${product.sellerName}` : 'شناسه اثر: ' + product.id
    })`;

    const routeToSeller = canSellerDirectChat(product.sellerId);
    const routingTarget: CustomerChatTarget = routeToSeller
      ? { targetRole: 'seller', sellerId: product.sellerId, sellerName: product.sellerName }
      : { targetRole: 'admin' };

    try {
      await sendChatMessage(text, 'price_inquiry', product, undefined, routingTarget);
      if (routeToSeller) {
        setCustomerChatTargetState(routingTarget);
      }

      // Forward to Admin Contact Messages inbox when routing goes to Admin or CC to Admin is enabled
      if (!routeToSeller || chatSettings.ccSellerChatsToAdmin) {
        const inquiryContactMsg: ContactMessage = {
          id: `inquiry-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          userId: user?.uid || baseUserId,
          userName: user?.displayName || 'مجموعه‌دار',
          userEmail: user?.email || 'inquiry@dotvisionx.com',
          senderName: user?.displayName || 'مجموعه‌دار',
          senderPhone: '',
          senderEmail: user?.email || '',
          message: text,
          createdAt: Date.now(),
          status: 'unread',
          type: 'price_inquiry',
          productRef: product,
        };

        if (localAuthMode) {
          const result = await localContactRequest('', 'POST', { name: inquiryContactMsg.senderName, phone: '', email: inquiryContactMsg.senderEmail, message: text, type: 'price_inquiry', productRef: product });
          setMessages(current => [localContactMessage(result.message), ...current]);
          return true;
        }
        const updated = [inquiryContactMsg, ...messages];
        saveMessagesState(updated);

        
      }

      return true;
    } catch (err) {
      console.error('Failed to send price inquiry:', err);
      return false;
    }
  };

  // Admin sends reply back to user in any chat thread
  const sendAdminReply = async (
    threadId: string,
    replyText: string,
    attachmentUrl?: string
  ): Promise<boolean> => {
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/chat/admin/reply', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          threadId,
          text: replyText,
          attachmentUrl,
          adminName: user?.displayName || 'کیوریتور و پشتیبانی گالری dotVisionX',
        }),
      });

      if (res.ok) {
        if (threadId === activeThreadId) {
          loadCurrentChatMessages();
        }
        loadAdminConversations();
        return true;
      }
    } catch (err) {
      console.error('Failed to send admin reply:', err);
    }
    return false;
  };

  // Admin initiates direct support message to a specific customer
  const sendAdminDirectMessage = async ({
    targetUserId,
    targetUserName,
    targetUserEmail,
    text,
  }: {
    targetUserId: string;
    targetUserName?: string;
    targetUserEmail?: string;
    text: string;
  }): Promise<boolean> => {
    if (!targetUserId || !text.trim() || user?.role !== 'admin') return false;
    if (!localAuthMode && isPreviewMode) {
      const now = Date.now();
      const directMsg: ChatMessage = {
        id: `chat-${now}-${Math.random().toString(36).substring(2, 6)}`,
        threadId: targetUserId,
        userId: targetUserId,
        userName: (targetUserName || 'کاربر').trim(),
        userEmail: (targetUserEmail || '').trim(),
        senderRole: 'admin',
        senderName: user.displayName || 'کیوریتور و پشتیبانی گالری dotVisionX',
        targetRole: 'admin',
        text: text.trim().slice(0, 4000),
        type: 'chat',
        createdAt: now,
        readByAdmin: true,
        readByUser: false,
        readBySeller: false,
      };
      const existingMsgs = await secureGetItem<ChatMessage[]>(
        `npv_chat_thread_${targetUserId}`,
        [],
        'persistent'
      );
      const nextMsgs = [...(Array.isArray(existingMsgs) ? existingMsgs : []), directMsg];
      await secureSetItem(`npv_chat_thread_${targetUserId}`, nextMsgs, 'persistent');

      const existingConvos = await secureGetItem<ChatConversationSummary[]>(
        'npv_preview_admin_threads',
        [],
        'persistent'
      );
      const filteredConvos = (Array.isArray(existingConvos) ? existingConvos : []).filter(
        (c) => c.threadId !== targetUserId
      );
      const summary: ChatConversationSummary = {
        threadId: targetUserId,
        userId: targetUserId,
        userName: directMsg.userName,
        userEmail: directMsg.userEmail || '',
        targetRole: 'admin',
        lastMessage: directMsg,
        unreadByAdminCount: 0,
        unreadBySellerCount: 0,
        totalMessages: nextMsgs.length,
        hasPriceInquiry: false,
        routedToAdmin: true,
      };
      const nextConvos = [summary, ...filteredConvos];
      await secureSetItem('npv_preview_admin_threads', nextConvos, 'persistent');
      setAdminConversations(nextConvos);
      if (targetUserId === activeThreadId) {
        setChatMessages(nextMsgs);
      }
      return true;
    }

    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/chat/admin/reply', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          threadId: targetUserId,
          text: text.trim(),
          targetUserName,
          targetUserEmail,
          adminName: user?.displayName || 'کیوریتور و پشتیبانی گالری dotVisionX',
        }),
      });
      if (res.ok) {
        loadAdminConversations();
        return true;
      }
    } catch (err) {
      console.error('Failed to send admin direct message:', err);
    }
    return false;
  };

  // Admin sends targeted broadcast announcement ('sellers' | 'customers' | 'all')
  const sendAdminBroadcast = async ({
    scope,
    title,
    text,
  }: {
    scope: BroadcastScope;
    title?: string;
    text: string;
  }): Promise<ChatMessage | null> => {
    if (!text.trim()) return null;
    
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/chat/admin/broadcast', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          scope,
          title: title?.trim() || undefined,
          text: text.trim(),
          adminId: user?.uid,
          adminName: user?.displayName || 'کیوریتور و پشتیبانی گالری dotVisionX',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const created: ChatMessage | undefined = data?.broadcast;
        if (created) {
          await loadBroadcastMessages();
          return created;
        }
      }
    } catch (err) {
      console.error('Failed to send admin broadcast:', err);
    }
    return null;
  };

  const markBroadcastsSeen = useCallback(() => {
    const now = Date.now();
    setBroadcastSeenAt(now);
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(seenStorageKey, String(now));
      }
    } catch {}
  }, [seenStorageKey]);

  // Seller sends reply to a customer thread assigned to their store
  const sendSellerReply = async (
    threadId: string,
    replyText: string,
    attachmentUrl?: string
  ): Promise<boolean> => {
    if (!user || user.role !== 'seller' || user.isSuspended || !user.allowDirectChat) return false;
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/chat/seller/reply', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          threadId,
          text: replyText,
          attachmentUrl,
          sellerId: user.uid,
          sellerName: user.displayName || 'نگارخانه / هنرمند همکار',
          sellerAllowDirectChat: Boolean(user.allowDirectChat),
        }),
      });

      if (res.ok) {
        loadSellerConversations();
        return true;
      }
    } catch (err) {
      console.error('Failed to send seller reply:', err);
    }
    return false;
  };

  // Admin replies to contact message
  const replyToMessage = async (id: string, replyText: string) => {
    const target = messages.find((m) => m.id === id);
    if (localAuthMode) await localContactRequest(`/${encodeURIComponent(id)}`, 'POST', { status: 'replied', reply: replyText });
    const updated = messages.map((m) =>
      m.id === id
        ? { ...m, status: 'replied' as const, reply: replyText, repliedAt: Date.now() }
        : m
    );
    saveMessagesState(updated);

    if (target?.userId) {
      sendAdminReply(target.userId, replyText).catch(() => {});
    }

    

    logServerEvent({
      category: 'admin',
      action: 'CONTACT_MESSAGE_REPLIED',
      message: `پاسخ مدیریت به پیام ${target?.senderName || id}`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: id,
      targetType: 'contact_message',
    });
  };

  const markAsRead = async (id: string) => {
    if (localAuthMode) await localContactRequest(`/${encodeURIComponent(id)}`, 'POST', { status: 'read' });
    const updated = messages.map((m) => (m.id === id ? { ...m, status: 'read' as const } : m));
    saveMessagesState(updated);

    
  };

  const markChatAsRead = async (
    threadId: string,
    roleOverride?: 'admin' | 'seller' | 'user'
  ) => {
    const role = roleOverride || (user?.role === 'admin' ? 'admin' : user?.role === 'seller' ? 'seller' : 'user');
    try {
      const headers = await getAuthHeaders({ 'Content-Type': 'application/json' });
      await fetch('/api/chat/mark-read', {
        method: 'POST',
        headers,
        body: JSON.stringify({ threadId, role }),
      });
    } catch {}

    setChatMessages((prev) =>
      prev.map((m) =>
        m.threadId === threadId
          ? {
              ...m,
              ...(role === 'admin'
                ? { readByAdmin: true }
                : role === 'seller'
                ? { readBySeller: true }
                : { readByUser: true }),
            }
          : m
      )
    );
  };

  const deleteMessage = async (id: string) => {
    if (localAuthMode) await localContactRequest(`/${encodeURIComponent(id)}`, 'DELETE');
    const updated = messages.filter((m) => m.id !== id);
    saveMessagesState(updated);

    

    logServerEvent({
      level: 'warn',
      category: 'admin',
      action: 'CONTACT_MESSAGE_DELETED',
      message: `حذف پیام تماس ${id}`,
      actorId: user?.uid,
      actorName: user?.displayName,
      actorRole: user?.role,
      targetId: id,
      targetType: 'contact_message',
    });
  };

  const loadThreadMessages = async (
    threadId: string,
    viewerRole?: 'admin' | 'seller' | 'user'
  ): Promise<ChatMessage[]> => {
    if (!localAuthMode && isPreviewMode) {
      const cached = await secureGetItem<ChatMessage[]>(
        `npv_chat_thread_${threadId}`,
        [],
        'persistent'
      );
      return Array.isArray(cached) ? cached : [];
    }
    try {
      const effectiveViewer = viewerRole || (user?.role === 'admin' ? 'admin' : user?.role === 'seller' ? 'seller' : 'user');
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/chat/messages?threadId=${encodeURIComponent(threadId)}&viewerRole=${encodeURIComponent(effectiveViewer)}`,
        { headers }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && Array.isArray(data.messages)) {
          return data.messages;
        }
      }
    } catch {}
    return [];
  };

  const unreadCount = messages.filter((m) => m.status === 'unread').length;
  const unreadBroadcastCount = broadcastMessages.filter((b) => b.createdAt > broadcastSeenAt).length;
  const unreadUserChatCount = chatMessages.filter(
    (m) => m.senderRole !== 'user' && !m.readByUser
  ).length;
  const unreadAdminChatCount = adminConversations.reduce(
    (acc, c) => acc + c.unreadByAdminCount,
    0
  );
  const unreadSellerChatCount = sellerConversations.reduce(
    (acc, c) => acc + c.unreadBySellerCount,
    0
  );

  return (
    <ContactMessagesContext.Provider
      value={{
        messages,
        loading,
        loadMessages,
        registerChatActivity,
        sendMessage,
        markAsRead,
        deleteMessage,
        replyToMessage,
        unreadCount,

        chatSettings,
        updateChatSettings,
        canSellerDirectChat,

        chatMessages,
        chatLoading,
        customerChatTarget,
        setCustomerChatTarget,
        activeThreadId,
        sendChatMessage,
        sendPriceInquiry,
        unreadUserChatCount,

        adminConversations,
        sendAdminReply,
        sendAdminDirectMessage,
        unreadAdminChatCount,

        broadcastMessages,
        unreadBroadcastCount,
        markBroadcastsSeen,
        sendAdminBroadcast,

        sellerConversations,
        sendSellerReply,
        unreadSellerChatCount,

        loadThreadMessages,
        markChatAsRead,
      }}
    >
      {children}
    </ContactMessagesContext.Provider>
  );
};

export const useContactMessages = () => {
  const context = useContext(ContactMessagesContext);
  if (!context) {
    throw new Error('useContactMessages must be used within a ContactMessagesProvider');
  }
  return context;
};
