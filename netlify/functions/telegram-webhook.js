// Netlify Function: Telegram botga kelgan xabarlar (webhook).
// Foydalanuvchi botda "Start" bosganda uning ID va username'i saqlanadi,
// shundan keyin saytdan unga kirish kodini yuborish mumkin bo'ladi.
//
// Netlify Environment variables:
//   TELEGRAM_BOT_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_WEBHOOK_SECRET
// Webhook'ni ulash: TELEGRAM.md faylida.

const reply = (statusCode) => ({ statusCode, body: "" });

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

    try {
        // Bu username avval boshqa odamda bo'lgan bo'lsa, eskisidan olib tashlaymiz
        if (username) {
            await fetch(`${url}/rest/v1/telegram_users?username=eq.${encodeURIComponent(username)}&chat_id=neq.${id}`, {
                method: "PATCH",
                headers,
                body: JSON.stringify({ username: null })
            });
        }
        const res = await fetch(`${url}/rest/v1/telegram_users?on_conflict=chat_id`, {
            method: "POST",
            headers: { ...headers, Prefer: "resolution=merge-duplicates" },
            body: JSON.stringify({
                chat_id: id,
                username,
                first_name: from.first_name || null,
                last_name: from.last_name || null
            })
        });
        if (!res.ok) throw new Error(`Supabase ${res.status}`);

        const lines = [
            "quiz.dev botiga xush kelibsiz!",
            "Endi saytga qaytib, shularning birini yozing:",
            username ? `Username: @${from.username}` : null,
            `ID: ${id}`,
            "Kirish kodi shu yerga keladi."
        ].filter(Boolean);

        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: id, text: lines.join("\n") })
        });
    } catch (err) {
        console.error("Telegram webhook xatosi:", err.message);
        return reply(500); // Telegram keyinroq qayta yuboradi
    }
    return reply(200);
};
