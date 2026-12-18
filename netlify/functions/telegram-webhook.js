// Netlify Function: Telegram botga kelgan xabarlar (webhook).
//  1) "Start" bosilganda foydalanuvchining ID va username'i saqlanadi
//     (username yoki ID bilan kirish uchun).
//  2) Foydalanuvchi o'z KONTAKTINI ulashganda (telefon bilan kirish uchun):
//     - kontakt aynan o'ziniki ekani tekshiriladi (Telegram kafolatlaydi),
//     - raqam saytda yozilgan raqam bilan solishtiriladi (saytda so'rov ochilgan bo'lishi kerak),
//     - mos kelsa, botga 6 xonali kirish kodi yuboriladi.
//
// Netlify Environment variables:
//   TELEGRAM_BOT_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_WEBHOOK_SECRET
// Webhook'ni ulash: TELEGRAM.md faylida.

const crypto = require("crypto");

const reply = (statusCode) => ({ statusCode, body: "" });

const SHARE_KEYBOARD = {
    keyboard: [[{ text: "📱 Telefon raqamni ulashish", request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true
};

function readHeader(event, name) {
    const headers = event.headers || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? headers[key] : "";
}

exports.handler = async (event) => {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;

    if (event.httpMethod !== "POST") return reply(405);
    if (!token || !url || !key || !secret) {
        console.error("Telegram webhook sozlanmagan (Environment variables)");
        return reply(500);
    }
    // Faqat Telegram'dan kelgan so'rovlar
    if (readHeader(event, "x-telegram-bot-api-secret-token") !== secret) return reply(401);

    let message;
    try {
        message = JSON.parse(event.body || "{}").message;
    } catch (e) {
        return reply(200);
    }
    if (!message || !message.chat || message.chat.type !== "private") return reply(200);

    const id = message.chat.id;
    const from = message.from || {};
    const username = from.username ? from.username.toLowerCase() : null;
    const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

    const say = async (text, markup) => {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: id, text, ...(markup ? { reply_markup: markup } : {}) })
        });
        const result = await res.json().catch(() => ({}));
        if (!result.ok) throw new Error(`Telegram sendMessage: ${result.description}`);
    };

    const hashCode = (code) => crypto.createHmac("sha256", key).update(`${id}:${code}`).digest("hex");

    // Foydalanuvchini saqlash (phone berilsa, tasdiqlangan raqam ham yoziladi)
    const saveUser = async (phone) => {
        // Bu username avval boshqa odamda bo'lgan bo'lsa, eskisidan olib tashlaymiz
        if (username) {
            await fetch(`${url}/rest/v1/telegram_users?username=eq.${encodeURIComponent(username)}&chat_id=neq.${id}`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({ username: null })
            });
        }
        // Raqam boshqa Telegram hisobiga o'tgan bo'lsa, eskisidan olib tashlaymiz
        if (phone) {
            await fetch(`${url}/rest/v1/telegram_users?phone=eq.${phone}&chat_id=neq.${id}`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({ phone: null })
            });
        }
        const row = {
            chat_id: id,
            username,
            first_name: from.first_name || null,
            last_name: from.last_name || null
        };
        if (phone) row.phone = phone;
        const res = await fetch(`${url}/rest/v1/telegram_users?on_conflict=chat_id`, {
            method: "POST",
            headers: { ...headers, Prefer: "resolution=merge-duplicates" },
            body: JSON.stringify(row)
        });
        if (!res.ok) throw new Error(`Supabase ${res.status}`);
    };

    try {
        // ---------- Kontakt ulashildi: telefon bilan kirish ----------
        if (message.contact) {
            const contact = message.contact;

            // Boshqa odamning kontaktini yuborib bo'lmaydi
            if (!contact.user_id || contact.user_id !== from.id) {
                await say("Iltimos, pastdagi tugma orqali aynan o'zingizning raqamingizni ulashing (boshqa odamning kontaktini yubormang).", SHARE_KEYBOARD);
                return reply(200);
            }

            const phone = String(contact.phone_number || "").replace(/\D/g, "");
            if (!/^\d{10,15}$/.test(phone)) {
                await say("Raqamni o'qib bo'lmadi. Qayta urinib ko'ring.", SHARE_KEYBOARD);
                return reply(200);
            }

            // Saytda shu raqam uchun so'rov ochilganmi?
            const now = new Date().toISOString();
            const pending = await fetch(
                `${url}/rest/v1/telegram_phone_requests?phone=eq.${phone}&expires_at=gt.${encodeURIComponent(now)}&select=phone&limit=1`,
                { headers }
            ).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Supabase ${r.status}`))));

            if (!pending.length) {
                await say(
                    `Saytda +${phone} raqami uchun kirish so'rovi topilmadi.\n` +
                        "Avval saytda \"Telegram orqali kirish\" bo'limiga shu raqamni yozing, keyin kontaktni qayta ulashing.",
                    SHARE_KEYBOARD
                );
                return reply(200);
            }

            await saveUser(phone);

            const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
            const issued = await fetch(`${url}/rest/v1/rpc/tg_issue_code`, {
                method: "POST",
                headers,
                body: JSON.stringify({ p_chat_id: id, p_hash: hashCode(code) })
            }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Supabase ${r.status}`))));

            if (issued === "wait") {
                await say("Kod yaqinda yuborilgan. Bir daqiqadan keyin saytda yangi kod so'rang va kontaktni qayta ulashing.");
                return reply(200);
            }
            if (issued === "limit") {
                await say("Juda ko'p urinish bo'ldi. Keyinroq qayta urinib ko'ring.");
                return reply(200);
            }
            if (issued !== "ok") throw new Error(`tg_issue_code: ${issued}`);

            // So'rov ishlatildi: qayta kod olish uchun saytda yangi so'rov ochish kerak
            await fetch(`${url}/rest/v1/telegram_phone_requests?phone=eq.${phone}`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({ expires_at: new Date().toISOString() })
            });

            await say(
                `quiz.dev kirish kodi: ${code}\n\n` +
                    "Kod 5 daqiqa amal qiladi. Uni saytga yozing va hech kimga bermang.\n" +
                    "Agar siz so'ramagan bo'lsangiz, bu xabarga e'tibor bermang.",
                { remove_keyboard: true }
            );
            return reply(200);
        }

        // ---------- Oddiy xabar / Start ----------
        await saveUser(null);

        const lines = [
            "quiz.dev botiga xush kelibsiz!",
            "",
            "Telefon raqam bilan kirish: saytga raqamingizni yozing, so'ng pastdagi \"Telefon raqamni ulashish\" tugmasini bosing, kod shu yerga keladi.",
            "",
            "Username yoki ID bilan kirish: saytga qaytib, shularning birini yozing:",
            username ? `Username: @${from.username}` : null,
            `ID: ${id}`
        ].filter((line) => line !== null);

        await say(lines.join("\n"), SHARE_KEYBOARD);
    } catch (err) {
        console.error("Telegram webhook xatosi:", err.message);
        return reply(500); // Telegram keyinroq qayta yuboradi
    }
    return reply(200);
};
