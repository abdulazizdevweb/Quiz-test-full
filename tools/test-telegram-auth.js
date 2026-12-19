// Telegram orqali kirish oqimini kompyuterda sinash (internetsiz, soxta Supabase va Telegram bilan).
// Ishga tushirish: node tools/test-telegram-auth.js
"use strict";

process.env.TELEGRAM_BOT_TOKEN = "123:TEST";
process.env.TELEGRAM_WEBHOOK_SECRET = "whsecret";
process.env.SUPABASE_URL = "https://fake.supabase.co";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
process.env.ALLOWED_ORIGIN = "https://site.test";

const assert = require("assert");
const crypto = require("crypto");

// ---------- Soxta ma'lumotlar bazasi (Supabase funksiyalarining nusxasi) ----------
const db = { sessions: {}, users: {}, authUsers: {}, sent: [] };
const now = () => Date.now();

function rpc(name, a) {
    if (name === "tg_session_create") {
        const list = Object.values(db.sessions);
        if (list.some((s) => s.phone === a.p_phone && now() - s.created < 15000)) return "wait";
        if (list.filter((s) => s.phone === a.p_phone && now() - s.created < 3600000).length >= 8) return "limit";
        db.sessions[a.p_id] = { id: a.p_id, phone: a.p_phone, state: "waiting_start", chat_id: null, code_hash: null, code_count: 0, attempts: 0, created: now(), created_at: new Date().toISOString(), expires_at: new Date(now() + 600000).toISOString(), code_sent_at: null, code_expires_at: null };
        return "ok";
    }
    const s = db.sessions[a.p_id];
    if (name === "tg_session_issue_code") {
        if (!s || Date.parse(s.expires_at) < now() || s.state === "verified") return { r: "expired" };
        if (s.chat_id && s.chat_id !== a.p_chat_id) return { r: "denied" };
        if (s.code_sent_at && now() - Date.parse(s.code_sent_at) < 45000) return { r: "wait", wait: 45 };
        if (s.code_count >= 5) return { r: "limit" };
        Object.assign(s, { chat_id: a.p_chat_id, code_hash: a.p_hash, code_expires_at: new Date(now() + 300000).toISOString(), code_sent_at: new Date().toISOString(), code_count: s.code_count + 1, attempts: 0, state: "code_sent" });
        return { r: "ok" };
    }
    if (name === "tg_session_check_code") {
        if (!s || s.state !== "code_sent" || !s.code_hash || Date.parse(s.code_expires_at) < now() || s.attempts >= 5) return { r: "expired" };
        if (s.code_hash === a.p_hash) { s.state = "verified"; s.code_hash = null; return { r: "ok" }; }
        s.attempts += 1;
        return { r: "bad", left: Math.max(0, 5 - s.attempts) };
    }
    throw new Error("noma'lum rpc " + name);
}

// PostgREST filtrlarini juda sodda talqin qilamiz
function filterRows(rows, q) {
    const params = new URLSearchParams(q);
    return rows.filter((r) => {
        for (const [k, v] of params) {
            if (["select", "limit", "order", "on_conflict"].includes(k)) continue;
            const [op, val] = [v.split(".")[0], v.slice(v.indexOf(".") + 1)];
            const cur = r[k];
            if (op === "eq" && String(cur) !== val) return false;
            if (op === "neq" && String(cur) === val) return false;
            if (op === "is" && val === "null" && cur != null) return false;
            if (op === "gt" && !(String(cur) > val)) return false;
            if (op === "in" && !val.replace(/[()]/g, "").split(",").includes(String(cur))) return false;
        }
        return true;
    });
}

