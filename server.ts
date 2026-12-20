import "dotenv/config";
import dotenv from "dotenv";
import express from "express";
import compression from "compression";
import path from "path";
import fs from "fs";
import dns from "node:dns/promises";
import net from "node:net";
import crypto from "node:crypto";
import { ZipArchive } from "archiver";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  clearAccountLoginLockout,
  localAuthEnabled,
  localAuthRouter,
  localPool,
  localSessionToken,
  setLocalSessionCookie,
} from "./backend/localAuthRoutes";
import {
  checkActorUploadPolicy,
  getTrustedClientIp,
  isOriginAllowed as isSharedOriginAllowed,
  isUnsafeSvgImage,
  parsePositiveIntEnv,
  resolveAppDataDir,
} from "./backend/securityHelpers";
import {
  anonymizeIp,
  getCurrentRequestId,
  logger,
  requestContextMiddleware,
} from "./backend/logger";
import {
  activateLocalEmailAccount,
  changeLocalEmail,
  changeLocalPassword,
  findOrCreatePhoneOtpUser,
  getAllowedAdminEmail,
  hasLocalPassword,
  isAdminEmailAuthorized,
  issueLocalSession,
  markLocalEmailVerified,
  registerLocalAccount,
  resetLocalPasswordByEmail,
  resolveLocalSession,
  verifyLocalUserPassword,
} from "./backend/localAuth";
import { localCategoriesRouter } from "./backend/localCategories";
import { localCatalogRouter } from "./backend/localCatalog";
import { localStorageRouter } from "./backend/localStorage";
import { localOrdersRouter } from "./backend/localOrders";
import { localReviewsRouter } from "./backend/localReviews";
import { localAddressesRouter } from "./backend/localAddresses";
import { localCouponsRouter } from "./backend/localCoupons";
import { localQuestionsRouter } from "./backend/localQuestions";
import {
  createSupabaseSignedUpload,
  deleteSupabaseObjectByUrl,
  extractSupabaseObjectPathFromPublicUrl,
  getSupabaseStorageConfig,
  uploadBufferToSupabase,
} from "./backend/supabaseStorage";
import { optimizeUploadedImageBuffer, isStrictGlbBinary } from "./backend/imageOptimizer";
import { exhibitionsRouter } from "./backend/exhibitions";
import { DEFAULT_EXHIBITION_CONFIG } from "./src/utils/exhibitionRules";
import { buildCatalogProductsEtag, isIfNoneMatchHit } from "./backend/cacheHelpers";
import {
  dispatchTransactionalEmail,
  getEmailFromAddress,
  hasEmailSenderConfigured,
  normalizeEmailAddress,
} from "./backend/emailService";
import { storePath, productPath } from "./src/utils/productPath";
import { isProductPubliclyVisible } from "./src/utils/productVisibility";
import {
  buildContentSecurityPolicy,
  buildEntityKey,
  buildRobotsTxt,
  buildSitemapXml,
  injectSsrIntoHtml,
  resolveSsrRoute,
  type ReviewStatsSummary,
  type SeoOverrideRecord,
  type SitemapArticleInput,
} from "./backend/seoSsr";
import type { CategoryDefinition, ProductItem, UserProfile } from "./src/types/database";
import {
  mergeSiteSettings,
  sanitizeSafeAssetUrl,
  sanitizeSiteSettings,
} from "./src/utils/siteSettings";
import { registerSiteSettingsRoutes } from "./backend/siteSettingsRoutes";
import {
  ensureVisitorLogsTable,
  queryVisitorAnalytics,
  recordVisitorLog,
} from "./backend/visitorAnalytics";

if (fs.existsSync(path.join(process.cwd(), ".env.local"))) {
  dotenv.config({ path: path.join(process.cwd(), ".env.local") });
}

function resolveGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.API_KEY ||
    ""
  ).trim();
}

const app = express();
app.disable("x-powered-by");
app.set(
  "trust proxy",
  process.env.TRUST_PROXY_IP ||
    (process.env.TRUST_PROXY === "0" ? false : 1)
);
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_SEO_MODEL = (process.env.GEMINI_SEO_MODEL || "").trim() || "gemini-4-hydrogen";
const GEMINI_BASE_URL = (process.env.GEMINI_BASE_URL || "").trim().replace(/\/+$/, "");

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(GEMINI_BASE_URL ? { baseUrl: GEMINI_BASE_URL } : {}),
      headers: { "User-Agent": "aistudio-build" },
    },
  });
}

const PUBLIC_SITE_URL = (process.env.PUBLIC_SITE_URL || "").trim().replace(/\/+$/, "");
const SEO_SITE_NAME_FA = (process.env.SEO_SITE_NAME_FA || "").trim() || "dotVisionX";
const SEO_SITE_NAME_EN = (process.env.SEO_SITE_NAME_EN || "").trim() || "dotVisionX";
const DATA_DIR = resolveAppDataDir(localAuthEnabled);
if (process.env.APP_DATA_DIR || process.env.VERCEL || localAuthEnabled) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (err) {
    logger.warn("system.data_dir_mkdir_failed", "Non-fatal error ensuring data directory exists", err, { dataDir: DATA_DIR });
  }
}

// ==========================================
// Phase D.1: AES-256-GCM Encrypted Disk Persistence
// ==========================================
interface EncryptedDiskEnvelope {
  __npv_enc: "aes-256-gcm";
  v: 1;
  iv: string;
  tag: string;
  ct: string;
}

let hasWarnedMissingDiskKey = false;
function getDiskEncryptionKey(): Buffer {
  const configured = (process.env.APP_DATA_ENCRYPTION_KEY || "").trim();
  if (configured) {
    if (/^[0-9a-f]{64}$/i.test(configured)) {
      return Buffer.from(configured, "hex");
    }
    return crypto.createHash("sha256").update(configured).digest();
  }
  if (process.env.NODE_ENV === "production" && !hasWarnedMissingDiskKey) {
    hasWarnedMissingDiskKey = true;
    console.warn(
      "[Security Warning] APP_DATA_ENCRYPTION_KEY is not configured. Deriving fallback disk key; set a dedicated 32-byte APP_DATA_ENCRYPTION_KEY in .env."
    );
  }
  const fallbackSeed =
    (process.env.OTP_HASH_SECRET || "").trim() ||
    `${path.resolve(process.cwd())}:npv-disk-encryption-dev-v1`;
  return crypto.createHash("sha256").update(fallbackSeed).digest();
}

function buildEncryptedJsonPayload(data: unknown): string {
  const key = getDiskEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope: EncryptedDiskEnvelope = {
    __npv_enc: "aes-256-gcm",
    v: 1,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ct: encrypted.toString("base64"),
  };
  return JSON.stringify(envelope, null, 2);
}

function writeEncryptedJsonFile(filePath: string, data: unknown): void {
  const serialized = buildEncryptedJsonPayload(data);
  try {
    fs.writeFileSync(filePath, serialized, { encoding: "utf-8", mode: 0o600 });
  } catch (err) {
    logger.warn("disk.write_failed", `Skipping sync write for ${path.basename(filePath)}`, err);
  }
}

async function writeEncryptedJsonFileAsync(filePath: string, data: unknown): Promise<void> {
  const serialized = buildEncryptedJsonPayload(data);
  const tempPath = `${filePath}.tmp-${process.pid}-${crypto.randomUUID()}`;
  try {
    await fs.promises.writeFile(tempPath, serialized, { encoding: "utf-8", mode: 0o600 });
    await fs.promises.rename(tempPath, filePath);
  } catch (err) {
    await fs.promises.rm(tempPath, { force: true }).catch(() => {});
    logger.warn("disk.async_write_failed", `Skipping async write for ${path.basename(filePath)}`, err);
  }
}

function readEncryptedJsonFile<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  const raw = fs.readFileSync(filePath, "utf-8").trim();
  if (!raw) return fallback;
  const parsed = JSON.parse(raw);

  if (
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    parsed.__npv_enc === "aes-256-gcm" &&
    typeof parsed.iv === "string" &&
    typeof parsed.tag === "string" &&
    typeof parsed.ct === "string"
  ) {
    const key = getDiskEncryptionKey();
    const iv = Buffer.from(parsed.iv, "base64");
    const tag = Buffer.from(parsed.tag, "base64");
    const ct = Buffer.from(parsed.ct, "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
    return JSON.parse(decrypted) as T;
  }

  // Legacy plaintext JSON detected: automatically re-encrypt on disk on first read
  try {
    writeEncryptedJsonFile(filePath, parsed);
  } catch (err) {
    console.warn(`[Disk Encryption] Failed to auto-upgrade plaintext file ${path.basename(filePath)}:`, err);
  }
  return parsed as T;
}

// Magazine Articles Database File Persistence
const ARTICLES_FILE = path.join(DATA_DIR, "articles-db.json");

const INITIAL_SERVER_ARTICLES = [
  {
    id: 'art-1',
    titleFa: 'راهنمای کامل پیش‌نمایش آثار هنری روی دیوار و کف با واقعیت افزوده (AR)',
    titleEn: 'Complete Guide to Artworks & Wall Pieces in AR',
    slug: 'guide-artwork-spatial-ar',
    categoryFa: 'کیوریشن و چیدمان هنر',
    readTimeFa: '۵ دقیقه مطالعه',
    targetKeywords: ['واقعیت افزوده هنر', 'پیش‌نمایش تابلو روی دیوار', 'مقیاس واقعی اثر هنری', 'گالری آنلاین dotVisionX'],
    seoScore: 99,
    estimatedMonthlyTraffic: 4200,
    summaryFa: 'چگونه پیش از انتخاب اثر هنری یا دیوارکوب، ابعاد دقیق، نورپردازی و بافت آن را با دوربین موبایل در فضای خودتان ببینید؟',
    contentFa: `انتخاب یک اثر هنری برای فضای زندگی یا کار نیازمند دیدن تناسب ابعاد، رنگ و نور در محیط واقعی است. با فناوری واقعیت افزوده (AR) و استودیوی سه‌بعدی dotVisionX، بدون حدس زدن نتیجه می‌توانید اثر را در فضای خود تجربه کنید.\n\n### ۱. سنجش دقیق ابعاد با مقیاس سانتی‌متری\nاستودیوی نمایش dotVisionX به شما اجازه می‌دهد ابعاد فیزیکی هر تابلو یا اثر بافت‌دار را با دقت میلی‌متری در فضا بسنجید.\n\n### ۲. آزمایش نور گالری در روز، غروب و شب\nیکی از قابلیت‌های منحصربه‌فرد dotVisionX، تغییر نورپردازی نمایشگاهی از روشنایی روز به غروب و شب است تا بازتاب رنگ‌دانه‌ها و بافت اثر به‌درستی دیده شود.\n\n### ۳. پیش‌نمایش زنده با دوربین موبایل\nبا انتخاب گزینه نمایش در فضا (AR)، می‌توانید اثر مورد نظر را مستقیماً روی دیوار یا کف محیط خود قرار داده و تصویر نهایی را با دوستان یا معماران به اشتراک بگذارید.`,
    author: 'تیم تحریریه گالری dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۱۵',
    coverImage: 'https://images.unsplash.com/photo-1577720643272-265f09367456?q=80&w=1200&auto=format&fit=crop',
    isAiGenerated: false
  },
  {
    id: 'art-2',
    titleFa: 'چگونه آثار هنر کف و تابلوهای دست‌بافت را برای فضای معاصر انتخاب کنیم؟',
    titleEn: 'Curating Contemporary Floor Art and Handwoven Tapestries',
    slug: 'curating-floor-art-contemporary-space',
    categoryFa: 'مجموعه‌داری و هنر',
    readTimeFa: '۴ دقیقه مطالعه',
    targetKeywords: ['هنر کف معاصر', 'تابلو هنری دست‌بافت', 'چیدمان گالری در خانه', 'انتخاب اثر کلکسیونی'],
    seoScore: 97,
    estimatedMonthlyTraffic: 3800,
    summaryFa: 'اصول کیوریشن، تناسب رنگ و انتخاب ابعاد آثار هنری کف و دیواری در فضاهای مینیمال و مدرن.',
    contentFa: `آثار هنر کف و بافت‌های دست‌ساز نقطه کانونی هر معماری معاصر هستند. هماهنگی پالت رنگی اثر با مبلمان و نور محیط، جان تازه‌ای به فضا می‌بخشد.\n\n### نکات کیوریتورهای گالری:\n• ایجاد حاشیه تنفس بصری در پیرامون اثر برای دیده‌شدن قاب و نقوش مرکزی.\n• انتخاب میان آثار ترنج‌محور برای تمرکز فضا یا آثار انتزاعی و افشان برای وسعت‌بخشی بصری.\n• استفاده از مقایسه آتلیه‌ای dotVisionX برای سنجش هم‌زمان چند اثر از هنرمندان مختلف پیش از تصمیم نهایی.`,
    author: 'تیم تحریریه گالری dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۱۸',
    coverImage: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?q=80&w=1200&auto=format&fit=crop',
    isAiGenerated: false
  },
  {
    id: 'art-3',
    titleFa: 'نقش دیوارنگاره‌ها و آثار میکس‌مدیا در هویت‌بخشی به معماری داخلی',
    titleEn: 'Murals & Mixed-Media Artworks in Modern Architecture',
    slug: 'murals-mixed-media-architecture',
    categoryFa: 'هنر و معماری',
    readTimeFa: '۶ دقیقه مطالعه',
    targetKeywords: ['دیوارنگاره هنری', 'تابلو میکس مدیا', 'گالری هنر مدرن', 'استودیو سه بعدی dotVisionX'],
    seoScore: 96,
    estimatedMonthlyTraffic: 2900,
    summaryFa: 'بررسی تاثیر بافت‌های برجسته، سنگ‌نگاره و آثار دیواری معاصر در فضاهای گالری و مسکونی.',
    contentFa: `دیوارنگاره‌ها و آثار میکس‌مدیا با ترکیب بافت، عمق و نور، دیوارهای ساده را به روایت‌های زنده هنری تبدیل می‌کنند.\n\n### ویژگی‌های کلیدی:\n• اصالت بافت و جزئیات لمس‌پذیر در مقیاس بزرگ\n• شبیه‌سازی بازتاب نور روی سطوح مات و برنز در استودیوی dotVisionX\n• قابلیت مشاهده ابعاد واقعی و هماهنگی با سایر آثار کلکسیون`,
    author: 'تیم تحریریه گالری dotVisionX',
    publishedAt: '۱۴۰۳/۰۵/۲۰',
    coverImage: 'https://images.unsplash.com/photo-1547891654-e66ed7ebb968?q=80&w=1200&auto=format&fit=crop',
    isAiGenerated: false
  }
];

function loadArticlesFromDisk() {
  try {
    if (fs.existsSync(ARTICLES_FILE)) {
      const raw = fs.readFileSync(ARTICLES_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn("Error reading articles database from disk:", e);
  }
  return INITIAL_SERVER_ARTICLES;
}

function saveArticlesToDisk(articles: any[]) {
  try {
    fs.writeFileSync(ARTICLES_FILE, JSON.stringify(articles, null, 2), "utf-8");
  } catch (e) {
    console.warn("Error saving articles database to disk:", e);
  }
}

let magazineArticlesDb = loadArticlesFromDisk();

// Chat & Price Inquiries Database Persistence
const CHAT_FILE = path.join(DATA_DIR, "chat-db.json");
const CHAT_SETTINGS_FILE = path.join(DATA_DIR, "chat-settings.json");

interface ServerChatSettings {
  allowSellerChat?: boolean;
  ccSellerChatsToAdmin: boolean;
  sellerDirectChatMap?: Record<string, boolean>;
  suspendedUsersMap?: Record<string, { isSuspended: boolean; banReason?: string }>;
  updatedAt: number;
}

const DEFAULT_CHAT_SETTINGS: ServerChatSettings = {
  ccSellerChatsToAdmin: true,
  sellerDirectChatMap: {},
  suspendedUsersMap: {},
  updatedAt: Date.now()
};

function loadChatSettingsFromDisk(): ServerChatSettings {
  try {
    const parsed = readEncryptedJsonFile<any>(CHAT_SETTINGS_FILE, null);
    if (parsed && typeof parsed === "object") {
      return {
        ccSellerChatsToAdmin: typeof parsed.ccSellerChatsToAdmin === "boolean" ? parsed.ccSellerChatsToAdmin : true,
        sellerDirectChatMap:
          parsed.sellerDirectChatMap && typeof parsed.sellerDirectChatMap === "object"
            ? parsed.sellerDirectChatMap
            : {},
        suspendedUsersMap:
          parsed.suspendedUsersMap && typeof parsed.suspendedUsersMap === "object"
            ? parsed.suspendedUsersMap
            : {},
        updatedAt: Number(parsed.updatedAt || Date.now())
      };
    }
  } catch (e) {
    console.warn("Error reading chat settings from disk:", e);
  }
  return { ...DEFAULT_CHAT_SETTINGS };
}

function saveChatSettingsToDisk(settings: ServerChatSettings) {
  try {
    writeEncryptedJsonFile(CHAT_SETTINGS_FILE, settings);
  } catch (e) {
    console.warn("Error saving chat settings to disk:", e);
  }
}

let chatSettingsDb: ServerChatSettings = loadChatSettingsFromDisk();

const CHAT_ATTACHMENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CHAT_ATTACHMENT_MAX_BYTES = 1024 * 1024;
const SAFE_MEDIA_URL_RE = /^\/media\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp))$/i;

interface ServerChatMessage {
  id: string;
  threadId: string;
  userId: string;
  userName: string;
  userEmail?: string;
  senderRole: "user" | "seller" | "admin";
  senderName: string;
  targetRole?: "admin" | "seller";
  sellerId?: string;
  sellerName?: string;
  routedToAdmin?: boolean;
  text: string;
  type?: "chat" | "price_inquiry";
  broadcastScope?: "sellers" | "customers" | "all";
  broadcastTitle?: string;
  productRef?: {
    id: string;
    title: string;
    sellerName?: string;
    sellerId?: string;
    imageUrl?: string;
  };
  attachmentUrl?: string;
  attachmentExpiresAt?: number;
  createdAt: number;
  readByAdmin: boolean;
  readByUser: boolean;
  readBySeller?: boolean;
}

function loadChatFromDisk(): ServerChatMessage[] {
  try {
    const parsed = readEncryptedJsonFile<any>(CHAT_FILE, []);
    if (Array.isArray(parsed)) {
      return parsed.map((m: any) => ({
        ...m,
        targetRole: m.targetRole || (m.productRef?.sellerId && m.threadId?.includes("__seller__") ? "seller" : "admin"),
        readBySeller: typeof m.readBySeller === "boolean" ? m.readBySeller : false
      }));
    }
  } catch (e) {
    console.warn("Error reading chat database from disk:", e);
  }
  return [];
}

function saveChatToDisk(messages: ServerChatMessage[]) {
  try {
    writeEncryptedJsonFile(CHAT_FILE, messages);
  } catch (e) {
    console.warn("Error saving chat database to disk:", e);
  }
}

let chatMessagesDb: ServerChatMessage[] = loadChatFromDisk();

function globalChatMessages(): ServerChatMessage[] { return chatMessagesDb; }
function globalChatSettings(): ServerChatSettings { return chatSettingsDb; }

function sanitizeMessageForNonAdmin(msg: ServerChatMessage) {
  const { routedToAdmin: _r, readByAdmin: _ra, ...safe } = msg;
  return safe;
}

// ==========================================
// Server-Side Audit & Activity Logs Persistence
// ==========================================
const SERVER_LOGS_FILE = path.join(DATA_DIR, "server-logs.json");
const MAX_SERVER_LOGS = 2000;

interface ServerAuditLogEntry {
  id: string;
  createdAt: number;
  isoTimestamp: string;
  requestId?: string;
  level: "info" | "warn" | "error";
  category: "auth" | "catalog" | "admin" | "chat" | "storage" | "order" | "review" | "system";
  action: string;
  message: string;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  targetId?: string;
  targetType?: string;
  durationMs?: number;
  ip?: string;
  metadata?: Record<string, any>;
}

function loadServerLogsFromDisk(): ServerAuditLogEntry[] {
  try {
    const parsed = readEncryptedJsonFile<any>(SERVER_LOGS_FILE, []);
    if (Array.isArray(parsed)) {
      return parsed.slice(0, MAX_SERVER_LOGS);
    }
  } catch (e) {
    logger.warn("logs.disk_read_failed", "Error reading server logs from disk", e);
  }
  return [];
}

let serverLogsDb: ServerAuditLogEntry[] = loadServerLogsFromDisk();
let serverLogDirty = false;
let serverLogFlushTimer: ReturnType<typeof setTimeout> | null = null;
let serverLogFlushChain: Promise<void> = Promise.resolve();

function flushServerLogsSync(): void {
  if (serverLogFlushTimer) {
    clearTimeout(serverLogFlushTimer);
    serverLogFlushTimer = null;
  }
  if (!serverLogDirty) return;
  serverLogDirty = false;
  try {
    writeEncryptedJsonFile(SERVER_LOGS_FILE, serverLogsDb.slice(0, MAX_SERVER_LOGS));
  } catch (e) {
    logger.warn("logs.disk_sync_flush_failed", "Error flushing server logs synchronously", e);
  }
}

function scheduleServerLogsFlush(): void {
  serverLogDirty = true;
  if (serverLogFlushTimer) return;
  serverLogFlushTimer = setTimeout(() => {
    serverLogFlushTimer = null;
    if (!serverLogDirty) return;
    serverLogDirty = false;
    const snapshot = serverLogsDb.slice(0, MAX_SERVER_LOGS);
    serverLogFlushChain = serverLogFlushChain
      .then(() => writeEncryptedJsonFileAsync(SERVER_LOGS_FILE, snapshot))
      .catch((e) => {
        logger.warn("logs.disk_async_flush_failed", "Error flushing server logs asynchronously", e);
      });
  }, 150);
  if (typeof serverLogFlushTimer.unref === "function") {
    serverLogFlushTimer.unref();
  }
}

