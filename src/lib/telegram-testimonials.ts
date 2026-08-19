import {
  sendTelegramMessage,
} from "./telegram";
import {
  getSession,
  setSession,
  clearSession,
} from "./bot-session";
import {
  getAdminTestimonials,
  getTestimonialById,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
} from "./testimonials";

const BACK_TO_MENU_KB = {
  inline_keyboard: [[{ text: "⬅️ Kembali", callback_data: "menu_testimonials" }]],
};

export function testimonialsMenuKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "📋 Lihat Testimoni", callback_data: "testimonials_list" }],
      [{ text: "➕ Tambah Testimoni", callback_data: "testimonials_create" }],
      [{ text: "✏️ Edit Testimoni", callback_data: "testimonials_edit" }],
      [{ text: "🗑️ Hapus Testimoni", callback_data: "testimonials_delete" }],
      [{ text: "⬅️ Kembali", callback_data: "back_main" }],
    ],
  };
}

export async function showTestimonialsMenu(chatId: number) {
  await sendTelegramMessage({
    chat_id: chatId,
    text: "<b>💬 Kelola Testimoni</b>\n\nPilih aksi:",
    parse_mode: "HTML",
    reply_markup: testimonialsMenuKeyboard(),
  });
}

export async function handleTestimonialsList(chatId: number) {
  try {
    const items = await getAdminTestimonials();
    if (items.length === 0) {
      await sendTelegramMessage({
        chat_id: chatId,
        text: "Tidak ada testimoni saat ini.",
        reply_markup: BACK_TO_MENU_KB,
      });
      return;
    }

    const lines = items.map((t, i) => {
      const stars = "⭐".repeat(t.rating);
      return `<b>${i + 1}. ${stars}</b>\nNama: ${t.name}\nTestimoni:\n"${t.content}"\nStatus: ${t.is_active ? "Aktif" : "Nonaktif"}\nUrutan: ${t.sort_order}`;
    });

    const header = `<b>💬 Daftar Testimoni Aktif (${items.length})</b>\n\n`;
    const full = header + lines.join("\n\n");
    const MAX = 4000;

    if (full.length <= MAX) {
      await sendTelegramMessage({ chat_id: chatId, text: full, parse_mode: "HTML", reply_markup: BACK_TO_MENU_KB });
      return;
    }

    let current = header;
    const chunks = [];
    for (const line of lines) {
      const next = current + (current === header ? "" : "\n\n") + line;
      if (next.length > MAX) { chunks.push(current.trimEnd()); current = line; }
      else { current = next; }
    }
    if (current) chunks.push(current.trimEnd());

    for (let i = 0; i < chunks.length; i++) {
      await sendTelegramMessage({
        chat_id: chatId, text: chunks[i], parse_mode: "HTML",
        reply_markup: i === chunks.length - 1 ? BACK_TO_MENU_KB : undefined,
      });
    }
  } catch (err) {
    console.error(err);
    await sendTelegramMessage({ chat_id: chatId, text: "Gagal mengambil data.", reply_markup: BACK_TO_MENU_KB });
  }
}

export async function startTestimonialCreate(chatId: number, fromId: number) {
  await setSession(fromId, "TESTIMONIAL_CREATE_WAITING_NAME", {
    testimonialName: "", testimonialContent: "", testimonialRating: 5, testimonialActive: true, testimonialSort: 0,
  });
  await sendTelegramMessage({
    chat_id: chatId, text: "➕ <b>Tambah Testimoni</b>\n\nMasukkan nama pelanggan (contoh: Siti Rahayu):",
    parse_mode: "HTML", reply_markup: BACK_TO_MENU_KB,
  });
}

