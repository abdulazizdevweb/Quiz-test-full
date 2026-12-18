// Netlify Function: test natijasini Telegram botga yuboradi.
//
// ============================================================
//  TOKEN VA KALITLARNI QAYERGA YOZISH KERAK?
// ============================================================
//  Bu faylga YOZMANG. Ularni Netlify'da kiriting:
//
//    Netlify -> saytingiz -> Site configuration
//            -> Environment variables -> Add a variable
//
//    TELEGRAM_BOT_TOKEN = BU_YERGA_BOT_TOKEN        (BotFather bergan token)
//    TELEGRAM_CHAT_ID   = BU_YERGA_CHAT_ID          (natija keladigan chat ID)
//    SUPABASE_URL       = BU_YERGA_SUPABASE_URL     (Supabase Project URL)
//    SUPABASE_ANON_KEY  = BU_YERGA_SUPABASE_ANON_KEY (Supabase anon/publishable kalit)
//    ALLOWED_ORIGIN     = https://quiz-2-1buf.netlify.app   (ixtiyoriy, tavsiya etiladi)
//
//  Qiymatlarni kiritgach saytni qayta deploy qiling
//  (Deploys -> Trigger deploy -> Deploy site).
// ============================================================
//
// Xavfsizlik: faqat tizimga kirgan foydalanuvchi natija yubora oladi.
// Ism va telefon brauzerdan emas, Supabase tasdiqlagan ma'lumotdan olinadi.

// To'g'ri javoblar kaliti (serverda turadi, ball shu yerda hisoblanadi).
// js/questions.js o'zgarsa, shu buyruqni ishga tushiring: node tools/sync-answer-key.js
// SYNC-START (bu qismni qo'lda o'zgartirmang: node tools/sync-answer-key.js)
const MIX_SIZE = 10;
const SUBJECT_NAMES = {"html":"HTML","css":"CSS","js":"JavaScript","python":"Python"};
const ANSWER_KEY = {
    "html": {
        "h1": 1,
        "h2": 3,
        "h3": 2,
        "h4": 0,
        "h5": 1,
        "h6": 2,
        "h7": 1,
        "h8": 0,
        "h9": 0,
        "h10": 1
    },
    "css": {
        "s1": 3,
        "s2": 0,
        "s3": 2,
        "s4": 1,
        "s5": 3,
        "s6": 2,
        "s7": 1,
        "s8": 3,
        "s9": 3,
        "s10": 2
    },
    "js": {
        "j1": 2,
        "j2": 1,
        "j3": 0,
        "j4": 2,
        "j5": 1,
        "j6": 1,
        "j7": 2,
        "j8": 0,
        "j9": 0,
        "j10": 1
    },
    "python": {
        "p1": 1,
        "p2": 2,
        "p3": 3,
        "p4": 1,
        "p5": 3,
        "p6": 2,
        "p7": 1,
        "p8": 0,
        "p9": 2,
        "p10": 1
    }
};
// SYNC-END

const MIN_GAP_MS = 10000; // bir foydalanuvchi 10 soniyada bir martadan ko'p yubora olmaydi
const lastSent = new Map();

const json = (statusCode, body) => ({
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
});

function formatTime(sec) {
    if (sec >= 60) {
        const m = Math.floor(sec / 60);
        const s = Math.round(sec - m * 60);
        return `${m} daq ${s} s`;
    }
    return `${sec.toFixed(1)} s`;
}

function clean(value, max) {
    return String(value || "")
        .replace(/[\u0000-\u001f\u007f]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max);
}

function readHeader(event, name) {
    const headers = event.headers || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    return key ? headers[key] : "";
}

function describeUser(user) {
    const meta = user.user_metadata || {};
    const name =
        clean([meta.first_name, meta.last_name].filter(Boolean).join(" "), 60) ||
        clean(meta.full_name || meta.name, 60) ||
        "Noma'lum";

    const phone = user.phone ? `+${String(user.phone).replace(/[^\d]/g, "")}` : "";
    const email = clean(user.email, 80);
    const provider = clean(user.app_metadata && user.app_metadata.provider, 20);

    const app = user.app_metadata || {};
    if (app.telegram_id) {
        const handle = app.telegram_username ? `@${clean(app.telegram_username, 40)}` : `ID ${clean(app.telegram_id, 20)}`;
        const tgPhone = app.telegram_phone ? `, Telefon: +${String(app.telegram_phone).replace(/[^\d]/g, "")}` : "";
        return { name, contact: `Telegram: ${handle}${tgPhone}`, via: "Telegram" };
    }

    const contact = phone ? `Telefon: ${phone}` : email ? `Email: ${email}` : "Aloqa: yo'q";
    const via = provider === "google" ? "Google" : provider === "phone" ? "Telefon" : provider || "-";
    return { name, contact, via };
}

