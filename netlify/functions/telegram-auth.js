// Netlify Function: Telegram orqali kirish.
//   GET                                  -> bot username'i (saytdagi havola uchun)
//   POST { action: "send",   who }       -> Telegramga 6 xonali kod yuboradi
//   POST { action: "verify", who, code } -> kodni tekshirib, kirish tokenini beradi
// "who" quyidagilardan biri: "@username", "123456789" (ID) yoki telefon raqam ("+998901234567").
// Telefon raqam bilan: "send" saytda so'rov ochadi (kod YUBORMAYDI). Foydalanuvchi botga
// o'z kontaktini ulashganda bot raqamni solishtiradi va kodni o'zi yuboradi (telegram-webhook.js).
//
// Netlify Environment variables:
//   TELEGRAM_BOT_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
//   ALLOWED_ORIGIN (ixtiyoriy), TELEGRAM_EMAIL_DOMAIN (ixtiyoriy, odatda kerak emas)
// DIQQAT: SUPABASE_SERVICE_ROLE_KEY maxfiy! Uni faqat Netlify'ga yozing,
// kodga yoki js/config.js ga HECH QACHON yozmang.

const crypto = require("crypto");

const NAME_RE = /^[\p{L}][\p{L}\p{M}'’ʻʼ\- ]{1,29}$/u; // js/auth.js dagi bilan bir xil

const json = (statusCode, body) => ({
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
});
const fail = (statusCode, reason, extra) => json(statusCode, { ok: false, reason, ...extra });

function readHeader(event, name) {
    const headers = event.headers || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? headers[key] : "";
}

// "@ali_dev", "t.me/ali_dev" yoki "123456789"
function parseWho(value) {
    const text = String(value || "").trim().replace(/^(https?:\/\/)?t\.me\//i, "").replace(/^@/, "");
    if (/^\d{5,15}$/.test(text)) return `chat_id=eq.${text}`;
    if (/^[A-Za-z0-9_]{4,32}$/.test(text)) return `username=eq.${text.toLowerCase()}`;
    return null;
}

// "+998 90 123-45-67", "998901234567" -> telefon raqam sifatida yozilganmi?
function looksLikePhone(value) {
    const raw = String(value || "").trim();
    if (raw.startsWith("+")) return true;
    if (/^[\d\s()\-]+$/.test(raw) && /[\s()\-]/.test(raw)) return true;
    return /^998\d{9}$/.test(raw);
}

// Faqat raqamlar: "998901234567" (9 xonali mahalliy raqamga 998 qo'shiladi)
function normalizePhone(value) {
    let digits = String(value || "").replace(/\D/g, "");
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (digits.length === 9) digits = `998${digits}`;
    return /^\d{10,15}$/.test(digits) ? digits : null;
}

let botName = null;
async function getBotName(token) {
    if (!botName) {
        const data = await (await fetch(`https://api.telegram.org/bot${token}/getMe`)).json();
        botName = (data.ok && data.result.username) || null;
    }
    return botName;
}

async function supabase(path, method, body, extraHeaders) {
    const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const res = await fetch(`${url}${path}`, {
        method: method || "GET",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...extraHeaders },
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok, status: res.status, data };
}

async function must(path, method, body, extraHeaders) {
    const res = await supabase(path, method, body, extraHeaders);
    if (!res.ok) throw new Error(`Supabase ${res.status}: ${path.split("?")[0]}`);
    return res.data;
}

const hashCode = (chatId, code) =>
    crypto.createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY).update(`${chatId}:${code}`).digest("hex");

async function sendCode(token, row) {
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const status = await must("/rest/v1/rpc/tg_issue_code", "POST", {
        p_chat_id: row.chat_id,
        p_hash: hashCode(row.chat_id, code)
    });
    if (status !== "ok") return fail(429, "rate");

    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            chat_id: row.chat_id,
            text: `quiz.dev kirish kodi: ${code}\n5 daqiqa amal qiladi. Siz so'ramagan bo'lsangiz, e'tibor bermang va kodni hech kimga bermang.`
        })
    });
    const result = await res.json();
    if (!result.ok) {
        console.error("Telegram xatosi:", result.description);
        return fail(404, "not_started", { bot: await getBotName(token) });
    }
    return json(200, { ok: true });
}

// Telefon bilan kirish: saytda so'rov ochiladi, kodni bot yuboradi (kontakt solishtirilgandan keyin)
async function phoneStart(token, phone) {
    const status = await must("/rest/v1/rpc/tg_phone_request", "POST", { p_phone: phone });
    if (status !== "ok") return fail(429, "rate");
    return json(200, { ok: true, phone: true, bot: await getBotName(token), cooldown: 30 });
}