export async function handleTestimonialWizardText(chatId: number, fromId: number, text: string) {
  const session = await getSession(fromId);
  if (!session) return;
  const s = session.state;
  const draft = session.draft;

  if (s === "TESTIMONIAL_CREATE_WAITING_NAME") {
    if (!text.trim()) {
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Nama tidak boleh kosong. Masukkan nama:" });
      return;
    }
    await setSession(fromId, "TESTIMONIAL_CREATE_WAITING_CONTENT", { ...draft, testimonialName: text.trim() });
    await sendTelegramMessage({ chat_id: chatId, text: "Masukkan isi testimoni:" });
    return;
  }
  
  if (s === "TESTIMONIAL_CREATE_WAITING_CONTENT") {
    if (!text.trim()) {
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Isi tidak boleh kosong. Masukkan isi:" });
      return;
    }
    await setSession(fromId, "TESTIMONIAL_CREATE_WAITING_RATING", { ...draft, testimonialContent: text.trim() });
    await sendTelegramMessage({ chat_id: chatId, text: "Masukkan rating (angka 1 sampai 5):" });
    return;
  }

  if (s === "TESTIMONIAL_CREATE_WAITING_RATING") {
    const val = parseInt(text.trim(), 10);
    if (isNaN(val) || val < 1 || val > 5) {
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Rating tidak valid. Masukkan angka 1, 2, 3, 4, atau 5:" });
      return;
    }
    await setSession(fromId, "TESTIMONIAL_CREATE_WAITING_STATUS", { ...draft, testimonialRating: val });
    await sendTelegramMessage({
      chat_id: chatId, text: "Pilih status testimoni:",
      reply_markup: {
        inline_keyboard: [
          [{ text: "✅ Aktif", callback_data: "testim_create_active:true" }],
          [{ text: "⛔ Nonaktif", callback_data: "testim_create_active:false" }],
        ]
      }
    });
    return;
  }

  if (s === "TESTIMONIAL_CREATE_WAITING_SORT") {
    const val = parseInt(text.trim(), 10);
    if (isNaN(val) || val < 0) {
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Urutan harus angka >= 0. Masukkan urutan:" });
      return;
    }
    await setSession(fromId, "TESTIMONIAL_CREATE_CONFIRM", { ...draft, testimonialSort: val });
    await showTestimonialCreateReview(chatId, fromId);
    return;
  }

  // Edit value
  if (s === "TESTIMONIAL_EDIT_WAITING_VALUE") {
    const field = draft.testimonialEditField;
    const id = draft.testimonialEditId;
    if (!field || !id) return;
    
    let newVal: string | number | boolean = text.trim();
    if (field === "rating") {
      newVal = parseInt(newVal as string, 10);
      if (isNaN(newVal) || newVal < 1 || newVal > 5) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Rating tidak valid. Masukkan angka 1-5:" });
        return;
      }
    } else if (field === "sort_order") {
      newVal = parseInt(newVal as string, 10);
      if (isNaN(newVal) || newVal < 0) {
        await sendTelegramMessage({ chat_id: chatId, text: "❌ Urutan tidak valid. Masukkan angka >= 0:" });
        return;
      }
    } else if (!newVal) {
      await sendTelegramMessage({ chat_id: chatId, text: "❌ Input tidak boleh kosong. Masukkan nilai baru:" });
      return;
    }

    await setSession(fromId, "TESTIMONIAL_EDIT_CONFIRM", { ...draft, testimonialEditNewValue: newVal });
    const oldV = draft.testimonialEditOldValue;
    await sendTelegramMessage({
      chat_id: chatId,
      text: `<b>Review Perubahan</b>\n\nLama:\n${oldV}\n\nBaru:\n${newVal}\n\nSimpan perubahan?`,
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "✅ Simpan Perubahan", callback_data: "testim_edit_save" }],
          [{ text: "❌ Batalkan", callback_data: "testim_cancel" }]
        ]
      }
    });
  }
}

async function showTestimonialCreateReview(chatId: number, fromId: number) {
  const sess = await getSession(fromId);
  if (!sess) return;
  const stars = "⭐".repeat(sess.draft.testimonialRating || 5);
  const reviewText = `📝 <b>Review Testimoni</b>\n\nNama:\n${sess.draft.testimonialName}\n\nRating:\n${stars}\n\nTestimoni:\n"${sess.draft.testimonialContent}"\n\nStatus:\n${sess.draft.testimonialActive ? "Aktif" : "Nonaktif"}\n\nSort order:\n${sess.draft.testimonialSort}\n\nSimpan testimoni?`;
    
  await sendTelegramMessage({
    chat_id: chatId, text: reviewText, parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "✅ Simpan", callback_data: "testim_create_save" }],
        [{ text: "❌ Batal", callback_data: "testim_cancel" }]
      ]
    }
  });
}