global.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const ok = (data, status = 200) => ({ ok: status < 300, status, text: async () => JSON.stringify(data), json: async () => data });

    if (u.hostname === "api.telegram.org") {
        const method = u.pathname.split("/").pop();
        if (method === "getMe") return ok({ ok: true, result: { username: "quiz_test_bot" } });
        if (method === "sendMessage") { db.sent.push(body); return ok({ ok: true, result: {} }); }
    }
    if (u.pathname.startsWith("/rest/v1/rpc/")) return ok(rpc(u.pathname.split("/").pop(), body));
    if (u.pathname.startsWith("/rest/v1/")) {
        const table = u.pathname.split("/").pop();
        const q = u.search.slice(1);
        if (table === "tg_auth_sessions") {
            const rows = filterRows(Object.values(db.sessions).map((s) => ({ ...s })), q);
            if ((init.method || "GET") === "PATCH") { for (const r of rows) Object.assign(db.sessions[r.id], body); return ok(null, 204); }
            return ok(rows);
        }
        if (table === "telegram_users") {
            const all = Object.values(db.users);
            if (init.method === "POST") { db.users[body.chat_id] = { ...(db.users[body.chat_id] || {}), ...body }; return ok(null, 201); }
            const rows = filterRows(all, q);
            if (init.method === "PATCH") { for (const r of rows) Object.assign(db.users[r.chat_id], body); return ok(null, 204); }
            return ok(rows);
        }
    }
    if (u.pathname === "/auth/v1/admin/users" && init.method === "POST") {
        if (db.authUsers[body.email]) return ok({ msg: "email_exists user already registered" }, 422);
        db.authUsers[body.email] = { id: "uid-" + body.email, ...body };
        return ok({ id: "uid-" + body.email });
    }
    if (u.pathname.startsWith("/auth/v1/admin/users/") && init.method === "PUT") { Object.assign(db.authUsers[Object.keys(db.authUsers)[0]].app_metadata, body.app_metadata); return ok({}); }
    if (u.pathname === "/auth/v1/admin/generate_link") return ok({ id: "uid-" + body.email, hashed_token: "tokhash-" + body.email });
    throw new Error("kutilmagan so'rov: " + url);
};

const auth = require("../netlify/functions/telegram-auth").handler;
const hook = require("../netlify/functions/telegram-webhook").handler;

const call = async (payload, origin = "https://site.test") => {
    const r = await auth({ httpMethod: "POST", headers: { origin, "x-forwarded-for": "1.2.3.4" }, body: JSON.stringify(payload) });
    return { status: r.statusCode, ...JSON.parse(r.body) };
};
const bot = (message, secret = "whsecret") =>
    hook({ httpMethod: "POST", headers: { "x-telegram-bot-api-secret-token": secret }, body: JSON.stringify({ message }) });
const user = { id: 555, first_name: "Ali", last_name: "Valiyev", username: "Ali_Dev" };
const msg = (extra) => ({ chat: { id: 555, type: "private" }, from: user, ...extra });
const lastText = () => db.sent[db.sent.length - 1].text;
const codeFromBot = () => /kodi: (\d{6})/.exec(lastText())[1];

