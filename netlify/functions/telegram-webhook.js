// Telegram bot webhook: saytdagi "Telegram orqali kirish" ning bot qismi.
//
//  1) /start <sessiya>   -> bot saytdagi so'rovni shu chatga bog'laydi va "Kontaktni ulashish" tugmasini ko'rsatadi.
//  2) Kontakt ulashildi  -> kontakt aynan o'ziniki ekani tekshiriladi (Telegram kafolatlaydi),
//                           raqam saytda yozilgan raqam bilan solishtiriladi, mos kelsa 6 xonali kod yuboriladi.
//  3) Qo'lda yozilgan raqam QABUL QILINMAYDI: faqat kontakt tugmasi orqali.
//
// Environment variables: TELEGRAM_BOT_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_WEBHOOK_SECRET
// Webhook'ni ulash (bir marta): TELEGRAM.md

const S = require("../../server/shared");

const ok = () => ({ statusCode: 200, body: "" });
const status = (statusCode) => ({ statusCode, body: "" });

const SHARE_KEYBOARD = {
    keyboard: [[{ text: "📱 Kontaktni ulashish", request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
    input_field_placeholder: "Pastdagi tugmani bosing"
};
const REMOVE_KEYBOARD = { remove_keyboard: true };

const enc = encodeURIComponent;

exports.handler = async (event) => {
    const cfg = S.config();
    if (event.httpMethod !== "POST") return status(405);
    if (!S.configured(cfg, true)) {
        console.error("Telegram webhook sozlanmagan (Environment variables)");
        return status(500);
    }
    // Faqat Telegram'dan kelgan so'rovlar
    if (!S.sameText(S.readHeader(event, "x-telegram-bot-api-secret-token"), cfg.webhookSecret)) return status(401);

    let message;
    try {
        message = JSON.parse(event.body || "{}").message;
    } catch (e) {
        return ok();
    }
    if (!message || !message.chat || message.chat.type !== "private" || !message.from) return ok();

    const chatId = message.chat.id;
    const from = message.from;
    const say = (text, markup) => S.sendMessage(cfg, chatId, text, markup);

    // Foydalanuvchini saqlash (phone berilsa, tasdiqlangan raqam ham yoziladi)
    async function saveUser(phone) {
        const username = from.username ? from.username.toLowerCase() : null;
        // Username yoki raqam boshqa Telegram hisobiga o'tgan bo'lsa, eskisidan olib tashlaymiz
        if (username) {
            await S.rest(cfg, `telegram_users?username=eq.${enc(username)}&chat_id=neq.${chatId}`, "PATCH", { username: null }, "return=minimal");
        }
        if (phone) {
            await S.rest(cfg, `telegram_users?phone=eq.${phone}&chat_id=neq.${chatId}`, "PATCH", { phone: null }, "return=minimal");
        }
        const row = {
            chat_id: chatId,
            username,
            first_name: from.first_name || null,
            last_name: from.last_name || null
        };
        if (phone) row.phone = phone;
        await S.rest(cfg, "telegram_users?on_conflict=chat_id", "POST", row, "resolution=merge-duplicates,return=minimal");
    }

    const welcome = () =>
        say(
            "quiz.dev botiga xush kelibsiz!\n\n" +
                "Kirish uchun saytda «Telegram orqali kirish» tugmasini bosing, telefon raqamingizni yozing va «Kodni olish» ni bosing. " +
                "Bot sizni shu yerga olib keladi."
        );

    try {
        // ---------- /start <sessiya> ----------
        const text = typeof message.text === "string" ? message.text.trim() : "";
        if (/^\/start(@\w+)?(\s|$)/i.test(text)) {
            const param = text.split(/\s+/)[1] || "";
            if (!S.SESSION_RE.test(param)) {
                await welcome();
                return ok();
            }

            const now = new Date().toISOString();
            const rows = await S.rest(cfg, `tg_auth_sessions?id=eq.${enc(param)}&select=state,chat_id,expires_at&limit=1`);
            const s = rows && rows[0];
            const stale = !s || Date.parse(s.expires_at) < Date.now() || s.state === "verified";
            const foreign = s && s.chat_id && Number(s.chat_id) !== chatId; // havola boshqa chatga bog'langan
            if (stale || foreign) {
                await say("Bu havola eskirgan yoki yaroqsiz. Saytga qaytib, «Kodni olish» tugmasini qayta bosing.", REMOVE_KEYBOARD);
                return ok();
            }

            await saveUser(null);
            // Faqat kutish holatidagi so'rov bog'lanadi (qayta Start bosilsa, holat orqaga qaytmaydi)
            await S.rest(
                cfg,
                `tg_auth_sessions?id=eq.${enc(param)}&state=eq.waiting_start&expires_at=gt.${enc(now)}`,
                "PATCH",
                { chat_id: chatId, state: "waiting_contact" },
                "return=minimal"
            );
            await say(
                `Salom, ${from.first_name || "do'st"}! 👋\n\n` +
                    "Telefon raqamingizni tasdiqlash uchun pastdagi «📱 Kontaktni ulashish» tugmasini bosing.\n\n" +
                    "Xavfsizlik uchun raqamni qo'lda yozib bo'lmaydi, faqat shu tugma orqali.",
                SHARE_KEYBOARD
            );
            return ok();
        }

        // ---------- Kontakt ulashildi ----------
        if (message.contact) {
            const contact = message.contact;

            // Boshqa odamning kontaktini yuborib bo'lmaydi
            if (!contact.user_id || contact.user_id !== from.id) {
                await say("Iltimos, pastdagi tugma orqali aynan o'zingizning kontaktingizni ulashing. Boshqa odamning kontaktini yubormang.", SHARE_KEYBOARD);
                return ok();
            }
            const phone = S.contactPhone(contact.phone_number);
            if (!phone) {
                await say("Raqamni o'qib bo'lmadi. Tugma orqali qayta urinib ko'ring.", SHARE_KEYBOARD);
                return ok();
            }

            // Shu chatga bog'langan faol so'rov; bo'lmasa, shu raqam uchun hali hech kimga bog'lanmagan so'rov
            const now = enc(new Date().toISOString());
            let rows = await S.rest(
                cfg,
                `tg_auth_sessions?chat_id=eq.${chatId}&state=in.(waiting_contact,checking)&expires_at=gt.${now}&order=created_at.desc&select=id,phone&limit=1`
            );
            if (!rows || !rows[0]) {
                rows = await S.rest(
                    cfg,
                    `tg_auth_sessions?phone=eq.${phone}&state=eq.waiting_start&chat_id=is.null&expires_at=gt.${now}&order=created_at.desc&select=id,phone&limit=1`
                );
            }
            const session = rows && rows[0];
            if (!session) {
                await say(
                    "Faol kirish so'rovi topilmadi.\n\nSaytda «Telegram orqali kirish» → telefon raqam → «Kodni olish» ni bosing, so'ng botni qayta oching.",
                    REMOVE_KEYBOARD
                );
                return ok();
            }

            // Tekshirilmoqda (sayt shuni ko'rsatadi)
            await S.rest(cfg, `tg_auth_sessions?id=eq.${enc(session.id)}`, "PATCH", { chat_id: chatId, state: "checking" }, "return=minimal");

            if (session.phone !== phone) {
                await S.rest(cfg, `tg_auth_sessions?id=eq.${enc(session.id)}`, "PATCH", { state: "mismatch" }, "return=minimal");
                await say(
                    `Ulashilgan raqam (${S.maskPhone(phone)}) saytda yozilgan raqamga (${S.maskPhone(session.phone)}) mos kelmadi.\n\n` +
                        "Saytga qaytib, Telegramga ulangan to'g'ri raqamni yozing va qayta urinib ko'ring.",
                    REMOVE_KEYBOARD
                );
                return ok();
            }

            await saveUser(phone);
            const sent = await S.issueCode(cfg, session.id, chatId, {
                intro: "✅ Raqamingiz tasdiqlandi.\n\n",
                markup: REMOVE_KEYBOARD
            });
            if (sent.ok) return ok();

            if (sent.r === "wait") {
                await say(`Kod yaqinda yuborilgan. ${sent.wait || 45} soniyadan keyin saytda «Kodni qayta yuborish» ni bosing.`, REMOVE_KEYBOARD);
            } else if (sent.r === "limit") {
                await say("Juda ko'p urinish bo'ldi. Keyinroq qayta urinib ko'ring.", REMOVE_KEYBOARD);
            } else {
                await say("Vaqtincha xatolik yuz berdi. Saytda «Kodni olish» ni qayta bosing.", REMOVE_KEYBOARD);
            }
            return ok();
        }

        // ---------- Boshqa xabarlar (jumladan, qo'lda yozilgan raqam) ----------
        const waiting = await S.rest(
            cfg,
            `tg_auth_sessions?chat_id=eq.${chatId}&state=eq.waiting_contact&expires_at=gt.${enc(new Date().toISOString())}&select=id&limit=1`
        );
        if (waiting && waiting[0]) {
            await say("Raqamni yozmang. Pastdagi «📱 Kontaktni ulashish» tugmasini bosing.", SHARE_KEYBOARD);
        } else {
            await welcome();
        }
    } catch (err) {
        console.error("Telegram webhook xatosi:", err.message);
        // 200 qaytaramiz: aks holda Telegram xuddi shu xabarni qayta-qayta yuboraveradi
        await say("Vaqtincha xatolik yuz berdi. Birozdan keyin qayta urinib ko'ring.").catch(() => {});
    }
    return ok();
};