function appendServerLog(
  entry: Omit<ServerAuditLogEntry, "id" | "createdAt" | "isoTimestamp">,
  req?: express.Request
): ServerAuditLogEntry {
  const now = Date.now();
  const reqWithId = req as (express.Request & { requestId?: string }) | undefined;
  const rawIp = req ? getTrustedClientIp(req) : undefined;
  const fullEntry: ServerAuditLogEntry = {
    id: `srvlog-${now}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: now,
    isoTimestamp: new Date(now).toISOString(),
    requestId: reqWithId?.requestId || getCurrentRequestId(),
    ip: anonymizeIp(rawIp),
    ...entry,
  };
  serverLogsDb = [fullEntry, ...serverLogsDb].slice(0, MAX_SERVER_LOGS);
  scheduleServerLogsFlush();
  return fullEntry;
}


  // ==========================================
  // Phase B: Request Context, Security Headers, Controlled CORS, Rate Limiter, SSRF Guard & Auth Middlewares
  // ==========================================

  app.use(requestContextMiddleware);
  app.use(compression());

  // 1) HTTP Security Headers Middleware (AI Studio & production iframe-compatible)
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), payment=(), usb=()");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    if (localAuthEnabled) {
      const host = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim().toLowerCase();
      const isAiStudioPreviewHost =
        host.endsWith(".run.app") || host.endsWith(".usercontent.goog") || host.includes("localhost") || host.startsWith("127.0.0.1");
      if (!isAiStudioPreviewHost) {
        res.setHeader("X-Frame-Options", "SAMEORIGIN");
      }
      const isHttps = req.secure || (req.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase() === "https";
      if (isHttps) res.setHeader("Strict-Transport-Security", "max-age=15552000");
    }
    next();
  });

  // 2) Controlled CORS Middleware (single shared source of truth with localAuthRoutes)
  function isOriginAllowed(req: express.Request, origin: string): boolean {
    return isSharedOriginAllowed(req, origin, localAuthEnabled);
  }

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    res.setHeader("Vary", "Origin");
    if (origin) {
      if (isOriginAllowed(req, origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS, DELETE, PUT, PATCH");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, X-Chunk-Sha256");
        res.setHeader("Access-Control-Max-Age", "600");
      } else if (req.method === "OPTIONS") {
        return res.status(403).json({ error: "Origin not allowed by CORS policy" });
      }
    }
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    next();
  });

  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.get('origin');
    if (!origin) return next();
    if (isOriginAllowed(req, origin)) {
      return next();
    }
    console.warn('[API Origin Guard] Rejected request:', {
      path: req.path,
      origin,
      host: req.get('host'),
      xForwardedHost: req.get('x-forwarded-host'),
      xForwardedProto: req.get('x-forwarded-proto'),
    });
    return res.status(403).json({ error: `Invalid request origin (${origin}).`, code: 'INVALID_ORIGIN' });
  });

  // 3) Sliding-Window In-Memory Rate Limiter
  interface RateLimitOptions {
    windowMs: number;
    max: number;
    keyPrefix: string;
    message?: string;
  }

  function getClientIp(req: express.Request): string {
    return getTrustedClientIp(req);
  }

  function createRateLimiter(opts: RateLimitOptions): express.RequestHandler {
    const buckets = new Map<string, number[]>();
    let opCounter = 0;

    return (req, res, next) => {
      const now = Date.now();
      const cutoff = now - opts.windowMs;
      const key = `${opts.keyPrefix}:${getClientIp(req)}`;
      const timestamps = (buckets.get(key) || []).filter((ts) => ts > cutoff);

      if (timestamps.length >= opts.max) {
        const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + opts.windowMs - now) / 1000));
        res.setHeader("Retry-After", String(retryAfterSec));
        return res.status(429).json({
          error:
            opts.message ||
            "تعداد درخواست‌های شما بیش از حد مجاز است. لطفاً چند لحظه بعد مجدداً تلاش کنید.",
        });
      }

      timestamps.push(now);
      buckets.set(key, timestamps);

      // Periodic memory cleanup (serverless-safe, no long-lived interval)
      opCounter++;
      if (opCounter % 200 === 0 || buckets.size > 5000) {
        for (const [k, list] of buckets.entries()) {
          const fresh = list.filter((ts) => ts > cutoff);
          if (fresh.length === 0) buckets.delete(k);
          else buckets.set(k, fresh);
        }
      }

      next();
    };
  }

  const proxyImageLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 120,
    keyPrefix: "proxy-img",
  });
  const logsWriteLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 150,
    keyPrefix: "logs-write",
  });
  const chatMessageLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 30,
    keyPrefix: "chat-msg",
  });
  const translateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 50,
    keyPrefix: "translate",
  });
  const aiEndpointLimiter = createRateLimiter({
    windowMs: 5 * 60_000,
    max: 20,
    keyPrefix: "ai-ops",
  });
  const orderWriteLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 25,
    keyPrefix: "orders-write",
    message: "تعداد درخواست‌های ثبت یا تغییر سفارش بیش از حد مجاز است. لطفاً چند لحظه بعد تلاش کنید.",
  });
  const couponEndpointLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 35,
    keyPrefix: "coupons-ops",
    message: "تعداد درخواست‌های بررسی یا تغییر کد تخفیف بیش از حد مجاز است. لطفاً چند لحظه بعد تلاش کنید.",
  });
  const storageUploadLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 60,
    keyPrefix: "storage-ops",
  });
  const clientErrorReportLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 30,
    keyPrefix: "client-errors",
    message: "تعداد گزارش‌های خطای کلاینت بیش از حد مجاز است.",
  });
  const visitorAnalyticsLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 90,
    keyPrefix: "visitor-analytics",
  });

  // 4) SSRF Validation Helpers (Blocks loopback, private RFC1918, CGNAT, link-local / cloud metadata)
  class SsrfBlockedError extends Error {
    statusCode: number;
    constructor(message: string, statusCode = 403) {
      super(message);
      this.name = "SsrfBlockedError";
      this.statusCode = statusCode;
    }
  }

  function isPrivateOrReservedIp(rawIp: string): boolean {
    let ip = rawIp.trim().toLowerCase();
    if (ip.startsWith("::ffff:")) {
      ip = ip.slice(7);
    }

    if (net.isIPv4(ip)) {
      const parts = ip.split(".").map((n) => parseInt(n, 10));
      if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
        return true;
      }
      const [a, b, c] = parts;
      if (a === 0) return true; // 0.0.0.0/8
      if (a === 10) return true; // 10.0.0.0/8
      if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
      if (a === 127) return true; // 127.0.0.0/8 loopback
      if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
      if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
      if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
      if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
      if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
      if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
      if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
      if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
      if (a >= 224) return true; // multicast & reserved
      return false;
    }

    if (net.isIPv6(ip)) {
      const zoneIdx = ip.indexOf("%");
      const clean = zoneIdx !== -1 ? ip.slice(0, zoneIdx) : ip;
      if (clean === "::" || clean === "::1") return true;
      if (clean.startsWith("fe8") || clean.startsWith("fe9") || clean.startsWith("fea") || clean.startsWith("feb")) {
        return true; // fe80::/10 link-local
      }
      if (clean.startsWith("fc") || clean.startsWith("fd")) {
        return true; // fc00::/7 ULA
      }
      if (clean.startsWith("ff")) {
        return true; // ff00::/8 multicast
      }
      return false;
    }

    return true;
  }

  async function assertSafeRemoteHttpUrl(rawUrl: string): Promise<URL> {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new SsrfBlockedError("آدرس تصویر نامعتبر است.", 400);
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new SsrfBlockedError("فقط پروتکل‌های http و https مجاز هستند.", 400);
    }

    if (parsed.username || parsed.password) {
      throw new SsrfBlockedError("استفاده از اطلاعات کاربری در آدرس مجاز نیست.", 400);
    }

    if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
      throw new SsrfBlockedError("پورت غیرمجاز در آدرس تصویر شناسایی شد.", 403);
    }

    const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname === "metadata.google.internal"
    ) {
      throw new SsrfBlockedError("دسترسی به آدرس‌های شبکه داخلی مسدود است.", 403);
    }

    if (net.isIP(hostname) !== 0) {
      if (isPrivateOrReservedIp(hostname)) {
        throw new SsrfBlockedError("دسترسی به آی‌پی‌های داخلی یا رزروشده مسدود است.", 403);
      }
      return parsed;
    }

    let resolved: Array<{ address: string }>;
    try {
      resolved = await dns.lookup(hostname, { all: true, verbatim: true });
    } catch {
      throw new SsrfBlockedError("دامنه مقصد قابل شناسایی نیست.", 400);
    }

    if (!resolved || resolved.length === 0) {
      throw new SsrfBlockedError("رکورد DNS معتبری برای دامنه مقصد یافت نشد.", 400);
    }

    for (const entry of resolved) {
      if (isPrivateOrReservedIp(entry.address)) {
        throw new SsrfBlockedError("آی‌پی مقصد در محدوده شبکه داخلی/خصوصی قرار دارد.", 403);
      }
    }

    return parsed;
  }

  async function fetchImageWithSsrfGuard(
    rawUrl: string,
    maxBytes = 10 * 1024 * 1024
  ): Promise<{ buffer: Buffer; contentType: string }> {
    let currentUrl = rawUrl;
    let response: Response | null = null;

    for (let hop = 0; hop <= 3; hop++) {
      const safeUrl = await assertSafeRemoteHttpUrl(currentUrl);
      response = await fetch(safeUrl.toString(), {
        redirect: "manual",
        signal: AbortSignal.timeout(12_000),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "image/avif,image/webp,image/apng,image/png,image/jpeg,image/*;q=0.8",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          throw new SsrfBlockedError("تغییر مسیر نامعتبر در دریافت تصویر.", 400);
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }
      break;
    }

    if (!response) {
      throw new SsrfBlockedError("دریافت تصویر با خطا مواجه شد.", 502);
    }

    if (response.status >= 300 && response.status < 400) {
      throw new SsrfBlockedError("تعداد تغییر مسیرهای آدرس تصویر بیش از حد مجاز است.", 400);
    }

    if (!response.ok) {
      throw new SsrfBlockedError(`Failed to fetch image: status ${response.status}`, response.status);
    }

    const rawContentType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (isUnsafeSvgImage(rawContentType, currentUrl)) {
      throw new SsrfBlockedError("فرمت SVG به دلایل امنیتی پشتیبانی نمی‌شود.", 415);
    }
    const isImageMime = rawContentType.startsWith("image/");
    const looksLikeImageExt = /\.(png|jpe?g|webp|gif|avif|bmp)(\?|$)/i.test(currentUrl);
    if (!isImageMime && !(rawContentType === "application/octet-stream" && looksLikeImageExt)) {
      throw new SsrfBlockedError("فایل مقصد یک تصویر معتبر نیست.", 415);
    }

    const contentLengthHeader = response.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredSize = parseInt(contentLengthHeader, 10);
      if (!Number.isNaN(declaredSize) && declaredSize > maxBytes) {
        throw new SsrfBlockedError("حجم تصویر بیش از سقف مجاز ۱۰ مگابایت است.", 413);
      }
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength > maxBytes) {
      throw new SsrfBlockedError("حجم تصویر دریافتی بیش از سقف مجاز ۱۰ مگابایت است.", 413);
    }

    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: isImageMime ? rawContentType : "image/jpeg",
    };
  }

  // 5) PostgreSQL session and role verification middlewares
  interface AuthenticatedUser {
    uid: string;
    email: string;
    displayName: string;
    role: "admin" | "seller" | "visitor";
    isSuspended: boolean;
    banReason?: string;
    allowDirectChat: boolean;
  }

  type AuthResolution =
    | { status: "anonymous" }
    | { status: "authenticated"; authUser: AuthenticatedUser }
    | { status: "suspended"; error: string; authUser: AuthenticatedUser }
    | { status: "invalid"; error: string; httpStatus: 401 | 403 }
    | { status: "misconfigured"; error: string };

  const previewCookieName = "npv_preview_session";
  function previewSessionToken(req: express.Request): string {
    const match = (req.headers.cookie || "").match(/(?:^|;\s*)npv_preview_session=([A-Za-z0-9_.-]{20,512})(?:;|$)/);
    return match?.[1] || "";
  }

  function signPreviewSessionCookieValue(payload: { uid: string; email?: string; displayName: string; role: "admin" | "seller" | "visitor" }, expiresAtMs: number): string {
    const encoded = Buffer.from(JSON.stringify({ ...payload, exp: expiresAtMs }), "utf8").toString("base64url");
    const sig = crypto.createHmac("sha256", getDiskEncryptionKey()).update(encoded).digest("base64url");
    return `${encoded}.${sig}`;
  }

  function verifyPreviewSessionCookieValue(token: string): { uid: string; email: string; displayName: string; role: "admin" | "seller" | "visitor" } | null {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac("sha256", getDiskEncryptionKey()).update(encoded).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
      if (!parsed || typeof parsed.uid !== "string" || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
        return null;
      }
      return {
        uid: parsed.uid,
        email: typeof parsed.email === "string" ? parsed.email : "",
        displayName: typeof parsed.displayName === "string" ? parsed.displayName : "کاربر",
        role: parsed.role === "admin" || parsed.role === "seller" ? parsed.role : "visitor",
      };
    } catch {
      return null;
    }
  }

  function setPreviewSessionCookie(req: express.Request, res: express.Response, user: { uid: string; email?: string; displayName: string; role: "admin" | "seller" | "visitor" }) {
    const ttlMs = 7 * 24 * 60 * 60 * 1000;
    const expiresAt = new Date(Date.now() + ttlMs);
    const value = signPreviewSessionCookieValue(user, expiresAt.getTime());
    res.cookie(previewCookieName, value, {
      httpOnly: true,
      sameSite: "strict",
      secure: req.secure,
      path: "/",
      expires: expiresAt,
    });
  }

  async function resolveAuthContext(req: express.Request): Promise<AuthResolution> {
    if (localAuthEnabled) {
      const token = localSessionToken(req);
      if (!token) return { status: "anonymous" };
      if (!localPool) return { status: "misconfigured", error: "Local database is unavailable." };
      try {
        const profile = await resolveLocalSession(localPool, token);
        if (!profile) return { status: "invalid", httpStatus: 401, error: "نشست ورود نامعتبر یا منقضی شده است." };
        if (profile.role === "admin" && !isAdminEmailAuthorized(profile.email)) {
          return { status: "invalid", httpStatus: 403, error: "دسترسی مدیریت محدود به ایمیل مجاز است." };
        }
        return {
          status: "authenticated",
          authUser: {
            uid: profile.uid,
            email: profile.email || "",
            displayName: profile.display_name || "کاربر",
            role: profile.role === "admin" || profile.role === "seller" ? profile.role : "visitor",
            isSuspended: false,
            allowDirectChat: Boolean(profile.allow_direct_chat),
          },
        };
      } catch (err) {
        logger.error("auth.resolve_session_failed", "Failed verifying local session in auth context", err);
        return { status: "misconfigured", error: "Local database is unavailable." };
      }
    }
    const previewToken = previewSessionToken(req);
    if (!previewToken) {
      return { status: "misconfigured", error: "PostgreSQL authentication is not enabled." };
    }
    const verified = verifyPreviewSessionCookieValue(previewToken);
    if (!verified) {
      return { status: "invalid", httpStatus: 401, error: "نشست پیش‌نمایش نامعتبر یا منقضی شده است." };
    }
    if (verified.role === "admin" && !isAdminEmailAuthorized(verified.email)) {
      return { status: "invalid", httpStatus: 403, error: "دسترسی مدیریت محدود به ایمیل مجاز است." };
    }
    return {
      status: "authenticated",
      authUser: {
        uid: verified.uid,
        email: verified.email,
        displayName: verified.displayName,
        role: verified.role,
        isSuspended: false,
        allowDirectChat: false,
      },
    };
  }

  async function resolveOptionalAuthUser(req: express.Request): Promise<{
    authUser: AuthenticatedUser | null;
    suspendedError?: string;
  }> {
    const resolved = await resolveAuthContext(req);
    if (resolved.status === "authenticated") {
      return { authUser: resolved.authUser };
    }
    if (resolved.status === "suspended") {
      return { authUser: resolved.authUser, suspendedError: resolved.error };
    }
    return { authUser: null };
  }

  async function requireAuth(
    req: express.Request,
    res: express.Response
  ): Promise<{ authUser: AuthenticatedUser } | null> {
    const resolved = await resolveAuthContext(req);
    if (resolved.status === "anonymous") {
      res.status(401).json({
        error: "دسترسی غیرمجاز: نشست کاربری ارسال نشده است.",
      });
      return null;
    }
    if (resolved.status === "misconfigured") {
      res.status(503).json({ error: resolved.error });
      return null;
    }
    if (resolved.status === "invalid") {
      res.status(resolved.httpStatus).json({ error: resolved.error });
      return null;
    }
    if (resolved.status === "suspended") {
      res.status(403).json({ error: resolved.error });
      return null;
    }
    return { authUser: resolved.authUser };
  }

  async function requireAdmin(
    req: express.Request,
    res: express.Response
  ): Promise<{ authUser: AuthenticatedUser } | null> {
    const ctx = await requireAuth(req, res);
    if (!ctx) return null;
    if (ctx.authUser.role !== "admin") {
      res.status(403).json({
        error: "دسترسی غیرمجاز: این عملیات فقط برای مدیر کل سیستم مجاز است.",
      });
      return null;
    }
    return ctx;
  }

  async function requireSellerOrAdmin(
    req: express.Request,
    res: express.Response
  ): Promise<{ authUser: AuthenticatedUser } | null> {
    const ctx = await requireAuth(req, res);
    if (!ctx) return null;
    if (ctx.authUser.role !== "seller" && ctx.authUser.role !== "admin") {
      res.status(403).json({
        error: "دسترسی غیرمجاز: این عملیات مخصوص فروشندگان تاییدشده یا مدیر کل است.",
      });
      return null;
    }
    return ctx;
  }

  function guestChatId(req: express.Request): string {
    const match = (req.headers.cookie || '').match(/(?:^|;\s*)npv_guest_chat=([A-Za-z0-9_-]{43})(?:;|$)/);
    return match ? `visitor-${crypto.createHash('sha256').update(match[1]).digest('hex')}` : '';
  }

  function canViewerAccessThread(threadId: string, authUser: AuthenticatedUser | null): boolean {
    if (!threadId || /\s|\.\./.test(threadId) || !authUser) return false;
    if (authUser.role === "admin") return true;
    if (threadId === authUser.uid || threadId.startsWith(`${authUser.uid}__seller__`)) {
      return true;
    }
    if (authUser.role === "seller" && threadId.endsWith(`__seller__${authUser.uid}`)) {
      return true;
    }
    return false;
  }

  function validateChatAttachmentUrl(
    rawUrl: unknown,
    actor: AuthenticatedUser
  ): { ok: true; url?: string } | { ok: false; error: string } {
    if (rawUrl == null || rawUrl === '') return { ok: true, url: undefined };
    if (typeof rawUrl !== 'string') return { ok: false, error: 'آدرس تصویر پیوست نامعتبر است.' };
    const trimmed = rawUrl.trim().slice(0, 1000);
    if (!trimmed) return { ok: true, url: undefined };

    const mediaMatch = trimmed.match(SAFE_MEDIA_URL_RE);
    if (mediaMatch) {
      const [, ownerUid, fileName] = mediaMatch;
      if (actor.role !== 'admin' && ownerUid !== actor.uid) {
        return { ok: false, error: 'شما مجوز استفاده از این فایل تصویری را ندارید.' };
      }
      const uploadsRoot = path.resolve(DATA_DIR, 'uploads');
      const resolvedFile = path.resolve(uploadsRoot, ownerUid, fileName);
      if (!resolvedFile.startsWith(uploadsRoot + path.sep)) {
        return { ok: false, error: 'مسیر فایل تصویر نامعتبر است.' };
      }
      try {
        const stat = fs.statSync(resolvedFile);
        if (!stat.isFile() || stat.size > CHAT_ATTACHMENT_MAX_BYTES) {
          return { ok: false, error: 'حجم تصویر در چت نباید بیشتر از ۱ مگابایت باشد.' };
        }
      } catch (err: any) {
        if (err?.code !== "ENOENT") {
          logger.warn("chat.attachment_stat_failed", "Failed validating chat attachment file", err, { ownerUid, fileName });
        }
        return { ok: false, error: 'فایل تصویر پیوست‌شده یافت نشد.' };
      }
      return { ok: true, url: `/media/${ownerUid}/${fileName}` };
    }

    if (/^https:\/\//i.test(trimmed)) {
      return { ok: true, url: trimmed };
    }

    return { ok: false, error: 'فرمت آدرس تصویر پیوست معتبر نیست.' };
  }

  // Middleware for body parsing (scoped 15mb JSON limit only for furniture mask image payload, 1mb globally)
  app.use("/api/detect-furniture-masks", express.json({ limit: "15mb" }));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  if (localAuthEnabled) app.use('/api/local-auth', localAuthRouter);
  if (localAuthEnabled && localPool) app.use('/api/local-catalog/categories', localCategoriesRouter(localPool));

  if (localAuthEnabled) app.get('/api/bootstrap', async (req, res) => {
    if (!localPool) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      const token = localSessionToken(req);
      const queriesBase = [
        localPool.query('SELECT * FROM public.categories ORDER BY sort_order, id'),
        localPool.query('SELECT * FROM public.store_collections ORDER BY sort_order, id'),
        localPool.query('SELECT * FROM public.hero_slides ORDER BY sort_order, created_at'),
        localPool.query("SELECT uid, display_name, display_name_en, role, allow_direct_chat, company_logo, company_slogan, company_description, location, COALESCE(store_sort_order, 1000) AS store_sort_order, created_at FROM public.users WHERE role = 'seller' AND NOT is_suspended ORDER BY COALESCE(store_sort_order, 1000) ASC, created_at ASC"),
        localPool.query("SELECT settings, updated_at FROM public.site_settings WHERE id = 'default' LIMIT 1").catch(() => ({ rows: [] as any[] })),
      ] as const;

      let userRow: any = null;
      let hasPassword = false;
      let catRes, colRes, slidesRes, sellersRes, siteSettingsRes, prodRes;

      if (!token) {
        [catRes, colRes, slidesRes, sellersRes, siteSettingsRes, prodRes] = await Promise.all([
          ...queriesBase,
          localPool.query('SELECT * FROM public.products WHERE approved = true ORDER BY created_at DESC'),
        ]);
      } else {
        const sessionPromise = resolveLocalSession(localPool, token);
        [userRow, catRes, colRes, slidesRes, sellersRes, siteSettingsRes] = await Promise.all([
          sessionPromise,
          ...queriesBase,
        ]);
        const productQueryPromise = userRow?.role === 'admin'
          ? localPool.query('SELECT * FROM public.products ORDER BY created_at DESC')
          : userRow?.role === 'seller'
            ? localPool.query('SELECT * FROM public.products WHERE approved = true OR seller_id = $1 ORDER BY created_at DESC', [userRow.uid])
            : localPool.query('SELECT * FROM public.products WHERE approved = true ORDER BY created_at DESC');
        const passwordPromise = userRow ? hasLocalPassword(localPool, userRow.uid) : Promise.resolve(false);
        [hasPassword, prodRes] = await Promise.all([passwordPromise, productQueryPromise]);
      }

      const rawSiteRow = siteSettingsRes?.rows?.[0];
      const mergedSiteSettings = mergeSiteSettings(
        rawSiteRow
          ? {
              ...(rawSiteRow.settings || {}),
              updatedAt: Number(rawSiteRow.updated_at || Date.now()),
            }
          : undefined
      );

      res.vary('Cookie');
      res.setHeader(
        'Cache-Control',
        userRow ? 'private, no-store' : 'public, max-age=0, must-revalidate'
      );
      return res.json({
        session: {
          user: userRow,
          hasPassword,
          adminEmailLocked: Boolean(getAllowedAdminEmail()),
        },
        categories: catRes.rows,
        collections: colRes.rows,
        slides: slidesRes.rows,
        sellers: sellersRes.rows,
        products: prodRes.rows,
        siteSettings: mergedSiteSettings,
      });
    } catch (err: any) {
      logger.error('bootstrap.failed', 'Failed serving bootstrap payload', err);
      return res.status(503).json({ error: `Bootstrap unavailable (${err?.code || err?.message || 'unknown'}).` });
    }
  });

  if (localAuthEnabled) app.get('/api/local-catalog/products', async (req, res) => {
    if (!localPool) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      const resolved = await resolveAuthContext(req);
      if (resolved.status !== 'authenticated' && resolved.status !== 'anonymous') {
        return res.status(resolved.status === 'misconfigured' ? 503 : 401).json({ error: 'Session unavailable.' });
      }
      const actor = resolved.status === 'authenticated' ? resolved.authUser : null;
      const result = actor?.role === 'admin'
        ? await localPool.query('SELECT * FROM public.products ORDER BY created_at DESC')
        : actor?.role === 'seller'
          ? await localPool.query('SELECT * FROM public.products WHERE approved = true OR seller_id = $1 ORDER BY created_at DESC', [actor.uid])
          : await localPool.query('SELECT * FROM public.products WHERE approved = true ORDER BY created_at DESC');

      const bodyJson = JSON.stringify({ products: result.rows });
      const scopeKey = actor?.role === 'admin' ? 'admin' : actor?.role === 'seller' ? `seller:${actor.uid}` : 'public';
      const etag = buildCatalogProductsEtag(scopeKey, bodyJson);

      res.vary('Cookie');
      res.setHeader(
        'Cache-Control',
        actor ? 'private, no-cache' : 'public, max-age=0, must-revalidate'
      );
      res.setHeader('ETag', etag);

      if (isIfNoneMatchHit(req.headers['if-none-match'], etag)) {
        return res.status(304).end();
      }
      return res.type('application/json').send(bodyJson);
    } catch (err: any) {
      console.error('[LocalCatalog /products] Error:', { code: err?.code, message: err?.message });
      return res.status(503).json({ error: `Product service unavailable (${err?.code || err?.message || 'unknown'}).` });
    }
  });

  if (localAuthEnabled && localPool) app.use('/api/local-catalog', localCatalogRouter(localPool));
  if (localAuthEnabled && localPool) {
    app.use('/api/local-orders', (req, res, next) => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        return orderWriteLimiter(req, res, next);
      }
      return next();
    }, localOrdersRouter(localPool));
  }
  if (localAuthEnabled && localPool) app.use('/api/local-reviews', localReviewsRouter(localPool));
  if (localAuthEnabled && localPool) app.use('/api/local-addresses', localAddressesRouter(localPool));
  if (localAuthEnabled && localPool) {
    app.use('/api/local-coupons', (req, res, next) => {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        return couponEndpointLimiter(req, res, next);
      }
      return next();
    }, localCouponsRouter(localPool));
  }
  if (localAuthEnabled && localPool) app.use('/api/local-questions', localQuestionsRouter(localPool));
  if (localAuthEnabled && localPool) {
    app.use('/api/exhibitions', exhibitionsRouter(localPool));
  } else {
    app.get('/api/exhibitions/config', (_req, res) => res.json({ config: DEFAULT_EXHIBITION_CONFIG }));
    app.get('/api/exhibitions/public', (_req, res) => res.json({ exhibitions: [] }));
  }
  function detectPreviewImageExt(buf: Buffer): "jpg" | "png" | "webp" | null {
    if (buf.length >= 12 && buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
    if (buf.length >= 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
    if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
    return null;
  }

  interface StorageActorContext extends AuthenticatedUser {
    maxImageSizeMb?: number;
    uploadLimit?: number;
    sculptureArEnabled?: boolean;
    sculptureArLimit?: number;
    existingRegularCount?: number;
    existingSculptureCount?: number;
  }

  async function resolveSupabaseStorageActor(req: express.Request): Promise<
    | { ok: true; actor: StorageActorContext | null }
    | { ok: false; status: number; error: string }
  > {
    const cfg = getSupabaseStorageConfig();
    if (!localAuthEnabled) {
      if (process.env.NODE_ENV === "production" || cfg.enabled) {
        return {
          ok: false,
          status: 401,
          error: "برای آپلود یا مدیریت فایل‌ها ابتدا وارد حساب کاربری شوید.",
        };
      }
      return { ok: true, actor: null };
    }
    const resolved = await resolveAuthContext(req);
    if (resolved.status !== "authenticated") {
      return {
        ok: false,
        status: resolved.status === "misconfigured" ? 503 : 401,
        error: "error" in resolved ? resolved.error : "برای آپلود یا مدیریت فایل‌ها ابتدا وارد حساب کاربری شوید.",
      };
    }
    if (resolved.authUser.isSuspended) {
      return { ok: false, status: 403, error: "حساب کاربری شما مسدود شده است." };
    }
    const actorCtx: StorageActorContext = { ...resolved.authUser };
    if (localPool && actorCtx.role === "seller") {
      try {
        const [{ rows }, countRes] = await Promise.all([
          localPool.query(
            "SELECT membership_expires_at, max_image_size_mb, upload_limit, sculpture_ar_enabled, sculpture_ar_limit FROM public.users WHERE uid = $1 LIMIT 1",
            [actorCtx.uid]
          ),
          localPool.query(
            `SELECT
               COUNT(*) FILTER (WHERE COALESCE(c.base_type, p.category) = 'sculpture')::int AS sculpture_count,
               COUNT(*) FILTER (WHERE COALESCE(c.base_type, p.category) <> 'sculpture')::int AS regular_count
             FROM public.products p
             LEFT JOIN public.categories c ON c.slug = COALESCE(NULLIF(p.category_slug, ''), p.category)
             WHERE p.seller_id = $1`,
            [actorCtx.uid]
          ),
        ]);
        const row = rows[0];
        if (row?.membership_expires_at && Number(row.membership_expires_at) < Date.now()) {
          return { ok: false, status: 403, error: "اعتبار عضویت غرفه به پایان رسیده است." };
        }
        actorCtx.maxImageSizeMb = row?.max_image_size_mb != null ? Number(row.max_image_size_mb) : undefined;
        actorCtx.uploadLimit = row?.upload_limit != null ? Number(row.upload_limit) : undefined;
        actorCtx.sculptureArEnabled = Boolean(row?.sculpture_ar_enabled);
        actorCtx.sculptureArLimit = row?.sculpture_ar_limit != null ? Number(row.sculpture_ar_limit) : 0;
        actorCtx.existingRegularCount = Number(countRes.rows[0]?.regular_count ?? 0);
        actorCtx.existingSculptureCount = Number(countRes.rows[0]?.sculpture_count ?? 0);
      } catch (err) {
        logger.error("storage.actor_policy_query_failed", "Failed loading seller storage quotas", err, { uid: actorCtx.uid });
        return { ok: false, status: 503, error: "خطا در بررسی وضعیت حساب کاربری." };
      }
    }
    return { ok: true, actor: actorCtx };
  }

  async function evaluateStorageActorUploadPolicy(
    actor: StorageActorContext | null,
    category: "catalog" | "exhibition" | "chat-attachment" | "sculpture-glb",
    sizeBytes: number,
    rawPurpose: unknown,
    rawProductId: unknown
  ): Promise<{ ok: true; maxAllowedBytes?: number } | { ok: false; status: number; error: string }> {
    if (!actor) {
      return { ok: true };
    }
    let isEditingExistingOwnedProduct = false;
    const productId = typeof rawProductId === "string" ? rawProductId.trim() : "";
    if (productId && actor.role === "seller" && localPool) {
      try {
        const ownRes = await localPool.query(
          "SELECT 1 FROM public.products WHERE id = $1 AND seller_id = $2 LIMIT 1",
          [productId, actor.uid]
        );
        isEditingExistingOwnedProduct = Boolean(ownRes.rowCount);
      } catch (err) {
        logger.error("storage.product_ownership_check_failed", "Failed checking product ownership for upload policy", err, { productId });
        return { ok: false, status: 503, error: "خطا در بررسی مالکیت اثر برای آپلود." };
      }
    }
    const purposeStr = typeof rawPurpose === "string" ? rawPurpose.trim() : "";
    return checkActorUploadPolicy({
      role: actor.role,
      category,
      sizeBytes,
      maxImageSizeMb: actor.maxImageSizeMb,
      sculptureArEnabled: actor.sculptureArEnabled,
      sculptureArLimit: actor.sculptureArLimit,
      uploadLimit: actor.uploadLimit,
      existingSculptureCount: actor.existingSculptureCount,
      existingRegularCount: actor.existingRegularCount,
      isEditingExistingOwnedProduct,
      isProfileAsset: purposeStr === "profile-asset",
      isSculptureCover: purposeStr === "sculpture-cover",
    });
  }

  app.get("/api/storage/config", (_req, res) => {
    const cfg = getSupabaseStorageConfig();
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      enabled: cfg.enabled,
      provider: cfg.enabled ? "supabase" : localAuthEnabled ? "local-postgres" : "preview-local",
      bucket: cfg.bucket,
    });
  });

  app.post("/api/storage/signed-upload", storageUploadLimiter, async (req, res) => {
    if (req.get("x-requested-with") !== "XMLHttpRequest") {
      return res.status(403).json({ error: "Invalid upload request header." });
    }
    const authCheck = await resolveSupabaseStorageActor(req);
    if ("error" in authCheck) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const actor = authCheck.actor;
    const cfg = getSupabaseStorageConfig();
    if (!cfg.enabled) {
      return res.json({
        provider: localAuthEnabled ? "local-postgres" : "preview-local",
        bucket: cfg.bucket,
      });
    }

    const rawCat = typeof req.body?.category === "string" ? req.body.category.trim() : "catalog";
    const category =
      rawCat === "chat-attachment"
        ? "chat-attachment"
        : rawCat === "exhibition"
        ? "exhibition"
        : rawCat === "sculpture-glb"
        ? "sculpture-glb"
        : "catalog";
    if (category !== "sculpture-glb") {
      return res.status(403).json({
        error: "آپلود مستقیم تصاویر مجاز نیست. تمام تصاویر باید از مسیر بررسی و تبدیل اجباری سرور عبور کنند.",
        requireServerUpload: true,
      });
    }
    const sizeBytes = Number(req.body?.sizeBytes);
    const policy = await evaluateStorageActorUploadPolicy(
      actor,
      category,
      Number.isFinite(sizeBytes) ? sizeBytes : 0,
      req.body?.purpose,
      req.body?.productId
    );
    if ("error" in policy) {
      return res.status(policy.status).json({ error: policy.error });
    }

    try {
      const ownerScope = actor?.uid || "gallery";
      const result = await createSupabaseSignedUpload({
        category: req.body?.category,
        ext: req.body?.ext,
        sizeBytes: req.body?.sizeBytes,
        ownerScope,
        maxBytesOverride: policy.maxAllowedBytes,
      });
      if ("error" in result) {
        return res.status(result.status).json({ error: result.error });
      }
      return res.status(201).json(result);
    } catch (err: any) {
      return res.status(503).json({ error: err?.message || "خطا در ایجاد لینک آپلود Supabase." });
    }
  });

  app.post(
    "/api/storage/upload",
    storageUploadLimiter,
    express.raw({ type: "application/octet-stream", limit: "10mb" }),
    async (req, res) => {
      if (req.get("x-requested-with") !== "XMLHttpRequest") {
        return res.status(403).json({ error: "Invalid upload request header." });
      }
      const authCheck = await resolveSupabaseStorageActor(req);
      if ("error" in authCheck) {
        return res.status(authCheck.status).json({ error: authCheck.error });
      }
      const actor = authCheck.actor;
      const cfg = getSupabaseStorageConfig();
      if (!cfg.enabled) {
        return res.status(501).json({ error: "Supabase Storage is not configured." });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length < 20) {
        return res.status(400).json({ error: "فایل ارسالی خالی یا نامعتبر است." });
      }
      const rawCategory = String(req.query.category || "catalog").trim();
      const category =
        rawCategory === "chat-attachment"
          ? "chat-attachment"
          : rawCategory === "exhibition"
          ? "exhibition"
          : rawCategory === "sculpture-glb"
          ? "sculpture-glb"
          : "catalog";

      const policy = await evaluateStorageActorUploadPolicy(
        actor,
        category,
        req.body.length,
        req.query.purpose,
        req.query.productId
      );
      if ("error" in policy) {
        return res.status(policy.status).json({ error: policy.error });
      }

      let uploadBuffer: Buffer = req.body;
      let ext: "jpg" | "png" | "webp" | "glb" | null = null;
      if (category === "sculpture-glb") {
        if (isStrictGlbBinary(req.body)) {
          ext = "glb";
        }
      } else {
        const detectedExt = detectPreviewImageExt(req.body);
        if (detectedExt) {
          try {
            const opt = await optimizeUploadedImageBuffer(req.body, detectedExt);
            uploadBuffer = opt.buffer;
            ext = opt.ext;
          } catch (optErr: any) {
            return res.status(400).json({
              error: optErr?.message || "ساختار تصویر نامعتبر یا دارای محتوای اضافی غیرمجاز است.",
            });
          }
        }
      }

      if (!ext) {
        return res.status(400).json({ error: "فرمت یا ساختار باینری فایل معتبر نیست." });
      }

      try {
        const uploaded = await uploadBufferToSupabase({
          category,
          ext,
          buffer: uploadBuffer,
          ownerScope: actor?.uid || "gallery",
          maxBytesOverride: policy.maxAllowedBytes,
        });
        return res.status(201).json(uploaded);
      } catch (err: any) {
        return res.status(503).json({ error: err?.message || "آپلود فایل در مخزن Supabase ناموفق بود." });
      }
    }
  );

  app.delete("/api/storage/object", storageUploadLimiter, async (req, res) => {
    if (req.get("x-requested-with") !== "XMLHttpRequest") {
      return res.status(403).json({ error: "Invalid delete request header." });
    }
    const authCheck = await resolveSupabaseStorageActor(req);
    if ("error" in authCheck) {
      return res.status(authCheck.status).json({ error: authCheck.error });
    }
    const actor = authCheck.actor;
    const cfg = getSupabaseStorageConfig();
    if (!cfg.enabled) {
      return res.json({ ok: false });
    }
    const targetUrl = typeof req.body?.url === "string" ? req.body.url : "";
    if (actor) {
      const objectPath = extractSupabaseObjectPathFromPublicUrl(targetUrl, cfg.url, cfg.bucket);
      if (!objectPath) {
        return res.status(400).json({ ok: false, error: "آدرس فایل معتبر نیست." });
      }
      const segments = objectPath.split("/");
      const ownerSeg = segments[1] || "";
      if (actor.role !== "admin" && ownerSeg !== actor.uid) {
        return res.status(403).json({ ok: false, error: "شما مجوز حذف این فایل را ندارید." });
      }
      if (localPool) {
        try {
          const used = await localPool.query(
            "SELECT 1 FROM public.products WHERE image_url = $1 OR glb_file_url = $1 UNION ALL SELECT 1 FROM public.hero_slides WHERE image_url = $1 UNION ALL SELECT 1 FROM public.categories WHERE cover_image = $1 UNION ALL SELECT 1 FROM public.users WHERE company_logo = $1 UNION ALL SELECT 1 FROM public.magazine_articles WHERE cover_image = $1 OR article_data->>'coverImage' = $1 UNION ALL SELECT 1 FROM public.site_settings WHERE settings->'brand'->>'logoUrl' = $1 UNION ALL SELECT 1 FROM public.exhibitions WHERE cover_url = $1 UNION ALL SELECT 1 FROM public.exhibition_items WHERE image_url = $1 OR glb_url = $1 LIMIT 1",
            [targetUrl]
          );
          if (used.rowCount) {
            return res.status(409).json({ ok: false, error: "Asset is still in use." });
          }
        } catch (err) {
          logger.error("storage.usage_check_failed", "Failed checking Supabase object references in database", err);
          return res.status(503).json({ ok: false, error: "خطا در بررسی استفاده فایل در دیتابیس." });
        }
      }
    }
    try {
      const deleted = await deleteSupabaseObjectByUrl(targetUrl);
      return res.status(deleted ? 200 : 404).json({ ok: deleted });
    } catch (err: any) {
      return res.status(503).json({ ok: false, error: err?.message || "حذف فایل از Supabase ناموفق بود." });
    }
  });

  if (localAuthEnabled && localPool) {
    const localData = process.env.APP_DATA_DIR
      ? path.resolve(process.env.APP_DATA_DIR)
      : process.env.VERCEL
      ? DATA_DIR
      : path.join(process.cwd(), '.local-data');
    app.use('/api/local-storage', localStorageRouter(localPool, localData));
    app.use(
      '/media',
      express.static(path.join(localData, 'uploads'), {
        dotfiles: 'deny',
        index: false,
        maxAge: '365d',
        immutable: true,
        setHeaders: (res, filePath) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          if (filePath.toLowerCase().endsWith('.glb')) {
            res.setHeader('Content-Type', 'model/gltf-binary');
          } else {
            res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
          }
        },
      }),
      (_req, res) => res.sendStatus(404)
    );
  } else {

    app.post(
      "/api/preview-media/image",
      storageUploadLimiter,
      express.raw({ type: "application/octet-stream", limit: "10mb" }),
      async (req, res) => {
        if (req.get("x-requested-with") !== "XMLHttpRequest") {
          return res.status(403).json({ error: "Invalid upload request header." });
        }
        if (!Buffer.isBuffer(req.body) || req.body.length < 20 || req.body.length > 10 * 1024 * 1024) {
          return res.status(400).json({ error: "حجم یا ساختار تصویر نامعتبر است (حداکثر ۱۰ مگابایت)." });
        }
        const detectedExt = detectPreviewImageExt(req.body);
        if (!detectedExt) {
          return res.status(400).json({ error: "فقط تصاویر استاندارد JPG، PNG و WebP مجاز هستند." });
        }
        let opt: { buffer: Buffer; ext: "webp" | "jpg" | "png" };
        try {
          opt = await optimizeUploadedImageBuffer(req.body, detectedExt);
        } catch (optErr: any) {
          return res.status(400).json({
            error: optErr?.message || "ساختار تصویر نامعتبر یا دارای محتوای اضافی غیرمجاز است.",
          });
        }
        try {
          const previewDir = path.resolve(DATA_DIR, "uploads", "preview");
          await fs.promises.mkdir(previewDir, { recursive: true });
          const fileName = `${crypto.randomUUID()}.${opt.ext}`;
          const targetPath = path.resolve(previewDir, fileName);
          if (!targetPath.startsWith(previewDir + path.sep)) {
            return res.status(400).json({ error: "Invalid target path." });
          }
          await fs.promises.writeFile(targetPath, opt.buffer, { flag: "wx", mode: 0o600 });
          return res.status(201).json({ url: `/media/preview/${fileName}`, sizeBytes: opt.buffer.length });
        } catch (err) {
          logger.error("preview_media.image_save_failed", "Failed saving preview image file", err);
          return res.status(503).json({ error: "ذخیره موقت تصویر با خطا مواجه شد." });
        }
      }
    );
    app.delete("/api/preview-media/image/:file", storageUploadLimiter, async (req, res) => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i.test(req.params.file || "")) {
        return res.sendStatus(400);
      }
      try {
        const previewDir = path.resolve(DATA_DIR, "uploads", "preview");
        const targetPath = path.resolve(previewDir, req.params.file);
        if (!targetPath.startsWith(previewDir + path.sep)) return res.sendStatus(400);
        await fs.promises.unlink(targetPath);
        return res.json({ ok: true });
      } catch (err: any) {
        return res.status(err?.code === "ENOENT" ? 404 : 503).json({ ok: false });
      }
    });

    app.post(
      '/api/preview-media/glb',
      storageUploadLimiter,
      express.raw({ type: 'application/octet-stream', limit: '50mb' }),
      async (req, res) => {
        if (req.get('x-requested-with') !== 'XMLHttpRequest') {
          return res.status(403).json({ error: 'Invalid upload request header.' });
        }
        if (!Buffer.isBuffer(req.body) || req.body.length < 20 || req.body.length > 50 * 1024 * 1024) {
          return res.status(400).json({ error: 'حجم یا ساختار فایل GLB نامعتبر است (حداکثر ۵۰ مگابایت).' });
        }
        if (!isStrictGlbBinary(req.body)) {
          return res.status(400).json({ error: 'فایل انتخابی استاندارد glTF 2.0 (GLB) نیست یا بایت اضافی دارد.' });
        }
        try {
          const previewDir = path.resolve(DATA_DIR, 'uploads', 'preview');
          await fs.promises.mkdir(previewDir, { recursive: true });
          const fileName = `${crypto.randomUUID()}.glb`;
          const targetPath = path.resolve(previewDir, fileName);
          if (!targetPath.startsWith(previewDir + path.sep)) {
            return res.status(400).json({ error: 'Invalid target path.' });
          }
          await fs.promises.writeFile(targetPath, req.body, { flag: 'wx', mode: 0o600 });
          return res.status(201).json({ url: `/media/preview/${fileName}`, sizeBytes: req.body.length });
        } catch (err) {
          logger.error("preview_media.glb_save_failed", "Failed saving preview GLB file", err);
          return res.status(503).json({ error: 'ذخیره فایل GLB با خطا مواجه شد.' });
        }
      }
    );
    app.delete('/api/preview-media/glb/:file', storageUploadLimiter, async (req, res) => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.glb$/i.test(req.params.file || '')) {
        return res.sendStatus(400);
      }
      try {
        const previewDir = path.resolve(DATA_DIR, 'uploads', 'preview');
        const targetPath = path.resolve(previewDir, req.params.file);
        if (!targetPath.startsWith(previewDir + path.sep)) return res.sendStatus(400);
        await fs.promises.unlink(targetPath);
        return res.json({ ok: true });
      } catch (err: any) {
        return res.status(err?.code === 'ENOENT' ? 404 : 503).json({ ok: false });
      }
    });
    app.use(
      '/media',
      express.static(path.join(DATA_DIR, 'uploads'), {
        dotfiles: 'deny',
        index: false,
        maxAge: '365d',
        immutable: true,
        setHeaders: (res, filePath) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          if (filePath.toLowerCase().endsWith('.glb')) {
            res.setHeader('Content-Type', 'model/gltf-binary');
          } else {
            res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
          }
        },
      }),
      (_req, res) => res.sendStatus(404)
    );
  }

  // Guest chat disabled: authenticated session is strictly required for chat
  app.post('/api/chat/guest-session', (req, res) => {
    res.clearCookie('npv_guest_chat', { path: '/' });
    res.setHeader('Cache-Control', 'no-store');
    return res.status(401).json({ error: 'برای استفاده از گفت‌وگو باید ابتدا وارد حساب کاربری شوید.' });
  });

  function mapPgChatRow(row: any, now = Date.now()): ServerChatMessage {
    const createdAt = Number(row.created_at);
    const expiresAt = row.attachment_expires_at != null
      ? Number(row.attachment_expires_at)
      : (row.attachment_url ? createdAt + CHAT_ATTACHMENT_TTL_MS : undefined);
    const activeAttachmentUrl =
      row.attachment_url && (!expiresAt || expiresAt > now)
        ? row.attachment_url
        : undefined;
    return {
      id: row.id, threadId: row.thread_id, userId: row.user_id, userName: row.user_name,
      userEmail: row.user_email, senderRole: row.sender_role, senderName: row.sender_name,
      targetRole: row.target_role, sellerId: row.seller_id, sellerName: row.seller_name,
      routedToAdmin: row.routed_to_admin, text: row.text, type: row.type,
      broadcastScope: row.broadcast_scope, broadcastTitle: row.broadcast_title,
      productRef: row.product_ref,
      attachmentUrl: activeAttachmentUrl,
      attachmentExpiresAt: expiresAt,
      createdAt, readByAdmin: row.read_by_admin,
      readByUser: row.read_by_user, readBySeller: row.read_by_seller
    };
  }

  async function loadServerChatSettings(sellerIds: string[] = []): Promise<ServerChatSettings> {
    if (!localAuthEnabled) return globalChatSettings();
    if (!localPool) throw new Error('Database unavailable');
    const cleanSellerIds = Array.from(new Set(sellerIds.map((id) => id.trim()).filter(Boolean)));
    const [settingsRes, usersRes] = await Promise.all([
      localPool.query("SELECT cc_seller_chats_to_admin, updated_at FROM public.chat_settings WHERE id = 'default' LIMIT 1"),
      cleanSellerIds.length > 0
        ? localPool.query("SELECT uid, role, allow_direct_chat, is_suspended, ban_reason FROM public.users WHERE uid = ANY($1::text[])", [cleanSellerIds])
        : Promise.resolve({ rows: [] as any[] }),
    ]);
    const row = settingsRes.rows[0];
    const sellerDirectChatMap: Record<string, boolean> = {};
    const suspendedUsersMap: NonNullable<ServerChatSettings['suspendedUsersMap']> = {};
    for (const user of usersRes.rows) {
      if (user.role === 'seller') sellerDirectChatMap[user.uid] = Boolean(user.allow_direct_chat && !user.is_suspended);
      if (user.is_suspended) suspendedUsersMap[user.uid] = { isSuspended: true, banReason: user.ban_reason || undefined };
    }
    return {
      ccSellerChatsToAdmin: row?.cc_seller_chats_to_admin ?? true,
      updatedAt: Number(row?.updated_at || 0),
      sellerDirectChatMap,
      suspendedUsersMap,
    };
  }

  type ChatMessageQueryFilter =
    | { mode: 'all-non-broadcast' }
    | { mode: 'broadcasts'; scopes: Array<'sellers' | 'customers' | 'all'> }
    | { mode: 'seller'; sellerId?: string; isSellerCaller: boolean }
    | { mode: 'thread'; threadId: string }
    | { mode: 'thread-head'; threadId: string };

  async function loadServerChatMessages(filter: ChatMessageQueryFilter): Promise<ServerChatMessage[]> {
    if (!localAuthEnabled) return globalChatMessages();
    if (!localPool) throw new Error('Database unavailable');

    let result;
    if (filter.mode === 'all-non-broadcast') {
      result = await localPool.query('SELECT * FROM public.chat_messages WHERE broadcast_scope IS NULL ORDER BY created_at ASC');
    } else if (filter.mode === 'broadcasts') {
      result = await localPool.query('SELECT * FROM public.chat_messages WHERE broadcast_scope = ANY($1::text[]) ORDER BY created_at DESC', [filter.scopes]);
    } else if (filter.mode === 'seller') {
      if (filter.isSellerCaller && filter.sellerId) {
        const suffixPattern = `%\_\_seller\_\_${filter.sellerId.replace(/[\\%_]/g, '\\$&')}`;
        result = await localPool.query(
          `SELECT * FROM public.chat_messages
           WHERE broadcast_scope IS NULL
             AND (target_role = 'seller' OR thread_id LIKE '%\\_\\_seller\\_\\_%' ESCAPE '\\')
             AND (seller_id = $1 OR product_ref->>'sellerId' = $1 OR thread_id LIKE $2 ESCAPE '\\')
           ORDER BY created_at ASC`,
          [filter.sellerId, suffixPattern]
        );
      } else {
        result = await localPool.query(
          "SELECT * FROM public.chat_messages WHERE broadcast_scope IS NULL AND (target_role = 'seller' OR thread_id LIKE '%\\_\\_seller\\_\\_%' ESCAPE '\\') ORDER BY created_at ASC"
        );
      }
    } else if (filter.mode === 'thread-head') {
      result = await localPool.query(
        'SELECT * FROM public.chat_messages WHERE thread_id = $1 AND broadcast_scope IS NULL ORDER BY created_at ASC LIMIT 1',
        [filter.threadId]
      );
    } else {
      result = await localPool.query(
        "SELECT * FROM public.chat_messages WHERE broadcast_scope IS NULL AND (thread_id = $1 OR ($2::boolean AND user_id = $1 AND target_role <> 'seller')) ORDER BY created_at ASC",
        [filter.threadId, !filter.threadId.includes('__seller__')]
      );
    }

    const now = Date.now();
    return result.rows.map((row) => mapPgChatRow(row, now));
  }

  async function persistChatMessage(res: express.Response, message: ServerChatMessage): Promise<boolean> {
    if (!localAuthEnabled) {
      chatMessagesDb.push(message);
      saveChatToDisk(chatMessagesDb);
      return true;
    }
    try {
      if (!localPool) throw new Error('Database unavailable');
      await localPool.query(`INSERT INTO public.chat_messages
        (id, thread_id, user_id, user_name, user_email, sender_role, sender_name, target_role, seller_id, seller_name,
         routed_to_admin, text, type, product_ref, attachment_url, attachment_expires_at, broadcast_scope, broadcast_title, created_at,
         read_by_admin, read_by_user, read_by_seller)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
      [message.id, message.threadId, message.userId, message.userName, message.userEmail || null, message.senderRole,
        message.senderName, message.targetRole || 'admin', message.sellerId || null, message.sellerName || null,
        Boolean(message.routedToAdmin), message.text, message.type || 'chat', message.productRef || null,
        message.attachmentUrl || null, message.attachmentExpiresAt ?? null, message.broadcastScope || null, message.broadcastTitle || null,
        message.createdAt, message.readByAdmin, message.readByUser, Boolean(message.readBySeller)]);
      return true;
    } catch (err) {
      logger.error("chat.persist_failed", "Failed saving chat message to PostgreSQL", err, { threadId: message.threadId });
      res.status(503).json({ error: 'Chat message could not be saved.' });
      return false;
    }
  }

  let resaveLocalArticle: ((article: any) => Promise<void>) | undefined;
  if (localAuthEnabled) {
    async function saveLocalArticle(article: any): Promise<void> {
      if (!localPool) throw new Error('Database unavailable');
      if (!article || typeof article !== 'object' || typeof article.id !== 'string' || !/^[a-zA-Z0-9_-]{1,150}$/.test(article.id) || typeof article.slug !== 'string' || !article.slug.trim() || article.slug.length > 300 || typeof article.titleFa !== 'string' || !article.titleFa.trim() || typeof article.contentFa !== 'string' || JSON.stringify(article).length > 200000 || (article.targetKeywords != null && (!Array.isArray(article.targetKeywords) || article.targetKeywords.some((keyword: unknown) => typeof keyword !== 'string')))) throw new Error('Invalid article');
      await localPool.query(`INSERT INTO public.magazine_articles (id,slug,title_fa,content_fa,article_data) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (id) DO UPDATE SET slug=EXCLUDED.slug,title_fa=EXCLUDED.title_fa,content_fa=EXCLUDED.content_fa,article_data=EXCLUDED.article_data`,
        [article.id, article.slug.trim(), article.titleFa.trim(), article.contentFa, article]);
    }
    resaveLocalArticle = saveLocalArticle;
    app.get('/api/local-interactions', async (req, res) => {
      const authCtx = await requireAuth(req, res);
      if (!authCtx) return;
      try {
        if (!localPool) throw new Error('Database unavailable');
        const result = authCtx.authUser.role === 'admin'
          ? await localPool.query('SELECT * FROM public.interactions ORDER BY timestamp DESC LIMIT 10000')
          : authCtx.authUser.role === 'seller'
            ? await localPool.query('SELECT i.id, NULL::text AS user_id, i.product_id, i.product_title, i.category, i.tags, i.action, i.timestamp FROM public.interactions i JOIN public.products p ON p.id = i.product_id WHERE p.seller_id = $1 ORDER BY i.timestamp DESC LIMIT 10000', [authCtx.authUser.uid])
            : await localPool.query('SELECT * FROM public.interactions WHERE user_id = $1 ORDER BY timestamp DESC LIMIT 10000', [authCtx.authUser.uid]);
        return res.json({ interactions: result.rows });
      } catch (err) {
        logger.error("interactions.list_failed", "Failed loading interactions", err);
        return res.status(503).json({ error: 'Interactions unavailable.' });
      }
    });
    app.post('/api/local-interactions', async (req, res) => {
      const { authUser, suspendedError } = await resolveOptionalAuthUser(req);
      if (suspendedError) return res.status(403).json({ error: suspendedError });
      const { productId, action } = req.body || {};
      if (typeof productId !== 'string' || !['click', 'favorite', 'simulate'].includes(action)) return res.status(400).json({ error: 'Invalid interaction.' });
      try {
        if (!localPool) throw new Error('Database unavailable');
        const product = await localPool.query('SELECT id, title_fa, category, tags FROM public.products WHERE id = $1 AND approved = true', [productId]);
        if (!product.rows[0]) return res.status(404).json({ error: 'Product not found.' });
        const item = product.rows[0];
        await localPool.query('INSERT INTO public.interactions (id,user_id,product_id,product_title,category,tags,action,timestamp) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)', [`interaction-${crypto.randomUUID()}`, authUser?.uid || null, item.id, item.title_fa, item.category, item.tags || [], action, Date.now()]);
        return res.status(201).json({ status: 'success' });
      } catch (err) {
        logger.error("interactions.create_failed", "Failed saving interaction", err, { productId, action });
        return res.status(503).json({ error: 'Interaction could not be saved.' });
      }
    });
    app.get('/api/local-hero', async (_req, res) => {
      try {
        if (!localPool) throw new Error('Database unavailable');
        return res.json({ slides: (await localPool.query('SELECT * FROM public.hero_slides ORDER BY sort_order, created_at')).rows });
      } catch (err) {
        logger.error("hero.list_failed", "Failed loading hero slides", err);
        return res.status(503).json({ error: 'Hero slides unavailable.' });
      }
    });
    app.put('/api/local-hero/:id', async (req, res) => {
      if (!await requireAdmin(req, res)) return;
      const slide = req.body || {};
      const showCta = slide.show_cta !== false;
      const targetVal = String(slide.target_value || '').trim();
      if (
        !/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.id) ||
        typeof slide.title !== 'string' ||
        !slide.title.trim() ||
        slide.title.length > 200 ||
        typeof slide.image_url !== 'string' ||
        !slide.image_url.trim() ||
        slide.image_url.length > 2000 ||
        /^(data|blob|javascript|vbscript):/i.test(slide.image_url) ||
        !['category', 'studio', 'url'].includes(slide.target_type) ||
        (slide.target_type === 'url' && /^(javascript|data|blob|vbscript):/i.test(targetVal)) ||
        !Number.isSafeInteger(slide.sort_order)
      ) {
        return res.status(400).json({ error: 'Invalid slide.' });
      }
      try {
        if (!localPool) throw new Error('Database unavailable');
        const result = await localPool.query(
          `INSERT INTO public.hero_slides (id,label,title,description,show_cta,action_label,target_type,target_value,image_url,overlay_enabled,overlay_color,sort_order,is_active,created_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
           ON CONFLICT (id) DO UPDATE SET label=EXCLUDED.label,title=EXCLUDED.title,description=EXCLUDED.description,show_cta=EXCLUDED.show_cta,action_label=EXCLUDED.action_label,target_type=EXCLUDED.target_type,target_value=EXCLUDED.target_value,image_url=EXCLUDED.image_url,overlay_enabled=EXCLUDED.overlay_enabled,overlay_color=EXCLUDED.overlay_color,sort_order=EXCLUDED.sort_order,is_active=EXCLUDED.is_active RETURNING *`,
          [
            req.params.id,
            String(slide.label || '').slice(0, 200),
            slide.title.trim(),
            String(slide.description || '').slice(0, 2000),
            showCta,
            String(slide.action_label || '').slice(0, 200),
            slide.target_type,
            targetVal.slice(0, 2000),
            slide.image_url,
            slide.overlay_enabled !== false,
            String(slide.overlay_color || '#14271e').slice(0, 30),
            slide.sort_order,
            slide.is_active !== false,
            Number.isSafeInteger(slide.created_at) ? slide.created_at : Date.now(),
          ]
        );
        return res.json({ slide: result.rows[0] });
      } catch (err) {
        logger.error("hero.save_failed", "Failed saving hero slide", err, { slideId: req.params.id });
        return res.status(503).json({ error: 'Hero slide could not be saved.' });
      }
    });
    app.delete('/api/local-hero/:id', async (req, res) => {
      if (!await requireAdmin(req, res)) return;
      try {
        if (!localPool) throw new Error('Database unavailable');
        const result = await localPool.query('DELETE FROM public.hero_slides WHERE id = $1 RETURNING id', [req.params.id]);
        return result.rowCount ? res.json({ status: 'success' }) : res.status(404).json({ error: 'Slide not found.' });
      } catch (err) {
        logger.error("hero.delete_failed", "Failed deleting hero slide", err, { slideId: req.params.id });
        return res.status(503).json({ error: 'Hero slide could not be deleted.' });
      }
    });
    registerSiteSettingsRoutes(app, {
      localPool,
      requireAdmin,
      appendServerLog,
    });
    app.get('/api/local-contact', async (req, res) => {
      if (!await requireAdmin(req, res)) return;
      try {
        if (!localPool) throw new Error('Database unavailable');
        const result = await localPool.query('SELECT * FROM public.contact_messages ORDER BY created_at DESC LIMIT 1000');
        return res.json({ messages: result.rows });
      } catch (err) {
        logger.error("contact.list_failed", "Failed listing contact messages", err);
        return res.status(503).json({ error: 'Contact service unavailable.' });
      }
    });
    app.post('/api/local-contact', chatMessageLimiter, async (req, res) => {
      const { authUser, suspendedError } = await resolveOptionalAuthUser(req);
      if (suspendedError) return res.status(403).json({ error: suspendedError });
      const { name, phone, email, message, type, productRef } = req.body || {};
      if (typeof name !== 'string' || !name.trim() || typeof message !== 'string' || !message.trim() || message.length > 4000 || name.length > 100 || (phone != null && (typeof phone !== 'string' || phone.length > 30)) || (email != null && (typeof email !== 'string' || email.length > 254))) return res.status(400).json({ error: 'Invalid contact message.' });
      try {
        if (!localPool) throw new Error('Database unavailable');
        const id = `contact-${crypto.randomUUID()}`;
        const result = await localPool.query(`INSERT INTO public.contact_messages
          (id, user_id, user_name, user_email, sender_name, sender_phone, sender_email, message, type, product_ref)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
          [id, authUser?.uid || guestChatId(req) || null, authUser?.displayName || name.trim(), authUser?.email || email || '', name.trim(), phone || '', email || '', message.trim(), type === 'price_inquiry' ? 'price_inquiry' : 'contact', productRef && typeof productRef === 'object' ? productRef : null]);
        return res.status(201).json({ message: result.rows[0] });
      } catch (err) {
        logger.error("contact.create_failed", "Failed saving contact message", err);
        return res.status(503).json({ error: 'Contact message could not be saved.' });
      }
    });
    app.post('/api/local-contact/:id', async (req, res) => {
      if (!await requireAdmin(req, res)) return;
      const { status, reply } = req.body || {};
      if (!['read', 'replied'].includes(status) || (status === 'replied' && (typeof reply !== 'string' || !reply.trim() || reply.length > 4000))) return res.status(400).json({ error: 'Invalid update.' });
      try {
        if (!localPool) throw new Error('Database unavailable');
        const result = await localPool.query('UPDATE public.contact_messages SET status = $1, reply = CASE WHEN $1 = $2 THEN $3 ELSE reply END, replied_at = CASE WHEN $1 = $2 THEN $4 ELSE replied_at END WHERE id = $5 RETURNING id', [status, 'replied', reply || null, Date.now(), req.params.id]);
        return result.rowCount ? res.json({ status: 'success' }) : res.status(404).json({ error: 'Message not found.' });
      } catch (err) {
        logger.error("contact.update_failed", "Failed updating contact message", err, { messageId: req.params.id });
        return res.status(503).json({ error: 'Contact message could not be updated.' });
      }
    });
    app.delete('/api/local-contact/:id', async (req, res) => {
      if (!await requireAdmin(req, res)) return;
      try {
        if (!localPool) throw new Error('Database unavailable');
        const result = await localPool.query('DELETE FROM public.contact_messages WHERE id = $1 RETURNING id', [req.params.id]);
        return result.rowCount ? res.json({ status: 'success' }) : res.status(404).json({ error: 'Message not found.' });
      } catch (err) {
        logger.error("contact.delete_failed", "Failed deleting contact message", err, { messageId: req.params.id });
        return res.status(503).json({ error: 'Contact message could not be deleted.' });
      }
    });
  }
  app.get("/api/health", async (_req, res) => {
    let dbConnected = false;
    let dbError: string | undefined;
    let dbCode: string | undefined;
    if (localAuthEnabled && localPool) {
      try {
        await Promise.race([
          localPool.query("SELECT 1"),
          new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error("DB health check timeout"), { code: "DB_TIMEOUT" })), 4000)),
        ]);
        dbConnected = true;
      } catch (err: any) {
        dbConnected = false;
        dbCode = err?.code || "DB_ERROR";
        dbError = err?.message || "Database connection failed";
        console.error("[/api/health] PostgreSQL check failed:", { dbCode, dbError });
      }
    }
    const isHealthy = !localAuthEnabled || dbConnected;
    res.status(isHealthy ? 200 : 503).json({
      status: isHealthy ? "ok" : "degraded",
      mode: localAuthEnabled ? "postgres" : "preview",
      nodeEnv: process.env.NODE_ENV,
      runtime: process.env.VERCEL ? "vercel-serverless" : "docker-node",
      vercel: Boolean(process.env.VERCEL),
      localAuthEnabled,
      hasDatabaseUrl: Boolean((process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || "").trim()),
      dbConnected,
      ...(dbError ? { dbCode, dbError } : {}),
    });
  });

  // ==========================================
  // Phase C: Mobile OTP Authentication Endpoints (Anti-SMS-Bombing + Constant-Time Verification)
  // ==========================================
  const PHONE_OTP_ENABLED = process.env.PHONE_OTP_ENABLED === "true";
  const OTP_TTL_MS = 120_000; // 2 minutes expiry
  const OTP_COOLDOWN_MS = 60_000; // 60 seconds between requests for the same phone
  const OTP_HOURLY_MAX = 5; // max 5 codes per hour per phone
  const OTP_DAILY_PHONE_MAX = parsePositiveIntEnv(process.env.OTP_DAILY_PHONE_MAX, 10);
  const OTP_DAILY_GLOBAL_MAX = parsePositiveIntEnv(process.env.OTP_DAILY_GLOBAL_MAX, 500);
  const OTP_MAX_ATTEMPTS = 5;
  const OTP_HASH_SECRET = (
    process.env.OTP_HASH_SECRET ||
    process.env.APP_DATA_ENCRYPTION_KEY ||
    crypto.randomBytes(32).toString("hex")
  ).trim();

  const otpRequestLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 8,
    keyPrefix: "otp-req",
    message: "تعداد درخواست‌های کد تایید از این شبکه بیش از حد مجاز است. لطفاً ۱۵ دقیقه دیگر تلاش کنید.",
  });

  const otpVerifyLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 15,
    keyPrefix: "otp-ver",
    message: "تعداد تلاش‌های بررسی کد بیش از حد مجاز است. لطفاً چند دقیقه صبر کنید.",
  });

  interface OtpChallengeRecord {
    id: string;
    phone_e164: string;
    code_hash: string;
    attempts: number;
    max_attempts: number;
    expires_at: number;
    consumed_at: number | null;
    request_ip: string | null;
    created_at: number;
  }

  interface MobileUserRegistryRecord {
    uid: string;
    phone_number: string;
    phone_local: string;
    display_name: string;
    role: string;
    favorites: string[];
    is_suspended?: boolean;
    ban_reason?: string | null;
    phone_verified: boolean;
    phone_verified_at: number;
    created_at: number;
    updated_at: number;
  }

  const MOBILE_USERS_FILE = path.join(DATA_DIR, "mobile-users.json");

  function loadMobileUsersFromDisk(): Record<string, MobileUserRegistryRecord> {
    try {
      const parsed = readEncryptedJsonFile<any>(MOBILE_USERS_FILE, {});
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch (e) {
      console.warn("[Mobile Users Registry] Error reading mobile-users.json:", e);
    }
    return {};
  }

  function saveMobileUsersToDisk(registry: Record<string, MobileUserRegistryRecord>) {
    try {
      writeEncryptedJsonFile(MOBILE_USERS_FILE, registry);
    } catch (e) {
      console.warn("[Mobile Users Registry] Error saving mobile-users.json:", e);
    }
  }

  const mobileUsersRegistry: Record<string, MobileUserRegistryRecord> = loadMobileUsersFromDisk();

  const otpMemoryStore = new Map<string, OtpChallengeRecord>();
  const otpHourlyHistory = new Map<string, number[]>();
  const otpDailyPhoneHistory = new Map<string, number[]>();
  let otpDailyGlobalHistory: number[] = [];

  function toAsciiDigits(input: string): string {
    return input
      .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  }

  function normalizeMobileNumber(rawInput: string): { e164: string; local: string; masked: string } | null {
    if (!rawInput || typeof rawInput !== "string") return null;
    let cleaned = toAsciiDigits(rawInput).replace(/[\s\-()._]/g, "").trim();
    if (!cleaned) return null;

    if (cleaned.startsWith("0098")) {
      cleaned = "+98" + cleaned.slice(4);
    } else if (cleaned.startsWith("989") && cleaned.length === 12) {
      cleaned = "+" + cleaned;
    } else if (/^09\d{9}$/.test(cleaned)) {
      cleaned = "+98" + cleaned.slice(1);
    } else if (/^9\d{9}$/.test(cleaned)) {
      cleaned = "+98" + cleaned;
    }

    // Validate Iranian mobile (+989xxxxxxxxx) or strict international E.164
    if (cleaned.startsWith("+98")) {
      if (!/^\+989\d{9}$/.test(cleaned)) return null;
      const local = "0" + cleaned.slice(3);
      const masked = `${local.slice(0, 4)}***${local.slice(-4)}`;
      return { e164: cleaned, local, masked };
    }

    if (!/^\+[1-9]\d{7,14}$/.test(cleaned)) {
      return null;
    }
    const masked = `${cleaned.slice(0, 5)}***${cleaned.slice(-4)}`;
    return { e164: cleaned, local: cleaned, masked };
  }

  function hashOtpCode(challengeId: string, phoneE164: string, code: string): string {
    return crypto
      .createHmac("sha256", OTP_HASH_SECRET)
      .update(`${challengeId}:${phoneE164}:${code}`)
      .digest("hex");
  }

  function verifyOtpHashConstantTime(expectedHex: string, actualHex: string): boolean {
    const a = Buffer.from(expectedHex, "hex");
    const b = Buffer.from(actualHex, "hex");
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function isOtpDevModeEnabled(): boolean {
    return process.env.OTP_DEV_MODE === "true" || process.env.NODE_ENV !== "production";
  }

  function getOtpProviderMode(): "custom-sms" {
    return "custom-sms";
  }

  async function dispatchSmsOtp(
    phone: { e164: string; local: string; masked: string },
    code: string
  ): Promise<{ delivered: boolean; devMode: boolean }> {
    const smsApiKey = (process.env.SMS_API_KEY || "").trim();
    const smsProvider = (process.env.SMS_PROVIDER || "kavenegar").trim().toLowerCase();
    const smsTemplate = (process.env.SMS_TEMPLATE || "").trim();
    const smsApiUrl = (process.env.SMS_API_URL || "").trim();

    if (!smsApiKey) {
      if (!isOtpDevModeEnabled()) {
        throw new Error("سرویس ارسال پیامک (SMS_API_KEY) روی سرور پیکربندی نشده است.");
      }
      console.warn(`[OTP DEV MODE] SMS_API_KEY not configured. Simulated OTP prepared for ${phone.masked}.`);
      return { delivered: false, devMode: true };
    }

    if (smsProvider === "kavenegar") {
      const endpoint = smsTemplate
        ? `https://api.kavenegar.com/v1/${encodeURIComponent(smsApiKey)}/verify/lookup.json`
        : `https://api.kavenegar.com/v1/${encodeURIComponent(smsApiKey)}/sms/send.json`;
      const params = new URLSearchParams();
      params.set("receptor", phone.local);
      if (smsTemplate) {
        params.set("token", code);
        params.set("template", smsTemplate);
      } else {
        params.set("message", `کد تایید ورود شما در dotVisionX: ${code}`);
        if (process.env.SMS_SENDER) params.set("sender", process.env.SMS_SENDER.trim());
      }
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
        signal: AbortSignal.timeout(10_000),
      });
      if (!resp.ok) {
        throw new Error(`خطای درگاه پیامک کاوه‌نگار (${resp.status})`);
      }
      return { delivered: true, devMode: false };
    }

    if (smsProvider === "smsir") {
      const resp = await fetch(smsApiUrl || "https://api.sms.ir/v1/send/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": smsApiKey,
        },
        body: JSON.stringify({
          mobile: phone.local,
          templateId: smsTemplate ? Number(smsTemplate) || smsTemplate : 100000,
          parameters: [{ name: "CODE", value: code }],
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!resp.ok) {
        throw new Error(`خطای درگاه پیامک SMS.ir (${resp.status})`);
      }
      return { delivered: true, devMode: false };
    }

    if (!smsApiUrl) {
      throw new Error("آدرس وب‌هوک ارسال پیامک (SMS_API_URL) تنظیم نشده است.");
    }
    const resp = await fetch(smsApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${smsApiKey}`,
      },
      body: JSON.stringify({
        phoneE164: phone.e164,
        phoneLocal: phone.local,
        code,
        template: smsTemplate || undefined,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) {
      throw new Error(`خطا در ارسال پیامک (${resp.status})`);
    }
    return { delivered: true, devMode: false };
  }

  async function saveOtpChallenge(record: OtpChallengeRecord): Promise<void> {
    if (localAuthEnabled && localPool) {
      await localPool.query(
        `INSERT INTO public.otp_challenges (id, phone_e164, code_hash, attempts, max_attempts, expires_at, consumed_at, request_ip, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          record.id,
          record.phone_e164,
          record.code_hash,
          record.attempts,
          record.max_attempts,
          record.expires_at,
          record.consumed_at,
          record.request_ip,
          record.created_at,
        ]
      );
      return;
    }
    otpMemoryStore.set(record.id, record);
  }

  async function getLatestActiveOtpChallenge(challengeKey: string): Promise<OtpChallengeRecord | null> {
    if (localAuthEnabled && localPool) {
      const res = await localPool.query(
        `SELECT * FROM public.otp_challenges
         WHERE phone_e164 = $1 AND consumed_at IS NULL
         ORDER BY created_at DESC LIMIT 1`,
        [challengeKey]
      );
      const row = res.rows[0];
      if (!row) return null;
      return {
        id: row.id,
        phone_e164: row.phone_e164,
        code_hash: row.code_hash,
        attempts: Number(row.attempts),
        max_attempts: Number(row.max_attempts),
        expires_at: Number(row.expires_at),
        consumed_at: row.consumed_at != null ? Number(row.consumed_at) : null,
        request_ip: row.request_ip,
        created_at: Number(row.created_at),
      };
    }

    let latest: OtpChallengeRecord | null = null;
    for (const rec of otpMemoryStore.values()) {
      if (rec.phone_e164 === challengeKey && rec.consumed_at == null) {
        if (!latest || rec.created_at > latest.created_at) {
          latest = rec;
        }
      }
    }
    return latest;
  }

  async function consumeOtpChallenge(id: string, consumedAt: number): Promise<void> {
    if (localAuthEnabled && localPool) {
      await localPool.query("UPDATE public.otp_challenges SET consumed_at = $1 WHERE id = $2", [consumedAt, id]);
    }
    otpMemoryStore.delete(id);
  }

  async function incrementOtpChallengeAttempts(
    challenge: OtpChallengeRecord,
    nextAttempts: number,
    exhausted: boolean,
    now: number
  ): Promise<void> {
    if (localAuthEnabled && localPool) {
      if (exhausted) {
        await localPool.query("UPDATE public.otp_challenges SET attempts = $1, consumed_at = $2 WHERE id = $3", [
          nextAttempts,
          now,
          challenge.id,
        ]);
      } else {
        await localPool.query("UPDATE public.otp_challenges SET attempts = $1 WHERE id = $2", [
          nextAttempts,
          challenge.id,
        ]);
      }
    }
    if (otpMemoryStore.has(challenge.id)) {
      if (exhausted) otpMemoryStore.delete(challenge.id);
      else otpMemoryStore.set(challenge.id, { ...challenge, attempts: nextAttempts });
    }
  }

  async function checkPhoneOtpCooldownAndQuota(
    challengeKey: string
  ): Promise<{ allowed: true } | { allowed: false; retryAfterSec: number; reason: string }> {
    const now = Date.now();
    const oneHourAgo = now - 60 * 60_000;
    const oneDayAgo = now - 24 * 60 * 60_000;
    const isPhoneSmsChallenge = !challengeKey.startsWith("email:") && !challengeKey.startsWith("pwreset:");
    let recentTimestamps: number[] = [];

    if (localAuthEnabled && localPool) {
      const res = await localPool.query(
        `SELECT created_at FROM public.otp_challenges
         WHERE phone_e164 = $1 AND created_at >= $2
         ORDER BY created_at DESC`,
        [challengeKey, oneHourAgo]
      );
      recentTimestamps = res.rows.map((row: any) => Number(row.created_at));
    } else {
      recentTimestamps = (otpHourlyHistory.get(challengeKey) || []).filter((ts) => ts >= oneHourAgo);
    }

    const latestTs = recentTimestamps[0] || (localAuthEnabled ? 0 : Math.max(0, ...(otpHourlyHistory.get(challengeKey) || [0])));
    if (latestTs && now - latestTs < OTP_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - (now - latestTs)) / 1000));
      return {
        allowed: false,
        retryAfterSec: waitSec,
        reason: `لطفاً ${waitSec} ثانیه تا درخواست مجدد کد تایید صبر کنید.`,
      };
    }

    if (recentTimestamps.length >= OTP_HOURLY_MAX) {
      return {
        allowed: false,
        retryAfterSec: 900,
        reason: "سقف مجاز دریافت کد تایید در یک ساعت تکمیل شده است. لطفاً بعداً تلاش کنید.",
      };
    }

    if (isPhoneSmsChallenge) {
      if (localAuthEnabled && localPool) {
        const [phoneDailyRes, globalDailyRes] = await Promise.all([
          localPool.query(
            `SELECT COUNT(*)::int AS count FROM public.otp_challenges
             WHERE phone_e164 = $1 AND created_at >= $2`,
            [challengeKey, oneDayAgo]
          ),
          localPool.query(
            `SELECT COUNT(*)::int AS count FROM public.otp_challenges
             WHERE created_at >= $1
               AND phone_e164 NOT LIKE 'email:%'
               AND phone_e164 NOT LIKE 'pwreset:%'`,
            [oneDayAgo]
          ),
        ]);
        if (Number(phoneDailyRes.rows[0]?.count ?? 0) >= OTP_DAILY_PHONE_MAX) {
          return {
            allowed: false,
            retryAfterSec: 3600,
            reason: "سقف مجاز دریافت کد تایید پیامکی برای این شماره در ۲۴ ساعت تکمیل شده است.",
          };
        }
        if (Number(globalDailyRes.rows[0]?.count ?? 0) >= OTP_DAILY_GLOBAL_MAX) {
          return {
            allowed: false,
            retryAfterSec: 3600,
            reason: "ظرفیت ارسال پیامک روزانه سیستم موقتاً تکمیل شده است. لطفاً از ورود با ایمیل استفاده کنید.",
          };
        }
      } else {
        otpDailyGlobalHistory = otpDailyGlobalHistory.filter((ts) => ts >= oneDayAgo);
        const dailyPhone = (otpDailyPhoneHistory.get(challengeKey) || []).filter((ts) => ts >= oneDayAgo);
        otpDailyPhoneHistory.set(challengeKey, dailyPhone);
        if (dailyPhone.length >= OTP_DAILY_PHONE_MAX) {
          return {
            allowed: false,
            retryAfterSec: 3600,
            reason: "سقف مجاز دریافت کد تایید پیامکی برای این شماره در ۲۴ ساعت تکمیل شده است.",
          };
        }
        if (otpDailyGlobalHistory.length >= OTP_DAILY_GLOBAL_MAX) {
          return {
            allowed: false,
            retryAfterSec: 3600,
            reason: "ظرفیت ارسال پیامک روزانه سیستم موقتاً تکمیل شده است. لطفاً از ورود با ایمیل استفاده کنید.",
          };
        }
      }
    }

    return { allowed: true };
  }

  async function findProfileByPhone(phone: { e164: string; local: string }): Promise<any | null> {
    const bareIntl = phone.e164.replace(/^\+/, "");
    if (localAuthEnabled && localPool) {
      const res = await localPool.query(
        "SELECT * FROM public.users WHERE phone_number = ANY($1::text[]) LIMIT 1",
        [[phone.e164, phone.local, bareIntl]]
      );
      return res.rows[0] || null;
    }
    return mobileUsersRegistry[phone.e164] || null;
  }

  function upsertMobileUsersRegistry(
    phone: { e164: string; local: string },
    patch: Partial<MobileUserRegistryRecord> & { display_name: string }
  ): MobileUserRegistryRecord {
    const existing = mobileUsersRegistry[phone.e164];
    const now = Date.now();
    const deterministicUid =
      patch.uid ||
      existing?.uid ||
      `mobile-${crypto.createHash("sha256").update(phone.e164).digest("hex").slice(0, 12)}`;
    const record: MobileUserRegistryRecord = {
      uid: deterministicUid,
      phone_number: phone.e164,
      phone_local: phone.local,
      display_name: patch.display_name || existing?.display_name || `کاربر ${phone.local.slice(-4)}`,
      role: patch.role || existing?.role || "visitor",
      favorites: patch.favorites || existing?.favorites || [],
      is_suspended: patch.is_suspended ?? existing?.is_suspended ?? false,
      ban_reason: patch.ban_reason ?? existing?.ban_reason ?? null,
      phone_verified: true,
      phone_verified_at: patch.phone_verified_at || now,
      created_at: existing?.created_at || patch.created_at || now,
      updated_at: now,
    };
    mobileUsersRegistry[phone.e164] = record;
    saveMobileUsersToDisk(mobileUsersRegistry);
    return record;
  }

  function isProfileBlocked(profile: any): boolean {
    return Boolean(profile?.is_suspended && (profile?.role === "visitor" || Boolean(profile?.ban_reason?.trim())));
  }

  app.post("/api/auth/otp/request", otpRequestLimiter, async (req, res) => {
    if (!PHONE_OTP_ENABLED) {
      return res.status(403).json({
        error: "ورود با کد تایید پیامکی در حال حاضر غیرفعال است. لطفاً از ورود با ایمیل استفاده کنید.",
      });
    }
    try {
      const phone = normalizeMobileNumber(req.body?.phone);
      if (!phone) {
        return res.status(400).json({
          error: "شماره موبایل وارد شده معتبر نیست. مثال صحیح: 09123456789",
        });
      }
      if (localAuthEnabled && !localPool) {
        return res.status(503).json({ error: "پایگاه داده PostgreSQL در دسترس نیست." });
      }

      const quotaCheck = await checkPhoneOtpCooldownAndQuota(phone.e164);
      if ("retryAfterSec" in quotaCheck) {
        res.setHeader("Retry-After", String(quotaCheck.retryAfterSec));
        appendServerLog(
          {
            level: "warn",
            category: "auth",
            action: "OTP_RATE_LIMITED",
            message: `محدودیت نرخ ارسال OTP برای شماره ${phone.masked}`,
            metadata: { phoneMasked: phone.masked, retryAfterSec: quotaCheck.retryAfterSec },
          },
          req
        );
        return res.status(429).json({
          error: quotaCheck.reason,
          retryAfterSec: quotaCheck.retryAfterSec,
        });
      }

      const existingProfile = await findProfileByPhone(phone);
      if (existingProfile && isProfileBlocked(existingProfile)) {
        return res.status(403).json({
          error: existingProfile.ban_reason?.trim()
            ? `حساب کاربری شما مسدود شده است. دلیل: ${existingProfile.ban_reason.trim()}`
            : "حساب کاربری شما مسدود شده است. امکان ورود وجود ندارد.",
        });
      }

      const now = Date.now();
      const code = String(crypto.randomInt(100000, 1000000));
      const challengeId = `otp-${now}-${crypto.randomBytes(6).toString("hex")}`;
      const record: OtpChallengeRecord = {
        id: challengeId,
        phone_e164: phone.e164,
        code_hash: hashOtpCode(challengeId, phone.e164, code),
        attempts: 0,
        max_attempts: OTP_MAX_ATTEMPTS,
        expires_at: now + OTP_TTL_MS,
        consumed_at: null,
        request_ip: getClientIp(req),
        created_at: now,
      };

      const dispatchResult = await dispatchSmsOtp(phone, code);
      await saveOtpChallenge(record);
      if (!localAuthEnabled) {
        otpHourlyHistory.set(phone.e164, [
          now,
          ...(otpHourlyHistory.get(phone.e164) || []).filter((ts) => ts >= now - 3600_000),
        ]);
        otpDailyPhoneHistory.set(phone.e164, [
          now,
          ...(otpDailyPhoneHistory.get(phone.e164) || []).filter((ts) => ts >= now - 24 * 3600_000),
        ]);
        otpDailyGlobalHistory = [
          now,
          ...otpDailyGlobalHistory.filter((ts) => ts >= now - 24 * 3600_000),
        ];
      }

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "OTP_REQUESTED",
          message: `کد تایید ورود پیامکی برای ${phone.masked} صادر شد`,
          metadata: {
            phoneMasked: phone.masked,
            provider: getOtpProviderMode(),
            devMode: dispatchResult.devMode,
          },
        },
        req
      );

      return res.json({
        status: "success",
        provider: getOtpProviderMode(),
        phoneE164: phone.e164,
        phoneLocal: phone.local,
        maskedPhone: phone.masked,
        cooldownSeconds: 60,
        expiresInSeconds: 120,
        isExistingUser: Boolean(existingProfile),
        ...(dispatchResult.devMode ? { devCodeHint: code, isDevMode: true } : {}),
      });
    } catch (err: any) {
      console.error("[OTP Request Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در ارسال کد تایید." });
    }
  });

  app.post("/api/auth/otp/verify", otpVerifyLimiter, async (req, res) => {
    if (!PHONE_OTP_ENABLED) {
      return res.status(403).json({
        error: "ورود با کد تایید پیامکی در حال حاضر غیرفعال است. لطفاً از ورود با ایمیل استفاده کنید.",
      });
    }
    try {
      const phone = normalizeMobileNumber(req.body?.phone);
      const rawCode = toAsciiDigits(String(req.body?.code || "")).replace(/\D/g, "");
      const requestedDisplayName =
        typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 80) : "";

      if (!phone) {
        return res.status(400).json({ error: "شماره موبایل نامعتبر است." });
      }
      if (!/^\d{6}$/.test(rawCode)) {
        return res.status(400).json({ error: "کد تایید باید دقیقاً ۶ رقم عددی باشد." });
      }
      if (localAuthEnabled && !localPool) {
        return res.status(503).json({ error: "پایگاه داده PostgreSQL در دسترس نیست." });
      }

      const existingProfile = await findProfileByPhone(phone);
      if (existingProfile && isProfileBlocked(existingProfile)) {
        return res.status(403).json({
          error: existingProfile.ban_reason?.trim()
            ? `حساب کاربری شما مسدود شده است. دلیل: ${existingProfile.ban_reason.trim()}`
            : "حساب کاربری شما مسدود شده است.",
        });
      }
      if (!existingProfile && req.body?.acceptedTerms !== true) {
        return res.status(400).json({
          error: "مطالعه و تایید قوانین و مقررات سامانه برای ثبت‌نام الزامی است.",
        });
      }

      const challenge = await getLatestActiveOtpChallenge(phone.e164);
      const now = Date.now();
      if (!challenge) {
        return res.status(400).json({ error: "کد تاییدی برای این شماره یافت نشد. لطفاً مجدداً کد بگیرید." });
      }

      if (challenge.expires_at < now) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(400).json({ error: "کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید." });
      }

      if (challenge.attempts >= challenge.max_attempts) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(429).json({
          error: "تعداد تلاش‌های اشتباه به حد نصاب رسید و این کد باطل شد. لطفاً کد جدید درخواست کنید.",
        });
      }

      const candidateHash = hashOtpCode(challenge.id, phone.e164, rawCode);
      const isMatch = verifyOtpHashConstantTime(challenge.code_hash, candidateHash);

      if (!isMatch) {
        const nextAttempts = challenge.attempts + 1;
        const exhausted = nextAttempts >= challenge.max_attempts;
        await incrementOtpChallengeAttempts(challenge, nextAttempts, exhausted, now);

        appendServerLog(
          {
            level: "warn",
            category: "auth",
            action: "OTP_FAILED_ATTEMPT",
            message: `ورود کد اشتباه برای ${phone.masked} (تلاش ${nextAttempts} از ${challenge.max_attempts})`,
            metadata: { phoneMasked: phone.masked, attempts: nextAttempts },
          },
          req
        );

        const remaining = Math.max(0, challenge.max_attempts - nextAttempts);
        return res.status(401).json({
          error:
            remaining > 0
              ? `کد تایید وارد شده صحیح نیست (${remaining} تلاش باقی‌مانده).`
              : "تعداد تلاش‌های اشتباه تمام شد و کد باطل گردید. لطفاً کد جدید بگیرید.",
        });
      }

      // Consume verified challenge immediately (one-time use)
      await consumeOtpChallenge(challenge.id, now);

      const fallbackDisplayName =
        existingProfile?.display_name?.trim() || requestedDisplayName || `کاربر ${phone.local.slice(-4)}`;

      // Standalone PostgreSQL session issuance
      if (localAuthEnabled && localPool) {
        const result = await findOrCreatePhoneOtpUser(localPool, phone.e164, phone.local, requestedDisplayName);
        if (result.blocked) {
          return res.status(403).json({
            error: result.banReason?.trim()
              ? `حساب کاربری شما مسدود شده است. دلیل: ${result.banReason.trim()}`
              : "حساب کاربری شما مسدود شده است.",
          });
        }

        setLocalSessionCookie(req, res, result.session.token, result.session.expiresAt);
        appendServerLog(
          {
            level: "info",
            category: "auth",
            action: "OTP_VERIFIED",
            message: `ورود موفق با شماره موبایل ${phone.masked} در PostgreSQL`,
            actorId: result.user.uid,
            actorName: result.user.display_name || fallbackDisplayName,
            metadata: { phoneMasked: phone.masked, mode: "local" },
          },
          req
        );
        return res.json({
          status: "success",
          mode: "local",
          user: result.user,
          phoneE164: phone.e164,
          phoneLocal: phone.local,
          displayName: result.user.display_name || fallbackDisplayName,
          isNewUser: result.isNewUser,
        });
      }

      // Preview mode fallback when LOCAL_AUTH_MODE is disabled
      if (!isOtpDevModeEnabled()) {
        return res.status(503).json({
          error: "حالت احراز هویت پایگاه داده محلی روی سرور فعال نیست.",
        });
      }

      const savedRegistry = upsertMobileUsersRegistry(phone, {
        uid: existingProfile?.uid,
        display_name: fallbackDisplayName,
        role: existingProfile?.role || "visitor",
        favorites: existingProfile?.favorites || [],
        phone_verified_at: now,
      });
      const resolvedRole = savedRegistry.role === "admin" || savedRegistry.role === "seller" ? savedRegistry.role : "visitor";
      setPreviewSessionCookie(req, res, {
        uid: savedRegistry.uid,
        displayName: savedRegistry.display_name,
        role: resolvedRole,
      });
      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "OTP_VERIFIED",
          message: `ورود موفق OTP در حالت پیش‌نمایش برای ${phone.masked}`,
          actorId: savedRegistry.uid,
          actorName: savedRegistry.display_name,
          metadata: { phoneMasked: phone.masked, mode: "demo" },
        },
        req
      );
      return res.json({
        status: "success",
        mode: "demo",
        uid: savedRegistry.uid,
        phoneE164: phone.e164,
        phoneLocal: phone.local,
        displayName: savedRegistry.display_name,
        isNewUser: !existingProfile,
      });
    } catch (err: any) {
      console.error("[OTP Verify Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در تایید کد یک‌بارمصرف." });
    }
  });

  // ==========================================
  // Phase E: Transactional Email Infrastructure (Signup Activation, Verification, Email Change, Password Change & Recovery via Resend)
  // ==========================================
  const EMAIL_VERIFY_TTL_MS = 5 * 60_000;
  const PW_RESET_TTL_MS = 5 * 60_000;

  async function findProfileByEmail(normalizedEmail: string): Promise<any | null> {
    if (localAuthEnabled && localPool) {
      const res = await localPool.query(
        "SELECT * FROM public.users WHERE lower(btrim(email)) = $1 LIMIT 1",
        [normalizedEmail]
      );
      return res.rows[0] || null;
    }
    return null;
  }

  app.post("/api/local-auth/register", otpRequestLimiter, async (req, res) => {
    if (!localAuthEnabled || !localPool) {
      return res.status(503).json({ error: "Local authentication is not enabled." });
    }
    const { email, password, displayName, role, acceptedTerms } = req.body || {};
    if (![email, password, displayName].every((value) => typeof value === "string")) {
      return res.status(400).json({ error: "Invalid registration details." });
    }
    if (acceptedTerms !== true) {
      return res.status(400).json({ error: "مطالعه و تایید قوانین و مقررات سامانه برای ثبت‌نام الزامی است." });
    }
    if (role !== undefined && role !== "visitor") {
      return res.status(403).json({
        error: "امکان انتخاب نوع حساب در ثبت‌نام عمومی وجود ندارد. حساب جدید فقط به عنوان کاربر عادی ایجاد می‌شود.",
      });
    }
    const emailInfo = normalizeEmailAddress(email);
    if (!emailInfo) {
      return res.status(400).json({ error: "Invalid email address." });
    }

    const client = await localPool.connect().catch(() => null);
    if (!client) return res.status(503).json({ error: "Database unavailable." });

    try {
      await client.query("BEGIN");
      const uid = await registerLocalAccount(client, emailInfo.email, password, displayName, "visitor");
      const session = await issueLocalSession(client, uid);
      const user = await resolveLocalSession(client, session.token);
      await client.query("COMMIT");
      setLocalSessionCookie(req, res, session.token, session.expiresAt);

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "LOCAL_ACCOUNT_REGISTERED",
          message: `حساب کاربری جدید برای ${emailInfo.masked} ایجاد شد و نشست کاربری صادر گردید`,
          actorId: uid,
          actorName: displayName.trim(),
          metadata: { emailMasked: emailInfo.masked },
        },
        req
      );

      return res.status(201).json({
        status: "success",
        mode: "local",
        requiresEmailVerification: false,
        user,
        hasPassword: true,
      });
    } catch (err: any) {
      await client.query("ROLLBACK").catch(() => {});
      if (err?.code === "23505") {
        return res.status(409).json({ error: "This email is already registered." });
      }
      if (err?.code === "DUPLICATE_STORE_NAME") {
        return res.status(409).json({ error: err.message });
      }
      if (
        err?.message?.startsWith("Invalid") ||
        err?.message?.startsWith("Password must") ||
        err?.message?.startsWith("Public registration")
      ) {
        return res.status(400).json({ error: err.message });
      }
      if (err?.message?.includes("suspended")) {
        return res.status(403).json({ error: "حساب کاربری مسدود شده است." });
      }
      console.error("[Local Register Email Activation Error]", err);
      return res.status(500).json({ error: err?.message || "Registration failed." });
    } finally {
      client.release();
    }
  });

  app.post("/api/auth/email-activation/resend", otpRequestLimiter, async (req, res) => {
    try {
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "فعال‌سازی ایمیل نیازمند اتصال پایگاه داده PostgreSQL است." });
      }
      const emailInfo = normalizeEmailAddress(String(req.body?.email || ""));
      if (!emailInfo) {
        return res.status(400).json({ error: "فرمت آدرس ایمیل معتبر نیست." });
      }

      const activateKey = `emailactivate:${emailInfo.email}`;
      const quotaCheck = await checkPhoneOtpCooldownAndQuota(activateKey);
      if ("retryAfterSec" in quotaCheck) {
        res.setHeader("Retry-After", String(quotaCheck.retryAfterSec));
        return res.status(429).json({
          error: quotaCheck.reason,
          retryAfterSec: quotaCheck.retryAfterSec,
        });
      }

      const existingProfile = await findProfileByEmail(emailInfo.email);
      if (!existingProfile || isProfileBlocked(existingProfile) || existingProfile.email_verified) {
        return res.json({
          status: "success",
          email: emailInfo.email,
          maskedEmail: emailInfo.masked,
          cooldownSeconds: 60,
          expiresInSeconds: 300,
        });
      }

      const now = Date.now();
      const code = String(crypto.randomInt(100000, 1000000));
      const challengeId = `eact-${now}-${crypto.randomBytes(6).toString("hex")}`;
      const record: OtpChallengeRecord = {
        id: challengeId,
        phone_e164: activateKey,
        code_hash: hashOtpCode(challengeId, activateKey, code),
        attempts: 0,
        max_attempts: OTP_MAX_ATTEMPTS,
        expires_at: now + EMAIL_VERIFY_TTL_MS,
        consumed_at: null,
        request_ip: getClientIp(req),
        created_at: now,
      };

      const dispatchResult = await dispatchTransactionalEmail({
        to: emailInfo.email,
        maskedTo: emailInfo.masked,
        purpose: "verification",
        code,
        ttlMinutes: 5,
        userName: existingProfile.display_name || undefined,
      });
      await saveOtpChallenge(record);

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "EMAIL_ACTIVATION_RESENT",
          message: `کد فعال‌سازی حساب برای ${emailInfo.masked} مجدداً ارسال شد`,
          actorId: existingProfile.uid,
          actorName: existingProfile.display_name,
          metadata: { emailMasked: emailInfo.masked, devMode: dispatchResult.devMode },
        },
        req
      );

      return res.json({
        status: "success",
        email: emailInfo.email,
        maskedEmail: emailInfo.masked,
        cooldownSeconds: 60,
        expiresInSeconds: 300,
        ...(dispatchResult.devMode ? { devCodeHint: code, isDevMode: true } : {}),
      });
    } catch (err: any) {
      console.error("[Email Activation Resend Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در ارسال مجدد کد فعال‌سازی." });
    }
  });

  app.post("/api/auth/email-activation/verify", otpVerifyLimiter, async (req, res) => {
    try {
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "فعال‌سازی ایمیل نیازمند اتصال پایگاه داده PostgreSQL است." });
      }
      const emailInfo = normalizeEmailAddress(String(req.body?.email || ""));
      const rawCode = toAsciiDigits(String(req.body?.code || "")).replace(/\D/g, "");
      if (!emailInfo) {
        return res.status(400).json({ error: "آدرس ایمیل نامعتبر است." });
      }
      if (!/^\d{6}$/.test(rawCode)) {
        return res.status(400).json({ error: "کد فعال‌سازی باید دقیقاً ۶ رقم عددی باشد." });
      }

      const activateKey = `emailactivate:${emailInfo.email}`;
      const challenge = await getLatestActiveOtpChallenge(activateKey);
      const now = Date.now();
      if (!challenge) {
        return res.status(400).json({ error: "کد فعال‌سازی معتبری برای این ایمیل یافت نشد. لطفاً کد جدید دریافت کنید." });
      }
      if (challenge.expires_at < now) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(400).json({ error: "کد فعال‌سازی منقضی شده است. لطفاً کد جدید درخواست کنید." });
      }
      if (challenge.attempts >= challenge.max_attempts) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(429).json({
          error: "تعداد تلاش‌های اشتباه به حد نصاب رسید و کد باطل شد. لطفاً کد جدید بگیرید.",
        });
      }

      const candidateHash = hashOtpCode(challenge.id, activateKey, rawCode);
      const isMatch = verifyOtpHashConstantTime(challenge.code_hash, candidateHash);
      if (!isMatch) {
        const nextAttempts = challenge.attempts + 1;
        const exhausted = nextAttempts >= challenge.max_attempts;
        await incrementOtpChallengeAttempts(challenge, nextAttempts, exhausted, now);
        const remaining = Math.max(0, challenge.max_attempts - nextAttempts);
        return res.status(401).json({
          error:
            remaining > 0
              ? `کد فعال‌سازی وارد شده صحیح نیست (${remaining} تلاش باقی‌مانده).`
              : "تعداد تلاش‌های اشتباه تمام شد و کد باطل گردید. لطفاً کد جدید بگیرید.",
        });
      }

      await consumeOtpChallenge(challenge.id, now);
      const activated = await activateLocalEmailAccount(localPool, emailInfo.email);
      if (!activated.found) {
        return res.status(404).json({ error: "حساب کاربری با این ایمیل یافت نشد." });
      }
      if (activated.blocked) {
        return res.status(403).json({
          error: activated.banReason?.trim()
            ? `حساب کاربری مسدود است: ${activated.banReason.trim()}`
            : "امکان فعال‌سازی این حساب کاربری وجود ندارد.",
        });
      }

      setLocalSessionCookie(req, res, activated.session.token, activated.session.expiresAt);
      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "EMAIL_ACTIVATED",
          message: `ایمیل ${emailInfo.masked} تایید و حساب کاربری فعال شد`,
          actorId: activated.user.uid,
          actorName: activated.user.display_name,
          metadata: { emailMasked: emailInfo.masked },
        },
        req
      );

      return res.json({
        status: "success",
        mode: "local",
        user: activated.user,
        hasPassword: true,
      });
    } catch (err: any) {
      console.error("[Email Activation Verify Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در فعال‌سازی حساب کاربری." });
    }
  });

  app.post("/api/auth/email-verification/request", otpRequestLimiter, async (req, res) => {
    try {
      const authCtx = await requireAuth(req, res);
      if (!authCtx) return;
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "تایید ایمیل نیازمند اتصال پایگاه داده PostgreSQL است." });
      }

      const actorRes = await localPool.query(
        "SELECT uid, email, display_name, email_verified, is_suspended FROM public.users WHERE uid = $1 LIMIT 1",
        [authCtx.authUser.uid]
      );
      const actorRow = actorRes.rows[0];
      if (!actorRow || actorRow.is_suspended) {
        return res.status(403).json({ error: "حساب کاربری در دسترس نیست." });
      }
      const emailInfo = normalizeEmailAddress(String(actorRow.email || ""));
      if (!emailInfo) {
        return res.status(400).json({ error: "آدرس ایمیل معتبری برای این حساب ثبت نشده است." });
      }
      if (actorRow.email_verified) {
        return res.json({
          status: "already_verified",
          email: emailInfo.email,
          maskedEmail: emailInfo.masked,
          alreadyVerified: true,
        });
      }

      const verifyKey = `emailverify:${actorRow.uid}:${emailInfo.email}`;
      const quotaCheck = await checkPhoneOtpCooldownAndQuota(verifyKey);
      if ("retryAfterSec" in quotaCheck) {
        res.setHeader("Retry-After", String(quotaCheck.retryAfterSec));
        return res.status(429).json({
          error: quotaCheck.reason,
          retryAfterSec: quotaCheck.retryAfterSec,
        });
      }

      const now = Date.now();
      const code = String(crypto.randomInt(100000, 1000000));
      const challengeId = `everify-${now}-${crypto.randomBytes(6).toString("hex")}`;
      const record: OtpChallengeRecord = {
        id: challengeId,
        phone_e164: verifyKey,
        code_hash: hashOtpCode(challengeId, verifyKey, code),
        attempts: 0,
        max_attempts: OTP_MAX_ATTEMPTS,
        expires_at: now + EMAIL_VERIFY_TTL_MS,
        consumed_at: null,
        request_ip: getClientIp(req),
        created_at: now,
      };

      const dispatchResult = await dispatchTransactionalEmail({
        to: emailInfo.email,
        maskedTo: emailInfo.masked,
        purpose: "verification",
        code,
        ttlMinutes: 5,
        userName: actorRow.display_name || undefined,
      });
      await saveOtpChallenge(record);

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "EMAIL_VERIFICATION_REQUESTED",
          message: `کد تایید ایمیل برای ${emailInfo.masked} صادر شد`,
          actorId: actorRow.uid,
          actorName: actorRow.display_name,
          metadata: { emailMasked: emailInfo.masked, devMode: dispatchResult.devMode },
        },
        req
      );

      return res.json({
        status: "success",
        email: emailInfo.email,
        maskedEmail: emailInfo.masked,
        cooldownSeconds: 60,
        expiresInSeconds: 300,
        ...(dispatchResult.devMode ? { devCodeHint: code, isDevMode: true } : {}),
      });
    } catch (err: any) {
      console.error("[Email Verification Request Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در ارسال ایمیل تایید." });
    }
  });

  app.post("/api/auth/email-verification/verify", otpVerifyLimiter, async (req, res) => {
    try {
      const authCtx = await requireAuth(req, res);
      if (!authCtx) return;
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "تایید ایمیل نیازمند اتصال پایگاه داده PostgreSQL است." });
      }

      const rawCode = toAsciiDigits(String(req.body?.code || "")).replace(/\D/g, "");
      if (!/^\d{6}$/.test(rawCode)) {
        return res.status(400).json({ error: "کد تایید باید دقیقاً ۶ رقم عددی باشد." });
      }

      const actorRes = await localPool.query(
        "SELECT uid, email, display_name, email_verified, is_suspended FROM public.users WHERE uid = $1 LIMIT 1",
        [authCtx.authUser.uid]
      );
      const actorRow = actorRes.rows[0];
      if (!actorRow || actorRow.is_suspended) {
        return res.status(403).json({ error: "حساب کاربری در دسترس نیست." });
      }
      const emailInfo = normalizeEmailAddress(String(actorRow.email || ""));
      if (!emailInfo) {
        return res.status(400).json({ error: "آدرس ایمیل معتبری برای این حساب ثبت نشده است." });
      }

      const verifyKey = `emailverify:${actorRow.uid}:${emailInfo.email}`;
      const challenge = await getLatestActiveOtpChallenge(verifyKey);
      const now = Date.now();
      if (!challenge) {
        return res.status(400).json({ error: "کد تاییدی برای ایمیل شما یافت نشد. لطفاً مجدداً کد درخواست دهید." });
      }
      if (challenge.expires_at < now) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(400).json({ error: "کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید." });
      }
      if (challenge.attempts >= challenge.max_attempts) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(429).json({
          error: "تعداد تلاش‌های اشتباه به حد نصاب رسید و کد باطل شد. لطفاً کد جدید بگیرید.",
        });
      }

      const candidateHash = hashOtpCode(challenge.id, verifyKey, rawCode);
      const isMatch = verifyOtpHashConstantTime(challenge.code_hash, candidateHash);
      if (!isMatch) {
        const nextAttempts = challenge.attempts + 1;
        const exhausted = nextAttempts >= challenge.max_attempts;
        await incrementOtpChallengeAttempts(challenge, nextAttempts, exhausted, now);
        const remaining = Math.max(0, challenge.max_attempts - nextAttempts);
        return res.status(401).json({
          error:
            remaining > 0
              ? `کد تایید وارد شده صحیح نیست (${remaining} تلاش باقی‌مانده).`
              : "تعداد تلاش‌های اشتباه تمام شد و کد باطل گردید. لطفاً کد جدید بگیرید.",
        });
      }

      await consumeOtpChallenge(challenge.id, now);
      const updatedUser = await markLocalEmailVerified(localPool, actorRow.uid, emailInfo.email);
      if (!updatedUser) {
        return res.status(404).json({ error: "حساب کاربری یافت نشد." });
      }

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "EMAIL_VERIFIED",
          message: `ایمیل ${emailInfo.masked} با موفقیت تایید شد`,
          actorId: updatedUser.uid,
          actorName: updatedUser.display_name,
          metadata: { emailMasked: emailInfo.masked },
        },
        req
      );

      return res.json({ status: "success", user: updatedUser });
    } catch (err: any) {
      console.error("[Email Verification Verify Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در تایید آدرس ایمیل." });
    }
  });

  app.post("/api/auth/email-change/request", otpRequestLimiter, async (req, res) => {
    try {
      const authCtx = await requireAuth(req, res);
      if (!authCtx) return;
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "تغییر ایمیل نیازمند اتصال پایگاه داده PostgreSQL است." });
      }

      const emailInfo = normalizeEmailAddress(String(req.body?.newEmail || ""));
      if (!emailInfo) {
        return res.status(400).json({ error: "فرمت آدرس ایمیل جدید معتبر نیست." });
      }

      const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : undefined;
      let passCheck: { hasPassword: boolean; email: string; role: string };
      try {
        passCheck = await verifyLocalUserPassword(localPool, authCtx.authUser.uid, currentPassword);
      } catch (err: any) {
        const msg = String(err?.message || "");
        if (msg.includes("Current password is incorrect")) {
          return res.status(401).json({ error: "رمز عبور فعلی اشتباه است." });
        }
        return res.status(403).json({ error: "حساب کاربری در دسترس نیست." });
      }

      if (passCheck.email === emailInfo.email) {
        return res.status(400).json({ error: "ایمیل جدید با ایمیل فعلی حساب شما یکسان است." });
      }
      if (passCheck.role === "admin" && getAllowedAdminEmail() && emailInfo.email !== getAllowedAdminEmail()) {
        return res.status(403).json({ error: "تغییر ایمیل مدیر کل به دلیل قفل ADMIN_ALLOWED_EMAIL مجاز نیست." });
      }
      const allowedAdminEmail = getAllowedAdminEmail();
      if (allowedAdminEmail && emailInfo.email === allowedAdminEmail && passCheck.role !== "admin") {
        return res.status(403).json({ error: "این ایمیل برای حساب مدیریت رزرو شده است." });
      }

      const existingOwner = await findProfileByEmail(emailInfo.email);
      if (existingOwner && existingOwner.uid !== authCtx.authUser.uid) {
        return res.status(409).json({ error: "این ایمیل قبلاً در حساب کاربری دیگری ثبت شده است." });
      }

      const changeKey = `emailchange:${authCtx.authUser.uid}:${emailInfo.email}`;
      const quotaCheck = await checkPhoneOtpCooldownAndQuota(changeKey);
      if ("retryAfterSec" in quotaCheck) {
        res.setHeader("Retry-After", String(quotaCheck.retryAfterSec));
        return res.status(429).json({
          error: quotaCheck.reason,
          retryAfterSec: quotaCheck.retryAfterSec,
        });
      }

      const now = Date.now();
      const code = String(crypto.randomInt(100000, 1000000));
      const challengeId = `echg-${now}-${crypto.randomBytes(6).toString("hex")}`;
      const record: OtpChallengeRecord = {
        id: challengeId,
        phone_e164: changeKey,
        code_hash: hashOtpCode(challengeId, changeKey, code),
        attempts: 0,
        max_attempts: OTP_MAX_ATTEMPTS,
        expires_at: now + EMAIL_VERIFY_TTL_MS,
        consumed_at: null,
        request_ip: getClientIp(req),
        created_at: now,
      };

      const dispatchResult = await dispatchTransactionalEmail({
        to: emailInfo.email,
        maskedTo: emailInfo.masked,
        purpose: "email_change",
        code,
        ttlMinutes: 5,
        userName: authCtx.authUser.displayName,
      });
      await saveOtpChallenge(record);

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "EMAIL_CHANGE_REQUESTED",
          message: `کد تایید تغییر ایمیل به ${emailInfo.masked} ارسال شد`,
          actorId: authCtx.authUser.uid,
          actorName: authCtx.authUser.displayName,
          metadata: { emailMasked: emailInfo.masked, devMode: dispatchResult.devMode },
        },
        req
      );

      return res.json({
        status: "success",
        email: emailInfo.email,
        maskedEmail: emailInfo.masked,
        cooldownSeconds: 60,
        expiresInSeconds: 300,
        ...(dispatchResult.devMode ? { devCodeHint: code, isDevMode: true } : {}),
      });
    } catch (err: any) {
      console.error("[Email Change Request Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در ارسال کد تایید ایمیل جدید." });
    }
  });

  app.post("/api/auth/email-change/verify", otpVerifyLimiter, async (req, res) => {
    try {
      const authCtx = await requireAuth(req, res);
      if (!authCtx) return;
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "تغییر ایمیل نیازمند اتصال پایگاه داده PostgreSQL است." });
      }

      const emailInfo = normalizeEmailAddress(String(req.body?.newEmail || ""));
      const rawCode = toAsciiDigits(String(req.body?.code || "")).replace(/\D/g, "");
      if (!emailInfo) {
        return res.status(400).json({ error: "آدرس ایمیل جدید نامعتبر است." });
      }
      if (!/^\d{6}$/.test(rawCode)) {
        return res.status(400).json({ error: "کد تایید باید دقیقاً ۶ رقم عددی باشد." });
      }

      const changeKey = `emailchange:${authCtx.authUser.uid}:${emailInfo.email}`;
      const challenge = await getLatestActiveOtpChallenge(changeKey);
      const now = Date.now();
      if (!challenge) {
        return res.status(400).json({ error: "کد تاییدی برای تغییر به این ایمیل یافت نشد. لطفاً مجدداً کد بگیرید." });
      }
      if (challenge.expires_at < now) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(400).json({ error: "کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید." });
      }
      if (challenge.attempts >= challenge.max_attempts) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(429).json({
          error: "تعداد تلاش‌های اشتباه به حد نصاب رسید و کد باطل شد. لطفاً کد جدید بگیرید.",
        });
      }

      const candidateHash = hashOtpCode(challenge.id, changeKey, rawCode);
      const isMatch = verifyOtpHashConstantTime(challenge.code_hash, candidateHash);
      if (!isMatch) {
        const nextAttempts = challenge.attempts + 1;
        const exhausted = nextAttempts >= challenge.max_attempts;
        await incrementOtpChallengeAttempts(challenge, nextAttempts, exhausted, now);
        const remaining = Math.max(0, challenge.max_attempts - nextAttempts);
        return res.status(401).json({
          error:
            remaining > 0
              ? `کد تایید وارد شده صحیح نیست (${remaining} تلاش باقی‌مانده).`
              : "تعداد تلاش‌های اشتباه تمام شد و کد باطل گردید. لطفاً کد جدید بگیرید.",
        });
      }

      await consumeOtpChallenge(challenge.id, now);
      const changed = await changeLocalEmail(localPool, authCtx.authUser.uid, emailInfo.email);
      setLocalSessionCookie(req, res, changed.session.token, changed.session.expiresAt);

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "EMAIL_CHANGED",
          message: `ایمیل حساب کاربری به ${emailInfo.masked} تغییر یافت و تایید شد`,
          actorId: changed.user.uid,
          actorName: changed.user.display_name,
          metadata: { emailMasked: emailInfo.masked },
        },
        req
      );

      return res.json({ status: "success", user: changed.user });
    } catch (err: any) {
      console.error("[Email Change Verify Error]", err);
      const msg = String(err?.message || "خطا در تغییر ایمیل.");
      if (msg.includes("قبلاً") || msg.includes("ADMIN_ALLOWED_EMAIL") || msg.includes("رزرو")) {
        return res.status(409).json({ error: msg });
      }
      return res.status(500).json({ error: msg });
    }
  });

  // ==========================================
  // Email Password Recovery (OTP-Verified Reset)
  // ==========================================
  app.post("/api/auth/password-recovery/request", otpRequestLimiter, async (req, res) => {
    try {
      const emailInfo = normalizeEmailAddress(req.body?.email);
      if (!emailInfo) {
        return res.status(400).json({ error: "فرمت آدرس ایمیل وارد شده معتبر نیست." });
      }
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "بازیابی رمز عبور نیازمند اتصال پایگاه داده محلی PostgreSQL است." });
      }

      const recoveryKey = `pwreset:${emailInfo.email}`;
      const quotaCheck = await checkPhoneOtpCooldownAndQuota(recoveryKey);
      if ("retryAfterSec" in quotaCheck) {
        res.setHeader("Retry-After", String(quotaCheck.retryAfterSec));
        return res.status(429).json({
          error: quotaCheck.reason,
          retryAfterSec: quotaCheck.retryAfterSec,
        });
      }

      const existingProfile = await findProfileByEmail(emailInfo.email);
      if (!existingProfile || isProfileBlocked(existingProfile)) {
        return res.json({
          status: "success",
          email: emailInfo.email,
          maskedEmail: emailInfo.masked,
          cooldownSeconds: 60,
          expiresInSeconds: 300,
        });
      }

      if (existingProfile.role === "admin" && !isAdminEmailAuthorized(existingProfile.email)) {
        return res.status(403).json({
          error: "بازیابی حساب مدیریت فقط برای ایمیل مجاز سیستم امکان‌پذیر است.",
        });
      }

      const now = Date.now();
      const code = String(crypto.randomInt(100000, 1000000));
      const challengeId = `pwrst-${now}-${crypto.randomBytes(6).toString("hex")}`;
      const record: OtpChallengeRecord = {
        id: challengeId,
        phone_e164: recoveryKey,
        code_hash: hashOtpCode(challengeId, recoveryKey, code),
        attempts: 0,
        max_attempts: OTP_MAX_ATTEMPTS,
        expires_at: now + PW_RESET_TTL_MS,
        consumed_at: null,
        request_ip: getClientIp(req),
        created_at: now,
      };

      const dispatchResult = await dispatchTransactionalEmail({
        to: emailInfo.email,
        maskedTo: emailInfo.masked,
        purpose: "recovery",
        code,
        ttlMinutes: 5,
        userName: existingProfile.display_name || undefined,
      });
      await saveOtpChallenge(record);

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "PASSWORD_RECOVERY_REQUESTED",
          message: `کد بازیابی رمز عبور برای ${emailInfo.masked} صادر شد`,
          actorId: existingProfile.uid,
          actorName: existingProfile.display_name,
          metadata: { emailMasked: emailInfo.masked, devMode: dispatchResult.devMode },
        },
        req
      );

      return res.json({
        status: "success",
        email: emailInfo.email,
        maskedEmail: emailInfo.masked,
        cooldownSeconds: 60,
        expiresInSeconds: 300,
        ...(dispatchResult.devMode ? { devCodeHint: code, isDevMode: true } : {}),
      });
    } catch (err: any) {
      console.error("[Password Recovery Request Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در ارسال کد بازیابی رمز عبور." });
    }
  });

  app.post("/api/auth/password-recovery/verify", otpVerifyLimiter, async (req, res) => {
    try {
      const emailInfo = normalizeEmailAddress(req.body?.email);
      const rawCode = toAsciiDigits(String(req.body?.code || "")).replace(/\D/g, "");
      const newPassword = req.body?.newPassword;

      if (!emailInfo) {
        return res.status(400).json({ error: "آدرس ایمیل نامعتبر است." });
      }
      if (!/^\d{6}$/.test(rawCode)) {
        return res.status(400).json({ error: "کد بازیابی باید دقیقاً ۶ رقم عددی باشد." });
      }
      if (typeof newPassword !== "string" || newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 1024) {
        return res.status(400).json({ error: "Password must contain at least 8 characters" });
      }
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "حالت احراز هویت پایگاه داده محلی روی سرور فعال نیست." });
      }

      const recoveryKey = `pwreset:${emailInfo.email}`;
      const challenge = await getLatestActiveOtpChallenge(recoveryKey);
      const now = Date.now();
      if (!challenge) {
        return res.status(400).json({ error: "کد بازیابی معتبری برای این ایمیل یافت نشد. لطفاً مجدداً درخواست دهید." });
      }
      if (challenge.expires_at < now) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(400).json({ error: "کد بازیابی منقضی شده است. لطفاً کد جدید دریافت کنید." });
      }
      if (challenge.attempts >= challenge.max_attempts) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(429).json({
          error: "تعداد تلاش‌های اشتباه به حد نصاب رسید و کد بازیابی باطل شد. لطفاً کد جدید درخواست کنید.",
        });
      }

      const candidateHash = hashOtpCode(challenge.id, recoveryKey, rawCode);
      const isMatch = verifyOtpHashConstantTime(challenge.code_hash, candidateHash);
      if (!isMatch) {
        const nextAttempts = challenge.attempts + 1;
        const exhausted = nextAttempts >= challenge.max_attempts;
        await incrementOtpChallengeAttempts(challenge, nextAttempts, exhausted, now);
        const remaining = Math.max(0, challenge.max_attempts - nextAttempts);
        return res.status(401).json({
          error:
            remaining > 0
              ? `کد بازیابی وارد شده صحیح نیست (${remaining} تلاش باقی‌مانده).`
              : "تعداد تلاش‌های اشتباه تمام شد و کد باطل گردید. لطفاً کد جدید بگیرید.",
        });
      }

      await consumeOtpChallenge(challenge.id, now);

      const resetResult = await resetLocalPasswordByEmail(localPool, emailInfo.email, newPassword);
      if (!resetResult.found) {
        return res.status(404).json({ error: "حساب کاربری با این ایمیل یافت نشد." });
      }
      if (resetResult.blocked) {
        return res.status(403).json({
          error: resetResult.banReason?.trim()
            ? `امکان بازیابی وجود ندارد: ${resetResult.banReason.trim()}`
            : "امکان بازیابی برای این حساب کاربری وجود ندارد.",
        });
      }

      clearAccountLoginLockout(emailInfo.email);
      setLocalSessionCookie(req, res, resetResult.session.token, resetResult.session.expiresAt);
      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "PASSWORD_RECOVERY_COMPLETED",
          message: `تغییر و بازیابی رمز عبور با ایمیل برای ${emailInfo.masked}`,
          actorId: resetResult.user.uid,
          actorName: resetResult.user.display_name,
          metadata: { emailMasked: emailInfo.masked },
        },
        req
      );

      return res.json({
        status: "success",
        mode: "local",
        user: resetResult.user,
        hasPassword: true,
      });
    } catch (err: any) {
      console.error("[Password Recovery Verify Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در بازیابی رمز عبور." });
    }
  });

  // ==========================================
  // Authenticated Password Change (2-Step Email Code Verification)
  // ==========================================
  app.post("/api/auth/password-change/request", otpRequestLimiter, async (req, res) => {
    try {
      const authCtx = await requireAuth(req, res);
      if (!authCtx) return;
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "تغییر رمز عبور نیازمند اتصال پایگاه داده PostgreSQL است." });
      }

      const actorRes = await localPool.query(
        "SELECT uid, email, display_name, role, is_suspended FROM public.users WHERE uid = $1 LIMIT 1",
        [authCtx.authUser.uid]
      );
      const actorRow = actorRes.rows[0];
      if (!actorRow || actorRow.is_suspended) {
        return res.status(403).json({ error: "حساب کاربری در دسترس نیست." });
      }

      const emailInfo = normalizeEmailAddress(String(actorRow.email || ""));
      if (!emailInfo) {
        return res.status(400).json({
          error: "برای تغییر یا تنظیم رمز عبور ابتدا یک آدرس ایمیل معتبر در حساب کاربری ثبت کنید.",
        });
      }
      if (actorRow.role === "admin" && !isAdminEmailAuthorized(emailInfo.email)) {
        return res.status(403).json({ error: "دسترسی مدیریت فقط برای ایمیل مجاز فعال است." });
      }

      const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : undefined;
      try {
        await verifyLocalUserPassword(localPool, actorRow.uid, currentPassword);
      } catch (err: any) {
        const msg = String(err?.message || "");
        if (msg.includes("Current password is incorrect")) {
          return res.status(401).json({ error: "Current password is incorrect." });
        }
        return res.status(403).json({ error: "حساب کاربری در دسترس نیست." });
      }

      const pwChangeKey = `pwchange:${actorRow.uid}:${emailInfo.email}`;
      const quotaCheck = await checkPhoneOtpCooldownAndQuota(pwChangeKey);
      if ("retryAfterSec" in quotaCheck) {
        res.setHeader("Retry-After", String(quotaCheck.retryAfterSec));
        return res.status(429).json({
          error: quotaCheck.reason,
          retryAfterSec: quotaCheck.retryAfterSec,
        });
      }

      const now = Date.now();
      const code = String(crypto.randomInt(100000, 1000000));
      const challengeId = `pwchg-${now}-${crypto.randomBytes(6).toString("hex")}`;
      const record: OtpChallengeRecord = {
        id: challengeId,
        phone_e164: pwChangeKey,
        code_hash: hashOtpCode(challengeId, pwChangeKey, code),
        attempts: 0,
        max_attempts: OTP_MAX_ATTEMPTS,
        expires_at: now + PW_RESET_TTL_MS,
        consumed_at: null,
        request_ip: getClientIp(req),
        created_at: now,
      };

      const dispatchResult = await dispatchTransactionalEmail({
        to: emailInfo.email,
        maskedTo: emailInfo.masked,
        purpose: "password_change_code",
        code,
        ttlMinutes: 5,
        userName: actorRow.display_name || undefined,
      });
      await saveOtpChallenge(record);

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "PASSWORD_CHANGE_CODE_REQUESTED",
          message: `کد تایید تغییر رمز عبور به ${emailInfo.masked} ارسال شد`,
          actorId: actorRow.uid,
          actorName: actorRow.display_name,
          metadata: { emailMasked: emailInfo.masked, devMode: dispatchResult.devMode },
        },
        req
      );

      return res.json({
        status: "success",
        email: emailInfo.email,
        maskedEmail: emailInfo.masked,
        cooldownSeconds: 60,
        expiresInSeconds: 300,
        ...(dispatchResult.devMode ? { devCodeHint: code, isDevMode: true } : {}),
      });
    } catch (err: any) {
      console.error("[Password Change Request Error]", err);
      return res.status(500).json({ error: err?.message || "خطا در ارسال کد تایید تغییر رمز عبور." });
    }
  });

  app.post("/api/auth/password-change/verify", otpVerifyLimiter, async (req, res) => {
    try {
      const authCtx = await requireAuth(req, res);
      if (!authCtx) return;
      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "تغییر رمز عبور نیازمند اتصال پایگاه داده PostgreSQL است." });
      }

      const rawCode = toAsciiDigits(String(req.body?.code || "")).replace(/\D/g, "");
      const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : undefined;
      const newPassword = req.body?.newPassword;

      if (!/^\d{6}$/.test(rawCode)) {
        return res.status(400).json({ error: "کد تایید تغییر رمز باید دقیقاً ۶ رقم عددی باشد." });
      }
      if (typeof newPassword !== "string" || newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 1024) {
        return res.status(400).json({ error: "Password must contain at least 8 characters" });
      }

      const actorRes = await localPool.query(
        "SELECT uid, email, display_name, role, is_suspended FROM public.users WHERE uid = $1 LIMIT 1",
        [authCtx.authUser.uid]
      );
      const actorRow = actorRes.rows[0];
      if (!actorRow || actorRow.is_suspended) {
        return res.status(403).json({ error: "حساب کاربری در دسترس نیست." });
      }

      const emailInfo = normalizeEmailAddress(String(actorRow.email || ""));
      if (!emailInfo) {
        return res.status(400).json({ error: "آدرس ایمیل معتبری برای این حساب ثبت نشده است." });
      }

      const pwChangeKey = `pwchange:${actorRow.uid}:${emailInfo.email}`;
      const challenge = await getLatestActiveOtpChallenge(pwChangeKey);
      const now = Date.now();
      if (!challenge) {
        return res.status(400).json({ error: "کد تایید تغییر رمز معتبری یافت نشد. لطفاً مجدداً کد درخواست دهید." });
      }
      if (challenge.expires_at < now) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(400).json({ error: "کد تایید منقضی شده است. لطفاً کد جدید دریافت کنید." });
      }
      if (challenge.attempts >= challenge.max_attempts) {
        await consumeOtpChallenge(challenge.id, now);
        return res.status(429).json({
          error: "تعداد تلاش‌های اشتباه به حد نصاب رسید و کد باطل شد. لطفاً کد جدید بگیرید.",
        });
      }

      const candidateHash = hashOtpCode(challenge.id, pwChangeKey, rawCode);
      const isMatch = verifyOtpHashConstantTime(challenge.code_hash, candidateHash);
      if (!isMatch) {
        const nextAttempts = challenge.attempts + 1;
        const exhausted = nextAttempts >= challenge.max_attempts;
        await incrementOtpChallengeAttempts(challenge, nextAttempts, exhausted, now);
        const remaining = Math.max(0, challenge.max_attempts - nextAttempts);
        return res.status(401).json({
          error:
            remaining > 0
              ? `کد تایید وارد شده صحیح نیست (${remaining} تلاش باقی‌مانده).`
              : "تعداد تلاش‌های اشتباه تمام شد و کد باطل گردید. لطفاً کد جدید بگیرید.",
        });
      }

      const changed = await changeLocalPassword(localPool, actorRow.uid, currentPassword, newPassword, true);
      await consumeOtpChallenge(challenge.id, now);
      setLocalSessionCookie(req, res, changed.session.token, changed.session.expiresAt);
      const updatedUser = await resolveLocalSession(localPool, changed.session.token);

      if (hasEmailSenderConfigured()) {
        void dispatchTransactionalEmail({
          to: emailInfo.email,
          maskedTo: emailInfo.masked,
          purpose: "password_changed",
          userName: updatedUser?.display_name || undefined,
        }).catch(() => {});
      }

      appendServerLog(
        {
          level: "info",
          category: "auth",
          action: "PASSWORD_CHANGED_WITH_EMAIL_CODE",
          message: `رمز عبور حساب با تایید کد ایمیل برای ${emailInfo.masked} تغییر یافت`,
          actorId: actorRow.uid,
          actorName: updatedUser?.display_name || actorRow.display_name,
          metadata: { emailMasked: emailInfo.masked },
        },
        req
      );

      return res.json({ ok: true, user: updatedUser, hasPassword: true });
    } catch (err: any) {
      const message = String(err?.message || "خطا در تغییر رمز عبور.");
      if (message.includes("Current password is incorrect")) {
        return res.status(401).json({ error: message });
      }
      if (message.includes("ADMIN_ALLOWED_EMAIL")) {
        return res.status(403).json({ error: message });
      }
      if (
        message.startsWith("Password must") ||
        message.startsWith("New password") ||
        message.startsWith("Valid email")
      ) {
        return res.status(400).json({ error: message });
      }
      console.error("[Password Change Verify Error]", err);
      return res.status(500).json({ error: "خطا در تغییر رمز عبور." });
    }
  });

  // Server Audit Logs API (Admin only for reading/clearing; authenticated/rate-limited writes)
  app.get("/api/logs", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const category = (req.query.category as string || "").trim();
    const level = (req.query.level as string || "").trim();
    const search = (req.query.search as string || "").trim().toLowerCase();
    const limit = Math.min(500, Math.max(1, parseInt((req.query.limit as string) || "150", 10) || 150));

    let filtered = serverLogsDb;
    if (category && category !== "all") {
      filtered = filtered.filter((l) => l.category === category);
    }
    if (level && level !== "all") {
      filtered = filtered.filter((l) => l.level === level);
    }
    if (search) {
      filtered = filtered.filter((l) =>
        [l.action, l.message, l.actorName, l.actorId, l.targetId, l.targetType]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(search))
      );
    }

    res.json({
      status: "success",
      logs: filtered.slice(0, limit),
      total: filtered.length,
    });
  });

  app.post("/api/logs", logsWriteLimiter, async (req, res) => {
    const { level, category, action, message, actorId, actorName, targetId, targetType, durationMs, metadata } = req.body || {};
    if (!action || !message) {
      return res.status(400).json({ error: "action and message are required" });
    }

    const { authUser } = await resolveOptionalAuthUser(req);
    const validLevels = ["info", "warn", "error"];
    const validCategories = ["auth", "catalog", "admin", "chat", "storage", "order", "review", "system"];
    const requestedCategory = validCategories.includes(category) ? category : "system";

    // Prevent unauthenticated or non-admin clients from forging admin audit logs
    if (requestedCategory === "admin" && authUser?.role !== "admin") {
      return res.status(403).json({ error: "ثبت رویداد با دسته‌بندی ادمین فقط با نشست معتبر مدیر مجاز است." });
    }

    const resolvedActorId = authUser
      ? authUser.uid
      : typeof actorId === "string" && actorId.startsWith("visitor-")
      ? actorId.slice(0, 80)
      : "guest";
    const resolvedActorRole = authUser ? authUser.role : "guest";
    const resolvedActorName = authUser
      ? authUser.displayName || (actorName ? String(actorName).slice(0, 100) : undefined)
      : actorName
      ? String(actorName).slice(0, 100)
      : undefined;

    const created = appendServerLog(
      {
        level: validLevels.includes(level) ? level : "info",
        category: requestedCategory,
        action: String(action).slice(0, 80),
        message: String(message).slice(0, 500),
        actorId: resolvedActorId,
        actorName: resolvedActorName,
        actorRole: resolvedActorRole,
        targetId: targetId ? String(targetId).slice(0, 120) : undefined,
        targetType: targetType ? String(targetType).slice(0, 60) : undefined,
        durationMs: typeof durationMs === "number" ? durationMs : undefined,
        metadata: metadata && typeof metadata === "object" ? metadata : undefined,
      },
      req
    );
    res.json({ status: "success", log: created });
  });

  app.delete("/api/logs", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    serverLogsDb = [];
    appendServerLog(
      {
        level: "warn",
        category: "admin",
        action: "SERVER_LOGS_CLEARED",
        message: "تاریخچه لاگ‌های سرور توسط مدیریت پاکسازی شد",
        actorId: authCtx.authUser.uid,
        actorName: authCtx.authUser.displayName,
        actorRole: "admin",
      },
      req
    );
    res.json({ status: "success" });
  });

  app.post("/api/client-errors", clientErrorReportLimiter, async (req, res) => {
    const { message, name, stack, componentStack, url, source } = req.body || {};
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ error: "Error message is required." });
    }

    const { authUser } = await resolveOptionalAuthUser(req);
    const safeSource =
      source === "error-boundary" || source === "window-error" || source === "unhandled-rejection"
        ? source
        : "client";
    const safeName = typeof name === "string" ? name.trim().slice(0, 100) : "ClientError";
    const safeMessage = message.trim().slice(0, 500);
    const safeUrl = typeof url === "string" ? url.trim().slice(0, 400) : undefined;
    const safeStack = typeof stack === "string" ? stack.slice(0, 2000) : undefined;
    const safeComponentStack =
      typeof componentStack === "string" ? componentStack.slice(0, 1500) : undefined;

    logger.error("client.runtime_error", safeMessage, undefined, {
      source: safeSource,
      name: safeName,
      url: safeUrl,
      actorId: authUser?.uid || "guest",
      ...(safeStack ? { stack: safeStack } : {}),
      ...(safeComponentStack ? { componentStack: safeComponentStack } : {}),
    });

    appendServerLog(
      {
        level: "error",
        category: "system",
        action: "CLIENT_RUNTIME_ERROR",
        message: `[${safeSource}] ${safeName}: ${safeMessage}`,
        actorId: authUser?.uid || "guest",
        actorName: authUser?.displayName,
        actorRole: authUser?.role || "guest",
        metadata: {
          source: safeSource,
          url: safeUrl,
        },
      },
      req
    );

    const requestId = (req as express.Request & { requestId?: string }).requestId || getCurrentRequestId();
    return res.status(202).json({ status: "accepted", requestId });
  });

  // SSRF-Hardened Image Proxy Endpoint for canvas/AR textures on approved external hosts
  app.get("/api/proxy-image", proxyImageLimiter, async (req, res) => {
    try {
      const imageUrl = typeof req.query.url === "string" ? req.query.url.trim() : "";
      if (!imageUrl) {
        return res.status(400).json({ error: "No URL provided" });
      }

      const { buffer, contentType } = await fetchImageWithSsrfGuard(imageUrl);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "sandbox");
      return res.send(buffer);
    } catch (err: any) {
      if (err instanceof SsrfBlockedError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      console.error("[Proxy Image Error]", err);
      appendServerLog(
        {
          level: "warn",
          category: "storage",
          action: "IMAGE_PROXY_ERROR",
          message: `خطا در پروکسی تصویر: ${err?.message || "Unknown"}`,
          metadata: { url: typeof req.query.url === "string" ? req.query.url.slice(0, 200) : undefined },
        },
        req
      );
      return res.status(502).json({ error: "Failed to proxy image" });
    }
  });

  function resolvePublicBaseUrl(req: express.Request): string {
    const host = req.get("host") || "dotvisionx.com";
    const protocol = req.protocol || "https";
    return PUBLIC_SITE_URL || `${protocol}://${host}`;
  }

  function escapeXml(value: unknown): string {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  const SEO_OVERRIDES_FILE = path.join(DATA_DIR, "seo-overrides.json");
  const SEO_SETTINGS_FILE = path.join(DATA_DIR, "seo-settings.json");

  interface ServerSeoSettings {
    autoScheduleDaily: boolean;
    lastAutoRunAt: number | null;
    lastAutoArticleId?: string | null;
    lastAutoAuditAt?: number | null;
    updatedAt: number;
  }

  let seoTablesEnsured = false;
  async function ensureSeoTablesReady(): Promise<void> {
    if (seoTablesEnsured || !localAuthEnabled || !localPool) return;
    try {
      await localPool.query(`
        CREATE TABLE IF NOT EXISTS public.seo_overrides (
          entity_key text PRIMARY KEY,
          entity_type text NOT NULL,
          entity_id text NOT NULL DEFAULT '',
          canonical_path text,
          title_fa text,
          title_en text,
          meta_description_fa text,
          meta_description_en text,
          og_title text,
          og_description text,
          focus_keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
          improvement_notes_fa jsonb NOT NULL DEFAULT '[]'::jsonb,
          model text,
          updated_by text,
          updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
        );
        CREATE INDEX IF NOT EXISTS idx_seo_overrides_type_id ON public.seo_overrides(entity_type, entity_id);
        CREATE INDEX IF NOT EXISTS idx_seo_overrides_path ON public.seo_overrides(canonical_path) WHERE canonical_path IS NOT NULL;
        CREATE TABLE IF NOT EXISTS public.seo_settings (
          id text PRIMARY KEY DEFAULT 'default',
          auto_schedule_daily boolean NOT NULL DEFAULT false,
          last_auto_run_at bigint,
          last_auto_article_id text,
          last_auto_audit_at bigint,
          updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
        );
        INSERT INTO public.seo_settings (id, auto_schedule_daily)
        VALUES ('default', false)
        ON CONFLICT (id) DO NOTHING;
      `);
      seoTablesEnsured = true;
    } catch (err) {
      logger.warn("seo.tables_ensure_failed", "Failed ensuring seo_overrides/seo_settings tables", err);
    }
  }

  function loadSeoOverridesFromDisk(): SeoOverrideRecord[] {
    try {
      if (fs.existsSync(SEO_OVERRIDES_FILE)) {
        const raw = JSON.parse(fs.readFileSync(SEO_OVERRIDES_FILE, "utf-8"));
        if (Array.isArray(raw)) return raw;
      }
    } catch (err) {
      logger.warn("seo.overrides_disk_read_failed", "Failed reading seo-overrides.json", err);
    }
    return [];
  }

  function saveSeoOverridesToDisk(records: SeoOverrideRecord[]): void {
    try {
      fs.writeFileSync(SEO_OVERRIDES_FILE, JSON.stringify(records, null, 2), "utf-8");
    } catch (err) {
      logger.warn("seo.overrides_disk_write_failed", "Failed writing seo-overrides.json", err);
    }
  }

  async function listSeoOverrides(): Promise<SeoOverrideRecord[]> {
    if (localAuthEnabled && localPool) {
      try {
        await ensureSeoTablesReady();
        const res = await localPool.query(
          `SELECT entity_key, entity_type, entity_id, canonical_path, title_fa, title_en, meta_description_fa, meta_description_en, og_title, og_description, focus_keywords, improvement_notes_fa, model, updated_by, updated_at
           FROM public.seo_overrides
           ORDER BY updated_at DESC`
        );
        return res.rows.map((r: any) => ({
          entityKey: String(r.entity_key),
          entityType: (r.entity_type || "custom") as SeoOverrideRecord["entityType"],
          entityId: String(r.entity_id || ""),
          canonicalPath: r.canonical_path ? String(r.canonical_path) : null,
          titleFa: r.title_fa ? String(r.title_fa) : null,
          titleEn: r.title_en ? String(r.title_en) : null,
          metaDescriptionFa: r.meta_description_fa ? String(r.meta_description_fa) : null,
          metaDescriptionEn: r.meta_description_en ? String(r.meta_description_en) : null,
          ogTitle: r.og_title ? String(r.og_title) : null,
          ogDescription: r.og_description ? String(r.og_description) : null,
          focusKeywords: Array.isArray(r.focus_keywords) ? r.focus_keywords : [],
          improvementNotesFa: Array.isArray(r.improvement_notes_fa) ? r.improvement_notes_fa : [],
          model: r.model ? String(r.model) : null,
          updatedBy: r.updated_by ? String(r.updated_by) : null,
          updatedAt: Number(r.updated_at || Date.now()),
        }));
      } catch (err) {
        logger.warn("seo.overrides_db_read_fallback", "Falling back to disk seo-overrides.json", err);
      }
    }
    return loadSeoOverridesFromDisk();
  }

  async function upsertSeoOverrideRecord(input: Partial<SeoOverrideRecord>): Promise<SeoOverrideRecord> {
    const entityType = String(input.entityType || "homepage").toLowerCase() as SeoOverrideRecord["entityType"];
    const entityId = String(input.entityId || "").trim();
    const canonicalPath = input.canonicalPath ? String(input.canonicalPath).trim() : null;
    const entityKey = input.entityKey ? String(input.entityKey).trim() : buildEntityKey(entityType, entityId, canonicalPath);
    const now = Date.now();
    const record: SeoOverrideRecord = {
      entityKey,
      entityType,
      entityId,
      canonicalPath,
      titleFa: input.titleFa ? String(input.titleFa).trim() : null,
      titleEn: input.titleEn ? String(input.titleEn).trim() : null,
      metaDescriptionFa: input.metaDescriptionFa ? String(input.metaDescriptionFa).trim() : null,
      metaDescriptionEn: input.metaDescriptionEn ? String(input.metaDescriptionEn).trim() : null,
      ogTitle: input.ogTitle ? String(input.ogTitle).trim() : null,
      ogDescription: input.ogDescription ? String(input.ogDescription).trim() : null,
      focusKeywords: Array.isArray(input.focusKeywords) ? input.focusKeywords.map((k) => String(k).trim()).filter(Boolean) : [],
      improvementNotesFa: Array.isArray(input.improvementNotesFa) ? input.improvementNotesFa.map((n) => String(n).trim()).filter(Boolean) : [],
      model: input.model ? String(input.model).trim() : null,
      updatedBy: input.updatedBy ? String(input.updatedBy).trim() : null,
      updatedAt: now,
    };

    if (localAuthEnabled && localPool) {
      await ensureSeoTablesReady();
      await localPool.query(
        `INSERT INTO public.seo_overrides (
           entity_key, entity_type, entity_id, canonical_path, title_fa, title_en,
           meta_description_fa, meta_description_en, og_title, og_description,
           focus_keywords, improvement_notes_fa, model, updated_by, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb, $13, $14, $15
         )
         ON CONFLICT (entity_key) DO UPDATE SET
           entity_type = EXCLUDED.entity_type,
           entity_id = EXCLUDED.entity_id,
           canonical_path = EXCLUDED.canonical_path,
           title_fa = EXCLUDED.title_fa,
           title_en = EXCLUDED.title_en,
           meta_description_fa = EXCLUDED.meta_description_fa,
           meta_description_en = EXCLUDED.meta_description_en,
           og_title = EXCLUDED.og_title,
           og_description = EXCLUDED.og_description,
           focus_keywords = EXCLUDED.focus_keywords,
           improvement_notes_fa = EXCLUDED.improvement_notes_fa,
           model = EXCLUDED.model,
           updated_by = EXCLUDED.updated_by,
           updated_at = EXCLUDED.updated_at`,
        [
          record.entityKey,
          record.entityType,
          record.entityId,
          record.canonicalPath,
          record.titleFa,
          record.titleEn,
          record.metaDescriptionFa,
          record.metaDescriptionEn,
          record.ogTitle,
          record.ogDescription,
          JSON.stringify(record.focusKeywords || []),
          JSON.stringify(record.improvementNotesFa || []),
          record.model,
          record.updatedBy,
          record.updatedAt,
        ]
      );
      return record;
    }

    const existing = loadSeoOverridesFromDisk().filter((r) => r.entityKey !== record.entityKey);
    saveSeoOverridesToDisk([record, ...existing]);
    return record;
  }

  async function deleteSeoOverrideRecord(entityKey: string): Promise<void> {
    if (localAuthEnabled && localPool) {
      await ensureSeoTablesReady();
      await localPool.query("DELETE FROM public.seo_overrides WHERE entity_key = $1", [entityKey]);
      return;
    }
    const next = loadSeoOverridesFromDisk().filter((r) => r.entityKey !== entityKey);
    saveSeoOverridesToDisk(next);
  }

  async function getSeoSettings(): Promise<ServerSeoSettings> {
    if (localAuthEnabled && localPool) {
      try {
        await ensureSeoTablesReady();
        const res = await localPool.query(
          "SELECT auto_schedule_daily, last_auto_run_at, last_auto_article_id, last_auto_audit_at, updated_at FROM public.seo_settings WHERE id = 'default' LIMIT 1"
        );
        const row = res.rows[0];
        if (row) {
          return {
            autoScheduleDaily: Boolean(row.auto_schedule_daily),
            lastAutoRunAt: row.last_auto_run_at != null ? Number(row.last_auto_run_at) : null,
            lastAutoArticleId: row.last_auto_article_id ? String(row.last_auto_article_id) : null,
            lastAutoAuditAt: row.last_auto_audit_at != null ? Number(row.last_auto_audit_at) : null,
            updatedAt: Number(row.updated_at || Date.now()),
          };
        }
      } catch (err) {
        logger.warn("seo.settings_db_read_fallback", "Falling back to disk seo-settings.json", err);
      }
    }
    try {
      if (fs.existsSync(SEO_SETTINGS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(SEO_SETTINGS_FILE, "utf-8"));
        if (parsed && typeof parsed === "object") {
          return {
            autoScheduleDaily: Boolean(parsed.autoScheduleDaily),
            lastAutoRunAt: parsed.lastAutoRunAt != null ? Number(parsed.lastAutoRunAt) : null,
            lastAutoArticleId: parsed.lastAutoArticleId ? String(parsed.lastAutoArticleId) : null,
            lastAutoAuditAt: parsed.lastAutoAuditAt != null ? Number(parsed.lastAutoAuditAt) : null,
            updatedAt: Number(parsed.updatedAt || Date.now()),
          };
        }
      }
    } catch (err) {
      logger.warn("seo.settings_disk_read_failed", "Failed reading seo-settings.json", err);
    }
    return { autoScheduleDaily: false, lastAutoRunAt: null, lastAutoArticleId: null, lastAutoAuditAt: null, updatedAt: Date.now() };
  }

  async function saveSeoSettings(patch: Partial<ServerSeoSettings>): Promise<ServerSeoSettings> {
    const current = await getSeoSettings();
    const next: ServerSeoSettings = {
      autoScheduleDaily: typeof patch.autoScheduleDaily === "boolean" ? patch.autoScheduleDaily : current.autoScheduleDaily,
      lastAutoRunAt: patch.lastAutoRunAt !== undefined ? patch.lastAutoRunAt : current.lastAutoRunAt,
      lastAutoArticleId: patch.lastAutoArticleId !== undefined ? patch.lastAutoArticleId : current.lastAutoArticleId,
      lastAutoAuditAt: patch.lastAutoAuditAt !== undefined ? patch.lastAutoAuditAt : current.lastAutoAuditAt,
      updatedAt: Date.now(),
    };
    if (localAuthEnabled && localPool) {
      await ensureSeoTablesReady();
      await localPool.query(
        `INSERT INTO public.seo_settings (id, auto_schedule_daily, last_auto_run_at, last_auto_article_id, last_auto_audit_at, updated_at)
         VALUES ('default', $1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET
           auto_schedule_daily = EXCLUDED.auto_schedule_daily,
           last_auto_run_at = EXCLUDED.last_auto_run_at,
           last_auto_article_id = EXCLUDED.last_auto_article_id,
           last_auto_audit_at = EXCLUDED.last_auto_audit_at,
           updated_at = EXCLUDED.updated_at`,
        [next.autoScheduleDaily, next.lastAutoRunAt, next.lastAutoArticleId || null, next.lastAutoAuditAt || null, next.updatedAt]
      );
      return next;
    }
    try {
      fs.writeFileSync(SEO_SETTINGS_FILE, JSON.stringify(next, null, 2), "utf-8");
    } catch (err) {
      logger.warn("seo.settings_disk_write_failed", "Failed writing seo-settings.json", err);
    }
    return next;
  }

  async function loadSsrCatalogSnapshot(): Promise<{
    categories: CategoryDefinition[];
    sellers: UserProfile[];
    products: ProductItem[];
    articles: any[];
    seoOverrides: SeoOverrideRecord[];
    reviewStatsByProduct: Map<string, ReviewStatsSummary>;
    siteSettings?: ReturnType<typeof mergeSiteSettings>;
  }> {
    const seoOverrides = await listSeoOverrides().catch(() => []);
    const reviewStatsByProduct = new Map<string, ReviewStatsSummary>();
    const defaultSiteSettings = mergeSiteSettings(null);

    if (!localAuthEnabled || !localPool) {
      return {
        categories: [
          {
            id: "rug",
            slug: "rug",
            nameFa: "هنر کف و بافت",
            nameEn: "Floor Art",
            baseType: "rug",
            filtersConfig: [],
            hashtags: [],
            materialsConfig: [],
            sortOrder: 1,
            isActive: true,
            createdAt: 0,
          },
          {
            id: "table-rug",
            slug: "table-rug",
            nameFa: "آثار دیواری و قاب‌شده",
            nameEn: "Wall Art",
            baseType: "table-rug",
            filtersConfig: [],
            hashtags: [],
            materialsConfig: [],
            sortOrder: 2,
            isActive: true,
            createdAt: 0,
          },
          {
            id: "sculpture",
            slug: "sculpture",
            nameFa: "مجسمه و آثار حجمی",
            nameEn: "Sculpture & 3D Works",
            baseType: "sculpture",
            filtersConfig: [],
            hashtags: [],
            materialsConfig: [],
            sortOrder: 3,
            isActive: true,
            createdAt: 0,
          },
        ],
        sellers: [],
        products: [],
        articles: magazineArticlesDb,
        seoOverrides,
        reviewStatsByProduct,
        siteSettings: defaultSiteSettings,
      };
    }

    try {
      const [catRes, sellerRes, prodRes, artRes, revRes, settingsRes] = await Promise.all([
        localPool.query(
          `SELECT id, slug, name_fa, name_en, description_fa, description_en, base_type, cover_image, is_active, price_inquiry_only, sort_order, created_at
           FROM public.categories
           ORDER BY sort_order ASC, id ASC`
        ),
        localPool.query(
          `SELECT uid, display_name, display_name_en, company_logo, company_slogan, company_description, is_suspended, allow_direct_chat, created_at
           FROM public.users
           WHERE role = 'seller'
           ORDER BY COALESCE(store_sort_order, 1000) ASC, created_at DESC`
        ),
        localPool.query(
          `SELECT id, title_fa, title_en, category, category_slug, seller_id, seller_name, seller_name_en, description_fa, description_en, image_url, tags, color, material, price, approved, stock_status, width, height, created_at
           FROM public.products
           WHERE approved = true
           ORDER BY created_at DESC`
        ),
        localPool.query(
          `SELECT id, slug, title_fa, summary_fa, category_fa, cover_image, published_at, seo_score, article_data, created_at
           FROM public.magazine_articles
           ORDER BY created_at DESC`
        ),
        localPool
          .query(
            `SELECT product_id, user_name, comment, rating, created_at
             FROM public.product_reviews
             WHERE moderation_status = 'approved'
             ORDER BY created_at DESC`
          )
          .catch(() => ({ rows: [] as any[] })),
        localPool
          .query("SELECT settings, updated_at FROM public.site_settings WHERE id = 'default' LIMIT 1")
          .catch(() => ({ rows: [] as any[] })),
      ]);

      const settingsRow = settingsRes.rows?.[0];
      const siteSettings = mergeSiteSettings(
        settingsRow ? { ...(settingsRow.settings || {}), updatedAt: Number(settingsRow.updated_at || Date.now()) } : undefined
      );

      const categories: CategoryDefinition[] = catRes.rows.map((r: any) => ({
        id: String(r.id || r.slug || ""),
        slug: String(r.slug || r.id || ""),
        nameFa: String(r.name_fa || ""),
        nameEn: String(r.name_en || ""),
        descriptionFa: r.description_fa ? String(r.description_fa) : undefined,
        descriptionEn: r.description_en ? String(r.description_en) : undefined,
        baseType: (r.base_type || "rug") as CategoryDefinition["baseType"],
        coverImage: r.cover_image ? String(r.cover_image) : undefined,
        filtersConfig: [],
        hashtags: [],
        materialsConfig: [],
        sortOrder: Number(r.sort_order || 0),
        isActive: r.is_active !== false,
        priceInquiryOnly: Boolean(r.price_inquiry_only),
        createdAt: Number(r.created_at || 0),
      }));

      const sellers: UserProfile[] = sellerRes.rows.map((r: any) => ({
        uid: String(r.uid),
        email: "",
        displayName: String(r.display_name || ""),
        displayNameEn: r.display_name_en ? String(r.display_name_en) : undefined,
        role: "seller",
        isSuspended: Boolean(r.is_suspended),
        companyLogo: r.company_logo ? String(r.company_logo) : undefined,
        companySlogan: r.company_slogan ? String(r.company_slogan) : undefined,
        companyDescription: r.company_description ? String(r.company_description) : undefined,
        allowDirectChat: Boolean(r.allow_direct_chat),
        favorites: [],
        createdAt: Number(r.created_at || 0),
      }));

      const products: ProductItem[] = prodRes.rows.map((r: any) => ({
        id: String(r.id),
        titleFa: String(r.title_fa || ""),
        titleEn: String(r.title_en || ""),
        category: String(r.category || "rug"),
        categorySlug: r.category_slug ? String(r.category_slug) : undefined,
        sellerId: r.seller_id ? String(r.seller_id) : undefined,
        sellerName: r.seller_name ? String(r.seller_name) : undefined,
        sellerNameEn: r.seller_name_en ? String(r.seller_name_en) : undefined,
        descriptionFa: String(r.description_fa || ""),
        descriptionEn: String(r.description_en || ""),
        imageUrl: String(r.image_url || ""),
        tags: Array.isArray(r.tags) ? r.tags.map(String) : [],
        color: String(r.color || ""),
        material: String(r.material || ""),
        price: r.price != null ? Number(r.price) : undefined,
        approved: r.approved !== false,
        stockStatus: (r.stock_status || "in_stock") as ProductItem["stockStatus"],
        width: r.width != null ? Number(r.width) : undefined,
        height: r.height != null ? Number(r.height) : undefined,
        createdAt: Number(r.created_at || 0),
      }));

      const articles = artRes.rows.map((r: any) => {
        const data = r.article_data && typeof r.article_data === "object" ? r.article_data : {};
        return {
          ...data,
          id: String(r.id || data.id || ""),
          slug: String(r.slug || data.slug || r.id || ""),
          titleFa: String(r.title_fa || data.titleFa || ""),
          summaryFa: String(r.summary_fa || data.summaryFa || ""),
          categoryFa: String(r.category_fa || data.categoryFa || "هنر و کیوریشن"),
          coverImage: r.cover_image || data.coverImage || undefined,
          publishedAt: r.published_at || data.publishedAt || "",
          seoScore: Number(r.seo_score || data.seoScore || 95),
          createdAt: Number(r.created_at || data.createdAt || 0),
        };
      });

      const revBuckets = new Map<string, Array<{ author: string; comment: string; rating: number; date: string }>>();
      for (const row of revRes.rows) {
        const pid = String(row.product_id || "");
        if (!pid) continue;
        const list = revBuckets.get(pid) || [];
        list.push({
          author: String(row.user_name || "کاربر گالری"),
          comment: String(row.comment || ""),
          rating: Math.max(1, Math.min(5, Number(row.rating || 5))),
          date: new Date(Number(row.created_at || Date.now())).toISOString().split("T")[0],
        });
        revBuckets.set(pid, list);
      }
      for (const [pid, list] of revBuckets.entries()) {
        const avg = list.reduce((acc, item) => acc + item.rating, 0) / list.length;
        reviewStatsByProduct.set(pid, {
          avgRating: Number(avg.toFixed(1)),
          reviewCount: list.length,
          reviews: list.slice(0, 5),
        });
      }

      return { categories, sellers, products, articles, seoOverrides, reviewStatsByProduct, siteSettings };
    } catch (err) {
      logger.warn("seo.snapshot_db_fallback", "Falling back after SSR snapshot DB query warning", err);
      return { categories: [], sellers: [], products: [], articles: magazineArticlesDb, seoOverrides, reviewStatsByProduct, siteSettings: defaultSiteSettings };
    }
  }

  // Dynamic robots.txt endpoint for Search Engines & AI Crawlers
  app.get("/robots.txt", (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const robots = buildRobotsTxt(baseUrl);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(robots);
  });

  // Dynamic XML Sitemap Generator (unlimited public catalog, active non-empty sellers only, image tags)
  app.get("/sitemap.xml", async (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    try {
      const snapshot = await loadSsrCatalogSnapshot();
      const suspendedIds = new Set(
        snapshot.sellers.filter((s) => s.isSuspended).map((s) => s.uid)
      );
      const visibleProducts = snapshot.products.filter((p) => isProductPubliclyVisible(p, suspendedIds));
      const activeCategories = snapshot.categories.filter((c) => c.isActive !== false);

      const xml = buildSitemapXml({
        baseUrl,
        categories: activeCategories.map((c) => ({
          slug: c.slug,
          coverImage: c.coverImage,
          nameFa: c.nameFa,
          updatedAt: c.createdAt,
        })),
        stores: snapshot.sellers.filter((s) => !s.isSuspended),
        products: visibleProducts,
        articles: snapshot.articles.map((art: any) => ({
          id: String(art.id || ""),
          slug: art.slug ? String(art.slug) : undefined,
          titleFa: art.titleFa ? String(art.titleFa) : undefined,
          coverImage: art.coverImage ? String(art.coverImage) : undefined,
          publishedAt: art.publishedAt,
          updatedAt: art.createdAt || undefined,
        })) as SitemapArticleInput[],
      });

      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.send(xml);
    } catch (err) {
      logger.error("seo.sitemap_failed", "Failed building dynamic sitemap XML", err);
      return res.status(503).send("Sitemap unavailable.");
    }
  });

  // Dynamic RSS / Atom Feed Generator for AI Crawlers and Search Engines
  app.get(["/rss.xml", "/feed.xml"], async (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const now = new Date().toUTCString();
    let feedArticles = magazineArticlesDb;
    let rssBrandName = `گالری هنر ${SEO_SITE_NAME_FA}`;
    if (localAuthEnabled && localPool) {
      try {
        const [artRows, brandRows] = await Promise.all([
          localPool.query("SELECT id, slug, title_fa, summary_fa, article_data FROM public.magazine_articles ORDER BY created_at DESC LIMIT 30"),
          localPool.query("SELECT settings FROM public.site_settings WHERE id = 'default' LIMIT 1").catch(() => ({ rows: [] as any[] })),
        ]);
        feedArticles = artRows.rows.map((row: any) => row.article_data || { id: row.id, slug: row.slug, titleFa: row.title_fa, summaryFa: row.summary_fa });
        const customBrand = mergeSiteSettings(brandRows.rows?.[0]?.settings).brand;
        if (customBrand?.nameFa) rssBrandName = customBrand.nameFa;
      } catch (err) {
        logger.warn("seo.rss_db_fallback", "Falling back to cached articles for RSS feed after PostgreSQL read failure", err);
      }
    }

    const articleItems = feedArticles.slice(0, 30).map((art: any) => {
      const link = `${baseUrl}/blog/${encodeURIComponent(art.slug || art.id)}`;
      return ` <item>
  <title>${escapeXml(art.titleFa || rssBrandName)}</title>
  <description>${escapeXml(art.summaryFa || art.titleFa || "")}</description>
  <link>${escapeXml(link)}</link>
  <guid isPermaLink="true">${escapeXml(link)}</guid>
  <pubDate>${now}</pubDate>
 </item>`;
    });

    const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
<channel>
 <title>${escapeXml(`${rssBrandName} | نمایش سه‌بعدی و مشاهده زنده آثار هنری`)}</title>
 <description>${escapeXml(`جدیدترین آثار هنری، کالکشن‌های هنرمندان و پیش‌نمایش سه‌بعدی و مشاهده زنده در محیط در ${rssBrandName}`)}</description>
 <link>${escapeXml(baseUrl)}</link>
 <lastBuildDate>${now}</lastBuildDate>
 <pubDate>${now}</pubDate>
 <ttl>1800</ttl>
 <item>
  <title>${escapeXml(`استودیو نمایش سه‌بعدی و مشاهده زنده در محیط ${rssBrandName}`)}</title>
  <description>پیش‌نمایش آنلاین و سه‌بعدی آثار هنری و دیوارکوب‌ها در فضای واقعی شما</description>
  <link>${escapeXml(baseUrl)}</link>
  <pubDate>${now}</pubDate>
 </item>
${articleItems.join("\n")}
</channel>
</rss>`;

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(xml);
  });

  // Server-side Translation Proxy Endpoint (Rate-limited & input-length bounded)
  app.post("/api/translate", translateLimiter, async (req, res) => {
    try {
      const { text, targetLang } = req.body || {};
      if (!text || typeof text !== "string") {
        return res.json({ translatedText: "" });
      }

      const trimmedText = text.slice(0, 5000);
      const sl = targetLang === "fa" ? "en" : "fa";
      const tl = targetLang === "fa" || targetLang === "en" ? targetLang : "en";
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(trimmedText)}`;

      const response = await fetch(url, {
        signal: AbortSignal.timeout(8_000),
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
      });

      if (!response.ok) {
        throw new Error(`Google Translate returned status ${response.status}`);
      }

      const data = await response.json();
      if (data && data[0]) {
        const translation = data[0].map((part: any) => part[0]).join("");
        return res.json({ translatedText: translation });
      }

      return res.json({ translatedText: trimmedText });
    } catch (err: any) {
      console.warn("[Translation Proxy Warning]", err.message);
      // Gracefully return original text without throwing 500
      return res.json({ translatedText: req.body?.text || "", warning: "Translation service unavailable" });
    }
  });

  // Public non-sensitive Gemini & SEO configuration status (never exposes secrets)
  app.get("/api/seo/status", (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    return res.json({
      geminiConfigured: Boolean(resolveGeminiApiKey()),
      baseUrlConfigured: Boolean(GEMINI_BASE_URL),
      model: GEMINI_SEO_MODEL,
      publicSiteUrl: baseUrl,
      siteNameFa: SEO_SITE_NAME_FA,
      siteNameEn: SEO_SITE_NAME_EN,
      localAuthEnabled,
    });
  });

  // Public non-sensitive saved SEO overrides (for SPA route hydration)
  app.get("/api/seo-overrides", async (_req, res) => {
    try {
      const overrides = await listSeoOverrides();
      const byKey: Record<string, SeoOverrideRecord> = {};
      for (const item of overrides) {
        if (item.entityKey) byKey[item.entityKey] = item;
      }
      res.setHeader("Cache-Control", "no-cache");
      return res.json({ overrides, byKey });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "خطا در خواندن متادیتای سئو." });
    }
  });

  // Save or update SEO override for any entity/page (Admin only)
  app.put("/api/admin/seo-overrides", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const body = req.body || {};
      const record = await upsertSeoOverrideRecord({
        entityKey: body.entityKey,
        entityType: body.entityType || "homepage",
        entityId: body.entityId || "",
        canonicalPath: body.canonicalPath || null,
        titleFa: body.titleFa || null,
        titleEn: body.titleEn || null,
        metaDescriptionFa: body.metaDescriptionFa || null,
        metaDescriptionEn: body.metaDescriptionEn || null,
        ogTitle: body.ogTitle || null,
        ogDescription: body.ogDescription || null,
        focusKeywords: Array.isArray(body.focusKeywords) ? body.focusKeywords : [],
        improvementNotesFa: Array.isArray(body.improvementNotesFa) ? body.improvementNotesFa : [],
        model: body.model || GEMINI_SEO_MODEL,
        updatedBy: authCtx.authUser.uid || authCtx.authUser.email || "admin",
      });
      return res.json({ status: "success", entityKey: record.entityKey, override: record });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "ذخیره متای سئو ناموفق بود." });
    }
  });

  app.delete("/api/admin/seo-overrides", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const entityKey = String(req.query.entityKey || req.body?.entityKey || "").trim();
      if (!entityKey) {
        return res.status(400).json({ error: "شناسه entityKey الزامی است." });
      }
      await deleteSeoOverrideRecord(entityKey);
      return res.json({ status: "success", deleted: true, entityKey });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "حذف متای سئو ناموفق بود." });
    }
  });

  app.get("/api/admin/seo-settings", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const settings = await getSeoSettings();
      return res.json({ settings });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "خواندن تنظیمات سئو ناموفق بود." });
    }
  });

  app.put("/api/admin/seo-settings", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const autoScheduleDaily = Boolean(req.body?.autoScheduleDaily);
      const settings = await saveSeoSettings({ autoScheduleDaily });
      return res.json({ status: "success", settings });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "ذخیره تنظیمات سئو ناموفق بود." });
    }
  });

  // Safe Gemini endpoint DNS & TCP port reachability diagnostics (Admin only; target comes strictly from server env)
  app.post("/api/admin/seo-diagnostics", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const rawTarget = GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawTarget);
    } catch {
      return res.status(400).json({ error: "GEMINI_BASE_URL نامعتبر است." });
    }

    const hostname = parsedUrl.hostname;
    const port = parsedUrl.port ? Number(parsedUrl.port) : parsedUrl.protocol === "http:" ? 80 : 443;
    let dnsResolved = false;
    let resolvedIp = "";
    let tcpReachable = false;
    let tcpLatencyMs = 0;
    let diagError: string | null = null;

    try {
      const lookupRes = await dns.lookup(hostname);
      dnsResolved = Boolean(lookupRes?.address);
      resolvedIp = lookupRes?.address || "";
    } catch (err: any) {
      diagError = `DNS lookup failed: ${err?.message || "unknown"}`;
    }

    if (dnsResolved) {
      const started = Date.now();
      await new Promise<void>((resolve) => {
        const socket = net.connect({ host: hostname, port, timeout: 4500 });
        const finish = (ok: boolean, msg?: string) => {
          tcpReachable = ok;
          tcpLatencyMs = Date.now() - started;
          if (!ok && msg) diagError = diagError || msg;
          socket.destroy();
          resolve();
        };
        socket.once("connect", () => finish(true));
        socket.once("timeout", () => finish(false, `TCP port ${port} timeout after 4500ms`));
        socket.once("error", (err) => finish(false, `TCP port ${port} error: ${err.message}`));
      });
    }

    return res.json({
      checkedAt: new Date().toISOString(),
      targetOrigin: parsedUrl.origin,
      hostname,
      port,
      isCustomBaseUrl: Boolean(GEMINI_BASE_URL),
      model: GEMINI_SEO_MODEL,
      geminiKeyConfigured: Boolean(resolveGeminiApiKey()),
      dnsResolved,
      resolvedIp,
      tcpReachable,
      tcpLatencyMs,
      error: diagError,
    });
  });

  // Live Real-Data SEO Overview & Diagnostics Endpoint (Admin only)
  app.get("/api/admin/seo-overview", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const baseUrl = resolvePublicBaseUrl(req);
    const geminiConnected = Boolean(resolveGeminiApiKey());
    const robotsText = buildRobotsTxt(baseUrl);

    try {
      const snapshot = await loadSsrCatalogSnapshot();
      const suspendedIds = new Set(snapshot.sellers.filter((s) => s.isSuspended).map((s) => s.uid));
      const allProductsList = snapshot.products;
      const visibleProducts = allProductsList.filter((p) => isProductPubliclyVisible(p, suspendedIds));
      const activeCats = snapshot.categories.filter((c) => c.isActive !== false);
      const activeStoresAll = snapshot.sellers.filter((s) => !s.isSuspended);
      const nonEmptySellerIds = new Set(visibleProducts.map((p) => p.sellerId).filter(Boolean));
      const sitemapEligibleStores = activeStoresAll.filter((s) => nonEmptySellerIds.has(s.uid));

      let approvedProducts = allProductsList.length;
      let pendingProducts = 0;
      if (localAuthEnabled && localPool) {
        try {
          const pendRes = await localPool.query(
            "SELECT COUNT(*) FILTER (WHERE approved = false)::int AS pending_products FROM public.products"
          );
          pendingProducts = Number(pendRes.rows[0]?.pending_products || 0);
        } catch {
          pendingProducts = 0;
        }
      }

      const inStockProducts = visibleProducts.length;
      const productsMissingDescFa = allProductsList.filter((p) => !String(p.descriptionFa || "").trim()).length;
      const productsMissingTitleEn = allProductsList.filter((p) => !String(p.titleEn || "").trim()).length;
      const productsMissingDimensions = allProductsList.filter(
        (p) => !(Number(p.width || 0) > 0 && Number(p.height || 0) > 0)
      ).length;
      const productsMissingHashtags = allProductsList.filter((p) => !Array.isArray(p.tags) || p.tags.length === 0).length;

      const activeStores = activeStoresAll.length;
      const storesMissingLogo = activeStoresAll.filter((s) => !String(s.companyLogo || "").trim()).length;
      const activeCategories = activeCats.length;
      const categoriesMissingDescFa = activeCats.filter((c) => !String(c.descriptionFa || "").trim()).length;
      const priceInquiryCategories = activeCats.filter((c) => Boolean(c.priceInquiryOnly)).length;
      const articlesCount = snapshot.articles.length;

      const categoryEntries = activeCats.map((c) => ({
        id: c.slug,
        slug: c.slug,
        nameFa: c.nameFa,
        nameEn: c.nameEn,
        descriptionFa: c.descriptionFa || null,
        descriptionEn: c.descriptionEn || null,
        productCount: visibleProducts.filter((p) => (p.categorySlug || p.category) === c.slug).length,
        priceInquiryOnly: Boolean(c.priceInquiryOnly),
        unitLabelFa: "اثر",
      }));

      const storeEntries = sitemapEligibleStores.slice(0, 25).map((s) => ({
        uid: s.uid,
        displayName: s.displayName,
        displayNameEn: s.displayNameEn || "",
        slug: storePath(s, sitemapEligibleStores).replace(/^\/dotgallery\//, ""),
        hasLogo: Boolean(String(s.companyLogo || "").trim()),
        productCount: visibleProducts.filter((p) => p.sellerId === s.uid).length,
        allowDirectChat: Boolean(s.allowDirectChat),
      }));

      const sampleProducts = visibleProducts.slice(0, 25).map((p) => ({
        id: p.id,
        titleFa: p.titleFa,
        titleEn: p.titleEn,
        slug: productPath(p, activeStoresAll, visibleProducts),
        categorySlug: String(p.categorySlug || p.category || "rug"),
        price: p.price != null ? Number(p.price) : null,
        sellerName: String(p.sellerName || ""),
        stockStatus: String(p.stockStatus || "in_stock"),
        hasDescriptionFa: Boolean(String(p.descriptionFa || "").trim()),
        hasDimensions: Number(p.width || 0) > 0 && Number(p.height || 0) > 0,
        tagsCount: Array.isArray(p.tags) ? p.tags.length : 0,
      }));

      const sampleArticles = snapshot.articles.slice(0, 20).map((a: any) => ({
        id: String(a.id || ""),
        title: String(a.titleFa || ""),
        slug: String(a.slug || a.id || ""),
        category: String(a.categoryFa || "هنر و کیوریشن"),
        excerpt: String(a.summaryFa || ""),
        publishedAt: String(a.publishedAt || ""),
        seoScore: Number(a.seoScore || 0),
      }));

      const staticUrlsCount = 8;
      const sampleUrls = [
        { loc: `${baseUrl}/`, changefreq: "daily", priority: "1.0" },
        { loc: `${baseUrl}/dotgallery/artists`, changefreq: "daily", priority: "0.9" },
        { loc: `${baseUrl}/blog`, changefreq: "daily", priority: "0.85" },
        ...activeCats.slice(0, 10).map((c) => ({
          loc: `${baseUrl}/dotgallery/dotvisionx/${encodeURIComponent(c.slug)}`,
          changefreq: "daily",
          priority: "0.9",
        })),
        ...sitemapEligibleStores.slice(0, 10).map((s) => ({
          loc: `${baseUrl}${storePath(s, sitemapEligibleStores)}`,
          changefreq: "weekly",
          priority: "0.85",
        })),
        ...visibleProducts.slice(0, 15).map((p) => ({
          loc: `${baseUrl}${productPath(p, activeStoresAll, visibleProducts)}`,
          changefreq: "weekly",
          priority: "0.8",
        })),
      ];

      return res.json({
        generatedAt: new Date().toISOString(),
        baseUrl,
        geminiConfig: {
          connected: geminiConnected,
          baseUrlConfigured: Boolean(GEMINI_BASE_URL),
          model: GEMINI_SEO_MODEL,
          siteNameFa: SEO_SITE_NAME_FA,
          siteNameEn: SEO_SITE_NAME_EN,
          publicSiteUrl: baseUrl,
        },
        endpoints: {
          sitemapUrl: `${baseUrl}/sitemap.xml`,
          robotsUrl: `${baseUrl}/robots.txt`,
          rssUrl: `${baseUrl}/rss.xml`,
        },
        robotsText,
        sitemapSummary: {
          totalUrls:
            staticUrlsCount +
            activeCats.length +
            sitemapEligibleStores.length +
            visibleProducts.length +
            snapshot.articles.length,
          staticUrls: staticUrlsCount,
          categoryUrls: activeCats.length,
          storeUrls: sitemapEligibleStores.length,
          productUrls: visibleProducts.length,
          articleUrls: snapshot.articles.length,
          sampleUrls: sampleUrls.slice(0, 40),
        },
        catalogMetrics: {
          approvedProducts,
          inStockProducts,
          pendingProducts,
          activeStores,
          activeCategories,
          priceInquiryCategories,
          articlesCount,
          qualityGaps: {
            productsMissingDescFa,
            productsMissingTitleEn,
            productsMissingDimensions,
            productsMissingHashtags,
            categoriesMissingDescFa,
            storesMissingLogo,
          },
        },
        entities: {
          categories: categoryEntries,
          stores: storeEntries,
          products: sampleProducts,
          articles: sampleArticles,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "خطا در دریافت داده‌های واقعی سئو." });
    }
  });

  // Automated Gemini AI SEO Audit & Webmaster Analysis Endpoint (Admin only)
  app.post("/api/seo-audit", aiEndpointLimiter, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const apiKey = resolveGeminiApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: "کلید GEMINI_API_KEY در تنظیمات سرور (.env یا Secrets) پیکربندی نشده است.",
        });
      }

      const { currentUrl, pageTitle, metaDescription, siteName } = req.body || {};

      let liveApprovedProducts = Number(req.body?.productCount || 0);
      let liveInStockProducts = liveApprovedProducts;
      let liveActiveStores = 0;
      let liveActiveCategories = 0;
      let liveArticlesCount = magazineArticlesDb.length;
      let liveMissingDescFa = 0;

      if (localAuthEnabled && localPool) {
        try {
          const [pRes, uRes, cRes, aRes] = await Promise.all([
            localPool.query(`
              SELECT
                COUNT(*) FILTER (WHERE approved = true)::int AS approved_products,
                COUNT(*) FILTER (WHERE approved = true AND stock_status = 'in_stock')::int AS in_stock_products,
                COUNT(*) FILTER (WHERE approved = true AND COALESCE(BTRIM(description_fa), '') = '')::int AS missing_desc_fa
              FROM public.products
            `),
            localPool.query("SELECT COUNT(*) FILTER (WHERE role = 'seller' AND NOT is_suspended)::int AS active_stores FROM public.users"),
            localPool.query("SELECT COUNT(*) FILTER (WHERE is_active = true)::int AS active_categories FROM public.categories"),
            localPool.query("SELECT COUNT(*)::int AS articles_count FROM public.magazine_articles"),
          ]);
          liveApprovedProducts = Number(pRes.rows[0]?.approved_products || 0);
          liveInStockProducts = Number(pRes.rows[0]?.in_stock_products || 0);
          liveMissingDescFa = Number(pRes.rows[0]?.missing_desc_fa || 0);
          liveActiveStores = Number(uRes.rows[0]?.active_stores || 0);
          liveActiveCategories = Number(cRes.rows[0]?.active_categories || 0);
          liveArticlesCount = Number(aRes.rows[0]?.articles_count || 0);
        } catch (dbErr: any) {
          console.warn("[SEO Audit DB Metrics Fallback]", dbErr?.message);
        }
      }

      const ai = createGeminiClient(apiKey);

      const resolvedSiteUrl = currentUrl || PUBLIC_SITE_URL || "https://dotvisionx.com";
      const prompt = `شما یک مهندس ارشد سئو فنی (Senior Technical SEO & Webmaster Architect) برای برند ${SEO_SITE_NAME_FA} (${SEO_SITE_NAME_EN}) هستید.
اطلاعات واقعی پایگاه‌داده کنونی:
- عنوان صفحه: "${pageTitle || siteName || `گالری هنر ${SEO_SITE_NAME_FA}`}"
- توضیحات متای کنونی: "${metaDescription || ''}"
- تعداد آثار تاییدشده: ${liveApprovedProducts}
- تعداد آثار موجود: ${liveInStockProducts}
- تعداد گالری‌های فعال: ${liveActiveStores}
- تعداد دسته‌بندی‌های فعال: ${liveActiveCategories}
- تعداد مقالات مجله: ${liveArticlesCount}
- آثار تاییدشده بدون توضیحات فارسی: ${liveMissingDescFa}
- دامنه/آدرس هدف: "${resolvedSiteUrl}"

لطفاً تحلیل ۲۴ ساعته دقیق از سئو فنی، ایندکس گوگل، جستجوگرهای AI (SearchGPT, Perplexity, Google AI Overviews)، اسکیما Schema.org، صفحات اثر هنری/گالری و آدرس‌های AR ارائه دهید. پاسخ را دقیقاً مطابق اسکیمای JSON برگردانید.`;

      const response = await ai.models.generateContent({
        model: GEMINI_SEO_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              healthScore: { type: Type.NUMBER },
              summaryFa: { type: Type.STRING },
              summaryEn: { type: Type.STRING },
              technicalChecklist: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    status: { type: Type.STRING },
                    detail: { type: Type.STRING },
                  },
                  required: ["title", "status", "detail"],
                },
              },
              newFeatureSuggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    impact: { type: Type.STRING },
                    description: { type: Type.STRING },
                  },
                  required: ["title", "impact", "description"],
                },
              },
              keywordStrategy: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    keyword: { type: Type.STRING },
                    intent: { type: Type.STRING },
                    volumeEstimate: { type: Type.STRING },
                    targetPage: { type: Type.STRING },
                  },
                  required: ["keyword", "intent", "volumeEstimate", "targetPage"],
                },
              },
              next24hActionPlan: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ["healthScore", "summaryFa", "summaryEn", "technicalChecklist", "newFeatureSuggestions", "keywordStrategy", "next24hActionPlan"],
          },
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      const normalizedChecklist = Array.isArray(parsed.technicalChecklist)
        ? parsed.technicalChecklist.map((item: any) => ({
            title: String(item.title || item.titleFa || ""),
            titleFa: String(item.titleFa || item.title || ""),
            status: String(item.status || "passed"),
            detail: String(item.detail || item.detailFa || ""),
            detailFa: String(item.detailFa || item.detail || ""),
          }))
        : [];
      const normalizedSuggestions = Array.isArray(parsed.newFeatureSuggestions)
        ? parsed.newFeatureSuggestions.map((item: any) => ({
            title: String(item.title || item.titleFa || ""),
            titleFa: String(item.titleFa || item.title || ""),
            impact: String(item.impact || item.priority || "High"),
            priority: String(item.priority || item.impact || "High"),
            description: String(item.description || item.descFa || ""),
            descFa: String(item.descFa || item.description || ""),
          }))
        : [];
      const normalizedKeywords = Array.isArray(parsed.keywordStrategy)
        ? parsed.keywordStrategy.map((kw: any) =>
            typeof kw === "string"
              ? { keyword: kw, intent: "تجاری", volumeEstimate: "متوسط", targetPage: "/" }
              : {
                  keyword: String(kw.keyword || ""),
                  intent: String(kw.intent || "تجاری"),
                  volumeEstimate: String(kw.volumeEstimate || "متوسط"),
                  targetPage: String(kw.targetPage || "/"),
                }
          )
        : [];

      appendServerLog(
        {
          level: "info",
          category: "admin",
          action: "SEO_AUDIT_EXECUTED",
          message: `تحلیل هوشمند سئو با مدل ${GEMINI_SEO_MODEL} انجام شد`,
          metadata: { healthScore: parsed.healthScore || 90, productCount: liveApprovedProducts, model: GEMINI_SEO_MODEL },
        },
        req
      );
      return res.json({
        status: "success",
        model: GEMINI_SEO_MODEL,
        timestamp: new Date().toISOString(),
        healthScore: Number(parsed.healthScore || 90),
        summaryFa: String(parsed.summaryFa || ""),
        summaryEn: String(parsed.summaryEn || ""),
        technicalChecklist: normalizedChecklist,
        newFeatureSuggestions: normalizedSuggestions,
        keywordStrategy: normalizedKeywords,
        next24hActionPlan: Array.isArray(parsed.next24hActionPlan) ? parsed.next24hActionPlan : [],
      });
    } catch (err: any) {
      console.error("[SEO Audit Error]", err?.message || err);
      return res.status(502).json({
        error: err?.message || "خطا در ارتباط با Gemini API هنگام اجرای تحلیل سئو.",
      });
    }
  });

  // Gemini AI SEO Metadata & Keyword Optimizer for Individual Pages/Entities (Admin only)
  app.post("/api/admin/seo-optimize-meta", aiEndpointLimiter, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const apiKey = resolveGeminiApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: "کلید GEMINI_API_KEY در تنظیمات سرور (.env یا Secrets) پیکربندی نشده است.",
        });
      }

      const {
        entityType = "homepage",
        entityId = "",
        canonicalPath = "",
        currentTitle = "",
        currentDescription = "",
        url = "",
        entityNameFa = "",
        entityNameEn = "",
        sellerName = "",
        categoryName = "",
        save = true,
      } = req.body || {};

      const ai = createGeminiClient(apiKey);

      const prompt = `به عنوان متخصص ارشد سئو، برای این صفحه از پلتفرم شبیه‌ساز سه‌بعدی و واقعیت افزوده ${SEO_SITE_NAME_FA} (${SEO_SITE_NAME_EN}) متاتگ‌های بهینه برای گوگل (CTR بالا، طول استاندارد Title حداکثر ۶۰ کاراکتر و Description حداکثر ۱۵۵ کاراکتر) تولید کن:
- نوع صفحه: ${entityType}
- نام فارسی: ${entityNameFa}
- نام انگلیسی: ${entityNameEn}
- گالری / هنرمند: ${sellerName}
- دسته‌بندی: ${categoryName}
- عنوان فعلی: ${currentTitle}
- توضیحات فعلی: ${currentDescription}
- آدرس صفحه: ${url}

خروجی را به صورت JSON استاندارد برگردان.`;

      const response = await ai.models.generateContent({
        model: GEMINI_SEO_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              optimizedTitleFa: { type: Type.STRING },
              optimizedTitleEn: { type: Type.STRING },
              metaDescriptionFa: { type: Type.STRING },
              metaDescriptionEn: { type: Type.STRING },
              ogTitle: { type: Type.STRING },
              ogDescription: { type: Type.STRING },
              focusKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvementNotesFa: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              "optimizedTitleFa",
              "optimizedTitleEn",
              "metaDescriptionFa",
              "metaDescriptionEn",
              "ogTitle",
              "ogDescription",
              "focusKeywords",
              "improvementNotesFa",
            ],
          },
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      let savedOverride: SeoOverrideRecord | null = null;
      if (save !== false) {
        let resolvedPath = String(canonicalPath || "").trim();
        if (!resolvedPath && url) {
          try {
            resolvedPath = new URL(url).pathname;
          } catch {
            resolvedPath = "";
          }
        }
        savedOverride = await upsertSeoOverrideRecord({
          entityType,
          entityId: String(entityId || ""),
          canonicalPath: resolvedPath || null,
          titleFa: parsed.optimizedTitleFa || currentTitle || null,
          titleEn: parsed.optimizedTitleEn || null,
          metaDescriptionFa: parsed.metaDescriptionFa || currentDescription || null,
          metaDescriptionEn: parsed.metaDescriptionEn || null,
          ogTitle: parsed.ogTitle || parsed.optimizedTitleFa || null,
          ogDescription: parsed.ogDescription || parsed.metaDescriptionFa || null,
          focusKeywords: Array.isArray(parsed.focusKeywords) ? parsed.focusKeywords : [],
          improvementNotesFa: Array.isArray(parsed.improvementNotesFa) ? parsed.improvementNotesFa : [],
          model: GEMINI_SEO_MODEL,
          updatedBy: authCtx.authUser.uid || authCtx.authUser.email || "admin",
        });
      }

      return res.json({
        status: "success",
        model: GEMINI_SEO_MODEL,
        generatedAt: new Date().toISOString(),
        entityKey: savedOverride?.entityKey || buildEntityKey(entityType, entityId, canonicalPath),
        override: savedOverride,
        ...parsed,
      });
    } catch (err: any) {
      console.error("[SEO Optimize Meta Error]", err?.message || err);
      return res.status(502).json({
        error: err?.message || "خطا در ارتباط با Gemini API برای بهینه‌سازی متاتگ‌ها.",
      });
    }
  });

  // Magazine Articles CRUD & Storage Endpoints with Pagination (Unified PG + Disk)
  app.get("/api/articles", async (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
    const all = req.query.all === "true";

    let filtered: any[] = [...magazineArticlesDb];
    if (localAuthEnabled) {
      try {
        if (!localPool) throw new Error("Database unavailable");
        const rows = await localPool.query("SELECT * FROM public.magazine_articles ORDER BY created_at DESC");
        filtered = rows.rows.map((row: any) =>
          row.article_data || {
            id: row.id,
            slug: row.slug,
            titleFa: row.title_fa,
            contentFa: row.content_fa,
            titleEn: row.title_en,
            categoryFa: row.category_fa,
            readTimeFa: row.read_time_fa,
            targetKeywords: row.target_keywords,
            seoScore: row.seo_score,
            estimatedMonthlyTraffic: row.estimated_monthly_traffic,
            summaryFa: row.summary_fa,
            author: row.author,
            coverImage: row.cover_image,
            isAiGenerated: row.is_ai_generated,
            publishedAt: row.published_at,
          }
        );
      } catch (err) {
        logger.error("articles.list_failed", "Failed loading magazine articles from PostgreSQL", err);
        return res.status(503).json({ error: "Articles unavailable." });
      }
    }

    if (category && category !== "همه") {
      filtered = filtered.filter((a) => a.categoryFa === category);
    }

    if (search) {
      filtered = filtered.filter((a) =>
        [a.titleFa, a.summaryFa, ...(Array.isArray(a.targetKeywords) ? a.targetKeywords : [])].some(
          (value) => typeof value === "string" && value.toLowerCase().includes(search)
        )
      );
    }

    const total = filtered.length;
    const limit = Math.max(1, Math.min(100, Number.parseInt(String(req.query.limit), 10) || 3));
    const page = Math.max(1, Number.parseInt(String(req.query.page), 10) || 1);
    const totalPages = Math.ceil(total / limit) || 1;
    const paginatedArticles = all ? filtered : filtered.slice((page - 1) * limit, page * limit);

    return res.json({
      status: "success",
      articles: paginatedArticles,
      total,
      page: all ? 1 : page,
      totalPages: all ? 1 : totalPages,
      limit: all ? total : limit,
    });
  });

  app.post("/api/articles", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const article = req.body;
    if (!article || typeof article !== "object" || !article.id || !article.titleFa || !article.contentFa) {
      return res.status(400).json({ error: "Invalid article data" });
    }

    if (localAuthEnabled && resaveLocalArticle) {
      try {
        await resaveLocalArticle(article);
      } catch (error: any) {
        return res.status(error?.message === "Invalid article" ? 400 : error?.code === "23505" ? 409 : 503).json({
          error: "Article could not be saved.",
        });
      }
    } else {
      magazineArticlesDb = [article, ...magazineArticlesDb.filter((a) => a.id !== article.id)];
      saveArticlesToDisk(magazineArticlesDb);
    }

    appendServerLog(
      {
        level: "info",
        category: "admin",
        action: "ARTICLE_SAVED",
        message: `ذخیره مقاله مجله: «${article.titleFa || article.id}»`,
        actorId: authCtx.authUser.uid,
        actorName: authCtx.authUser.displayName,
        actorRole: "admin",
        targetId: article.id,
        targetType: "article",
      },
      req
    );
    return res.json({ status: "success", article, total: magazineArticlesDb.length });
  });

  app.delete("/api/articles/:id", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const { id } = req.params;
    if (localAuthEnabled) {
      try {
        if (!localPool) throw new Error("Database unavailable");
        const result = await localPool.query("DELETE FROM public.magazine_articles WHERE id = $1 RETURNING id", [id]);
        if (!result.rowCount) {
          return res.status(404).json({ error: "Article not found." });
        }
      } catch (err) {
        logger.error("articles.delete_failed", "Failed deleting magazine article", err, { articleId: id });
        return res.status(503).json({ error: "Article could not be deleted." });
      }
    } else {
      magazineArticlesDb = magazineArticlesDb.filter((a) => a.id !== id);
      saveArticlesToDisk(magazineArticlesDb);
    }

    appendServerLog(
      {
        level: "warn",
        category: "admin",
        action: "ARTICLE_DELETED",
        message: `حذف مقاله مجله با شناسه ${id}`,
        actorId: authCtx.authUser.uid,
        actorName: authCtx.authUser.displayName,
        actorRole: "admin",
        targetId: id,
        targetType: "article",
      },
      req
    );
    return res.json({ status: "success", total: magazineArticlesDb.length });
  });

  // ==========================================
  // Multi-Role Chat, Routing Rules & Silent Admin Oversight API
  // ==========================================

  app.get("/api/chat/settings", async (_req, res) => {
    try {
      const chatSettingsDb = await loadServerChatSettings();
      return res.json({
        status: "success",
        settings: {
          allowSellerChat: false,
          ccSellerChatsToAdmin: chatSettingsDb.ccSellerChatsToAdmin,
          updatedAt: chatSettingsDb.updatedAt
        }
      });
    } catch (err) {
      logger.error("chat.settings_read_failed", "Failed loading chat settings", err);
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }
  });

  app.post("/api/chat/settings", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const { ccSellerChatsToAdmin } = req.body || {};
    let previousSettings: ServerChatSettings;
    try {
      previousSettings = await loadServerChatSettings();
    } catch (err) {
      logger.error("chat.settings_load_failed", "Failed loading chat settings prior to save", err);
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }
    const updatedSettings: ServerChatSettings = {
      ...previousSettings,
      ccSellerChatsToAdmin: typeof ccSellerChatsToAdmin === "boolean" ? ccSellerChatsToAdmin : previousSettings.ccSellerChatsToAdmin,
      updatedAt: Date.now()
    };
    if (localAuthEnabled) {
      try {
        if (!localPool) throw new Error('Database unavailable');
        await localPool.query("INSERT INTO public.chat_settings (id, cc_seller_chats_to_admin, updated_at) VALUES ('default', $1, $2) ON CONFLICT (id) DO UPDATE SET cc_seller_chats_to_admin = EXCLUDED.cc_seller_chats_to_admin, updated_at = EXCLUDED.updated_at", [updatedSettings.ccSellerChatsToAdmin, updatedSettings.updatedAt]);
      } catch (err) {
        logger.error("chat.settings_save_failed", "Failed saving chat settings", err);
        return res.status(503).json({ error: 'Chat settings could not be saved.' });
      }
    } else {
      chatSettingsDb = updatedSettings;
      saveChatSettingsToDisk(chatSettingsDb);
    }
    const chatSettings = updatedSettings;
    appendServerLog(
      {
        level: "info",
        category: "admin",
        action: "CHAT_SETTINGS_UPDATED",
        message: `تنظیمات نظارت چت بروزرسانی شد (رونوشت ادمین: ${chatSettings.ccSellerChatsToAdmin ? "فعال" : "غیرفعال"})`,
        actorId: authCtx.authUser.uid,
        actorName: authCtx.authUser.displayName,
        actorRole: "admin",
        metadata: { ccSellerChatsToAdmin: chatSettings.ccSellerChatsToAdmin },
      },
      req
    );
    res.json({
      status: "success",
      settings: {
        allowSellerChat: false,
        ccSellerChatsToAdmin: chatSettings.ccSellerChatsToAdmin,
        updatedAt: chatSettings.updatedAt
      }
    });
  });

  // Sync per-seller direct chat permissions & suspended customer policies (Admin only)
  app.post("/api/chat/sync-policies", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    if (localAuthEnabled) return res.json({ status: 'success' });

    const { sellerDirectChatMap, suspendedUsersMap } = req.body || {};
    const nextSellerMap: Record<string, boolean> = { ...(chatSettingsDb.sellerDirectChatMap || {}) };
    if (sellerDirectChatMap && typeof sellerDirectChatMap === "object") {
      for (const [uid, allowed] of Object.entries(sellerDirectChatMap)) {
        if (uid) nextSellerMap[uid] = Boolean(allowed);
      }
    }
    const nextSuspendedMap: Record<string, { isSuspended: boolean; banReason?: string }> = {
      ...(chatSettingsDb.suspendedUsersMap || {})
    };
    if (suspendedUsersMap && typeof suspendedUsersMap === "object") {
      for (const [uid, info] of Object.entries(suspendedUsersMap)) {
        if (!uid) continue;
        const entry = info as any;
        if (entry && entry.isSuspended) {
          nextSuspendedMap[uid] = {
            isSuspended: true,
            banReason: typeof entry.banReason === "string" && entry.banReason.trim() ? entry.banReason.trim() : undefined,
          };
        } else {
          delete nextSuspendedMap[uid];
        }
      }
    }
    chatSettingsDb = {
      ...chatSettingsDb,
      sellerDirectChatMap: nextSellerMap,
      suspendedUsersMap: nextSuspendedMap,
      updatedAt: Date.now(),
    };
    saveChatSettingsToDisk(chatSettingsDb);
    res.json({ status: "success" });
  });

  // Get messages for a conversation thread (requires authenticated session + thread access)
  app.get("/api/chat/messages", async (req, res) => {
    const authCtx = await requireAuth(req, res);
    if (!authCtx) return;

    const threadId = (req.query.threadId as string || req.query.userId as string || "").trim();
    if (!threadId) {
      return res.status(400).json({ error: "threadId or userId is required" });
    }

    if (!canViewerAccessThread(threadId, authCtx.authUser)) {
      return res.status(403).json({
        error: "شما مجوز مشاهده پیام‌های این گفتگو را ندارید.",
      });
    }

    let chatMessagesDb: ServerChatMessage[];
    try {
      chatMessagesDb = await loadServerChatMessages({ mode: 'thread', threadId });
    } catch (err) {
      logger.error("chat.messages_load_failed", "Failed loading thread messages", err, { threadId });
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }

    const rawMessages = chatMessagesDb
      .filter(
        m =>
          !m.broadcastScope &&
          (m.threadId === threadId || (!threadId.includes("__seller__") && m.userId === threadId && m.targetRole !== "seller"))
      )
      .sort((a, b) => a.createdAt - b.createdAt);

    const isVerifiedAdmin = authCtx.authUser.role === "admin";
    const messages = isVerifiedAdmin
      ? rawMessages
      : rawMessages.map(sanitizeMessageForNonAdmin);

    res.json({ status: "success", messages, count: messages.length });
  });

  // Post a customer message or price inquiry (strictly requires authenticated JWT)
  app.post("/api/chat/messages", chatMessageLimiter, async (req, res) => {
    const authCtx = await requireAuth(req, res);
    if (!authCtx) return;
    const { authUser } = authCtx;

    const {
      text,
      type,
      productRef,
      attachmentUrl,
      targetRole: requestedTargetRole,
      sellerId: requestedSellerId,
      sellerName: requestedSellerName,
      sellerAllowDirectChat,
    } = req.body || {};

    if ((text != null && typeof text !== 'string') || (requestedSellerId != null && typeof requestedSellerId !== 'string') || (requestedSellerName != null && typeof requestedSellerName !== 'string') || (productRef != null && (typeof productRef !== 'object' || Array.isArray(productRef)))) {
      return res.status(400).json({ error: 'Invalid chat message.' });
    }
    if (!text && !productRef && !attachmentUrl) {
      return res.status(400).json({ error: "Text, attachmentUrl, or productRef is required" });
    }

    const attachmentCheck = validateChatAttachmentUrl(attachmentUrl, authUser);
    if ('error' in attachmentCheck) {
      return res.status(400).json({ error: attachmentCheck.error });
    }

    let chatSettingsDb: ServerChatSettings;
    try {
      chatSettingsDb = await loadServerChatSettings();
    } catch (err) {
      logger.error("chat.post_settings_failed", "Failed loading chat settings for message post", err);
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }

    const uId = authUser.uid;
    const serverSuspended = chatSettingsDb.suspendedUsersMap?.[uId];
    if (serverSuspended?.isSuspended) {
      return res.status(403).json({
        error: "حساب کاربری شما مسدود شده است و امکان ارسال پیام ندارید.",
        banReason: serverSuspended?.banReason || undefined
      });
    }

    const rawSellerId = String(requestedSellerId || productRef?.sellerId || "").trim().slice(0, 100);
    const rawSellerName = String(requestedSellerName || productRef?.sellerName || "").trim().slice(0, 100);

    // Respect per-seller direct chat permission from server store or PostgreSQL
    let sellerAllowsChat = false;
    if (rawSellerId) {
      const hasExplicitPolicy =
        chatSettingsDb.sellerDirectChatMap &&
        Object.prototype.hasOwnProperty.call(chatSettingsDb.sellerDirectChatMap, rawSellerId);
      if (localAuthEnabled && localPool) {
        try {
          const seller = await localPool.query("SELECT allow_direct_chat, is_suspended FROM public.users WHERE uid = $1 AND role = 'seller'", [rawSellerId]);
          sellerAllowsChat = Boolean(seller.rows[0]?.allow_direct_chat && !seller.rows[0]?.is_suspended);
        } catch (err) {
          logger.error("chat.seller_access_check_failed", "Failed verifying seller direct chat permission", err, { sellerId: rawSellerId });
          return res.status(503).json({ error: 'امکان بررسی دسترسی گالری وجود ندارد.' });
        }
      } else if (hasExplicitPolicy) {
        sellerAllowsChat = Boolean(chatSettingsDb.sellerDirectChatMap?.[rawSellerId]);
      } else {
        sellerAllowsChat = sellerAllowDirectChat === true;
      }
    }

    const effectiveTargetRole: "admin" | "seller" =
      requestedTargetRole === "seller" && rawSellerId && sellerAllowsChat
        ? "seller"
        : "admin";

    const tId =
      effectiveTargetRole === "seller"
        ? `${uId}__seller__${rawSellerId}`
        : uId;
    const uName = authUser.displayName;
    const uEmail = authUser.email;
    const createdAt = Date.now();

    const newMsg: ServerChatMessage = {
      id: `chat-${crypto.randomUUID()}`,
      threadId: tId,
      userId: uId,
      userName: uName,
      userEmail: uEmail,
      senderRole: "user",
      senderName: uName,
      targetRole: effectiveTargetRole,
      sellerId: effectiveTargetRole === "seller" ? rawSellerId : undefined,
      sellerName: effectiveTargetRole === "seller" ? rawSellerName : undefined,
      routedToAdmin: effectiveTargetRole === "admin" || chatSettingsDb.ccSellerChatsToAdmin,
      text: (text || "").trim().slice(0, 4000),
      attachmentUrl: attachmentCheck.url,
      attachmentExpiresAt: attachmentCheck.url ? createdAt + CHAT_ATTACHMENT_TTL_MS : undefined,
      type: type === "price_inquiry" ? "price_inquiry" : "chat",
      productRef: productRef ? {
        id: String(productRef.id || "").slice(0, 120),
        title: String(productRef.title || "").slice(0, 200),
        sellerName: String(productRef.sellerName || rawSellerName || "").slice(0, 120),
        sellerId: String(productRef.sellerId || rawSellerId || "").slice(0, 120),
        imageUrl: typeof productRef.imageUrl === "string" ? productRef.imageUrl.slice(0, 500) : ""
      } : undefined,
      createdAt,
      readByAdmin: false,
      readByUser: true,
      readBySeller: false
    };

    if (!await persistChatMessage(res, newMsg)) return;
    appendServerLog(
      {
        level: "info",
        category: "chat",
        action: "CHAT_MESSAGE_SENT",
        message: `پیام جدید از ${uName} به ${effectiveTargetRole === "seller" ? rawSellerName || "گالری / هنرمند" : "مدیریت dotVisionX"}`,
        actorId: uId,
        actorName: uName,
        actorRole: authUser.role,
        targetId: tId,
        targetType: "chat_thread",
        metadata: { type: newMsg.type, targetRole: effectiveTargetRole },
      },
      req
    );

    res.json({
      status: "success",
      message: sanitizeMessageForNonAdmin(newMsg),
      effectiveTargetRole
    });
  });

  // Admin: Get ALL conversations silently (Admin JWT required)
  app.get("/api/chat/admin/conversations", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    let chatMessagesDb: ServerChatMessage[];
    let chatSettingsDb: ServerChatSettings;
    try {
      [chatMessagesDb, chatSettingsDb] = await Promise.all([
        loadServerChatMessages({ mode: 'all-non-broadcast' }),
        loadServerChatSettings(),
      ]);
    } catch (err) {
      logger.error("chat.admin_conversations_load_failed", "Failed loading admin chat conversations", err);
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }

    const threadMap = new Map<string, {
      threadId: string;
      userId: string;
      userName: string;
      userEmail: string;
      targetRole: "admin" | "seller";
      sellerId?: string;
      sellerName?: string;
      lastMessage: ServerChatMessage;
      unreadByAdminCount: number;
      unreadBySellerCount: number;
      totalMessages: number;
      hasPriceInquiry: boolean;
      routedToAdmin: boolean;
    }>();

    for (const msg of chatMessagesDb) {
      if (msg.broadcastScope) continue;
      const msgTarget: "admin" | "seller" = msg.targetRole || (msg.threadId.includes("__seller__") ? "seller" : "admin");
      const existing = threadMap.get(msg.threadId) || {
        threadId: msg.threadId,
        userId: msg.userId,
        userName: msg.userName,
        userEmail: msg.userEmail || "",
        targetRole: msgTarget,
        sellerId: msg.sellerId || msg.productRef?.sellerId,
        sellerName: msg.sellerName || msg.productRef?.sellerName,
        lastMessage: msg,
        unreadByAdminCount: 0,
        unreadBySellerCount: 0,
        totalMessages: 0,
        hasPriceInquiry: false,
        routedToAdmin: Boolean(msg.routedToAdmin || msgTarget === "admin")
      };

      existing.totalMessages++;
      if (msg.userName && msg.senderRole === "user") existing.userName = msg.userName;
      if (msg.userEmail && msg.senderRole === "user") existing.userEmail = msg.userEmail;
      if (msg.sellerId && !existing.sellerId) existing.sellerId = msg.sellerId;
      if (msg.sellerName && !existing.sellerName) existing.sellerName = msg.sellerName;
      if (msg.routedToAdmin) existing.routedToAdmin = true;
      if (msg.createdAt >= existing.lastMessage.createdAt) existing.lastMessage = msg;
      if (!msg.readByAdmin && msg.senderRole !== "admin") existing.unreadByAdminCount++;
      if (!msg.readBySeller && msg.senderRole === "user" && msgTarget === "seller") existing.unreadBySellerCount++;
      if (msg.type === "price_inquiry") existing.hasPriceInquiry = true;

      threadMap.set(msg.threadId, existing);
    }

    const conversations = Array.from(threadMap.values()).sort(
      (a, b) => b.lastMessage.createdAt - a.lastMessage.createdAt
    );

    res.json({
      status: "success",
      conversations,
      settings: {
        allowSellerChat: false,
        ccSellerChatsToAdmin: chatSettingsDb.ccSellerChatsToAdmin,
        updatedAt: chatSettingsDb.updatedAt
      }
    });
  });

  // Seller: Get historical/active threads belonging to the authenticated seller (Seller or Admin JWT required)
  app.get("/api/chat/seller/conversations", async (req, res) => {
    const authCtx = await requireSellerOrAdmin(req, res);
    if (!authCtx) return;

    const isSellerCaller = authCtx.authUser.role === "seller";
    const sellerId = isSellerCaller
      ? authCtx.authUser.uid
      : ((req.query.sellerId as string) || "").trim();
    const sellerName = isSellerCaller
      ? authCtx.authUser.displayName
      : ((req.query.sellerName as string) || "").trim();

    if (!sellerId && !sellerName) {
      return res.status(400).json({ error: "sellerId or sellerName is required" });
    }

    let chatMessagesDb: ServerChatMessage[];
    let chatSettingsDb: ServerChatSettings;
    try {
      [chatMessagesDb, chatSettingsDb] = await Promise.all([
        loadServerChatMessages({ mode: 'seller', sellerId: sellerId || undefined, isSellerCaller }),
        loadServerChatSettings(sellerId ? [sellerId] : []),
      ]);
    } catch (err) {
      logger.error("chat.seller_conversations_load_failed", "Failed loading seller chat conversations", err);
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }

    const hasExplicitPolicy =
      sellerId &&
      chatSettingsDb.sellerDirectChatMap &&
      Object.prototype.hasOwnProperty.call(chatSettingsDb.sellerDirectChatMap, sellerId);
    const sellerDirectAllowed = sellerId
      ? hasExplicitPolicy
        ? Boolean(chatSettingsDb.sellerDirectChatMap?.[sellerId])
        : isSellerCaller
        ? authCtx.authUser.allowDirectChat
        : false
      : false;

    const threadMap = new Map<string, {
      threadId: string;
      userId: string;
      userName: string;
      userEmail: string;
      targetRole: "seller";
      sellerId?: string;
      sellerName?: string;
      lastMessage: ReturnType<typeof sanitizeMessageForNonAdmin>;
      unreadByAdminCount: number;
      unreadBySellerCount: number;
      totalMessages: number;
      hasPriceInquiry: boolean;
      routedToAdmin: boolean;
    }>();

    for (const msg of chatMessagesDb) {
      if (msg.broadcastScope) continue;
      const isSellerThread = msg.targetRole === "seller" || msg.threadId.includes("__seller__");
      if (!isSellerThread) continue;

      const matchesId = Boolean(sellerId && (msg.sellerId === sellerId || msg.productRef?.sellerId === sellerId || msg.threadId.endsWith(`__seller__${sellerId}`)));
      const matchesName = Boolean(
        !isSellerCaller &&
          sellerName &&
          ((msg.sellerName && msg.sellerName === sellerName) || (msg.productRef?.sellerName && msg.productRef.sellerName === sellerName))
      );
      if (!matchesId && !matchesName) continue;

      const sanitized = sanitizeMessageForNonAdmin(msg);
      const existing = threadMap.get(msg.threadId) || {
        threadId: msg.threadId,
        userId: msg.userId,
        userName: msg.userName,
        userEmail: msg.userEmail || "",
        targetRole: "seller" as const,
        sellerId: msg.sellerId || sellerId,
        sellerName: msg.sellerName || sellerName,
        lastMessage: sanitized,
        unreadByAdminCount: 0,
        unreadBySellerCount: 0,
        totalMessages: 0,
        hasPriceInquiry: false,
        routedToAdmin: false // Never leak admin monitoring flag to seller
      };

      existing.totalMessages++;
      if (msg.userName && msg.senderRole === "user") existing.userName = msg.userName;
      if (msg.userEmail && msg.senderRole === "user") existing.userEmail = msg.userEmail;
      if (msg.createdAt >= existing.lastMessage.createdAt) existing.lastMessage = sanitized;
      if (!msg.readBySeller && msg.senderRole === "user") existing.unreadBySellerCount++;
      if (msg.type === "price_inquiry") existing.hasPriceInquiry = true;

      threadMap.set(msg.threadId, existing);
    }

    const conversations = Array.from(threadMap.values()).sort(
      (a, b) => b.lastMessage.createdAt - a.lastMessage.createdAt
    );

    res.json({
      status: "success",
      allowDirectChat: sellerDirectAllowed,
      conversations
    });
  });

  // Seller: Send reply to a customer's thread (verifies Seller JWT & thread ownership)
  app.post("/api/chat/seller/reply", chatMessageLimiter, async (req, res) => {
    const authCtx = await requireSellerOrAdmin(req, res);
    if (!authCtx) return;

    const { threadId, text, attachmentUrl } = req.body || {};
    if (typeof threadId !== 'string' || (text != null && typeof text !== 'string') || (attachmentUrl != null && typeof attachmentUrl !== 'string')) return res.status(400).json({ error: 'Invalid reply.' });
    const isSellerCaller = authCtx.authUser.role === "seller";
    const sId = isSellerCaller
      ? authCtx.authUser.uid
      : ((req.body?.sellerId as string) || "").trim();
    const sName = isSellerCaller
      ? authCtx.authUser.displayName
      : ((req.body?.sellerName as string) || authCtx.authUser.displayName || "گالری همکار").trim();

    if (!threadId || (!text && !attachmentUrl)) {
      return res.status(400).json({ error: "threadId and text/attachmentUrl are required" });
    }

    const sellerAttachmentCheck = validateChatAttachmentUrl(attachmentUrl, authCtx.authUser);
    if ('error' in sellerAttachmentCheck) {
      return res.status(400).json({ error: sellerAttachmentCheck.error });
    }

    const trimmedThreadId = String(threadId).trim();
    let chatMessagesDb: ServerChatMessage[];
    let chatSettingsDb: ServerChatSettings;
    try {
      [chatMessagesDb, chatSettingsDb] = await Promise.all([
        loadServerChatMessages({ mode: 'thread-head', threadId: trimmedThreadId }),
        loadServerChatSettings(sId ? [sId] : []),
      ]);
    } catch (err) {
      logger.error("chat.seller_reply_load_failed", "Failed loading seller reply context", err, { threadId: trimmedThreadId });
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }

    if (sId && chatSettingsDb.suspendedUsersMap?.[sId]?.isSuspended) {
      return res.status(403).json({ error: "حساب گالری شما مسدود شده است." });
    }
    const hasPolicy = sId && chatSettingsDb.sellerDirectChatMap && Object.prototype.hasOwnProperty.call(chatSettingsDb.sellerDirectChatMap, sId);
    const allowed = hasPolicy
      ? Boolean(chatSettingsDb.sellerDirectChatMap?.[sId])
      : isSellerCaller
      ? authCtx.authUser.allowDirectChat
      : false;

    if (!allowed && authCtx.authUser.role !== "admin") {
      return res.status(403).json({ error: "دسترسی چت مستقیم این گالری توسط مدیرکل غیرفعال است." });
    }

    const existingThreadMsgs = chatMessagesDb.filter(m => m.threadId === trimmedThreadId && !m.broadcastScope);
    const threadSellerId = existingThreadMsgs[0]?.sellerId || existingThreadMsgs[0]?.productRef?.sellerId || "";
    const belongsToSeller =
      trimmedThreadId.endsWith(`__seller__${sId}`) ||
      (threadSellerId && threadSellerId === sId);

    if (isSellerCaller && !belongsToSeller) {
      return res.status(403).json({ error: "شما فقط مجاز به پاسخگویی به گفتگوهای گالری خود هستید." });
    }

    const targetUserId = existingThreadMsgs[0]?.userId || trimmedThreadId.split("__seller__")[0] || trimmedThreadId;
    const targetUserName = existingThreadMsgs[0]?.userName || "کاربر";
    const sellerReplyCreatedAt = Date.now();

    const replyMsg: ServerChatMessage = {
      id: `chat-${crypto.randomUUID()}`,
      threadId: trimmedThreadId,
      userId: targetUserId,
      userName: targetUserName,
      senderRole: "seller",
      senderName: sName || existingThreadMsgs[0]?.sellerName || "گالری همکار",
      targetRole: "seller",
      sellerId: (sId || threadSellerId || "").trim() || undefined,
      sellerName: (sName || existingThreadMsgs[0]?.sellerName || "").trim() || undefined,
      routedToAdmin: chatSettingsDb.ccSellerChatsToAdmin,
      text: (text || "").trim().slice(0, 4000),
      attachmentUrl: sellerAttachmentCheck.url,
      attachmentExpiresAt: sellerAttachmentCheck.url ? sellerReplyCreatedAt + CHAT_ATTACHMENT_TTL_MS : undefined,
      type: "chat",
      createdAt: sellerReplyCreatedAt,
      readByAdmin: false,
      readByUser: false,
      readBySeller: true
    };

    if (!await persistChatMessage(res, replyMsg)) return;
    appendServerLog(
      {
        level: "info",
        category: "chat",
        action: "SELLER_CHAT_REPLY",
        message: `پاسخ گالری (${replyMsg.senderName}) در گفتگو ثبت شد`,
        actorId: authCtx.authUser.uid,
        actorName: replyMsg.senderName,
        actorRole: authCtx.authUser.role,
        targetId: replyMsg.threadId,
        targetType: "chat_thread",
      },
      req
    );

    res.json({ status: "success", message: sanitizeMessageForNonAdmin(replyMsg) });
  });

  // Admin: Send reply or direct message to user in any thread (Admin JWT required)
  app.post("/api/chat/admin/reply", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const { threadId, text, adminName, attachmentUrl, targetUserName: providedUserName, targetUserEmail } = req.body || {};
    if (typeof threadId !== 'string' || (text != null && typeof text !== 'string') || (adminName != null && typeof adminName !== 'string') || (attachmentUrl != null && typeof attachmentUrl !== 'string')) return res.status(400).json({ error: 'Invalid reply.' });
    if (!threadId || (!text && !attachmentUrl)) {
      return res.status(400).json({ error: "threadId and text/attachmentUrl are required" });
    }

    const adminAttachmentCheck = validateChatAttachmentUrl(attachmentUrl, authCtx.authUser);
    if ('error' in adminAttachmentCheck) {
      return res.status(400).json({ error: adminAttachmentCheck.error });
    }

    const trimmedThreadId = threadId.trim();
    let chatMessagesDb: ServerChatMessage[];
    try {
      chatMessagesDb = await loadServerChatMessages({ mode: 'thread-head', threadId: trimmedThreadId });
    } catch (err) {
      logger.error("chat.admin_reply_load_failed", "Failed loading thread metadata for admin reply", err, { threadId: trimmedThreadId });
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }

    const existingThreadMsgs = chatMessagesDb.filter(m => m.threadId === trimmedThreadId && !m.broadcastScope);
    const targetUserId = existingThreadMsgs[0]?.userId || trimmedThreadId.split("__seller__")[0] || trimmedThreadId;
    const resolvedUserName = existingThreadMsgs[0]?.userName || (typeof providedUserName === "string" && providedUserName.trim()) || "کاربر";
    const resolvedUserEmail = existingThreadMsgs[0]?.userEmail || (typeof targetUserEmail === "string" ? targetUserEmail.trim() : "");
    const threadTargetRole = existingThreadMsgs[0]?.targetRole || (trimmedThreadId.includes("__seller__") ? "seller" : "admin");
    const adminReplyCreatedAt = Date.now();

    const replyMsg: ServerChatMessage = {
      id: `chat-${crypto.randomUUID()}`,
      threadId: trimmedThreadId,
      userId: targetUserId,
      userName: resolvedUserName,
      userEmail: resolvedUserEmail,
      senderRole: "admin",
      senderName: (adminName || authCtx.authUser.displayName || "مدیریت و پشتیبانی dotVisionX").trim(),
      targetRole: threadTargetRole,
      sellerId: existingThreadMsgs[0]?.sellerId,
      sellerName: existingThreadMsgs[0]?.sellerName,
      routedToAdmin: true,
      text: (text || "").trim().slice(0, 4000),
      attachmentUrl: adminAttachmentCheck.url,
      attachmentExpiresAt: adminAttachmentCheck.url ? adminReplyCreatedAt + CHAT_ATTACHMENT_TTL_MS : undefined,
      type: "chat",
      createdAt: adminReplyCreatedAt,
      readByAdmin: true,
      readByUser: false,
      readBySeller: false
    };

    if (!await persistChatMessage(res, replyMsg)) return;
    appendServerLog(
      {
        level: "info",
        category: "chat",
        action: "ADMIN_CHAT_REPLY",
        message: `پاسخ ادمین (${replyMsg.senderName}) به کاربر ${resolvedUserName} ارسال شد`,
        actorId: authCtx.authUser.uid,
        actorName: replyMsg.senderName,
        actorRole: "admin",
        targetId: replyMsg.threadId,
        targetType: "chat_thread",
      },
      req
    );

    res.json({ status: "success", message: replyMsg });
  });

  // Broadcast Messages: Get announcements filtered by verified caller role
  app.get("/api/chat/broadcasts", async (req, res) => {
    const requestedScope = (req.query.scope as string || "").trim();
    const { authUser } = await resolveOptionalAuthUser(req);

    // Derive permitted scope strictly from authenticated role
    let effectiveScope: "sellers" | "customers" | "all";
    if (authUser?.role === "admin") {
      effectiveScope =
        requestedScope === "sellers" || requestedScope === "customers" ? requestedScope : "all";
    } else if (authUser?.role === "seller") {
      effectiveScope = "sellers";
    } else {
      effectiveScope = "customers";
    }

    const allowedScopes: Array<"sellers" | "customers" | "all"> =
      effectiveScope === "sellers"
        ? ["sellers", "all"]
        : effectiveScope === "customers"
        ? ["customers", "all"]
        : ["sellers", "customers", "all"];

    let chatMessagesDb: ServerChatMessage[];
    try {
      chatMessagesDb = await loadServerChatMessages({ mode: 'broadcasts', scopes: allowedScopes });
    } catch (err) {
      logger.error("chat.broadcasts_load_failed", "Failed loading broadcasts", err);
      return res.status(503).json({ error: 'Chat service unavailable.' });
    }

    const allBroadcasts = chatMessagesDb
      .filter(m => Boolean(m.broadcastScope))
      .filter(m => {
        if (effectiveScope === "sellers") return m.broadcastScope === "sellers" || m.broadcastScope === "all";
        if (effectiveScope === "customers") return m.broadcastScope === "customers" || m.broadcastScope === "all";
        return true;
      })
      .map(m => (authUser?.role === "admin" ? m : sanitizeMessageForNonAdmin(m)))
      .sort((a, b) => b.createdAt - a.createdAt);

    res.json({ status: "success", broadcasts: allBroadcasts });
  });

  // Broadcast Messages: Admin sends targeted announcement (Admin JWT required)
  app.post("/api/chat/admin/broadcast", async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;

    const { scope, title, text, adminName } = req.body || {};
    if (adminName != null && typeof adminName !== 'string') return res.status(400).json({ error: 'Invalid sender name.' });
    if (scope !== "sellers" && scope !== "customers" && scope !== "all") {
      return res.status(400).json({ error: "scope must be one of 'sellers', 'customers', or 'all'" });
    }
    if (!text || typeof text !== "string" || !text.trim()) {
      return res.status(400).json({ error: "Broadcast message text is required" });
    }

    const scopeLabel =
      scope === "sellers"
        ? "همه گالری‌ها و هنرمندان"
        : scope === "customers"
        ? "همه مجموعه‌داران"
        : "همه گالری‌ها و مجموعه‌داران";

    const broadcastMsg: ServerChatMessage = {
      id: `broadcast-${crypto.randomUUID()}`,
      threadId: `broadcast__${scope}`,
      userId: "broadcast",
      userName: scopeLabel,
      senderRole: "admin",
      senderName: (adminName || authCtx.authUser.displayName || "مدیریت و پشتیبانی dotVisionX").trim(),
      targetRole: scope === "sellers" ? "seller" : "admin",
      routedToAdmin: true,
      broadcastScope: scope,
      broadcastTitle: typeof title === "string" && title.trim() ? title.trim() : undefined,
      text: text.trim().slice(0, 4000),
      type: "chat",
      createdAt: Date.now(),
      readByAdmin: true,
      readByUser: false,
      readBySeller: false,
    };

    if (!await persistChatMessage(res, broadcastMsg)) return;

    appendServerLog(
      {
        level: "info",
        category: "admin",
        action: "ADMIN_BROADCAST_SENT",
        message: `پیام همگانی مدیر به «${scopeLabel}» ارسال شد${broadcastMsg.broadcastTitle ? ` (${broadcastMsg.broadcastTitle})` : ""}`,
        actorId: authCtx.authUser.uid,
        actorName: broadcastMsg.senderName,
        actorRole: "admin",
        targetId: broadcastMsg.id,
        targetType: "broadcast",
        metadata: { scope, title: broadcastMsg.broadcastTitle || null },
      },
      req
    );

    res.json({ status: "success", broadcast: broadcastMsg });
  });

  // Mark thread as read silently per verified role (authenticated session required)
  app.post("/api/chat/mark-read", async (req, res) => {
    const authCtx = await requireAuth(req, res);
    if (!authCtx) return;
    const { authUser } = authCtx;

    const { threadId, role } = req.body || {};
    if (!threadId || typeof threadId !== "string") {
      return res.status(400).json({ error: "threadId is required" });
    }

    const trimmedThreadId = threadId.trim();
    if (!canViewerAccessThread(trimmedThreadId, authUser)) {
      return res.status(403).json({ error: "عدم دسترسی به این گفتگو." });
    }

    // Never allow non-admin to mark readByAdmin or non-seller to mark readBySeller
    const effectiveRole: "admin" | "seller" | "user" =
      role === "admin" && authUser.role === "admin"
        ? "admin"
        : role === "seller" && authUser.role === "seller" && trimmedThreadId.endsWith(`__seller__${authUser.uid}`)
        ? "seller"
        : "user";

    if (localAuthEnabled) {
      try {
        if (!localPool) throw new Error('Database unavailable');
        const column = effectiveRole === 'admin' ? 'read_by_admin' : effectiveRole === 'seller' ? 'read_by_seller' : 'read_by_user';
        await localPool.query(
          `UPDATE public.chat_messages SET ${column} = true WHERE thread_id = $1 AND (${column} IS DISTINCT FROM true)`,
          [trimmedThreadId]
        );
      } catch (err) {
        logger.error("chat.read_status_save_failed", "Failed persisting chat read receipt", err, { threadId: trimmedThreadId });
        return res.status(503).json({ error: 'Chat read status could not be saved.' });
      }
    } else {
      const chatMessagesDb: ServerChatMessage[] = globalChatMessages();
      let modified = false;
      for (const msg of chatMessagesDb) {
        if (msg.threadId === trimmedThreadId) {
          if (effectiveRole === "admin" && !msg.readByAdmin) {
            msg.readByAdmin = true;
            modified = true;
          } else if (effectiveRole === "seller" && !msg.readBySeller) {
            msg.readBySeller = true;
            modified = true;
          } else if (effectiveRole === "user" && !msg.readByUser) {
            msg.readByUser = true;
            modified = true;
          }
        }
      }
      if (modified) saveChatToDisk(chatMessagesDb);
    }

    res.json({ status: "success" });
  });


  // Gemini AI Automated SEO Article Generation Endpoint for NPV Magazine (Admin only)
  app.post("/api/generate-seo-article", aiEndpointLimiter, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const apiKey = resolveGeminiApiKey();
      if (!apiKey) {
        return res.status(503).json({
          error: "کلید GEMINI_API_KEY در تنظیمات سرور (.env یا Secrets) پیکربندی نشده است.",
        });
      }

      const {
        targetKeyword,
        topic,
        category,
        storeName,
        categoryName,
        productNames,
        catalogContext,
      } = req.body || {};

      let liveStores: string[] = [];
      let liveCategories: string[] = [];
      let liveProducts: string[] = [];

      if (localAuthEnabled && localPool) {
        try {
          const [storesRes, catsRes, prodsRes] = await Promise.all([
            localPool.query("SELECT display_name FROM public.users WHERE role = 'seller' AND NOT is_suspended AND COALESCE(btrim(display_name), '') <> '' ORDER BY created_at DESC LIMIT 20"),
            localPool.query("SELECT name_fa FROM public.categories WHERE is_active = true ORDER BY sort_order, id LIMIT 20"),
            localPool.query("SELECT title_fa FROM public.products WHERE approved = true AND stock_status = 'in_stock' AND COALESCE(btrim(title_fa), '') <> '' ORDER BY created_at DESC LIMIT 30"),
          ]);
          liveStores = storesRes.rows.map((r: any) => String(r.display_name || '').trim()).filter(Boolean);
          liveCategories = catsRes.rows.map((r: any) => String(r.name_fa || '').trim()).filter(Boolean);
          liveProducts = prodsRes.rows.map((r: any) => String(r.title_fa || '').trim()).filter(Boolean);
        } catch (err) {
          logger.warn("seo.catalog_context_fallback", "Falling back to request catalogContext for SEO article generation", err);
        }
      }

      if (catalogContext && typeof catalogContext === 'object') {
        if (!liveStores.length && Array.isArray(catalogContext.stores)) {
          liveStores = catalogContext.stores.map((s: any) => String(s || '').trim()).filter(Boolean).slice(0, 20);
        }
        if (!liveCategories.length && Array.isArray(catalogContext.categories)) {
          liveCategories = catalogContext.categories.map((c: any) => String(c || '').trim()).filter(Boolean).slice(0, 20);
        }
        if (!liveProducts.length && Array.isArray(catalogContext.products)) {
          liveProducts = catalogContext.products.map((p: any) => String(p || '').trim()).filter(Boolean).slice(0, 30);
        }
      }

      const requestedProducts = Array.isArray(productNames)
        ? productNames.map((p: any) => String(p || '').trim()).filter(Boolean).slice(0, 12)
        : [];
      const mergedProducts = Array.from(new Set([...requestedProducts, ...liveProducts])).slice(0, 12);
      const focusedStore = typeof storeName === 'string' && storeName.trim() ? storeName.trim() : liveStores[0] || '';
      const focusedCategory =
        (typeof categoryName === 'string' && categoryName.trim()) ||
        (typeof category === 'string' && category.trim()) ||
        liveCategories[0] ||
        'هنر و کیوریشن';

      const chosenKeyword =
        (typeof targetKeyword === 'string' && targetKeyword.trim()) ||
        (typeof topic === 'string' && topic.trim()) ||
        [focusedCategory, mergedProducts[0], focusedStore].filter(Boolean).join(' - ') ||
        "پیش‌نمایش سه‌بعدی و واقعیت افزوده آثار هنری";

      const articleId = `art-gemini-${Date.now()}`;
      const nowStr = new Date().toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' });
      const dynamicKeywords = Array.from(
        new Set(
          [
            chosenKeyword,
            focusedCategory,
            focusedStore,
            ...mergedProducts.slice(0, 3),
            ...liveStores.slice(0, 2),
            'واقعیت افزوده هنر',
            `گالری سه بعدی ${SEO_SITE_NAME_FA}`,
          ].filter(Boolean)
        )
      ).slice(0, 10);

      const ai = createGeminiClient(apiKey);

      const prompt = `شما سردبیر ارشد مجله تخصصی هنر، کیوریشن و گالری معاصر و کارشناس سئو ارشد موتورهای جستجو برای برند ${SEO_SITE_NAME_FA} (${SEO_SITE_NAME_EN}) هستید.
لطفاً یک مقاله فوق‌العاده تخصصی، جذاب و کامل (حدود ۴۵۰ تا ۶۵۰ کلمه) به زبان فارسی سئومحور بنویسید که مستقیماً از داده‌های واقعی گالری، هنرمندان و آثار ثبت‌شده در سایت استفاده کند:
- کلیدواژه اصلی: "${chosenKeyword}"
- دسته‌بندی کانونی: "${focusedCategory}"
- سایر دسته‌بندی‌های فعال گالری: ${liveCategories.slice(0, 8).join('، ') || focusedCategory}
- اسامی هنرمندان/نگارخانه‌های واقعی ثبت‌شده: ${liveStores.slice(0, 8).join('، ') || focusedStore || 'هنرمندان برگزیده گالری'}
- اسامی آثار هنری واقعی کاتالوگ: ${mergedProducts.slice(0, 10).join('، ') || 'آثار منتخب گالری'}
${focusedStore ? `- تمرکز ویژه روی معرفی هنرمند / نگارخانه: "${focusedStore}"` : ''}

الزامات مقاله:
۱. حتماً به اسامی هنرمندان، دسته‌بندی‌های هنری و نام آثار واقعی فهرست بالا به‌صورت طبیعی و حرفه‌ای در متن اشاره کنید تا صفحات هنرمندان و آثار از نظر سئو تقویت شوند.
۲. قابلیت‌های استودیوی سه‌بعدی و واقعیت افزوده (AR) پلتفرم dotgallery / ${SEO_SITE_NAME_FA} را برای بررسی ابعاد واقعی، نورپردازی و جای‌گذاری اثر در فضای واقعی توضیح دهید.
۳. متن contentFa را با زیرعنوان‌های ### و پاراگراف‌های خوانا و کاربردی تنظیم کنید.`;

      const response = await ai.models.generateContent({
        model: GEMINI_SEO_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              titleFa: { type: Type.STRING },
              titleEn: { type: Type.STRING },
              slug: { type: Type.STRING },
              categoryFa: { type: Type.STRING },
              readTimeFa: { type: Type.STRING },
              targetKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              seoScore: { type: Type.NUMBER },
              estimatedMonthlyTraffic: { type: Type.NUMBER },
              summaryFa: { type: Type.STRING },
              summaryEn: { type: Type.STRING },
              contentFa: { type: Type.STRING },
            },
            required: [
              "titleFa",
              "titleEn",
              "slug",
              "categoryFa",
              "readTimeFa",
              "targetKeywords",
              "seoScore",
              "estimatedMonthlyTraffic",
              "summaryFa",
              "summaryEn",
              "contentFa",
            ],
          },
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      if (!parsed.titleFa || !parsed.contentFa) {
        return res.status(502).json({
          error: "خروجی معتبر از Gemini API دریافت نشد. لطفاً دوباره تلاش کنید.",
        });
      }

      const cleanSlug =
        String(parsed.slug || "")
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-+|-+$/g, "") || `guide-${Date.now()}`;

      const finalArticle = {
        id: articleId,
        titleFa: String(parsed.titleFa).trim(),
        titleEn: String(parsed.titleEn || `Gallery Curatorial Essay: ${chosenKeyword}`).trim(),
        slug: `${cleanSlug}-${String(Date.now()).slice(-4)}`,
        categoryFa: String(parsed.categoryFa || focusedCategory).trim(),
        categoryEn: "Art Gallery & Curation",
        readTimeFa: String(parsed.readTimeFa || "۵ دقیقه مطالعه").trim(),
        targetKeywords: Array.isArray(parsed.targetKeywords) && parsed.targetKeywords.length
          ? Array.from(new Set([...parsed.targetKeywords.map((k: any) => String(k).trim()).filter(Boolean), ...dynamicKeywords.slice(0, 4)])).slice(0, 10)
          : dynamicKeywords,
        seoScore: Math.min(100, Math.max(70, Number(parsed.seoScore || 95))),
        estimatedMonthlyTraffic: Number(parsed.estimatedMonthlyTraffic || 2800),
        summaryFa: String(parsed.summaryFa || parsed.titleFa).trim(),
        summaryEn: String(parsed.summaryEn || "").trim(),
        contentFa: String(parsed.contentFa).trim(),
        author: `موتور تولید محتوای هوشمند Gemini (${GEMINI_SEO_MODEL})`,
        publishedAt: nowStr,
        coverImage: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=1200&auto=format&fit=crop',
        isAiGenerated: true,
      };

      if (localAuthEnabled && resaveLocalArticle) await resaveLocalArticle(finalArticle);
      else {
        magazineArticlesDb = [finalArticle, ...magazineArticlesDb.filter(a => a.id !== finalArticle.id)];
        saveArticlesToDisk(magazineArticlesDb);
      }
      appendServerLog(
        {
          level: "info",
          category: "admin",
          action: "AI_ARTICLE_GENERATED",
          message: `تولید مقاله سئومحور هوشمند با موضوع «${chosenKeyword}» (${GEMINI_SEO_MODEL})`,
          targetId: finalArticle.id,
          targetType: "article",
        },
        req
      );

      return res.json({
        status: "success",
        model: GEMINI_SEO_MODEL,
        article: finalArticle
      });
    } catch (err: any) {
      console.error("[Generate Article Error]", err?.message || err);
      return res.status(502).json({
        error: err?.message || "خطا در ارتباط با Gemini API هنگام تولید مقاله سئو.",
      });
    }
  });

  // Gemini AI Automated Review Moderation (Weekend AI Audit) Endpoint (Admin only)
  app.post("/api/moderate-reviews", aiEndpointLimiter, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const apiKey = resolveGeminiApiKey();
      const reviews = localAuthEnabled
        ? (await localPool!.query('SELECT id, user_name AS "userName", comment FROM public.product_reviews ORDER BY created_at DESC LIMIT 10000')).rows
        : req.body?.reviews;
      const saveFlags = async (entries: any[]) => {
        const knownIds = new Set(reviews.map((review: any) => review.id));
        const flags = entries.filter(entry => entry && typeof entry.id === 'string' && knownIds.has(entry.id)).map(entry => ({ id: entry.id, reason: typeof entry.reason === 'string' ? entry.reason.slice(0, 1000) : '' }));
        if (localAuthEnabled && flags.length) await localPool!.query("UPDATE public.product_reviews r SET is_flagged_by_ai = true, ai_moderation_reason = f.reason FROM jsonb_to_recordset($1::jsonb) AS f(id text, reason text) WHERE r.id = f.id", [JSON.stringify(flags)]);
        return flags;
      };

      if (!Array.isArray(reviews) || reviews.length === 0) {
        return res.json({ flaggedReviewIds: [], summaryFa: "هیچ نظری برای پالایش ارسال نشده است." });
      }

      if (!apiKey) {
        // Fallback client-side keyword profanity filter if Gemini key is absent
        const profaneWords = ['کس', 'کیر', 'کون', 'جنده', 'توهین', 'فحش', 'احمق', 'حرامی', 'تهدید', 'مرگ'];
        const flagged = reviews.filter((r: any) => {
          const text = (r.comment || '').toLowerCase();
          return profaneWords.some(w => text.includes(w));
        }).map((r: any) => ({
          id: r.id,
          reason: "حاوی کلمات نامناسب یا رکیک (فیلتر محلی اولیه)"
        }));

        const savedFlags = await saveFlags(flagged);
        return res.json({
          status: "success",
          flaggedReviews: savedFlags,
          summaryFa: `تعداد ${savedFlags.length} نظر نامناسب توسط سیستم پالایش محلی شناسایی شد.`
        });
      }

      const ai = createGeminiClient(apiKey);

      const prompt = `شما ناظر محتوا و فیلترینگ هوشمند یک گالری و پلتفرم تخصصی هنر هستید.
وظیفه شما بررسی لیست نظرات زیر و شناسایی مواردی است که حاوی:
۱. الفاظ رکیک، جنسی و کلمات نامناسب
۲. تهدید، توهین شخصی و فحاشی
۳. اسپم، تبلیغات غیرمجاز یا موارد ناقض خط قرمزها

لیست نظرات جهت بررسی:
${JSON.stringify(reviews.map((r: any) => ({ id: r.id, userName: r.userName, comment: r.comment })))}

پاسخ را دقیقاً به صورت JSON زیر برگردانید:
{
  "flaggedReviews": [
    { "id": "شناسه نظر متخلف", "reason": "علت دقیق تخلف به فارسی" }
  ],
  "summaryFa": "گزارش خلاصه پالایش به فارسی"
}`;

      const response = await ai.models.generateContent({
        model: GEMINI_SEO_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json"
        }
      });

      const resultText = response.text || "{}";
      let parsed = {};
      try {
        parsed = JSON.parse(resultText);
      } catch (e) {
        parsed = { flaggedReviews: [], summaryFa: "پالایش با موفقیت انجام شد." };
      }

      appendServerLog(
        {
          level: "info",
          category: "review",
          action: "AI_MODERATION_EXECUTED",
          message: `ممیزی هوشمند ${reviews.length} دیدگاه در سرور اجرا شد`,
          metadata: { reviewCount: reviews.length },
        },
        req
      );
      const result = parsed as { flaggedReviews?: any[]; summaryFa?: string };
      const savedFlags = await saveFlags(Array.isArray(result.flaggedReviews) ? result.flaggedReviews : []);
      return res.json({ status: "success", ...result, flaggedReviews: savedFlags });
    } catch (err: any) {
      console.warn("[Review Moderation Warning]", err.message);
      return res.status(localAuthEnabled ? 503 : 200).json({
        status: "error",
        flaggedReviews: [],
        summaryFa: "خطا در برقراری ارتباط با هوش مصنوعی پالایش محتوا."
      });
    }
  });

  // Gemini AI Automated Furniture & Occlusion Mask Detection Endpoint (Admin only + SSRF-safe URL fetch)
  app.post("/api/detect-furniture-masks", aiEndpointLimiter, async (req, res) => {
    const authCtx = await requireAdmin(req, res);
    if (!authCtx) return;
    try {
      const apiKey = resolveGeminiApiKey();
      const { imageBase64, imageUrl, points } = req.body || {};

      const defaultPoints = points || {
        p0: { x: 12.37, y: 94.06 },
        p1: { x: 30.95, y: 49.31 },
        p2: { x: 72.96, y: 48.69 },
        p3: { x: 90.58, y: 93.75 }
      };

      if (!apiKey) {
        // High quality default heuristic sofa front mask if API key is missing
        return res.json({
          status: "success",
          source: "heuristic",
          maskPolygons: [
            [
              { x: Number((defaultPoints.p1.x - 2.35).toFixed(2)), y: Number((defaultPoints.p1.y - 9.1).toFixed(2)) },
              { x: Number((defaultPoints.p1.x + 11.45).toFixed(2)), y: Number((defaultPoints.p1.y - 4.48).toFixed(2)) },
              { x: Number((defaultPoints.p1.x + 11.45).toFixed(2)), y: Number((defaultPoints.p1.y + 7.4).toFixed(2)) },
              { x: Number((defaultPoints.p1.x + 5.29).toFixed(2)), y: Number((defaultPoints.p1.y + 9.72).toFixed(2)) },
              { x: Number((defaultPoints.p1.x).toFixed(2)), y: Number((defaultPoints.p1.y + 13.73).toFixed(2)) },
              { x: Number((defaultPoints.p1.x - 6.69).toFixed(2)), y: Number((defaultPoints.p1.y + 37.8).toFixed(2)) }
            ]
          ],
          summaryFa: "پوشش‌های پیش‌فرض مبل اعمال گردید. امکان ویرایش کامل نقاط توسط ادمین وجود دارد."
        });
      }

      // Prepare image base64
      let base64Data = "";
      let mimeType = "image/jpeg";

      if (imageBase64 && typeof imageBase64 === "string") {
        if (imageBase64.startsWith("data:image/png")) mimeType = "image/png";
        base64Data = imageBase64.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, "");
      } else if (imageUrl && typeof imageUrl === "string") {
        const fetched = await fetchImageWithSsrfGuard(imageUrl);
        mimeType = fetched.contentType;
        base64Data = fetched.buffer.toString("base64");
      }

      if (!base64Data) {
        return res.status(400).json({ error: "Image data or valid URL is required" });
      }

      const ai = createGeminiClient(apiKey);

      const prompt = `You are a high-precision computer vision AI for an interior design visualizer app.
Analyze this room image and the floor rug region bounded by 4 perspective corners in image percentage coordinates (x: 0-100%, y: 0-100%):
p0 (bottom-left): (${defaultPoints.p0.x}%, ${defaultPoints.p0.y}%)
p1 (top-left): (${defaultPoints.p1.x}%, ${defaultPoints.p1.y}%)
p2 (top-right): (${defaultPoints.p2.x}%, ${defaultPoints.p2.y}%)
p3 (bottom-right): (${defaultPoints.p3.x}%, ${defaultPoints.p3.y}%)

Identify all furniture pieces (sofa bases, cushions, rounded sofa armrests, legs, coffee tables, or chairs) that overlap, cover, or sit on top of this rug quad floor region.
For each furniture part that overlaps/occludes the rug:
- Trace its EXACT outer boundary contour with smooth, closely-spaced 2D points in percentage coordinates (0..100%).
- Ensure smooth organic curves around sofa cushions, rounded armrests, and rounded table edges are captured with high precision.

Return strictly JSON matching this structure:
{
  "maskPolygons": [
    [
      { "x": 28.6, "y": 40.2 },
      { "x": 35.1, "y": 42.1 },
      { "x": 42.4, "y": 44.8 },
      { "x": 42.4, "y": 56.7 },
      { "x": 36.2, "y": 59.0 },
      { "x": 30.9, "y": 63.0 },
      { "x": 24.2, "y": 87.1 }
    ]
  ],
  "detectedItems": ["sofa front base", "rounded armrest"]
}`;

      const response = await ai.models.generateContent({
        model: GEMINI_SEO_MODEL,
        contents: [
          {
            inlineData: {
              mimeType,
              data: base64Data
            }
          },
          prompt
        ],
        config: {
          responseMimeType: "application/json"
        }
      });

      const resultText = response.text || "{}";
      let parsed = JSON.parse(resultText);

      if (!parsed.maskPolygons || !Array.isArray(parsed.maskPolygons) || parsed.maskPolygons.length === 0) {
        return res.json({
          status: "success",
          maskPolygons: [],
          messageFa: "هیچ مبل یا شیء هم‌پوشان روی محدوده فرش شناسایی نشد."
        });
      }

      appendServerLog(
        {
          level: "info",
          category: "system",
          action: "FURNITURE_MASKS_DETECTED",
          message: `تشخیص هوشمند ${parsed.maskPolygons.length} لایه مبلمان برای دکور`,
          metadata: { polygonCount: parsed.maskPolygons.length },
        },
        req
      );
      return res.json({
        status: "success",
        maskPolygons: parsed.maskPolygons,
        detectedItems: parsed.detectedItems || []
      });
    } catch (err: any) {
      console.warn("[AI Mask Detection Warning]", err.message);
      return res.status(500).json({ error: err.message || "Failed to detect furniture masks" });
    }
  });

  // ==========================================
  // Standalone PostgreSQL + Local Media ZIP Export & Readiness Diagnostics
  // ==========================================
  const POSTGRES_EXPORT_TABLES = [
    "users",
    "user_addresses",
    "categories",
    "store_collections",
    "products",
    "hero_slides",
    "chat_settings",
    "magazine_articles",
    "virtual_exhibitions",
    "decor_scene_calibrations",
    "product_reviews",
    "product_questions",
    "contact_messages",
    "chat_messages",
    "cart_items",
    "orders",
    "order_items",
    "coupons",
    "coupon_redemptions",
    "interactions",
    "server_logs",
    "site_settings",
  ] as const;

  const PUBLIC_TABLES_WHITELIST = new Set<string>(POSTGRES_EXPORT_TABLES);

  function collectFilesRecursively(dir: string, baseDir: string, out: Array<{ zipPath: string; diskPath: string }>) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        collectFilesRecursively(fullPath, baseDir, out);
      } else if (entry.isFile()) {
        const rel = path.relative(baseDir, fullPath).replace(/\\/g, "/");
        out.push({ zipPath: `media/${rel}`, diskPath: fullPath });
      }
    }
  }

  // Export PostgreSQL tables (JSON snapshot) + local uploads directory as streamed ZIP (Admin only)
  app.post("/api/admin/backup/export", async (req, res) => {
    const startedAt = Date.now();
    try {
      const authCtx = await requireAdmin(req, res);
      if (!authCtx) return;

      if (!localAuthEnabled || !localPool) {
        return res.status(503).json({ error: "بکاپ‌گیری پایگاه داده فقط در حالت PostgreSQL محلی فعال است." });
      }

      const tableData: Record<string, any[]> = {};
      const tableCounts: Record<string, number> = {};
      let totalRows = 0;

      for (const table of POSTGRES_EXPORT_TABLES) {
        if (!PUBLIC_TABLES_WHITELIST.has(table)) continue;
        try {
          const result = await localPool.query(`SELECT * FROM public.${table}`);
          tableData[table] = result.rows;
          tableCounts[table] = result.rows.length;
          totalRows += result.rows.length;
        } catch (err: any) {
          if (err?.code === "42P01") {
            tableData[table] = [];
            tableCounts[table] = 0;
          } else {
            throw err;
          }
        }
      }

      const uploadsDir = path.join(DATA_DIR, "uploads");
      const mediaFiles: Array<{ zipPath: string; diskPath: string }> = [];
      collectFilesRecursively(uploadsDir, uploadsDir, mediaFiles);

      const dateStr = new Date().toISOString().slice(0, 10);
      const manifest = {
        schemaVersion: 7,
        engine: "postgresql",
        exportedAt: new Date().toISOString(),
        tableCounts,
        totalRows,
        mediaFileCount: mediaFiles.length,
        note: "For full binary pg_dump including app_private.credentials, use: npm run backup:local -- --docker",
      };

      res.setHeader("Content-Type", "application/zip");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="npv-postgres-snapshot-${dateStr}.zip"`
      );

      const archive = new ZipArchive({ zlib: { level: 9 } });
      archive.on("error", (archiveErr) => {
        console.error("[Backup Archive Error]", archiveErr);
        if (!res.headersSent) {
          res.status(500).json({ error: "خطا در فشرده‌سازی فایل بکاپ." });
        } else {
          res.end();
        }
      });

      archive.pipe(res);
      archive.append(JSON.stringify(manifest, null, 2), { name: "manifest.json" });

      for (const table of POSTGRES_EXPORT_TABLES) {
        archive.append(JSON.stringify(tableData[table] || [], null, 2), {
          name: `data/${table}.json`,
        });
      }

      for (const media of mediaFiles) {
        archive.file(media.diskPath, { name: media.zipPath });
      }

      await archive.finalize();

      appendServerLog(
        {
          level: "info",
          category: "admin",
          action: "ADMIN_BACKUP_EXPORTED",
          message: `اسنپ‌شات ZIP دیتابیس PostgreSQL (${totalRows} رکورد و ${mediaFiles.length} فایل رسانه) استخراج شد`,
          actorId: authCtx.authUser.uid,
          actorName: authCtx.authUser.displayName || authCtx.authUser.email,
          actorRole: "admin",
          durationMs: Date.now() - startedAt,
          metadata: { totalRows, mediaFiles: mediaFiles.length, tableCounts },
        },
        req
      );
    } catch (err: any) {
      console.error("[Backup Export Error]", err);
      if (!res.headersSent) {
        res.status(500).json({ error: err?.message || "خطا در تهیه بکاپ PostgreSQL." });
      }
    }
  });

  // ==========================================
  // Admin Security & PostgreSQL Docker Readiness Diagnostic
  // ==========================================
  app.get("/api/admin/security-readiness", async (req, res) => {
    try {
      const authCtx = await requireAdmin(req, res);
      if (!authCtx) return;

      const checkDiskFileEncrypted = (filePath: string) => {
        if (!fs.existsSync(filePath)) return { exists: false, encrypted: true };
        try {
          const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8"));
          return { exists: true, encrypted: parsed?.__npv_enc === "aes-256-gcm" };
        } catch (err) {
          logger.warn("security_readiness.disk_check_failed", "Failed reading encrypted disk file metadata", err, { file: path.basename(filePath) });
          return { exists: true, encrypted: false };
        }
      };

      const diskEncryption = {
        chatDb: checkDiskFileEncrypted(CHAT_FILE),
        chatSettings: checkDiskFileEncrypted(CHAT_SETTINGS_FILE),
        serverLogs: checkDiskFileEncrypted(SERVER_LOGS_FILE),
        mobileUsers: checkDiskFileEncrypted(MOBILE_USERS_FILE),
      };

      const dbStatus = {
        localAuthMode: localAuthEnabled,
        postgresConnected: false,
        coreTablesReady: false,
        authPrivateTablesReady: false,
        otpTableReady: false,
        orderIdempotencyReady: false,
      };

      if (localAuthEnabled && localPool) {
        try {
          await localPool.query("SELECT 1");
          dbStatus.postgresConnected = true;

          const tablesCheck = await localPool.query(
            `SELECT
              to_regclass('public.users') IS NOT NULL AS has_users,
              to_regclass('public.products') IS NOT NULL AS has_products,
              to_regclass('public.orders') IS NOT NULL AS has_orders,
              to_regclass('public.otp_challenges') IS NOT NULL AS has_otp,
              to_regclass('app_private.credentials') IS NOT NULL AS has_creds,
              to_regclass('app_private.sessions') IS NOT NULL AS has_sessions`
          );
          const row = tablesCheck.rows[0] || {};
          dbStatus.coreTablesReady = Boolean(row.has_users && row.has_products && row.has_orders);
          dbStatus.authPrivateTablesReady = Boolean(row.has_creds && row.has_sessions);
          dbStatus.otpTableReady = Boolean(row.has_otp);

          const colCheck = await localPool.query(
            `SELECT count(*)::int AS cnt FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'orders'
               AND column_name IN ('request_key_hash', 'request_fingerprint')`
          );
          dbStatus.orderIdempotencyReady = Number(colCheck.rows[0]?.cnt || 0) === 2;
        } catch (err) {
          logger.warn("security_readiness.db_probe_failed", "Database probe failed during readiness check", err);
          dbStatus.postgresConnected = false;
        }
      }

      const uploadsDir = path.join(DATA_DIR, "uploads");
      return res.json({
        status: "success",
        checkedAt: new Date().toISOString(),
        runtime: {
          mode: localAuthEnabled ? "postgres" : "preview",
          nodeEnv: process.env.NODE_ENV || "development",
          dbHost: process.env.KAFPOOSH_DB_HOST || "127.0.0.1",
          dbName: process.env.KAFPOOSH_DB_NAME || "kafpoosh",
          mediaUploadsDirExists: fs.existsSync(uploadsDir),
        },
        env: {
          hasDbPassword: Boolean((process.env.KAFPOOSH_DB_PASSWORD || "").trim()),
          hasAppEncryptionKey: Boolean((process.env.APP_DATA_ENCRYPTION_KEY || "").trim()),
          hasOtpHashSecret: Boolean((process.env.OTP_HASH_SECRET || "").trim()),
          hasSmsApiKey: Boolean((process.env.SMS_API_KEY || "").trim()),
          hasEmailSender: hasEmailSenderConfigured(),
          hasEmailOtpSender: hasEmailSenderConfigured(),
          emailFromConfigured: Boolean((process.env.EMAIL_FROM || "").trim()),
          emailFromEffective: getEmailFromAddress(),
          hasAllowedOrigins: Boolean((process.env.ALLOWED_ORIGINS || "").trim()),
          hasGeminiApiKey: Boolean(resolveGeminiApiKey()),
          trustProxyEnabled: Boolean(process.env.TRUST_PROXY_IP || process.env.TRUST_PROXY === "1"),
        },
        diskEncryption,
        dbStatus,
      });
    } catch (err: any) {
      logger.error("security_readiness.failed", "Security readiness check failed", err);
      return res.status(500).json({ error: err?.message || "خطا در بررسی وضعیت امنیتی سرور." });
    }
  });

  // ==========================================
  // Visitor Behavioral Telemetry & Admin Analytics
  // ==========================================
  app.post("/api/analytics/visit", visitorAnalyticsLimiter, express.text({ type: "text/plain", limit: "16kb" }), async (req, res) => {
    try {
      let body: Record<string, any> = {};
      if (typeof req.body === "string") {
        try {
          body = JSON.parse(req.body);
        } catch {
          body = {};
        }
      } else if (req.body && typeof req.body === "object") {
        body = req.body as Record<string, any>;
      }

      const optAuth = await resolveOptionalAuthUser(req);
      const authUser = optAuth.authUser;
      const pool = localAuthEnabled && localPool ? localPool : null;

      await recordVisitorLog(pool, {
        visitId: body.visitId,
        sessionId: body.sessionId,
        userId: authUser?.uid || null,
        userDisplayName: authUser?.displayName || authUser?.email || null,
        role: authUser?.role || "guest",
        userAgent: String(req.headers["user-agent"] || ""),
        viewportWidth: body.viewportWidth,
        path: body.path || "/",
        productId: body.productId || null,
        durationSec: body.durationSec,
        referrer: body.referrer || req.headers.referer || null,
      });

      return res.status(204).end();
    } catch (err: any) {
      logger.warn("visitor_analytics.record_failed", "Failed recording visitor visit telemetry", err);
      return res.status(204).end();
    }
  });

  app.get("/api/admin/visitor-analytics", async (req, res) => {
    try {
      const authCtx = await requireAdmin(req, res);
      if (!authCtx) return;

      const pool = localAuthEnabled && localPool ? localPool : null;
      const report = await queryVisitorAnalytics(pool, {
        days: req.query.days,
        role: req.query.role,
        deviceType: req.query.deviceType,
        limit: req.query.limit,
      });

      return res.json(report);
    } catch (err: any) {
      logger.error("visitor_analytics.query_failed", "Failed querying admin visitor analytics", err);
      return res.status(500).json({ error: err?.message || "خطا در دریافت گزارش رفتار بازدیدکنندگان." });
    }
  });

  const centralErrorMiddleware: express.ErrorRequestHandler = (err, req, res, next) => {
    const requestId = (req as express.Request & { requestId?: string }).requestId || getCurrentRequestId();
    if (res.headersSent) {
      return next(err);
    }
    if (err instanceof SyntaxError && (err as any).status === 400 && "body" in err) {
      logger.warn("http.invalid_json", "Rejected malformed JSON request body", err, { path: req.originalUrl || req.path });
      return res.status(400).json({
        code: "INVALID_JSON",
        error: "ساختار JSON درخواست نامعتبر است.",
        requestId,
      });
    }
    if (err?.type === "entity.too.large" || err?.status === 413 || err?.statusCode === 413) {
      logger.warn("http.payload_too_large", "Rejected oversized request payload", err, { path: req.originalUrl || req.path });
      return res.status(413).json({
        code: "PAYLOAD_TOO_LARGE",
        error: "حجم داده‌های ارسالی بیش از حد مجاز است.",
        requestId,
      });
    }
    const status = Number(err?.statusCode || err?.status || 500);
    const safeStatus = Number.isInteger(status) && status >= 400 && status < 600 ? status : 500;
    logger.error("http.unhandled_error", "Unhandled Express request error", err, {
      status: safeStatus,
      path: req.originalUrl || req.path,
    });
    return res.status(safeStatus).json({
      code: safeStatus >= 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_ERROR",
      error: safeStatus >= 500 ? "خطای غیرمنتظره در سرور رخ داد. لطفاً لحظاتی دیگر تلاش کنید." : (err?.message || "درخواست نامعتبر است."),
      requestId,
    });
  };

  app.use("/api", centralErrorMiddleware);

  function isAiStudioPreviewRequest(req: express.Request): boolean {
    if (process.env.ALLOW_AISTUDIO_PREVIEW_IFRAME === "0") return false;
    const host = String(req.get("host") || "").toLowerCase();
    const origin = String(req.get("origin") || "").toLowerCase();
    const referer = String(req.get("referer") || "").toLowerCase();
    const combined = `${host} ${origin} ${referer}`;
    return (
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      combined.includes("aistudio.google.com") ||
      combined.includes(".run.app") ||
      combined.includes(".googleusercontent.com")
    );
  }

  function isLikelyAssetPath(reqPath: string): boolean {
    if (
      reqPath.startsWith("/assets/") ||
      reqPath.startsWith("/models/") ||
      reqPath.startsWith("/media/") ||
      reqPath.startsWith("/@")
    ) {
      return true;
    }
    return /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|glb|gltf|usdz|bin|json|txt|xml)$/i.test(
      reqPath
    );
  }

  async function renderSsrPageResponse(
    req: express.Request,
    res: express.Response,
    templateHtml: string,
    isDevMode: boolean
  ): Promise<void> {
    const baseUrl = resolvePublicBaseUrl(req);
    const snapshot = await loadSsrCatalogSnapshot();
    const meta = resolveSsrRoute({
      requestUrl: req.originalUrl || req.url || "/",
      baseUrl,
      siteNameFa: SEO_SITE_NAME_FA,
      siteNameEn: SEO_SITE_NAME_EN,
      categories: snapshot.categories,
      sellers: snapshot.sellers,
      products: snapshot.products,
      articles: snapshot.articles,
      seoOverrides: snapshot.seoOverrides,
      reviewStatsByProduct: snapshot.reviewStatsByProduct,
      siteSettings: snapshot.siteSettings,
    });

    const overridesByKey: Record<string, SeoOverrideRecord> = {};
    for (const ov of snapshot.seoOverrides) {
      if (ov.entityKey) overridesByKey[ov.entityKey] = ov;
      if (ov.canonicalPath) overridesByKey[`path:${ov.canonicalPath}`] = ov;
    }

    const html = injectSsrIntoHtml(templateHtml, meta, overridesByKey);
    const csp = buildContentSecurityPolicy({
      isDev: isDevMode,
      isAiStudioPreviewHost: isAiStudioPreviewRequest(req),
      supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "",
    });
    res.setHeader("Content-Security-Policy", csp);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", meta.statusCode === 404 ? "no-store" : "no-cache");
    res.status(meta.statusCode).send(html);
  }

  const missing3dModelGuard = (staticRoot: string): express.RequestHandler => (req, res, next) => {
    if (req.method === "GET" && /\.(glb|gltf|usdz|bin)$/i.test(req.path) && !req.path.startsWith("/media/")) {
      const rel = decodeURIComponent(req.path).replace(/^\/+/, "");
      const resolved = path.resolve(staticRoot, rel);
      if (!resolved.startsWith(path.resolve(staticRoot) + path.sep) || !fs.existsSync(resolved)) {
        return res.status(404).json({ error: "3D asset not found." });
      }
    }
    return next();
  };

  // Production / Vercel SSR static assets + server-side meta/404 injection
  if (process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL)) {
    const distPath = path.join(process.cwd(), "dist");
    const prodTemplateCandidates = [
      path.join(process.cwd(), "api", "_index.html"),
      path.join(distPath, "index.html"),
    ];
    let cachedProdTemplate = "";
    for (const candidate of prodTemplateCandidates) {
      if (fs.existsSync(candidate)) {
        cachedProdTemplate = fs.readFileSync(candidate, "utf-8");
        break;
      }
    }

    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (base === "index.html") {
            res.setHeader("Cache-Control", "no-cache");
          } else if (/-[a-zA-Z0-9_-]{8,}\./.test(base)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else {
            res.setHeader("Cache-Control", "public, max-age=3600");
          }
        },
      })
    );
    app.use(missing3dModelGuard(distPath));

    app.get("*", async (req, res, next) => {
      try {
        if (req.path.startsWith("/api/") || isLikelyAssetPath(req.path)) {
          return res.status(404).end();
        }
        if (!cachedProdTemplate) {
          for (const candidate of prodTemplateCandidates) {
            if (fs.existsSync(candidate)) {
              cachedProdTemplate = fs.readFileSync(candidate, "utf-8");
              break;
            }
          }
        }
        if (!cachedProdTemplate) {
          return res.status(500).send("HTML template missing.");
        }
        await renderSsrPageResponse(req, res, cachedProdTemplate, false);
      } catch (err) {
        next(err);
      }
    });
    app.use(centralErrorMiddleware);
  }

  // Vite middleware for development & listener setup (disabled inside Vercel serverless)
  if (!process.env.VERCEL && (process.env.NODE_ENV !== "production" || process.env.DISABLE_SERVER_LISTEN !== "1")) {
    (async () => {
      if (localAuthEnabled && localPool) {
        await localPool.query(`
          ALTER TABLE IF EXISTS public.users ADD COLUMN IF NOT EXISTS store_sort_order integer NOT NULL DEFAULT 1000;
          ALTER TABLE IF EXISTS public.users ADD COLUMN IF NOT EXISTS sculpture_ar_enabled boolean NOT NULL DEFAULT false;
          ALTER TABLE IF EXISTS public.users ADD COLUMN IF NOT EXISTS sculpture_ar_limit integer NOT NULL DEFAULT 0;
          DO $$
          DECLARE
            had_col boolean;
          BEGIN
            SELECT EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'email_verified'
            ) INTO had_col;
            IF NOT had_col THEN
              ALTER TABLE IF EXISTS public.users ADD COLUMN email_verified boolean NOT NULL DEFAULT false;
              ALTER TABLE IF EXISTS public.users ADD COLUMN IF NOT EXISTS email_verified_at bigint;
              UPDATE public.users
              SET email_verified = true,
                  email_verified_at = COALESCE(email_verified_at, (extract(epoch from now()) * 1000)::bigint)
              WHERE role IN ('admin', 'seller') AND email_verified = false;
            ELSE
              ALTER TABLE IF EXISTS public.users ADD COLUMN IF NOT EXISTS email_verified_at bigint;
            END IF;
          END $$;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS discount_percent integer;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS discount_starts_at bigint;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS discount_ends_at bigint;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS discount_updated_at bigint;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS unit_label_fa text;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS unit_label_en text;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS max_order_qty integer;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS size_variants jsonb NOT NULL DEFAULT '[]'::jsonb;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS glb_file_url text;
          ALTER TABLE IF EXISTS public.products ADD COLUMN IF NOT EXISTS glb_file_size_bytes bigint;
          ALTER TABLE IF EXISTS public.hero_slides ADD COLUMN IF NOT EXISTS show_cta boolean NOT NULL DEFAULT true;
          ALTER TABLE IF EXISTS public.categories ADD COLUMN IF NOT EXISTS price_inquiry_only boolean DEFAULT false;
          ALTER TABLE IF EXISTS public.categories ADD COLUMN IF NOT EXISTS show_last_price_on_inquiry boolean DEFAULT false;
          ALTER TABLE IF EXISTS public.categories ADD COLUMN IF NOT EXISTS unit_label_fa text;
          ALTER TABLE IF EXISTS public.categories ADD COLUMN IF NOT EXISTS unit_label_en text;
          ALTER TABLE IF EXISTS public.categories ADD COLUMN IF NOT EXISTS max_order_qty integer;
          ALTER TABLE IF EXISTS public.categories ADD COLUMN IF NOT EXISTS has_size_variants boolean NOT NULL DEFAULT false;
          ALTER TABLE IF EXISTS public.order_items ADD COLUMN IF NOT EXISTS variant_id text;
          ALTER TABLE IF EXISTS public.order_items ADD COLUMN IF NOT EXISTS variant_label text;
          ALTER TABLE IF EXISTS public.store_collections ADD COLUMN IF NOT EXISTS discount_percent integer;
          ALTER TABLE IF EXISTS public.store_collections ADD COLUMN IF NOT EXISTS discount_starts_at bigint;
          ALTER TABLE IF EXISTS public.store_collections ADD COLUMN IF NOT EXISTS discount_ends_at bigint;
          ALTER TABLE IF EXISTS public.store_collections ADD COLUMN IF NOT EXISTS discount_updated_at bigint;
          ALTER TABLE IF EXISTS public.chat_messages ADD COLUMN IF NOT EXISTS attachment_expires_at bigint;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS request_key_hash text unique;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS request_fingerprint text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS subtotal_amount numeric;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS coupon_code text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS coupon_discount_amount numeric NOT NULL DEFAULT 0;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS return_request_status text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS return_request_type text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS return_reason text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS return_admin_note text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS return_requested_at bigint;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS return_resolved_at bigint;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS payment_method text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS receipt_number text;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS shipping_latitude double precision;
          ALTER TABLE IF EXISTS public.orders ADD COLUMN IF NOT EXISTS shipping_longitude double precision;
          CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_receipt_number_unique
            ON public.orders(receipt_number)
            WHERE receipt_number IS NOT NULL AND btrim(receipt_number) <> '';
          CREATE TABLE IF NOT EXISTS public.user_addresses (
            id text PRIMARY KEY,
            user_id text NOT NULL,
            label text NOT NULL DEFAULT 'خانه',
            recipient_name text NOT NULL,
            recipient_phone text NOT NULL,
            province text NOT NULL DEFAULT 'تهران',
            city text NOT NULL DEFAULT 'تهران',
            address text NOT NULL,
            postal_code text,
            latitude double precision,
            longitude double precision,
            is_default boolean NOT NULL DEFAULT false,
            created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
            updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
          );
          ALTER TABLE IF EXISTS public.user_addresses ADD COLUMN IF NOT EXISTS latitude double precision;
          ALTER TABLE IF EXISTS public.user_addresses ADD COLUMN IF NOT EXISTS longitude double precision;
          CREATE INDEX IF NOT EXISTS idx_user_addresses_user_id ON public.user_addresses(user_id, is_default DESC, updated_at DESC);
          CREATE TABLE IF NOT EXISTS public.coupons (
            id text PRIMARY KEY,
            code text UNIQUE NOT NULL,
            title text,
            discount_type text NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
            discount_value numeric NOT NULL CHECK (discount_value > 0),
            max_discount_amount numeric CHECK (max_discount_amount IS NULL OR max_discount_amount >= 0),
            min_order_amount numeric NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
            is_active boolean NOT NULL DEFAULT true,
            starts_at bigint,
            expires_at bigint,
            created_by text,
            created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
            updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
          );
          CREATE INDEX IF NOT EXISTS idx_coupons_active_expires ON public.coupons(is_active, expires_at);
          CREATE TABLE IF NOT EXISTS public.coupon_redemptions (
            id text PRIMARY KEY,
            coupon_id text NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
            user_id text NOT NULL,
            order_id text REFERENCES public.orders(id) ON DELETE SET NULL,
            discount_amount numeric NOT NULL DEFAULT 0,
            redeemed_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
            UNIQUE (coupon_id, user_id)
          );
          CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_user ON public.coupon_redemptions(user_id, coupon_id);
          CREATE TABLE IF NOT EXISTS public.product_questions (
            id text PRIMARY KEY,
            product_id text NOT NULL,
            product_title text NOT NULL,
            seller_id text,
            user_id text NOT NULL,
            user_name text NOT NULL,
            question text NOT NULL,
            answer text,
            answered_by_id text,
            answered_by_name text,
            answered_by_role text,
            moderation_status text NOT NULL DEFAULT 'pending',
            created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint,
            answered_at bigint
          );
          ALTER TABLE public.product_questions ALTER COLUMN moderation_status SET DEFAULT 'pending';
          CREATE INDEX IF NOT EXISTS idx_product_questions_product ON public.product_questions(product_id, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_product_questions_seller ON public.product_questions(seller_id, created_at DESC);
          UPDATE public.chat_messages
          SET attachment_expires_at = created_at + ${CHAT_ATTACHMENT_TTL_MS}
          WHERE attachment_url IS NOT NULL AND attachment_expires_at IS NULL;
          DO $$
          BEGIN
            IF NOT EXISTS (
              SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'product_reviews' AND column_name = 'moderation_status'
            ) THEN
              ALTER TABLE public.product_reviews ADD COLUMN moderation_status text NOT NULL DEFAULT 'approved';
              ALTER TABLE public.product_reviews ALTER COLUMN moderation_status SET DEFAULT 'pending';
            END IF;
          END $$;
          DELETE FROM public.products WHERE category IN ('floor-covering', 'wall-covering');
          DELETE FROM public.categories WHERE id IN ('floor-covering', 'wall-covering') OR base_type IN ('floor-covering', 'wall-covering');
          UPDATE public.users
          SET allowed_categories = array_remove(array_remove(allowed_categories, 'floor-covering'), 'wall-covering')
          WHERE 'floor-covering' = ANY(allowed_categories) OR 'wall-covering' = ANY(allowed_categories);
          ALTER TABLE IF EXISTS public.categories DROP CONSTRAINT IF EXISTS categories_base_type_check;
          ALTER TABLE IF EXISTS public.categories ADD CONSTRAINT categories_base_type_check CHECK (base_type IN ('rug', 'table-rug', 'sculpture'));
          INSERT INTO public.categories (id, slug, name_fa, name_en, description_fa, description_en, base_type, filters_config, hashtags, materials_config, sort_order, is_active, has_size_variants)
          VALUES (
            'sculpture', 'sculpture', 'مجسمه و آثار حجمی', 'Sculpture & 3D Works',
            'آثار حجمی، تندیس‌ها و مجسمه‌های هنری با نمایشگر تعاملی سه‌بعدی و واقعیت افزوده (GLB).',
            'Three-dimensional sculptures & spatial art with interactive GLB viewer and live AR.',
            'sculpture',
            '["color","material","price","collection","hashtags"]'::jsonb,
            '[{"fa":"مجسمه","en":"sculpture"},{"fa":"آثار_حجمی","en":"3d_art"},{"fa":"تندیس_معاصر","en":"ContemporarySculpture"},{"fa":"تراش_سنگ","en":"StoneCarving"},{"fa":"ریخته‌گری_برنز","en":"BronzeCasting"},{"fa":"هنر_معاصر","en":"ContemporaryArt"}]'::jsonb,
            '[{"value":"bronze","labelFa":"برنز","labelEn":"Bronze"},{"value":"stone","labelFa":"سنگ طبیعی و تراورتن","labelEn":"Natural Stone & Travertine"},{"value":"ceramic","labelFa":"سرامیک و سفال هنری","labelEn":"Art Ceramic"},{"value":"wood","labelFa":"چوب دست‌تراش","labelEn":"Carved Wood"},{"value":"mixed-media","labelFa":"میکسدمدیا و فلز","labelEn":"Mixed Media & Metal"}]'::jsonb,
            3, true, false
          ) ON CONFLICT (id) DO UPDATE SET base_type = 'sculpture', is_active = true;
          UPDATE public.categories
          SET hashtags = '[{"fa":"هنر_کف","en":"FloorArt"},{"fa":"تومپ_لوی","en":"TrompeLOeil"},{"fa":"پاستل","en":"Pastel"},{"fa":"رئالیسم","en":"Realism"},{"fa":"هنر_معاصر","en":"ContemporaryArt"},{"fa":"اثر_دست‌ساز","en":"HandmadeArt"}]'::jsonb
          WHERE id = 'rug'
            AND NOT EXISTS (
              SELECT 1 FROM jsonb_array_elements(hashtags) el
              WHERE el->>'en' IN ('TrompeLOeil', 'Pastel', 'Realism', 'Impressionism')
            );
          UPDATE public.categories
          SET hashtags = '[{"fa":"امپرسیونیسم","en":"Impressionism"},{"fa":"پست_امپرسیونیسم","en":"PostImpressionism"},{"fa":"رئالیسم","en":"Realism"},{"fa":"کوبیسم","en":"Cubism"},{"fa":"سوررئالیسم","en":"Surrealism"},{"fa":"رنسانس","en":"Renaissance"},{"fa":"رنگ_روغن","en":"OilPaint"},{"fa":"اکریلیک","en":"Acrylic"},{"fa":"آبرنگ","en":"Watercolor"},{"fa":"کاردک","en":"PaletteKnife"},{"fa":"قلم‌مو","en":"Brushwork"}]'::jsonb
          WHERE id = 'table-rug'
            AND NOT EXISTS (
              SELECT 1 FROM jsonb_array_elements(hashtags) el
              WHERE el->>'en' IN ('Impressionism', 'OilPaint', 'Surrealism', 'Renaissance')
            );
          UPDATE public.categories
          SET hashtags = '[{"fa":"مجسمه","en":"sculpture"},{"fa":"آثار_حجمی","en":"3d_art"},{"fa":"تندیس_معاصر","en":"ContemporarySculpture"},{"fa":"تراش_سنگ","en":"StoneCarving"},{"fa":"ریخته‌گری_برنز","en":"BronzeCasting"},{"fa":"هنر_معاصر","en":"ContemporaryArt"}]'::jsonb
          WHERE id = 'sculpture'
            AND NOT EXISTS (
              SELECT 1 FROM jsonb_array_elements(hashtags) el
              WHERE el->>'en' IN ('StoneCarving', 'BronzeCasting', 'ContemporarySculpture')
            );
          CREATE TABLE IF NOT EXISTS public.seo_overrides (
            entity_key text PRIMARY KEY,
            entity_type text NOT NULL,
            entity_id text NOT NULL DEFAULT '',
            canonical_path text,
            title_fa text,
            title_en text,
            meta_description_fa text,
            meta_description_en text,
            og_title text,
            og_description text,
            focus_keywords jsonb NOT NULL DEFAULT '[]'::jsonb,
            improvement_notes_fa jsonb NOT NULL DEFAULT '[]'::jsonb,
            model text,
            updated_by text,
            updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
          );
          CREATE INDEX IF NOT EXISTS idx_seo_overrides_type_id ON public.seo_overrides(entity_type, entity_id);
          CREATE INDEX IF NOT EXISTS idx_seo_overrides_path ON public.seo_overrides(canonical_path) WHERE canonical_path IS NOT NULL;
          CREATE TABLE IF NOT EXISTS public.seo_settings (
            id text PRIMARY KEY DEFAULT 'default',
            auto_schedule_daily boolean NOT NULL DEFAULT false,
            last_auto_run_at bigint,
            last_auto_article_id text,
            last_auto_audit_at bigint,
            updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
          );
          INSERT INTO public.seo_settings (id, auto_schedule_daily) VALUES ('default', false) ON CONFLICT (id) DO NOTHING;
          CREATE TABLE IF NOT EXISTS public.site_settings (
            id text PRIMARY KEY DEFAULT 'default',
            settings jsonb NOT NULL DEFAULT '{}'::jsonb,
            updated_by text,
            updated_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
          );
          INSERT INTO public.site_settings (id, settings) VALUES ('default', '{}'::jsonb) ON CONFLICT (id) DO NOTHING;
          CREATE TABLE IF NOT EXISTS public.visitor_logs (
            id text PRIMARY KEY,
            session_id text NOT NULL,
            user_id text,
            user_display_name text,
            role text NOT NULL DEFAULT 'guest',
            device_type text NOT NULL DEFAULT 'desktop',
            os text NOT NULL DEFAULT 'Other',
            browser text NOT NULL DEFAULT 'Other',
            viewport_width integer,
            path text NOT NULL,
            product_id text,
            duration_sec integer NOT NULL DEFAULT 0,
            hour_of_day smallint NOT NULL DEFAULT 0,
            referrer_host text,
            created_at bigint NOT NULL DEFAULT (extract(epoch from now()) * 1000)::bigint
          );
          CREATE INDEX IF NOT EXISTS idx_visitor_logs_created_at ON public.visitor_logs(created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_visitor_logs_role_device ON public.visitor_logs(role, device_type, created_at DESC);
          CREATE INDEX IF NOT EXISTS idx_visitor_logs_hour ON public.visitor_logs(hour_of_day, created_at DESC);
        `).then(() => ensureVisitorLogsTable(localPool)).catch((err) => console.warn("[Schema Auto-Upgrade Warning]", err?.message));
      }

      const runChatExpiryPurge = async () => {
        const now = Date.now();
        const uploadsRoot = path.resolve(DATA_DIR, 'uploads');
        const deleteDiskMedia = async (url: string) => {
          const match = url.match(SAFE_MEDIA_URL_RE);
          if (!match) return;
          const [, ownerUid, fileName] = match;
          const resolvedFile = path.resolve(uploadsRoot, ownerUid, fileName);
          if (!resolvedFile.startsWith(uploadsRoot + path.sep)) return;
          if (localAuthEnabled && localPool) {
            const used = await localPool.query(
              "SELECT 1 FROM public.products WHERE image_url = $1 OR glb_file_url = $1 UNION ALL SELECT 1 FROM public.hero_slides WHERE image_url = $1 UNION ALL SELECT 1 FROM public.categories WHERE cover_image = $1 UNION ALL SELECT 1 FROM public.users WHERE company_logo = $1 UNION ALL SELECT 1 FROM public.magazine_articles WHERE cover_image = $1 OR article_data->>'coverImage' = $1 UNION ALL SELECT 1 FROM public.chat_messages WHERE attachment_url = $1 UNION ALL SELECT 1 FROM public.site_settings WHERE settings->'brand'->>'logoUrl' = $1 LIMIT 1",
              [url]
            );
            if (used.rowCount && used.rowCount > 0) return;
          }
          await fs.promises.unlink(resolvedFile).catch(() => {});
        };

        if (localAuthEnabled && localPool) {
          try {
            const expiredRows = await localPool.query(
              `SELECT id, attachment_url FROM public.chat_messages
               WHERE attachment_url IS NOT NULL
                 AND COALESCE(attachment_expires_at, created_at + $2) <= $1`,
              [now, CHAT_ATTACHMENT_TTL_MS]
            );
            if (expiredRows.rows.length > 0) {
              const expiredIds = expiredRows.rows.map((r: any) => String(r.id));
              await localPool.query(
                `UPDATE public.chat_messages
                 SET attachment_url = NULL,
                     attachment_expires_at = COALESCE(attachment_expires_at, created_at + $2)
                 WHERE id = ANY($1::text[])`,
                [expiredIds, CHAT_ATTACHMENT_TTL_MS]
              );
              for (const row of expiredRows.rows) {
                if (typeof row.attachment_url === 'string') {
                  await deleteDiskMedia(row.attachment_url);
                }
              }
            }
          } catch (err) {
            console.warn("[Chat Attachment Purge Warning]", (err as Error)?.message);
          }
        } else {
          let changed = false;
          for (const msg of chatMessagesDb) {
            const exp = msg.attachmentExpiresAt ?? (msg.attachmentUrl ? msg.createdAt + CHAT_ATTACHMENT_TTL_MS : undefined);
            if (msg.attachmentUrl && exp && exp <= now) {
              const oldUrl = msg.attachmentUrl;
              msg.attachmentUrl = undefined;
              msg.attachmentExpiresAt = exp;
              changed = true;
              await deleteDiskMedia(oldUrl).catch(() => {});
            }
          }
          if (changed) saveChatToDisk(chatMessagesDb);
        }
      };

      void runChatExpiryPurge();
      setInterval(() => { void runChatExpiryPurge(); }, 15 * 60 * 1000);

      // Persistent Node daily SEO scheduler when admin toggles autoScheduleDaily = true
      const runScheduledSeoMaintenanceIfDue = async () => {
        try {
          const apiKey = resolveGeminiApiKey();
          if (!apiKey) return;
          const settings = await getSeoSettings();
          if (!settings.autoScheduleDaily) return;
          const twentyFourHours = 24 * 60 * 60 * 1000;
          if (settings.lastAutoRunAt && Date.now() - settings.lastAutoRunAt < twentyFourHours) return;

          const snapshot = await loadSsrCatalogSnapshot();
          const catName = snapshot.categories[0]?.nameFa || "آثار هنری معاصر";
          const storeName = snapshot.sellers.find((s) => !s.isSuspended)?.displayName || "گالری dotVisionX";
          const ai = createGeminiClient(apiKey);
          const response = await ai.models.generateContent({
            model: GEMINI_SEO_MODEL,
            contents: `یک یادداشت کوتاه و حرفه‌ای حدود ۳۵۰ کلمه به فارسی برای ژورنال ${SEO_SITE_NAME_FA} درباره «${catName}» و آثار ${storeName} با پیش‌نمایش واقعیت افزوده (AR) بنویس.`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  titleFa: { type: Type.STRING },
                  titleEn: { type: Type.STRING },
                  slug: { type: Type.STRING },
                  summaryFa: { type: Type.STRING },
                  contentFa: { type: Type.STRING },
                },
                required: ["titleFa", "titleEn", "slug", "summaryFa", "contentFa"],
              },
            },
          });
          const parsed = JSON.parse(response.text || "{}");
          if (parsed?.titleFa && parsed?.contentFa) {
            const articleId = `art-auto-${Date.now()}`;
            const cleanSlug =
              String(parsed.slug || "")
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9-]+/g, "-")
                .replace(/^-+|-+$/g, "") || `journal-${Date.now()}`;
            const autoArticle = {
              id: articleId,
              titleFa: String(parsed.titleFa).trim(),
              titleEn: String(parsed.titleEn || parsed.titleFa).trim(),
              slug: `${cleanSlug}-${String(Date.now()).slice(-4)}`,
              categoryFa: catName,
              categoryEn: "Art Gallery & Curation",
              readTimeFa: "۴ دقیقه مطالعه",
              targetKeywords: [catName, storeName, "dotVisionX", "واقعیت افزوده هنر"],
              seoScore: 95,
              estimatedMonthlyTraffic: 2600,
              summaryFa: String(parsed.summaryFa || parsed.titleFa).trim(),
              summaryEn: "",
              contentFa: String(parsed.contentFa).trim(),
              author: `انتشار زمان‌بندی‌شده Gemini (${GEMINI_SEO_MODEL})`,
              publishedAt: new Date().toLocaleDateString("fa-IR", { year: "numeric", month: "long", day: "numeric" }),
              coverImage: "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?q=80&w=1200&auto=format&fit=crop",
              isAiGenerated: true,
            };
            if (localAuthEnabled && resaveLocalArticle) await resaveLocalArticle(autoArticle);
            else {
              magazineArticlesDb = [autoArticle, ...magazineArticlesDb];
              saveArticlesToDisk(magazineArticlesDb);
            }
            await saveSeoSettings({ lastAutoRunAt: Date.now(), lastAutoArticleId: articleId });
          }
        } catch (err) {
          logger.warn("seo.scheduler_warning", "Scheduled SEO auto-publish skipped after warning", err);
        }
      };
      setInterval(() => { void runScheduledSeoMaintenanceIfDue(); }, 60 * 60 * 1000);

      if (process.env.NODE_ENV !== "production") {
        const vitePkg = "vite";
        const { createServer: createViteServer } = await import(/* @vite-ignore */ vitePkg);
        const vite = await createViteServer({
          server: { middlewareMode: true, hmr: false },
          appType: "custom",
        });
        app.use(missing3dModelGuard(path.join(process.cwd(), "public")));
        app.use(vite.middlewares);

        app.get("*", async (req, res, next) => {
          try {
            if (req.path.startsWith("/api/") || isLikelyAssetPath(req.path)) {
              return res.status(404).end();
            }
            const rawHtml = await fs.promises.readFile(path.join(process.cwd(), "index.html"), "utf-8");
            const transformedHtml = await vite.transformIndexHtml(req.originalUrl, rawHtml);
            await renderSsrPageResponse(req, res, transformedHtml, true);
          } catch (err) {
            vite.ssrFixStacktrace?.(err as Error);
            next(err);
          }
        });
      }

      app.use(centralErrorMiddleware);

      const listenHost = process.env.APP_LISTEN_HOST || "0.0.0.0";
      const httpServer = app.listen(PORT, listenHost, () => {
        logger.info("server.listening", `Server running on http://${listenHost}:${PORT}`, { listenHost, port: PORT });
      });
      httpServer.keepAliveTimeout = 65_000;
      httpServer.headersTimeout = 66_000;
      httpServer.requestTimeout = 300_000;

      const handleGracefulShutdown = (signal: string) => {
        logger.info("process.shutdown_signal", `Received ${signal}; flushing logs and closing HTTP server`);
        flushServerLogsSync();
        httpServer.close(() => {
          process.exit(0);
        });
        setTimeout(() => process.exit(0), 3000).unref();
      };
      process.once("SIGINT", () => handleGracefulShutdown("SIGINT"));
      process.once("SIGTERM", () => handleGracefulShutdown("SIGTERM"));
    })().catch((startupErr) => {
      logger.error("server.startup_failed", "Failed during server startup initialization", startupErr);
      flushServerLogsSync();
    });
  }

  const globalHandlersKey = "__npv_global_process_handlers_registered__";
  if (!(globalThis as any)[globalHandlersKey]) {
    (globalThis as any)[globalHandlersKey] = true;
    process.on("unhandledRejection", (reason) => {
      logger.error("process.unhandled_rejection", "Unhandled Promise rejection captured", reason);
      flushServerLogsSync();
    });
    process.on("uncaughtException", (err) => {
      logger.error("process.uncaught_exception", "Uncaught exception captured", err);
      flushServerLogsSync();
    });
  }

export default app;