(async () => {
    let n = 0;
    const t = async (name, fn) => { await fn(); n += 1; console.log("  ok -", name); };

    await t("begona sayt (Origin) rad etiladi", async () => {
        const r = await call({ action: "start", phone: "998901234567" }, "https://evil.test");
        assert.strictEqual(r.status, 403);
    });
    await t("noto'g'ri raqam rad etiladi", async () => {
        assert.strictEqual((await call({ action: "start", phone: "12345" })).reason, "phone");
    });

    let sid;
    await t("yangi raqam: bot havolasi va 'waiting_start' holati", async () => {
        const r = await call({ action: "start", phone: "998901234567" });
        assert.ok(r.ok && r.state === "waiting_start" && !r.known);
        assert.ok(r.url === `https://t.me/quiz_test_bot?start=${r.sid}`);
        sid = r.sid;
        assert.strictEqual((await call({ action: "status", sid })).state, "waiting_start");
    });
    await t("webhook: noto'g'ri maxfiy kalit rad etiladi", async () => {
        assert.strictEqual((await bot(msg({ text: "/start " + sid }), "wrong")).statusCode, 401);
    });
    await t("botda Start: so'rov chatga bog'lanadi, kontakt tugmasi chiqadi", async () => {
        await bot(msg({ text: "/start " + sid }));
        assert.strictEqual((await call({ action: "status", sid })).state, "waiting_contact");
        assert.ok(db.sent.pop().reply_markup.keyboard[0][0].request_contact);
    });
    await t("qo'lda yozilgan raqam qabul qilinmaydi", async () => {
        await bot(msg({ text: "+998901234567" }));
        assert.ok(/yozmang/.test(lastText()));
        assert.strictEqual((await call({ action: "status", sid })).state, "waiting_contact");
    });
    await t("boshqa odamning kontakti rad etiladi", async () => {
        await bot(msg({ contact: { phone_number: "998901234567", user_id: 999 } }));
        assert.ok(/o'zingizning kontaktingizni/.test(lastText()));
        assert.strictEqual((await call({ action: "status", sid })).state, "waiting_contact");
    });
    await t("o'z kontakti, lekin boshqa raqam: 'mismatch'", async () => {
        await bot(msg({ contact: { phone_number: "+998909999999", user_id: 555 } }));
        assert.strictEqual((await call({ action: "status", sid })).state, "mismatch");
        assert.ok(/mos kelmadi/.test(lastText()));
    });

    let code;
    await t("to'g'ri kontakt: kod botga yuboriladi", async () => {
        const r = await call({ action: "start", phone: "998901234567" });
        // 15 soniya cheklovi bor: soxta soatni oldinga suramiz
        assert.strictEqual(r.reason, "wait");
        for (const s of Object.values(db.sessions)) s.created -= 20000;
        const r2 = await call({ action: "start", phone: "998901234567" });
        sid = r2.sid;
        await bot(msg({ text: "/start " + sid }));
        await bot(msg({ contact: { phone_number: "+998901234567", user_id: 555 } }));
        assert.strictEqual((await call({ action: "status", sid })).state, "code_sent");
        code = codeFromBot();
        assert.ok(db.users[555].phone === "998901234567" && db.users[555].username === "ali_dev");
    });
    await t("noto'g'ri kod: urinishlar sanaladi", async () => {
        const r = await call({ action: "verify", sid, code: code === "000000" ? "111111" : "000000" });
        assert.ok(r.reason === "code" && r.left === 4);
    });
    await t("to'g'ri kod: kirish tokeni va Telegramdagi ism", async () => {
        const r = await call({ action: "verify", sid, code });
        assert.ok(r.ok && /^tokhash-tg-/.test(r.token_hash));
        const au = Object.values(db.authUsers)[0];
        assert.strictEqual(au.user_metadata.first_name, "Ali");
        assert.strictEqual(au.user_metadata.last_name, "Valiyev");
        assert.strictEqual(au.app_metadata.telegram_phone, "998901234567");
        assert.strictEqual(au.app_metadata.telegram_username, "ali_dev");
    });
    await t("ishlatilgan kodni qayta ishlatib bo'lmaydi", async () => {
        assert.strictEqual((await call({ action: "verify", sid, code })).reason, "expired");
    });

    await t("LOGIN: bot avvaldan taniydi, kod avtomatik yuboriladi", async () => {
        for (const s of Object.values(db.sessions)) s.created -= 20000;
        const before = db.sent.length;
        const r = await call({ action: "start", phone: "+998 90 123 45 67".replace(/\D/g, "") });
        assert.ok(r.ok && r.state === "code_sent" && r.known === true);
        assert.strictEqual(db.sent.length, before + 1);
        assert.strictEqual(db.sent[db.sent.length - 1].chat_id, 555);
        const login = await call({ action: "verify", sid: r.sid, code: codeFromBot() });
        assert.ok(login.ok);
        // Xuddi o'sha kabinet: ikkinchi marta yangi hisob ochilmaydi
        assert.strictEqual(Object.keys(db.authUsers).length, 1);
    });
    await t("resend: 45 soniya ichida rad etiladi", async () => {
        for (const s of Object.values(db.sessions)) s.created -= 20000;
        const r = await call({ action: "start", phone: "998901234567" });
        const again = await call({ action: "resend", sid: r.sid });
        assert.strictEqual(again.reason, "wait");
    });
    await t("noto'g'ri sessiya identifikatori rad etiladi", async () => {
        assert.strictEqual((await call({ action: "status", sid: "x" })).status, 400);
        assert.strictEqual((await call({ action: "status", sid: "A".repeat(24) })).state, "expired");
    });
    await t("eski username/ID bilan kirish o'chirilgan", async () => {
        const old = await require("../netlify/functions/telegram-login").handler({});
        assert.strictEqual(old.statusCode, 410);
    });

    console.log(`\n${n} ta sinov o'tdi`);
})().catch((e) => { console.error("\nSINOV O'TMADI:", e.message); process.exit(1); });
