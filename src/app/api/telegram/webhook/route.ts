/**
 * src/app/api/telegram/webhook/route.ts
 *
 * Telegram Bot webhook endpoint.
 * POST /api/telegram/webhook
 *
 * SECURITY:
 * - Verifies X-Telegram-Bot-Api-Secret-Token header.
 * - Silently ignores non-admin messages.
 * - Never logs the full update, bot token, or webhook secret.
 */

import { NextRequest, NextResponse } from "next/server";
import { isTelegramAdmin, isValidWebhookSecret } from "@/lib/telegram-auth";
import {
  sendTelegramMessage,
  answerCallbackQuery,
  sendMainMenu,
  mainMenuKeyboard,
  productsMenuKeyboard,
  galleryMenuKeyboard,
} from "@/lib/telegram";
import { getProducts }         from "@/lib/products";
import { getAdminGallery }     from "@/lib/gallery";
import { getSession, clearSession } from "@/lib/bot-session";
import {
  startProductCreate,
  handleWizardMessage,
  handleWizardCallback,
} from "@/lib/telegram-products-wizard";
import {
  showEditProductList,
  handleEditCallback,
  handleEditWizardMessage,
} from "@/lib/telegram-edit-product";
import {
  showDeleteProductList,
  handleDeleteCallback,
} from "@/lib/telegram-delete-product";
import {
  startGalleryCreate,
  handleGalleryPhoto,
  handleGalleryWizardMessage,
  handleGalleryCallback,
  cancelGalleryWizard,
} from "@/lib/telegram-gallery-wizard";
import {
  showGalleryEditList,
  handleGalleryEditCallback,
  handleGalleryEditText,
  handleGalleryEditPhoto,
  cancelGalleryEditWizard,
} from "@/lib/telegram-gallery-edit";
import {
  showGalleryDeleteList,
  handleGalleryDeleteCallback,
} from "@/lib/telegram-gallery-delete";
import {
  showSettingsMenu,
  handleSettingsList,
} from "@/lib/telegram-settings";
import {
  showSettingsEditList,
  handleSettingsEditText,
  handleSettingsEditCallback,
  cancelSettingsEditWizard,
} from "@/lib/telegram-settings-edit";
import {
  startProductImageEdit,
  handleProductImagePhoto,
  handleProductImageCallback,
  cancelProductImageEdit,
} from "@/lib/telegram-product-image-edit";

import {
  showPagesMenu,
  handlePagesList,
  showPageImageSelector,
  startPageImageEdit,
  handlePageImagePhoto,
  handlePageImageCallback,
  cancelPageImageEdit,
} from "@/lib/telegram-pages";

import {
  showTestimonialsMenu,
  handleTestimonialsList,
  startTestimonialCreate,
  showTestimonialsEditList,
  showTestimonialsDeleteList,
  cancelTestimonialWizard,
  handleTestimonialWizardText,
  handleTestimonialCallback,
  showTestimonialEditMenu,
  confirmTestimonialDelete,
} from "@/lib/telegram-testimonials";

import type { TelegramUpdate } from "@/lib/telegram-types";





// ── Route config ───────────────────────────────────────────────────────────────

export const dynamic = "force-dynamic";

// ── Constants ──────────────────────────────────────────────────────────────────

const HELP_TEXT =
  "<b>Dapur N'dah CMS — Commands</b>\n\n" +
  "/start  — Buka menu utama CMS\n" +
  "/help   — Tampilkan daftar perintah\n" +
  "/cancel — Batalkan operasi yang sedang aktif\n\n" +
  "Gunakan menu inline di bawah untuk mengelola konten.";

const CANCEL_TEXT = "Operasi dibatalkan. Ketik /start untuk kembali ke menu.";

const COMING_SOON_TEXT = "Fitur ini belum tersedia.";

const BACK_TO_GALLERY_KB = {
  inline_keyboard: [[{ text: "⬅️ Kembali", callback_data: "menu_gallery" }]],
};

const BACK_TO_PRODUCTS_KB = {
  inline_keyboard: [[{ text: "\u2B05\uFE0F Kembali", callback_data: "menu_products" }]],
};



// ── HTTP helpers ───────────────────────────────────────────────────────────────