export async function showTestimonialsEditList(chatId: number) {
  const items = await getAdminTestimonials();
  if (items.length === 0) {
    await sendTelegramMessage({ chat_id: chatId, text: "Tidak ada testimoni untuk di-edit.", reply_markup: BACK_TO_MENU_KB });
    return;
  }
  const kb = items.map(t => [{ text: `✏️ ${t.name} (${t.rating}⭐)`, callback_data: `testim_edit_select:${t.id}` }]);
  kb.push([{ text: "⬅️ Kembali", callback_data: "menu_testimonials" }]);
  await sendTelegramMessage({ chat_id: chatId, text: "Pilih testimoni yang akan di-edit:", reply_markup: { inline_keyboard: kb } });
}

export async function showTestimonialEditMenu(chatId: number, fromId: number, id: string) {
  const t = await getTestimonialById(id);
  if (!t) return;
  
  await setSession(fromId, "TESTIMONIAL_EDIT_WAITING_VALUE", { testimonialEditId: id, testimonialEditField: undefined });
  const text = `📝 <b>Edit Testimoni</b>\n\nNama: ${t.name}\nRating: ${"⭐".repeat(t.rating)}\nStatus: ${t.is_active ? "Aktif" : "Nonaktif"}\nUrutan: ${t.sort_order}`;
  
  await sendTelegramMessage({
    chat_id: chatId, text, parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "Nama", callback_data: `testim_edit_field:name` }, { text: "💬 Isi", callback_data: `testim_edit_field:content` }],
        [{ text: "⭐ Rating", callback_data: `testim_edit_field:rating` }, { text: "🔄 Status", callback_data: `testim_edit_field:is_active` }],
        [{ text: "↕️ Urutan", callback_data: `testim_edit_field:sort_order` }],
        [{ text: "⬅️ Kembali", callback_data: "testimonials_edit" }]
      ]
    }
  });
}

export async function showTestimonialsDeleteList(chatId: number) {
  const items = await getAdminTestimonials();
  if (items.length === 0) {
    await sendTelegramMessage({ chat_id: chatId, text: "Tidak ada testimoni untuk dihapus.", reply_markup: BACK_TO_MENU_KB });
    return;
  }
  const kb = items.map(t => [{ text: `🗑️ ${t.name} (${t.rating}⭐)`, callback_data: `testim_delete_select:${t.id}` }]);
  kb.push([{ text: "⬅️ Kembali", callback_data: "menu_testimonials" }]);
  await sendTelegramMessage({ chat_id: chatId, text: "Pilih testimoni yang akan dihapus:", reply_markup: { inline_keyboard: kb } });
}

export async function confirmTestimonialDelete(chatId: number, fromId: number, id: string) {
  const t = await getTestimonialById(id);
  if (!t) return;
  await setSession(fromId, "TESTIMONIAL_DELETE_CONFIRM", { testimonialDeleteId: id });
  await sendTelegramMessage({
    chat_id: chatId, text: `⚠️ <b>Hapus Testimoni?</b>\n\nNama:\n${t.name}\n\nTestimoni:\n"${t.content}"\n\nTindakan ini tidak dapat dibatalkan.`,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "❌ Batal", callback_data: "testim_cancel" }, { text: "🗑️ Ya, Hapus", callback_data: "testim_delete_confirm" }]
      ]
    }
  });
}

export async function cancelTestimonialWizard(chatId: number, fromId: number) {
  await clearSession(fromId);
  await sendTelegramMessage({ chat_id: chatId, text: "Operasi dibatalkan.", reply_markup: BACK_TO_MENU_KB });
}

