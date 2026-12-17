// Netlify funksiyasini Vercel'da ishlatadigan ko'prik.
module.exports = (handler) => async (req, res) => {
    try {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const headers = { ...req.headers };
        headers["x-nf-client-connection-ip"] =
            req.headers["x-real-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0];
        const out = await handler({
            httpMethod: req.method,
            headers,
            body: Buffer.concat(chunks).toString("utf8"),
            isBase64Encoded: false,
        });
        res.statusCode = out.statusCode || 200;
        for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
        res.end(out.body || "");
    } catch (error) {
        console.error(error);
        res.statusCode = 500;
        res.end("Server error");
    }
};
