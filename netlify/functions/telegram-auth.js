// Telegram orqali ro'yxatdan o'tish va kirish (faqat telefon raqam + botga kontakt ulashish).
//
// Oqim:
//   1) Sayt: action "start"  { phone }       -> so'rov (sessiya) ochiladi, botga havola qaytadi.
//        Raqam botga avval kontakt orqali tasdiqlangan bo'lsa, kod DARHOL botga yuboriladi (state: code_sent).
//   2) Foydalanuvchi botni ochadi (Start) va "Kontaktni ulashish" tugmasini bosadi
//        (bu qism netlify/functions/telegram-webhook.js da). Bot raqamni saytdagi raqam bilan solishtiradi.
//   3) Sayt: action "status" { sid }         -> jarayon qaysi qadamda ekanini ko'rsatadi (har 2 soniyada so'raladi).
//   4) Sayt: action "verify" { sid, code }   -> kod to'g'ri bo'lsa, Supabase kirish tokenini beradi.
//   5) Sayt: action "resend" { sid }         -> kodni qayta yuboradi.
//   GET                                      -> bot username'i.
//
// Environment variables (Vercel / Netlify / Render):
//   TELEGRAM_BOT_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY   (majburiy)
//   TELEGRAM_WEBHOOK_SECRET                                       (webhook uchun, majburiy)
//   ALLOWED_ORIGIN       saytingiz manzili, masalan https://quiz-test-full.vercel.app (bir nechta bo'lsa vergul bilan)
//   AUTH_PEPPER          (ixtiyoriy) kodlarni hash qilish uchun uzun tasodifiy matn
//   TELEGRAM_EMAIL_DOMAIN (ixtiyoriy, odatda kerak emas)
// DIQQAT: SUPABASE_SERVICE_ROLE_KEY maxfiy! Faqat server environment'ida turadi, kodga yozilmaydi.

const crypto = require("crypto");
const S = require("../../server/shared");

