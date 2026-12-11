// Netlify Function: Telegram orqali kirish.
//   action "info"    -> bot username ini qaytaradi
//   action "request" -> username yoki ID bo'yicha Telegramga 6 xonali kod yuboradi
//   action "verify"  -> kodni tekshiradi va Supabase sessiyasi uchun token qaytaradi
//
// ============================================================
//  NETLIFY -> Environment variables
// ============================================================
//    TELEGRAM_BOT_TOKEN        = BotFather bergan token
//    TELEGRAM_WEBHOOK_SECRET   = telegram-webhook.js dagi bilan bir xil matn
//    SUPABASE_URL              = Supabase Project URL
//    SUPABASE_SERVICE_ROLE_KEY = Supabase service_role (yoki "secret") kalit
//                                DIQQAT: bu maxfiy kalit, faqat Netlify'da turadi,
//                                kodga yoki js/config.js ga HECH QACHON yozilmaydi.
//    ALLOWED_ORIGIN            = https://SAYTINGIZ.netlify.app   (ixtiyoriy, tavsiya etiladi)
//    TELEGRAM_EMAIL_DOMAIN     = telegram.org   (ixtiyoriy, odatda o'zgartirish shart emas)
//
//  Jadvallar: supabase/telegram_login.sql (Supabase SQL Editor'da bir marta Run qiling).
// ============================================================

const crypto = require("crypto");

const CODE_TTL_MS = 5 * 60 * 1000;   // kod 5 daqiqa amal qiladi
const RESEND_GAP_MS = 45 * 1000;     // yangi kodni 45 soniyadan keyin so'rash mumkin
const MAX_ATTEMPTS = 5;              // bitta kod uchun 5 ta urinish
const HOURLY_LIMIT = 5;              // bir foydalanuvchiga soatiga 5 tagacha kod

const json = (statusCode, body) => ({
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
});

function readHeader(event, name) {
    const headers = event.headers || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? headers[key] : "";
}

function sameText(a, b) {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function config() {
    return {
        token: process.env.TELEGRAM_BOT_TOKEN,
        secret: process.env.TELEGRAM_WEBHOOK_SECRET,
        supabaseUrl: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
        serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
        domain: (process.env.TELEGRAM_EMAIL_DOMAIN || "telegram.org").trim()
    };
}

// ---------- Supabase (service_role bilan, faqat server tomonida) ----------
function serviceHeaders(cfg, extra) {
    return {
        apikey: cfg.serviceKey,
        Authorization: `Bearer ${cfg.serviceKey}`,
        "Content-Type": "application/json",
        ...(extra || {})
    };
}

async function db(cfg, path, method, body, prefer) {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
        method: method || "GET",
        headers: serviceHeaders(cfg, prefer ? { Prefer: prefer } : null),
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await res.text();
    if (!res.ok) {
        throw new Error(`DB ${method || "GET"} ${path.split("?")[0]} -> ${res.status} ${text.slice(0, 200)}`);
    }
    try {
        return text ? JSON.parse(text) : null;
    } catch (e) {
        return null;
    }
}

async function authAdmin(cfg, path, method, body) {
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/${path}`, {
        method,
        headers: serviceHeaders(cfg),
        body: JSON.stringify(body)
    });
    const text = await res.text();
    let data = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch (e) {
        data = null;
    }
    return { ok: res.ok, status: res.status, data, text };
}

// ---------- Telegram ----------
let cachedBot = null;

async function botUsername(cfg) {
    if (cachedBot) return cachedBot;
    try {
        const res = await fetch(`https://api.telegram.org/bot${cfg.token}/getMe`);
        const data = await res.json();
        if (data && data.ok && data.result && data.result.username) cachedBot = data.result.username;
    } catch (err) {
        console.error("getMe xatosi:", err.message);
    }
    return cachedBot || "";
}

// Qaytaradi: { ok, chat } yoki { ok: false, blocked } (blocked: foydalanuvchi botni boshlamagan)
async function sendTelegram(cfg, chatId, text) {
    try {
        const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, text })
        });
        const data = await res.json();
        if (data && data.ok) return { ok: true, chat: data.result && data.result.chat };
        console.error("Telegram sendMessage:", data && data.error_code, data && data.description);
        const code = data && data.error_code;
        return { ok: false, blocked: code === 400 || code === 403 };
    } catch (err) {
        console.error("Telegram tarmoq xatosi:", err.message);
        return { ok: false, blocked: false };
    }
}