// Kod to'g'ri bo'lsa: hisob yo'q bo'lsa yaratamiz va bir martalik kirish tokenini olamiz
async function signIn(row) {
    // Manzil tasodifiy: begona odam uni oldindan ro'yxatdan o'tkazib qo'yolmaydi
    let email = row.email;
    if (!email) {
        // Domen haqiqiy bo'lishi kerak: Supabase ".local", "example" kabi test domenlarni rad etishi mumkin.
        // Bu manzilga hech qachon xat yuborilmaydi. Kerak bo'lsa Netlify'da TELEGRAM_EMAIL_DOMAIN bilan almashtiring.
        const domain = (process.env.TELEGRAM_EMAIL_DOMAIN || "telegram.org").trim();
        const fresh = `tg-${crypto.randomBytes(16).toString("hex")}@${domain}`;
        await must(`/rest/v1/telegram_users?chat_id=eq.${row.chat_id}&email=is.null`, "PATCH", { email: fresh });
        email = (await must(`/rest/v1/telegram_users?chat_id=eq.${row.chat_id}&select=email`))[0].email;
    }

    const appMeta = { telegram_id: String(row.chat_id), telegram_username: row.username || null };
    if (row.phone) appMeta.telegram_phone = String(row.phone);
    const first = String(row.first_name || "").trim();
    const last = String(row.last_name || "").trim();
    const userMeta = { full_name: [first, last].filter(Boolean).join(" ").slice(0, 60) };
    if (NAME_RE.test(first)) userMeta.first_name = first;
    if (NAME_RE.test(last)) userMeta.last_name = last;

    const created = await supabase("/auth/v1/admin/users", "POST", {
        email,
        email_confirm: true,
        user_metadata: userMeta,
        app_metadata: appMeta
    });
    // 422: hisob allaqachon bor
    if (!created.ok && created.status !== 422) throw new Error(`Supabase ${created.status}: admin/users`);

    const link = await must("/auth/v1/admin/generate_link", "POST", { type: "magiclink", email });
    const userId = link.id || (link.user && link.user.id);
    if (!created.ok && userId) await must(`/auth/v1/admin/users/${userId}`, "PUT", { app_metadata: appMeta });

    const tokenHash = link.hashed_token || (link.properties && link.properties.hashed_token);
    if (!tokenHash) throw new Error("hashed_token kelmadi");
    return json(200, { ok: true, token_hash: tokenHash });
}

exports.handler = async (event) => {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
        console.error("TELEGRAM_BOT_TOKEN, SUPABASE_URL yoki SUPABASE_SERVICE_ROLE_KEY kiritilmagan");
        return fail(500, "setup");
    }

    try {
        if (event.httpMethod === "GET") return json(200, { ok: true, bot: await getBotName(token) });
        if (event.httpMethod !== "POST") return fail(405, "bad");

        const allowedOrigin = process.env.ALLOWED_ORIGIN;
        if (allowedOrigin && readHeader(event, "origin") !== allowedOrigin) return fail(403, "bad");

        let data;
        try {
            data = JSON.parse(event.body || "{}");
        } catch (e) {
            return fail(400, "bad");
        }
        const select = "select=chat_id,username,first_name,last_name,email,phone&limit=1";

        // ----- Telefon raqam bilan -----
        if ((data.action === "send" || data.action === "verify") && looksLikePhone(data.who)) {
            const phone = normalizePhone(data.who);
            if (!phone) return fail(400, "who");

            if (data.action === "send") return await phoneStart(token, phone);

            const code = String(data.code || "");
            if (!/^\d{6}$/.test(code)) return fail(400, "code");
            // Raqam faqat botga o'z kontakti ulashilganda bog'lanadi, shuning uchun u haqiqiy egasiniki
            const found = await must(`/rest/v1/telegram_users?phone=eq.${phone}&${select}`);
            const owner = found && found[0];
            if (!owner) return fail(400, "code");
            const ok = await must("/rest/v1/rpc/tg_check_code", "POST", {
                p_chat_id: owner.chat_id,
                p_hash: hashCode(owner.chat_id, code)
            });
            return ok === true ? await signIn(owner) : fail(400, "code");
        }

        // ----- Username yoki ID bilan -----
        const filter = parseWho(data && data.who);
        if (!filter) return fail(400, "who");

        const rows = await must(`/rest/v1/telegram_users?${filter}&${select}`);
        const row = rows && rows[0];

        if (data.action === "send") {
            if (!row) return fail(404, "not_started", { bot: await getBotName(token) });
            return await sendCode(token, row);
        }
        if (data.action === "verify") {
            const code = String(data.code || "");
            if (!row || !/^\d{6}$/.test(code)) return fail(400, "code");
            const valid = await must("/rest/v1/rpc/tg_check_code", "POST", {
                p_chat_id: row.chat_id,
                p_hash: hashCode(row.chat_id, code)
            });
            return valid === true ? await signIn(row) : fail(400, "code");
        }
        return fail(400, "bad");
    } catch (err) {
        console.error("telegram-auth:", err.message);
        return fail(502, "server");
    }
};
