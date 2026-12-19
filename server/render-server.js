// Render uchun server: Vercel/Netlify'dagi funksiyalarning aynan o'sha kodini ishga tushiradi.
// Ishga tushirish: node server/render-server.js   (Render'da "npm start")
// Manzillar: /api/<nom>, /.netlify/functions/<nom> va /health
"use strict";

const http = require("http");
const wrap = require("../api/_adapter");

const routes = {
    "telegram-auth": require("../netlify/functions/telegram-auth").handler,
    "telegram-webhook": require("../netlify/functions/telegram-webhook").handler,
    "send-result": require("../netlify/functions/send-result").handler,
    "send-sms-hook": require("../netlify/functions/send-sms-hook").handler
};
const served = Object.fromEntries(Object.entries(routes).map(([name, handler]) => [name, wrap(handler)]));

const allowed = () =>
    (process.env.ALLOWED_ORIGIN || "")
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, ""))
        .filter(Boolean);

const server = http.createServer((req, res) => {
    const path = String(req.url || "").split("?")[0];

    if (path === "/health" || path === "/") {
        res.writeHead(200, { "Content-Type": "text/plain" });
        return res.end("ok");
    }

    // Sayt boshqa joyda (Vercel) turgan bo'lsa, brauzer shu serverga murojaat qila olishi uchun (CORS)
    const origin = String(req.headers.origin || "").replace(/\/+$/, "");
    if (origin && allowed().includes(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") {
        res.statusCode = 204;
        return res.end();
    }

    const match = path.match(/^\/(?:api|\.netlify\/functions)\/([a-z-]+)$/);
    const handler = match && served[match[1]];
    if (!handler) {
        res.writeHead(404, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: false, error: "not_found" }));
    }
    return handler(req, res);
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, () => console.log(`quiz API ${port}-portda ishlayapti`));
