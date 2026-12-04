// Netlify Function: Supabase "Send SMS Hook".
// Supabase yaratgan SMS kodni Eskiz (eskiz.uz) orqali o'zbek raqamlariga yuboradi.
// Ro'yxatdan o'tishda va "Parolni unutdingizmi?" da shu funksiya ishlaydi.
//
// ============================================================
//  QAYERGA NIMA YOZILADI? (Netlify -> Environment variables)
// ============================================================
//    SEND_SMS_HOOK_SECRET = BU_YERGA_SUPABASE_HOOK_SECRET
//        (Supabase -> Authentication -> Hooks -> Send SMS -> "Generate secret",
//         "v1,whsec_..." ko'rinishida bo'ladi)
//    ESKIZ_EMAIL          = BU_YERGA_ESKIZ_EMAIL      (Eskiz kabinetiga kirish emaili)
//    ESKIZ_PASSWORD       = BU_YERGA_ESKIZ_PAROL      (Eskiz API paroli)
//    ESKIZ_FROM           = 4546                      (ixtiyoriy, Eskiz bergan jo'natuvchi)
//    ESKIZ_MESSAGE        = Tasdiqlash kodi: {code}   (ixtiyoriy; Eskiz tasdiqlagan matn)
//
//  Funksiya manzili (Supabase Hooks'ga shu yoziladi):
//    https://SAYTINGIZ.netlify.app/.netlify/functions/send-sms-hook
// ============================================================

const crypto = require("crypto");

const ESKIZ_BASE = "https://notify.eskiz.uz/api";
const TOKEN_TTL_MS = 6 * 60 * 60 * 1000;

let cachedToken = null;
let cachedAt = 0;

const respond = (statusCode, body) => ({
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
});

// Supabase xato formatini kutadi. Telefon raqam va kod logga yozilmaydi.
const fail = (statusCode, message) => {
    console.error(message);
    return respond(statusCode, { error: { http_code: statusCode, message } });
};

function readHeader(event, name) {
    const headers = event.headers || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? headers[key] : "";
}

// Supabase so'rovni Standard Webhooks usulida imzolaydi: soxta so'rovlarni rad etamiz.
function verifyWebhook(event, rawBody, secret) {
    const id = readHeader(event, "webhook-id");
    const timestamp = readHeader(event, "webhook-timestamp");
    const signatures = readHeader(event, "webhook-signature");
    if (!id || !timestamp || !signatures) return false;

    const age = Math.abs(Date.now() / 1000 - Number(timestamp));
    if (!Number.isFinite(age) || age > 300) return false;

    const key = Buffer.from(secret.replace(/^v1,/, "").replace(/^whsec_/, ""), "base64");
    const expected = crypto
        .createHmac("sha256", key)
        .update(`${id}.${timestamp}.${rawBody}`)
        .digest();

    return signatures.split(" ").some((part) => {
        const [version, signature] = part.split(",");
        if (version !== "v1" || !signature) return false;
        const given = Buffer.from(signature, "base64");
        return given.length === expected.length && crypto.timingSafeEqual(given, expected);
    });
}

async function eskizToken(force) {
    if (!force && cachedToken && Date.now() - cachedAt < TOKEN_TTL_MS) return cachedToken;

    const res = await fetch(`${ESKIZ_BASE}/auth/login`, {
        method: "POST",
        body: new URLSearchParams({
            email: process.env.ESKIZ_EMAIL,
            password: process.env.ESKIZ_PASSWORD
        })
    });
    const data = await res.json().catch(() => ({}));
    const token = data && data.data && data.data.token;
    if (!res.ok || !token) throw new Error("Eskiz'ga kirib bo'lmadi (email yoki parol xato)");

    cachedToken = token;
    cachedAt = Date.now();
    return token;
}

async function eskizSend(token, phone, text) {
    return fetch(`${ESKIZ_BASE}/message/sms/send`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: new URLSearchParams({
            mobile_phone: phone,
            message: text,
            from: process.env.ESKIZ_FROM || "4546"
        })
    });
}

exports.handler = async (event) => {
    if (event.httpMethod !== "POST") return fail(405, "Faqat POST so'rov qabul qilinadi");

    const secret = process.env.SEND_SMS_HOOK_SECRET;
    if (!secret || !process.env.ESKIZ_EMAIL || !process.env.ESKIZ_PASSWORD) {
        return fail(500, "SEND_SMS_HOOK_SECRET, ESKIZ_EMAIL yoki ESKIZ_PASSWORD kiritilmagan");
    }

    const rawBody = event.isBase64Encoded
        ? Buffer.from(event.body || "", "base64").toString("utf8")
        : event.body || "";

    if (!verifyWebhook(event, rawBody, secret)) return fail(401, "Imzo noto'g'ri");

    let payload;
    try {
        payload = JSON.parse(rawBody);
    } catch (e) {
        return fail(400, "So'rov JSON emas");
    }

    const phone = String((payload.sms && payload.sms.phone) || (payload.user && payload.user.phone) || "").replace(/^\+/, "");
    const code = String((payload.sms && payload.sms.otp) || "");

    // Faqat O'zbekiston raqamlariga yuboriladi (begona davlatlarga SMS yuborib pul sarflashdan himoya)
    if (!/^998\d{9}$/.test(phone) || !/^\d{4,8}$/.test(code)) {
        return fail(400, "Raqam yoki kod noto'g'ri");
    }

    const template = process.env.ESKIZ_MESSAGE || "Tasdiqlash kodi: {code}";
    const text = template.replace("{code}", () => code);

    try {
        let res = await eskizSend(await eskizToken(false), phone, text);
        if (res.status === 401) {
            // Token eskirgan bo'lsa, yangisini olib qayta urinamiz
            res = await eskizSend(await eskizToken(true), phone, text);
        }
        if (!res.ok) return fail(502, `Eskiz SMS yubormadi (status ${res.status})`);
    } catch (err) {
        return fail(502, `Eskiz xatosi: ${err.message}`);
    }

    return respond(200, {});
};