function ok(): NextResponse         { return NextResponse.json({ ok: true }); }
function unauthorized(): NextResponse { return NextResponse.json({ error: "Unauthorized" }, { status: 401 }); }

function formatPrice(price: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(price)}`;
}

// ── POST handler ───────────────────────────────────────────────────────────────

export async function POST(request: NextRequest): Promise<NextResponse> {
  const secretHeader = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
  if (!isValidWebhookSecret(secretHeader)) return unauthorized();

  let update: TelegramUpdate;
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || !("update_id" in body)) {
      console.warn("[webhook] Malformed update");
      return ok();
    }
    update = body as TelegramUpdate;
  } catch {
    console.warn("[webhook] Failed to parse request body");
    return ok();
  }

  try {
    if (update.callback_query) {
      await handleCallbackQuery(update);
    } else if (update.message) {
      await handleMessage(update);
    }
  } catch (err) {
    console.error("[webhook] Handler error:", err instanceof Error ? err.message : "unknown");
  }

  return ok();
}

// ── Message handler ────────────────────────────────────────────────────────────

async function handleMessage(update: TelegramUpdate): Promise<void> {
  const msg    = update.message;
  if (!msg) return;

  const fromId = msg.from?.id;
  const chatId = msg.chat.id;
  const text   = msg.text?.trim() ?? "";

  if (!fromId || !isTelegramAdmin(fromId)) return;

  // ── Safe debug log (no secrets, no file_id in log) ────────────────────────
  console.log("[webhook] msg:", JSON.stringify({
    hasText:      typeof msg.text === "string",
    textLen:      msg.text?.length ?? 0,
    hasPhoto:     Array.isArray(msg.photo),
    photoCount:   msg.photo?.length ?? 0,
    hasDocument:  !!msg.document,
    docMime:      msg.document?.mime_type ?? null,
    docSize:      msg.document?.file_size ?? null,
  }));

  const command = text.split("@")[0].toLowerCase();

  // /cancel always overrides wizard state (including gallery create/edit/delete + settings edit)
  if (command === "/cancel") {
    const session = await getSession(fromId);
    const state   = session?.state ?? "";
    const GALLERY_CREATE_STATES = new Set([
      "GALLERY_WAITING_IMAGE", "GALLERY_WAITING_TITLE",
      "GALLERY_WAITING_ALT",   "GALLERY_WAITING_SLUG", "GALLERY_CONFIRM",
    ]);
    const GALLERY_EDIT_STATES = new Set([
      "GALLERY_EDIT_WAITING_TITLE",  "GALLERY_EDIT_WAITING_SLUG",
      "GALLERY_EDIT_WAITING_ALT",    "GALLERY_EDIT_WAITING_ACTIVE",
      "GALLERY_EDIT_WAITING_IMAGE",  "GALLERY_EDIT_CONFIRM_FIELD",
      "GALLERY_EDIT_CONFIRM_IMAGE",
    ]);
    const SETTINGS_EDIT_STATES = new Set([
      "SETTINGS_EDIT_WAITING_VALUE",
      "SETTINGS_EDIT_CONFIRM",
    ]);
    const PRODUCT_IMAGE_STATES = new Set([
      "PRODUCT_EDIT_IMAGE_WAITING",
      "PRODUCT_EDIT_IMAGE_CONFIRM",
    ]);
    const PAGE_IMAGE_STATES = new Set([
      "PAGE_IMAGE_WAITING_IMAGE",
      "PAGE_IMAGE_CONFIRM",
    ]);
    const TESTIMONIAL_CREATE_STATES = new Set([
      "TESTIMONIAL_CREATE_WAITING_NAME",
      "TESTIMONIAL_CREATE_WAITING_CONTENT",
      "TESTIMONIAL_CREATE_WAITING_RATING",
      "TESTIMONIAL_CREATE_WAITING_STATUS",
      "TESTIMONIAL_CREATE_WAITING_SORT",
      "TESTIMONIAL_CREATE_CONFIRM",
    ]);
    const TESTIMONIAL_EDIT_STATES = new Set([
      "TESTIMONIAL_EDIT_WAITING_VALUE",
      "TESTIMONIAL_EDIT_CONFIRM",
    ]);
    if (GALLERY_CREATE_STATES.has(state)) {
      await cancelGalleryWizard(chatId, fromId);
    } else if (GALLERY_EDIT_STATES.has(state)) {
      await cancelGalleryEditWizard(chatId, fromId);
    } else if (state === "GALLERY_DELETE_CONFIRM") {
      await clearSession(fromId);
      await sendTelegramMessage({ chat_id: chatId, text: CANCEL_TEXT, parse_mode: "HTML" });
    } else if (SETTINGS_EDIT_STATES.has(state)) {
      await cancelSettingsEditWizard(chatId, fromId);
    } else if (PRODUCT_IMAGE_STATES.has(state)) {
      await cancelProductImageEdit(chatId, fromId);
    } else if (PAGE_IMAGE_STATES.has(state)) {
      await cancelPageImageEdit(chatId, fromId);
    } else if (TESTIMONIAL_CREATE_STATES.has(state) || TESTIMONIAL_EDIT_STATES.has(state) || state === "TESTIMONIAL_DELETE_CONFIRM") {
      await cancelTestimonialWizard(chatId, fromId);
    } else {
      await clearSession(fromId);
      await sendTelegramMessage({ chat_id: chatId, text: CANCEL_TEXT, parse_mode: "HTML" });
    }
    return;
  }




  if (command === "/start") {
    await clearSession(fromId);
    await sendTelegramMessage({
      chat_id: chatId,
      text:
        "<b>Dapur N'dah CMS</b>\n\n" +
        "Selamat datang, Admin.\n\n" +
        "CMS Telegram siap digunakan.",
      parse_mode: "HTML",
      reply_markup: mainMenuKeyboard(),
    });
    return;
  }

  if (command === "/help") {
    await sendTelegramMessage({ chat_id: chatId, text: HELP_TEXT, parse_mode: "HTML" });
    return;
  }

  // ── Photo detection ────────────────────────────────────────────────────────
  // Case A: user sent via photo picker → message.photo (compressed)
  // Case B: user sent via "Send as File" → message.document with image MIME
  const ALLOWED_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"];

  const isPhotoMsg    = Array.isArray(msg.photo) && msg.photo.length > 0;
  const isDocImageMsg = !!msg.document &&
    ALLOWED_IMAGE_MIMES.includes(msg.document.mime_type ?? "");

  if (isPhotoMsg || isDocImageMsg) {
    const session = await getSession(fromId);
    const imgState = session?.state ?? "";

    // Build photo array — pick largest compressed photo, or wrap document
    const photoArr = isPhotoMsg
      ? [msg.photo!.reduce((best, cur) => {
          const bs = best.file_size ?? best.width * best.height;
          const cs = cur.file_size  ?? cur.width  * cur.height;
          return cs > bs ? cur : best;
        })]
      : [{
          file_id:        msg.document!.file_id,
          file_unique_id: msg.document!.file_unique_id,
          width:          msg.document!.thumb?.width  ?? 0,
          height:         msg.document!.thumb?.height ?? 0,
          file_size:      msg.document!.file_size,
        }];


    if (imgState === "GALLERY_WAITING_IMAGE") {
      await handleGalleryPhoto(chatId, fromId, photoArr);
    } else if (imgState === "GALLERY_EDIT_WAITING_IMAGE") {
      await handleGalleryEditPhoto(chatId, fromId, photoArr);
    } else if (imgState === "PRODUCT_EDIT_IMAGE_WAITING") {
      await handleProductImagePhoto(chatId, fromId, photoArr);
    } else if (imgState === "PAGE_IMAGE_WAITING_IMAGE") {
      await handlePageImagePhoto(chatId, fromId, photoArr);
    } else {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Kirim foto hanya saat wizard Tambah/Edit Gallery atau Ganti Gambar aktif. Ketik /start untuk memulai.",
        parse_mode: "HTML",
      });
    }
    return;
  }


  // ── Route text input to active wizard session ──────────────────────────────
  const session = await getSession(fromId);
  if (session) {
    switch (session.state) {
      // Gallery CREATE — text states
      case "GALLERY_WAITING_TITLE":
      case "GALLERY_WAITING_ALT":
      case "GALLERY_WAITING_SLUG":
        await handleGalleryWizardMessage(chatId, fromId, text);
        break;
      case "GALLERY_WAITING_IMAGE":
        await sendTelegramMessage({
          chat_id: chatId,
          text: "Silakan kirim <b>foto</b> (bukan teks) untuk melanjutkan.",
          parse_mode: "HTML",
        });
        break;
      case "GALLERY_CONFIRM":
        await sendTelegramMessage({
          chat_id: chatId,
          text: "Silakan gunakan tombol di atas untuk melanjutkan.",
          parse_mode: "HTML",
        });
        break;
      // Gallery EDIT — text states
      case "GALLERY_EDIT_WAITING_TITLE":
      case "GALLERY_EDIT_WAITING_SLUG":
      case "GALLERY_EDIT_WAITING_ALT":
        await handleGalleryEditText(chatId, fromId, text);
        break;
      case "GALLERY_EDIT_WAITING_ACTIVE":
      case "GALLERY_EDIT_CONFIRM_FIELD":
      case "GALLERY_EDIT_CONFIRM_IMAGE":
      case "GALLERY_EDIT_WAITING_IMAGE":
      case "GALLERY_DELETE_CONFIRM":
      case "SETTINGS_EDIT_CONFIRM":
      case "PRODUCT_EDIT_IMAGE_WAITING":
      case "PRODUCT_EDIT_IMAGE_CONFIRM":
      case "PAGE_IMAGE_WAITING_IMAGE":
      case "PAGE_IMAGE_CONFIRM":
      case "TESTIMONIAL_CREATE_WAITING_STATUS":
      case "TESTIMONIAL_CREATE_CONFIRM":
      case "TESTIMONIAL_EDIT_CONFIRM":
      case "TESTIMONIAL_DELETE_CONFIRM":
        await sendTelegramMessage({
          chat_id: chatId,
          text: "Silakan gunakan tombol di atas untuk melanjutkan.",
          parse_mode: "HTML",
        });
        break;

      // Testimonials edit/create - text state
      case "TESTIMONIAL_CREATE_WAITING_NAME":
      case "TESTIMONIAL_CREATE_WAITING_CONTENT":
      case "TESTIMONIAL_CREATE_WAITING_RATING":
      case "TESTIMONIAL_CREATE_WAITING_SORT":
      case "TESTIMONIAL_EDIT_WAITING_VALUE":
        await handleTestimonialWizardText(chatId, fromId, text);
        break;

      // Settings edit — text state
      case "SETTINGS_EDIT_WAITING_VALUE":
        await handleSettingsEditText(chatId, fromId, text);
        break;

      // Product edit wizard
      case "EDIT_WAITING_VALUE":
        await handleEditWizardMessage(chatId, fromId, text);
        break;
      case "EDIT_CONFIRM_VALUE":
      case "WAITING_ACTIVE":
      case "CONFIRM_CREATE":
        await sendTelegramMessage({
          chat_id: chatId,
          text: "Silakan gunakan tombol di atas untuk melanjutkan.",
          parse_mode: "HTML",
        });
        break;

      default:
        // Product creation wizard states
        await handleWizardMessage(chatId, fromId, text);
    }
    return;
  }

  await sendMainMenu(chatId);
}






// ── Callback query handler ─────────────────────────────────────────────────────

async function handleCallbackQuery(update: TelegramUpdate): Promise<void> {
  const cbq = update.callback_query;
  if (!cbq) return;

  const fromId = cbq.from.id;
  const chatId = cbq.message?.chat.id;
  const data   = cbq.data ?? "";

  if (!isTelegramAdmin(fromId)) {
    await answerCallbackQuery({ callback_query_id: cbq.id });
    return;
  }

  await answerCallbackQuery({ callback_query_id: cbq.id });
  if (!chatId) return;

  // ── Delegate to domain handlers ───────────────────────────────────────────────

  // Product creation wizard
  if (await handleWizardCallback(chatId, fromId, data)) return;

  // Product edit wizard
  if (await handleEditCallback(chatId, fromId, data)) return;

  // Product delete flow
  if (await handleDeleteCallback(chatId, fromId, data)) return;

  // Gallery creation wizard callbacks
  if (await handleGalleryCallback(chatId, fromId, data)) return;

  // Gallery edit wizard callbacks
  if (await handleGalleryEditCallback(chatId, fromId, data)) return;

  // Gallery delete wizard callbacks
  if (await handleGalleryDeleteCallback(chatId, fromId, data)) return;

  // Settings edit wizard callbacks
  if (await handleSettingsEditCallback(chatId, fromId, data)) return;

  // Product image replacement callbacks
  if (await handleProductImageCallback(chatId, fromId, data)) return;

  // Page image replacement callbacks
  if (await handlePageImageCallback(chatId, fromId, data)) return;

  // Testimonials callbacks
  if (await handleTestimonialCallback(chatId, fromId, data)) return;

  // testim_edit_select:<id>
  if (data.startsWith("testim_edit_select:")) {
    const id = data.slice("testim_edit_select:".length);
    if (id) await showTestimonialEditMenu(chatId, fromId, id);
    return;
  }

  // testim_delete_select:<id>
  if (data.startsWith("testim_delete_select:")) {
    const id = data.slice("testim_delete_select:".length);
    if (id) await confirmTestimonialDelete(chatId, fromId, id);
    return;
  }

  // product_edit_image:<id> — start image replacement (from field selector)
  if (data.startsWith("product_edit_image:")) {
    const productId = data.slice("product_edit_image:".length);
    if (productId) await startProductImageEdit(chatId, fromId, productId);
    return;
  }

  // page_image_select:<key> — start page image replacement
  if (data.startsWith("page_image_select:")) {
    const key = data.slice("page_image_select:".length);
    if (key) await startPageImageEdit(chatId, fromId, key);
    return;
  }

  // ── Main switch ───────────────────────────────────────────────────────────────


  switch (data) {
    case "back_main":
      await sendMainMenu(chatId);
      break;

    case "menu_testimonials":
      await showTestimonialsMenu(chatId);
      break;

    case "testimonials_list":
      await handleTestimonialsList(chatId);
      break;

    case "testimonials_create":
      await startTestimonialCreate(chatId, fromId);
      break;

    case "testimonials_edit":
      await showTestimonialsEditList(chatId);
      break;

    case "testimonials_delete":
      await showTestimonialsDeleteList(chatId);
      break;

    case "menu_pages":
      await showPagesMenu(chatId);
      break;

    case "pages_images_list":
      await handlePagesList(chatId);
      break;

    case "pages_images_edit":
      await showPageImageSelector(chatId);
      break;

    case "menu_products":
      await sendTelegramMessage({
        chat_id: chatId,
        text: "<b>\u{1F4E6} Kelola Produk</b>\n\nPilih aksi:",
        parse_mode: "HTML",
        reply_markup: productsMenuKeyboard(),
      });
      break;

    case "products_list":
      await handleProductsList(chatId);
      break;

    case "products_create":
      await startProductCreate(chatId, fromId);
      break;

    case "products_edit":
      await showEditProductList(chatId);
      break;

    case "products_delete":
      await showDeleteProductList(chatId);
      break;

    case "menu_gallery":
      await sendTelegramMessage({
        chat_id: chatId,
        text: "<b>\u{1F5BC}\uFE0F Kelola Gallery</b>\n\nPilih aksi:",
        parse_mode: "HTML",
        reply_markup: galleryMenuKeyboard(),
      });
      break;

    case "gallery_list":
      await handleGalleryList(chatId);
      break;

    case "gallery_create":
      await startGalleryCreate(chatId, fromId);
      break;

    case "gallery_edit":
      await showGalleryEditList(chatId);
      break;

    case "gallery_delete":
      await showGalleryDeleteList(chatId);
      break;




    case "menu_settings":
      await showSettingsMenu(chatId);
      break;

    case "settings_list":
      await handleSettingsList(chatId);
      break;

    case "settings_edit":
      await showSettingsEditList(chatId);
      break;





    default:
      // Leftover coming-soon stubs (products_edit/products_delete are now real)
      if (data.startsWith("menu_")) {
        await sendTelegramMessage({
          chat_id: chatId,
          text: COMING_SOON_TEXT,
          parse_mode: "HTML",
          reply_markup: BACK_TO_PRODUCTS_KB,
        });
      } else {
        await sendMainMenu(chatId);
      }
      break;
  }
}

// ── Products list ──────────────────────────────────────────────────────────────

async function handleProductsList(chatId: number): Promise<void> {
  try {
    const products = await getProducts();

    if (products.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Tidak ada produk aktif saat ini.",
        parse_mode: "HTML",
        reply_markup: BACK_TO_PRODUCTS_KB,
      });
      return;
    }

    const lines = products.map((p, i) => {
      const badge = p.badge ? `\nBadge: <b>${p.badge}</b>` : "";
      return (
        `<b>${i + 1}. ${p.name}</b>\n` +
        `Kategori: ${p.categoryLabel}\n` +
        `Harga: ${formatPrice(p.price)}` +
        badge
      );
    });

    const header = `<b>Daftar Produk Aktif (${products.length})</b>\n\n`;
    const full   = header + lines.join("\n\n");
    const MAX    = 4000;

    if (full.length <= MAX) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: full,
        parse_mode: "HTML",
        reply_markup: BACK_TO_PRODUCTS_KB,
      });
      return;
    }

    const chunks: string[] = [];
    let current = header;
    for (const line of lines) {
      const next = current + (current === header ? "" : "\n\n") + line;
      if (next.length > MAX) { chunks.push(current.trimEnd()); current = line; }
      else { current = next; }
    }
    if (current) chunks.push(current.trimEnd());

    for (let i = 0; i < chunks.length; i++) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: chunks[i],
        parse_mode: "HTML",
        reply_markup: i === chunks.length - 1 ? BACK_TO_PRODUCTS_KB : undefined,
      });
    }
  } catch (err) {
    console.error("[products_list]:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "Maaf, data produk sedang tidak dapat diambil.",
      parse_mode: "HTML",
      reply_markup: BACK_TO_PRODUCTS_KB,
    });
  }
}

// ── Gallery list ───────────────────────────────────────────────────────────────

async function handleGalleryList(chatId: number): Promise<void> {
  try {
    const galleryItems = await getAdminGallery();
    const activeGallery = galleryItems.filter(g => g.is_active);

    if (activeGallery.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Tidak ada gallery aktif saat ini.",
        parse_mode: "HTML",
        reply_markup: BACK_TO_GALLERY_KB,
      });
      return;
    }

    const lines = activeGallery.map((g, i) => {
      return (
        `<b>${i + 1}. ${g.title || g.slug}</b>\n` +
        `Judul: ${g.title || "-"}\n` +
        `Slug: <code>${g.slug}</code>\n` +
        `Alt: ${g.alt_text || "-"}\n` +
        `Status: ${g.is_active ? "Aktif" : "Nonaktif"}\n` +
        `Gambar: ${g.image_url ? "tersedia" : "tidak tersedia"}`
      );
    });

    const header = `<b>🖼️ Daftar Gallery Aktif (${activeGallery.length})</b>\n\n`;
    const full   = header + lines.join("\n\n");
    const MAX    = 4000;

    if (full.length <= MAX) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: full,
        parse_mode: "HTML",
        reply_markup: BACK_TO_GALLERY_KB,
      });
      return;
    }

    const chunks = [];
    let current = header;
    for (const line of lines) {
      const next = current + (current === header ? "" : "\n\n") + line;
      if (next.length > MAX) { chunks.push(current.trimEnd()); current = line; }
      else { current = next; }
    }
    if (current) chunks.push(current.trimEnd());

    for (let i = 0; i < chunks.length; i++) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: chunks[i],
        parse_mode: "HTML",
        reply_markup: i === chunks.length - 1 ? BACK_TO_GALLERY_KB : undefined,
      });
    }
  } catch (err) {
    console.error("[gallery_list]:", err instanceof Error ? err.message : "unknown");
    await sendTelegramMessage({
      chat_id: chatId,
      text: "Maaf, data gallery sedang tidak dapat diambil.",
      parse_mode: "HTML",
      reply_markup: BACK_TO_GALLERY_KB,
    });
  }
}