// ---------- Yordamchi ----------
// "@ali_dev", "https://t.me/ali_dev", "123456789" -> { username } yoki { id }
function parseIdentifier(value) {
    let v = String(value || "").trim();
    v = v.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "").replace(/^@/, "").replace(/\/+$/, "");
    if (/^\d{5,15}$/.test(v)) return { id: Number(v) };
    if (/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(v)) return { username: v.toLowerCase() };
    return null;
}

async function findChat(cfg, ident) {
    const filter = ident.id ? `telegram_id=eq.${ident.id}` : `username=eq.${encodeURIComponent(ident.username)}`;
    const rows = await db(cfg, `telegram_chats?${filter}&select=telegram_id,chat_id,username,first_name,last_name&limit=1`);
    return rows && rows[0] ? rows[0] : null;
}

const hashCode = (cfg, telegramId, code) =>
    crypto.createHmac("sha256", cfg.secret).update(`${telegramId}:${code}`).digest("hex");

async function getCodeRow(cfg, telegramId) {
    const rows = await db(cfg, `telegram_codes?telegram_id=eq.${telegramId}&select=*&limit=1`);
    return rows && rows[0] ? rows[0] : null;
}

const notStarted = (bot) => json(404, { ok: false, error: "not_started", bot });

// ---------- action: request ----------
async function actionRequest(cfg, ident) {
    const bot = await botUsername(cfg);
    const chat = await findChat(cfg, ident);
    const telegramId = chat ? Number(chat.telegram_id) : ident.id;
    if (!telegramId) return notStarted(bot); // username hali botga yozmagan, topib bo'lmaydi

    const prev = await getCodeRow(cfg, telegramId);
    const now = Date.now();

    if (prev) {
        const waitMs = RESEND_GAP_MS - (now - Date.parse(prev.created_at));
        if (waitMs > 0) return json(429, { ok: false, error: "wait", wait: Math.ceil(waitMs / 1000) });
    }

    let hourStart = prev ? Date.parse(prev.hour_start) : now;
    let hourCount = prev ? Number(prev.hour_count) : 0;
    if (now - hourStart > 60 * 60 * 1000) {
        hourStart = now;
        hourCount = 0;
    }
    if (hourCount >= HOURLY_LIMIT) return json(429, { ok: false, error: "limit" });

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const chatId = chat ? Number(chat.chat_id) : telegramId;
    const sent = await sendTelegram(
        cfg,
        chatId,
        `quiz.dev kirish kodi: ${code}\n\n` +
            "Kod 5 daqiqa amal qiladi. Uni hech kimga bermang.\n" +
            "Agar siz so'ramagan bo'lsangiz, bu xabarga e'tibor bermang."
    );
    if (!sent.ok) {
        return sent.blocked ? notStarted(bot) : json(502, { ok: false, error: "server" });
    }

    // ID bilan kirganda chat bazada yo'q bo'lsa, Telegram qaytargan ma'lumot bilan saqlab qo'yamiz
    if (!chat) {
        const c = sent.chat || {};
        await db(
            cfg,
            "telegram_chats?on_conflict=telegram_id",
            "POST",
            {
                telegram_id: telegramId,
                chat_id: chatId,
                username: c.username ? String(c.username).toLowerCase() : null,
                first_name: c.first_name || null,
                last_name: c.last_name || null,
                updated_at: new Date().toISOString()
            },
            "resolution=merge-duplicates,return=minimal"
        ).catch((err) => console.error("Chatni saqlab bo'lmadi:", err.message));
    }

    await db(
        cfg,
        "telegram_codes?on_conflict=telegram_id",
        "POST",
        {
            telegram_id: telegramId,
            code_hash: hashCode(cfg, telegramId, code),
            attempts: 0,
            used: false,
            expires_at: new Date(now + CODE_TTL_MS).toISOString(),
            created_at: new Date(now).toISOString(),
            hour_start: new Date(hourStart).toISOString(),
            hour_count: hourCount + 1
        },
        "resolution=merge-duplicates,return=minimal"
    );

    return json(200, { ok: true, cooldown: Math.round(RESEND_GAP_MS / 1000) });
}