exports.handler = async (event) => {
    if (event.httpMethod !== "POST") {
        return json(405, { ok: false, error: "Faqat POST so'rov qabul qilinadi" });
    }

    // Token va kalitlar — faqat Netlify Environment variables'dan olinadi
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    const supabaseUrl = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
    const supabaseKey = process.env.SUPABASE_ANON_KEY;

    if (!token || !chatId) {
        console.error("TELEGRAM_BOT_TOKEN yoki TELEGRAM_CHAT_ID kiritilmagan");
        return json(500, { ok: false, error: "Server sozlanmagan (Netlify'da token va chat ID kiritilmagan)" });
    }
    if (!supabaseUrl || !supabaseKey) {
        console.error("SUPABASE_URL yoki SUPABASE_ANON_KEY kiritilmagan");
        return json(500, { ok: false, error: "Server sozlanmagan (Netlify'da Supabase kalitlari kiritilmagan)" });
    }

    // Ixtiyoriy: faqat o'z saytingizdan kelgan so'rovlarni qabul qilish
    const allowedOrigin = process.env.ALLOWED_ORIGIN;
    if (allowedOrigin && readHeader(event, "origin") !== allowedOrigin) {
        return json(403, { ok: false, error: "Ruxsat yo'q" });
    }

    // Foydalanuvchi tizimga kirganini tekshirish
    const match = /^Bearer\s+(.+)$/i.exec(readHeader(event, "authorization"));
    if (!match) {
        return json(401, { ok: false, error: "Avval tizimga kiring" });
    }

    let user;
    try {
        const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
            headers: { apikey: supabaseKey, Authorization: `Bearer ${match[1]}` }
        });
        if (res.status === 401 || res.status === 403) {
            return json(401, { ok: false, error: "Sessiya tugagan, qaytadan kiring" });
        }
        if (!res.ok) {
            console.error("Supabase javobi:", res.status);
            return json(502, { ok: false, error: "Foydalanuvchini tekshirib bo'lmadi" });
        }
        user = await res.json();
    } catch (err) {
        console.error("Supabase tarmoq xatosi:", err.message);
        return json(502, { ok: false, error: "Foydalanuvchini tekshirib bo'lmadi" });
    }
    if (!user || !user.id) {
        return json(401, { ok: false, error: "Sessiya tugagan, qaytadan kiring" });
    }

    // Tez-tez yuborishni cheklash
    const now = Date.now();
    if (lastSent.has(user.id) && now - lastSent.get(user.id) < MIN_GAP_MS) {
        return json(429, { ok: false, error: "Biroz kutib, qayta urinib ko'ring" });
    }

    // Juda katta so'rovlarni rad etish
    if ((event.body || "").length > 10000) {
        return json(413, { ok: false, error: "So'rov juda katta" });
    }

    let data;
    try {
        data = JSON.parse(event.body || "{}");
    } catch (e) {
        return json(400, { ok: false, error: "Noto'g'ri so'rov" });
    }

    // Fan va javoblarni tekshirish: oddiy testda fanning barcha savollari,
    // aralash testda barcha fanlardan MIX_SIZE ta, har biri bir marta
    const has = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);
    const subject = data && data.subject;
    if (typeof subject !== "string" || !has(SUBJECT_NAMES, subject)) {
        return json(400, { ok: false, error: "Fan noto'g'ri" });
    }
    const key = subject === "mix" ? Object.assign({}, ...Object.values(ANSWER_KEY)) : ANSWER_KEY[subject] || {};
    const total = subject === "mix" ? Math.min(MIX_SIZE, Object.keys(key).length) : Object.keys(key).length;

    const list = data.answers;
    if (!total || !Array.isArray(list) || list.length !== total) {
        return json(400, { ok: false, error: "Javoblar to'liq emas" });
    }

    const seen = new Set();
    let score = 0;
    let seconds = 0;

    for (const item of list) {
        const id = item && item.id;
        const choice = item && item.choice;
        const sec = Number(item && item.seconds);

        const ok =
            typeof id === "string" &&
            has(key, id) &&
            !seen.has(id) &&
            Number.isInteger(choice) && choice >= 0 && choice <= 3 &&
            Number.isFinite(sec) && sec >= 0 && sec <= 3600;

        if (!ok) {
            return json(400, { ok: false, error: "Ma'lumotlar noto'g'ri" });
        }

        seen.add(id);
        if (choice === key[id]) score++;
        seconds += sec;
    }

    const percent = Math.round((score / total) * 100);
    const date = new Date().toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" });
    const who = describeUser(user);

    // parse_mode ishlatilmaydi, shuning uchun ism ichidagi belgilar xavf tug'dirmaydi
    const text = [
        "Yangi test natijasi",
        `Ism: ${who.name}`,
        who.contact,
        `Fan: ${SUBJECT_NAMES[subject]}`,
        `Kirish usuli: ${who.via}`,
        `To'g'ri javoblar: ${score} / ${total} (${percent}%)`,
        `Umumiy vaqt: ${formatTime(seconds)}`,
        `Sana: ${date}`
    ].join("\n");

    try {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: chatId, text })
        });
        const result = await res.json();
        if (!result.ok) {
            // Telegram xatosi faqat server logiga yoziladi (token logga chiqmaydi)
            console.error("Telegram xatosi:", result.description);
            return json(502, { ok: false, error: "Telegram qabul qilmadi (chat ID to'g'ri emas yoki botga /start bosilmagan)" });
        }
        lastSent.set(user.id, now);
        return json(200, { ok: true });
    } catch (err) {
        console.error("Tarmoq xatosi:", err.message);
        return json(502, { ok: false, error: "Telegramga ulanib bo'lmadi" });
    }
};