const NAME_RE = /^[\p{L}][\p{L}\p{M}'’ʻʼ\- ]{1,29}$/u; // js/auth.js dagi bilan bir xil
const RESEND_GAP_S = 45;

const fail = (statusCode, reason, extra) => S.json(statusCode, { ok: false, reason, ...(extra || {}) });

const sessionPath = (sid, select) => `tg_auth_sessions?id=eq.${encodeURIComponent(sid)}&select=${select}&limit=1`;
const USER_SELECT = "chat_id,username,first_name,last_name,email,phone";

async function getSession(cfg, sid, select) {
    const rows = await S.rest(cfg, sessionPath(sid, select));
    return rows && rows[0] ? rows[0] : null;
}

// issueCode natijasini HTTP javobga aylantiradi
function codeProblem(res) {
    if (res.r === "wait") return fail(429, "wait", { wait: res.wait || RESEND_GAP_S });
    if (res.r === "limit") return fail(429, "rate");
    if (res.r === "blocked") return fail(409, "not_started");
    if (res.r === "expired" || res.r === "denied") return fail(400, "expired");
    return fail(502, "server");
}

// ---------- start ----------
async function actionStart(cfg, event, data) {
    const phone = S.sitePhone(data.phone);
    if (!phone) return fail(400, "phone");

    const sid = S.newSessionId();
    const created = await S.rpc(cfg, "tg_session_create", {
        p_id: sid,
        p_phone: phone,
        p_ip: S.hashIp(cfg, S.clientIp(event))
    });
    if (created === "wait") return fail(429, "wait", { wait: 15 });
    if (created !== "ok") return fail(429, "rate");

    const bot = await S.botUsername(cfg);
    const reply = (state, known) => ({
        ok: true,
        sid,
        bot,
        url: bot ? `https://t.me/${bot}${state === "code_sent" ? "" : `?start=${sid}`}` : "",
        state,
        known: Boolean(known),
        cooldown: RESEND_GAP_S,
        expires_in: 600
    });

    // Bu raqam botga avval kontakt orqali tasdiqlanganmi? Unda kodni darhol yuboramiz.
    const known = await S.rest(cfg, `telegram_users?phone=eq.${phone}&select=chat_id&limit=1`);
    if (known && known[0]) {
        const sent = await S.issueCode(cfg, sid, Number(known[0].chat_id));
        if (sent.ok) return S.json(200, reply("code_sent", true));
        if (sent.r !== "blocked") return codeProblem(sent);
        // Bot bu foydalanuvchiga yoza olmaydi (bloklangan): botni qayta ishga tushirishi kerak
    }
    return S.json(200, reply("waiting_start", false));
}

// ---------- status ----------
async function actionStatus(cfg, sid) {
    const row = await getSession(cfg, sid, "state,expires_at,code_sent_at,code_expires_at");
    if (!row) return S.json(200, { ok: true, state: "expired" });

    const now = Date.now();
    if (row.state !== "verified" && Date.parse(row.expires_at) < now) return S.json(200, { ok: true, state: "expired" });

    const wait = row.code_sent_at ? Math.max(0, Math.ceil(RESEND_GAP_S - (now - Date.parse(row.code_sent_at)) / 1000)) : 0;
    return S.json(200, {
        ok: true,
        state: row.state,
        wait,
        code_expired: Boolean(row.code_expires_at && Date.parse(row.code_expires_at) < now)
    });
}

// ---------- resend ----------
async function actionResend(cfg, sid) {
    const row = await getSession(cfg, sid, "chat_id,state,expires_at");
    if (!row || Date.parse(row.expires_at) < Date.now() || row.state === "verified") return fail(400, "expired");
    if (!row.chat_id) return fail(409, "not_ready");

    const sent = await S.issueCode(cfg, sid, Number(row.chat_id));
    return sent.ok ? S.json(200, { ok: true, state: "code_sent", cooldown: RESEND_GAP_S }) : codeProblem(sent);
}

// ---------- Supabase hisobi va kirish tokeni ----------
async function signIn(cfg, user) {
    // Ichki manzil tasodifiy: begona odam uni oldindan ro'yxatdan o'tkazib qo'yolmaydi.
    // Bu manzilga hech qachon xat yuborilmaydi.
    let email = user.email;
    if (!email) {
        const fresh = `tg-${crypto.randomBytes(16).toString("hex")}@${cfg.domain}`;
        await S.rest(cfg, `telegram_users?chat_id=eq.${user.chat_id}&email=is.null`, "PATCH", { email: fresh }, "return=minimal");
        const rows = await S.rest(cfg, `telegram_users?chat_id=eq.${user.chat_id}&select=email`);
        email = rows && rows[0] && rows[0].email;
        if (!email) throw new Error("email yozilmadi");
    }

    // Telegramdan olingan ma'lumotlar. app_metadata'ni faqat server yozadi (soxtalashtirib bo'lmaydi).
    const appMeta = { telegram_id: String(user.chat_id), telegram_username: user.username || null };
    if (user.phone) appMeta.telegram_phone = String(user.phone);
    const first = String(user.first_name || "").trim();
    const last = String(user.last_name || "").trim();
    const userMeta = { full_name: [first, last].filter(Boolean).join(" ").slice(0, 60) };
    if (NAME_RE.test(first)) userMeta.first_name = first;
    if (NAME_RE.test(last)) userMeta.last_name = last;

    const created = await S.authAdmin(cfg, "admin/users", "POST", {
        email,
        email_confirm: true,
        user_metadata: userMeta,
        app_metadata: appMeta
    });
    const existed = !created.ok && created.status === 422 && /already|exists|registered/i.test(created.text);
    if (!created.ok && !existed) throw new Error(`admin/users ${created.status}: ${created.text.slice(0, 200)}`);

    const link = await S.authAdmin(cfg, "admin/generate_link", "POST", { type: "magiclink", email });
    if (!link.ok || !link.data) throw new Error(`generate_link ${link.status}: ${link.text.slice(0, 200)}`);
    const tokenHash = link.data.hashed_token || (link.data.properties && link.data.properties.hashed_token);
    if (!tokenHash) throw new Error("hashed_token kelmadi");

    // Hisob oldin ochilgan bo'lsa: foydalanuvchi o'zgartirgan ism saqlanib qoladi, faqat Telegram bog'lanishi yangilanadi
    const userId = link.data.id || (link.data.user && link.data.user.id);
    if (existed && userId) {
        await S.authAdmin(cfg, `admin/users/${userId}`, "PUT", { app_metadata: appMeta });
    }
    return tokenHash;
}

// ---------- verify ----------
async function actionVerify(cfg, sid, code) {
    if (!/^\d{6}$/.test(code)) return fail(400, "code", { left: 0 });

    const res = await S.rpc(cfg, "tg_session_check_code", { p_id: sid, p_hash: S.hashCode(cfg, sid, code) });
    if (!res || res.r === "expired") return fail(400, "expired");
    if (res.r === "bad") return fail(400, "code", { left: Number(res.left) || 0 });
    if (res.r !== "ok") return fail(502, "server");

    try {
        const session = await getSession(cfg, sid, "chat_id");
        const rows = await S.rest(cfg, `telegram_users?chat_id=eq.${Number(session.chat_id)}&select=${USER_SELECT}&limit=1`);
        if (!rows || !rows[0]) throw new Error("telegram_users topilmadi");
        return S.json(200, { ok: true, token_hash: await signIn(cfg, rows[0]) });
    } catch (err) {
        console.error("telegram-auth signIn:", err.message);
        // Kod ishlatilgan bo'lsa ham, foydalanuvchi yangi kod so'ray olsin
        await S.rest(cfg, `tg_auth_sessions?id=eq.${encodeURIComponent(sid)}`, "PATCH", { state: "send_failed" }, "return=minimal").catch(() => {});
        return fail(502, "server");
    }
}

exports.handler = async (event) => {
    const cfg = S.config();
    if (!S.configured(cfg, false)) {
        console.error("Sozlanmagan: TELEGRAM_BOT_TOKEN, SUPABASE_URL yoki SUPABASE_SERVICE_ROLE_KEY yo'q (Environment Variables)");
        return fail(500, "setup");
    }

    try {
        if (event.httpMethod === "GET") return S.json(200, { ok: true, bot: await S.botUsername(cfg) });
        if (event.httpMethod !== "POST") return fail(405, "bad");

        if (cfg.origins.length) {
            const origin = S.readHeader(event, "origin").replace(/\/+$/, "");
            if (!cfg.origins.includes(origin)) {
                console.error(`ALLOWED_ORIGIN mos kelmadi: so'rov "${origin}" dan keldi, ruxsat: ${cfg.origins.join(", ")}`);
                return fail(403, "origin");
            }
        }
        if ((event.body || "").length > 2000) return fail(413, "bad");

        let data;
        try {
            data = JSON.parse(event.body || "{}");
        } catch (e) {
            return fail(400, "bad");
        }

        if (data.action === "start") return await actionStart(cfg, event, data);

        const sid = String(data.sid || "");
        if (!S.SESSION_RE.test(sid)) return fail(400, "bad");
        if (data.action === "status") return await actionStatus(cfg, sid);
        if (data.action === "resend") return await actionResend(cfg, sid);
        if (data.action === "verify") return await actionVerify(cfg, sid, String(data.code || "").trim());
        return fail(400, "bad");
    } catch (err) {
        console.error("telegram-auth:", err.message);
        return fail(502, "server");
    }
};