// ---------- Supabase foydalanuvchisi va kirish tokeni ----------
async function makeLoginToken(cfg, telegramId, chat) {
    const email = `tg${telegramId}@${cfg.domain}`;
    const first = (chat && chat.first_name) || "";
    const last = (chat && chat.last_name) || "";
    const metadata = {
        first_name: first,
        last_name: last,
        full_name: [first, last].filter(Boolean).join(" "),
        telegram_id: String(telegramId),
        telegram_username: (chat && chat.username) || ""
    };

    // 1) Foydalanuvchi bo'lmasa yaratamiz (bor bo'lsa, shunchaki o'tkazib yuboramiz)
    const created = await authAdmin(cfg, "admin/users", "POST", {
        email,
        email_confirm: true,
        user_metadata: metadata
    });
    if (!created.ok && !(created.status === 422 || /already|exists|registered/i.test(created.text))) {
        throw new Error(`Foydalanuvchini yaratib bo'lmadi (${created.status}): ${created.text.slice(0, 200)}`);
    }

    const linkOf = async () => {
        const link = await authAdmin(cfg, "admin/generate_link", "POST", { type: "magiclink", email });
        if (!link.ok || !link.data || !link.data.hashed_token) {
            throw new Error(`Kirish havolasini yaratib bo'lmadi (${link.status}): ${link.text.slice(0, 200)}`);
        }
        return link.data;
    };

    let userId = created.ok && created.data ? created.data.id : null;
    if (!userId) {
        const probe = await linkOf();
        userId = probe.id || (probe.user && probe.user.id) || null;
    }

    // 2) Har kirishda tasodifiy parol qo'yamiz: kimdir shu "email" bilan oldindan
    //    ro'yxatdan o'tib, o'z parolini qo'ygan bo'lsa ham, u endi ishlamaydi
    if (userId) {
        await authAdmin(cfg, `admin/users/${userId}`, "PUT", {
            password: crypto.randomBytes(24).toString("hex"),
            email_confirm: true
        });
    }

    // 3) Brauzer sessiya olishi uchun bir martalik token
    const link = await linkOf();
    return { token_hash: link.hashed_token, type: "magiclink" };
}

// ---------- action: verify ----------
async function actionVerify(cfg, ident, code) {
    const expired = () => json(400, { ok: false, error: "expired" });
    if (!/^\d{6}$/.test(code)) return json(400, { ok: false, error: "bad_code", left: 0 });

    const chat = await findChat(cfg, ident);
    const telegramId = chat ? Number(chat.telegram_id) : ident.id;
    if (!telegramId) return expired();

    const row = await getCodeRow(cfg, telegramId);
    if (!row || row.used || Date.parse(row.expires_at) < Date.now() || Number(row.attempts) >= MAX_ATTEMPTS) {
        return expired();
    }

    if (!sameText(hashCode(cfg, telegramId, code), row.code_hash)) {
        const attempts = Number(row.attempts) + 1;
        await db(cfg, `telegram_codes?telegram_id=eq.${telegramId}`, "PATCH", { attempts }, "return=minimal");
        return json(400, { ok: false, error: "bad_code", left: Math.max(0, MAX_ATTEMPTS - attempts) });
    }

    // Kodni ishlatilgan deb belgilaymiz (ikki marta ishlatib bo'lmasligi uchun)
    const claimed = await db(
        cfg,
        `telegram_codes?telegram_id=eq.${telegramId}&used=eq.false`,
        "PATCH",
        { used: true },
        "return=representation"
    );
    if (!claimed || !claimed.length) return expired();

    const login = await makeLoginToken(cfg, telegramId, chat);
    return json(200, { ok: true, ...login });
}

exports.handler = async (event) => {
    if (event.httpMethod !== "POST") return json(405, { ok: false, error: "method" });

    const cfg = config();
    if (!cfg.token || !cfg.secret || !cfg.supabaseUrl || !cfg.serviceKey) {
        console.error("Sozlanmagan: TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, SUPABASE_URL yoki SUPABASE_SERVICE_ROLE_KEY yo'q");
        return json(500, { ok: false, error: "server" });
    }

    const allowedOrigin = process.env.ALLOWED_ORIGIN;
    if (allowedOrigin && readHeader(event, "origin") !== allowedOrigin) {
        return json(403, { ok: false, error: "origin" });
    }

    if ((event.body || "").length > 2000) return json(413, { ok: false, error: "too_large" });

    let data;
    try {
        data = JSON.parse(event.body || "{}");
    } catch (e) {
        return json(400, { ok: false, error: "bad_request" });
    }

    try {
        if (data.action === "info") {
            return json(200, { ok: true, bot: await botUsername(cfg) });
        }

        const ident = parseIdentifier(data.identifier);
        if (!ident) return json(400, { ok: false, error: "bad_id" });

        if (data.action === "request") return await actionRequest(cfg, ident);
        if (data.action === "verify") return await actionVerify(cfg, ident, String(data.code || "").trim());
        return json(400, { ok: false, error: "bad_request" });
    } catch (err) {
        console.error("telegram-login xatosi:", err.message);
        return json(500, { ok: false, error: "server" });
    }
};