export async function handleTestimonialCallback(chatId: number, fromId: number, data: string): Promise<boolean> {
  const session = await getSession(fromId);
  const s = session?.state;
  const draft = session?.draft;

  if (data === "testim_cancel") {
    await cancelTestimonialWizard(chatId, fromId);
    return true;
  }

  // Create - active/inactive choice
  if (data.startsWith("testim_create_active:")) {
    if (s !== "TESTIMONIAL_CREATE_WAITING_STATUS") return true;
    const isAct = data.split(":")[1] === "true";
    await setSession(fromId, "TESTIMONIAL_CREATE_WAITING_SORT", { ...draft, testimonialActive: isAct });
    await sendTelegramMessage({ chat_id: chatId, text: "Masukkan urutan (angka >= 0):" });
    return true;
  }

  if (data === "testim_create_save") {
    if (s !== "TESTIMONIAL_CREATE_CONFIRM") return true;
    if (!draft?.testimonialName || !draft?.testimonialContent) return true;
    const ok = await createTestimonial({
      name: draft.testimonialName,
      content: draft.testimonialContent,
      rating: draft.testimonialRating ?? 5,
      is_active: draft.testimonialActive ?? true,
      sort_order: draft.testimonialSort ?? 0,
    });
    await clearSession(fromId);
    await sendTelegramMessage({ chat_id: chatId, text: ok ? "✅ Testimoni berhasil disimpan!" : "❌ Gagal menyimpan testimoni.", reply_markup: BACK_TO_MENU_KB });
    return true;
  }

  // Edit - field selection
  if (data.startsWith("testim_edit_field:")) {
    if (s !== "TESTIMONIAL_EDIT_WAITING_VALUE") return true;
    const field = data.split(":")[1] as "name" | "content" | "rating" | "is_active" | "sort_order";
    const id = draft?.testimonialEditId;
    if (!id) return true;
    const t = await getTestimonialById(id);
    if (!t) return true;
    
    await setSession(fromId, s, { ...draft, testimonialEditField: field, testimonialEditOldValue: t[field as keyof typeof t] });
    
    if (field === "is_active") {
      await setSession(fromId, "TESTIMONIAL_EDIT_CONFIRM", { ...draft, testimonialEditField: field, testimonialEditOldValue: t.is_active });
      await sendTelegramMessage({
        chat_id: chatId, text: `Pilih status testimoni (saat ini: ${t.is_active ? "Aktif" : "Nonaktif"}):`,
        reply_markup: {
          inline_keyboard: [
            [{ text: "✅ Aktif", callback_data: "testim_edit_active:true" }],
            [{ text: "⛔ Nonaktif", callback_data: "testim_edit_active:false" }],
            [{ text: "❌ Batal", callback_data: "testim_cancel" }]
          ]
        }
      });
    } else {
      await sendTelegramMessage({ chat_id: chatId, text: `Masukkan nilai baru untuk ${field}:` });
    }
    return true;
  }

  if (data.startsWith("testim_edit_active:")) {
    if (s !== "TESTIMONIAL_EDIT_CONFIRM") return true;
    const isAct = data.split(":")[1] === "true";
    await setSession(fromId, "TESTIMONIAL_EDIT_CONFIRM", { ...draft, testimonialEditNewValue: isAct });
    await sendTelegramMessage({
      chat_id: chatId, text: `<b>Review Perubahan</b>\n\nLama:\n${draft?.testimonialEditOldValue}\n\nBaru:\n${isAct}\n\nSimpan perubahan?`,
      parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "✅ Simpan", callback_data: "testim_edit_save" }], [{ text: "❌ Batal", callback_data: "testim_cancel" }]] }
    });
    return true;
  }

  if (data === "testim_edit_save") {
    if (s !== "TESTIMONIAL_EDIT_CONFIRM") return true;
    const id = draft?.testimonialEditId;
    const field = draft?.testimonialEditField;
    const newVal = draft?.testimonialEditNewValue;
    if (!id || !field || newVal === undefined) return true;
    
    const ok = await updateTestimonial(id, field, newVal);
    await clearSession(fromId);
    await sendTelegramMessage({ chat_id: chatId, text: ok ? "✅ Perubahan berhasil disimpan!" : "❌ Gagal menyimpan perubahan.", reply_markup: BACK_TO_MENU_KB });
    return true;
  }

  if (data === "testim_delete_confirm") {
    if (s !== "TESTIMONIAL_DELETE_CONFIRM") return true;
    const id = draft?.testimonialDeleteId;
    if (!id) return true;
    
    const ok = await deleteTestimonial(id);
    await clearSession(fromId);
    await sendTelegramMessage({ chat_id: chatId, text: ok ? "🗑️ Testimoni berhasil dihapus." : "❌ Gagal menghapus testimoni.", reply_markup: BACK_TO_MENU_KB });
    return true;
  }

  return false;
}