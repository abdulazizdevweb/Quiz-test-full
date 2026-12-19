// Telegram orqali kirish: ikkala funksiya (telegram-auth va telegram-webhook) uchun umumiy kod.
// Bu fayl Netlify, Vercel va Render'da bir xil ishlaydi.
"use strict";

const crypto = require("crypto");

// ---------- Umumiy ----------
const json = (statusCode, body, headers) => ({
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...(headers || {}) },
    body: JSON.stringify(body)
});

function readHeader(event, name) {
    const headers = (event && event.headers) || {};
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
    const value = key ? headers[key] : "";
    return Array.isArray(value) ? value[0] || "" : value || "";
}

function sameText(a, b) {
    const x = Buffer.from(String(a));
    const y = Buffer.from(String(b));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function config() {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
    return {
        token: process.env.TELEGRAM_BOT_TOKEN || "",
        webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || "",
        supabaseUrl: (process.env.SUPABASE_URL || "").replace(/\/+$/, ""),
        serviceKey: key,
        // Kodlarni hash qilish uchun maxfiy so'z. Berilmasa, service_role kalitdan foydalaniladi.
        pepper: process.env.AUTH_PEPPER || key,
        domain: (process.env.TELEGRAM_EMAIL_DOMAIN || "telegram.org").trim(),
        origins: (process.env.ALLOWED_ORIGIN || "")
            .split(",")
            .map((s) => s.trim().replace(/\/+$/, ""))
            .filter(Boolean)
    };
}

function configured(cfg, needWebhook) {
    return Boolean(cfg.token && cfg.supabaseUrl && cfg.serviceKey && (!needWebhook || cfg.webhookSecret));
}

// ---------- Telefon raqam ----------
// Faqat raqamlar. 9 xonali mahalliy raqamga 998 qo'shiladi. Sayt faqat +998 raqamlarni qabul qiladi.
function sitePhone(value) {
    let d = String(value || "").replace(/\D/g, "");
    if (d.length === 9) d = `998${d}`;
    return /^998\d{9}$/.test(d) ? d : null;
}

// Telegram kontaktidagi raqam (har qanday davlat): faqat raqamlar
function contactPhone(value) {
    const d = String(value || "").replace(/\D/g, "");
    return /^\d{10,15}$/.test(d) ? d : null;
}

function maskPhone(phone) {
    const d = String(phone || "");
    return d.length > 6 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} *** ** ${d.slice(-2)}` : "***";
}

// ---------- Kod va hash ----------
const SESSION_RE = /^[A-Za-z0-9_-]{16,64}$/;
const newSessionId = () => crypto.randomBytes(18).toString("base64url"); // 24 belgi
const newCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0");
const hashCode = (cfg, sid, code) => crypto.createHmac("sha256", cfg.pepper).update(`${sid}:${code}`).digest("hex");
const hashIp = (cfg, ip) => (ip ? crypto.createHmac("sha256", cfg.pepper).update(`ip:${ip}`).digest("hex") : null);

function clientIp(event) {
    const direct = readHeader(event, "x-nf-client-connection-ip");
    if (direct) return direct.trim();
    return String(readHeader(event, "x-forwarded-for")).split(",")[0].trim();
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

async function rest(cfg, path, method, body, prefer) {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${path}`, {
        method: method || "GET",
        headers: serviceHeaders(cfg, prefer ? { Prefer: prefer } : null),
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`DB ${method || "GET"} ${path.split("?")[0]} -> ${res.status} ${text.slice(0, 200)}`);
    try {
        return text ? JSON.parse(text) : null;
    } catch (e) {
        return null;
    }
}

const rpc = (cfg, name, args) => rest(cfg, `rpc/${name}`, "POST", args || {});

async function authAdmin(cfg, path, method, body) {
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/${path}`, {
        method,
        headers: serviceHeaders(cfg),
        body: body === undefined ? undefined : JSON.stringify(body)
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
let cachedBot = "";

async function telegram(cfg, method, payload) {
    const res = await fetch(`https://api.telegram.org/bot${cfg.token}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload || {})
    });
    return res.json().catch(() => ({ ok: false, description: "bad json" }));
}

async function botUsername(cfg) {
    if (cachedBot) return cachedBot;
    try {
        const data = await telegram(cfg, "getMe");
        if (data.ok && data.result && data.result.username) cachedBot = data.result.username;
    } catch (err) {
        console.error("getMe xatosi:", err.message);
    }
    return cachedBot;
}

// { ok } yoki { ok:false, blocked } (blocked: bot foydalanuvchiga yoza olmaydi: Start bosilmagan yoki bloklangan)
async function sendMessage(cfg, chatId, text, markup) {
    try {
        const data = await telegram(cfg, "sendMessage", {
            chat_id: chatId,
            text,
            ...(markup ? { reply_markup: markup } : {})
        });
        if (data.ok) return { ok: true };
        console.error("Telegram sendMessage:", data.error_code, data.description);
        return { ok: false, blocked: data.error_code === 400 || data.error_code === 403 };
    } catch (err) {
        console.error("Telegram tarmoq xatosi:", err.message);
        return { ok: false, blocked: false };
    }
}

// ---------- Kod yuborish (sayt ham, bot ham shuni chaqiradi) ----------
// Natija: { ok: true } | { ok: false, r: "wait"|"limit"|"expired"|"denied"|"blocked"|"server", wait? }
async function issueCode(cfg, sid, chatId, opts) {
    const code = newCode();
    const res = await rpc(cfg, "tg_session_issue_code", {
        p_id: sid,
        p_chat_id: chatId,
        p_hash: hashCode(cfg, sid, code)
    });
    if (!res || res.r !== "ok") return { ok: false, r: (res && res.r) || "server", wait: res && res.wait };

    const intro = (opts && opts.intro) || "";
    const sent = await sendMessage(
        cfg,
        chatId,
        `${intro}quiz.dev kirish kodi: ${code}\n\n` +
            "Kod 5 daqiqa amal qiladi. Uni faqat saytga yozing va hech kimga bermang.\n" +
            "Agar siz so'ramagan bo'lsangiz, bu xabarga e'tibor bermang.",
        (opts && opts.markup) || undefined
    );
    if (!sent.ok) {
        await rest(cfg, `tg_auth_sessions?id=eq.${encodeURIComponent(sid)}`, "PATCH", { state: "send_failed", code_hash: null }, "return=minimal").catch(
            () => {}
        );
        return { ok: false, r: sent.blocked ? "blocked" : "server" };
    }
    return { ok: true };
}

module.exports = {
    json,
    readHeader,
    sameText,
    config,
    configured,
    sitePhone,
    contactPhone,
    maskPhone,
    SESSION_RE,
    newSessionId,
    hashCode,
    hashIp,
    clientIp,
    rest,
    rpc,
    authAdmin,
    telegram,
    botUsername,
    sendMessage,
    issueCode
};
