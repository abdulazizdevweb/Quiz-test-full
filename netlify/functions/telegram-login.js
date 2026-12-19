// ESKIRGAN. Bu funksiya (username / Chat ID bilan kirish) xavfsizlik uchun o'chirilgan:
// username va ID oson topiladi, shuning uchun ular bilan kirish ruxsat etilmaydi.
// Hozir faqat telefon raqam + botga kontakt ulashish ishlaydi: telegram-auth.js
exports.handler = async () => ({
    statusCode: 410,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ok: false, error: "gone" })
});
