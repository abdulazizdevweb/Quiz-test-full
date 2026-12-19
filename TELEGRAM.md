# Telegram orqali ro'yxatdan o'tish va kirish

## Foydalanuvchi uchun oqim
1. Saytda **Telegram orqali kirish** -> telefon raqam -> **Kodni olish**.
2. Telegram bot o'zi ochiladi. **Start** -> **📱 Kontaktni ulashish**.
   (Raqamni qo'lda yozib bo'lmaydi, faqat shu tugma. Boshqa odamning kontakti qabul qilinmaydi.)
3. Bot raqamni saytda yozilgan raqam bilan solishtiradi. Mos kelsa, botga 6 xonali kod keladi.
4. Kodni saytga yozing: kabinet ochiladi, ism Telegramdan olinadi.
5. **Keyingi kirishlarda** faqat raqamni yozasiz: bot sizni taniydi va kodni darhol yuboradi.

Saytda har bir kutish joyida holat ko'rinib turadi (Kutilmoqda..., Tekshirilmoqda..., Yuborildi).

## 1. Supabase (bir marta)
SQL Editor -> New query -> `supabase/telegram_phone_auth.sql` ni to'liq qo'ying -> **Run**.
(Qayta ishga tushirsa ham zarar yo'q. Eski `telegram_login.sql` va `telegram_phone.sql` endi kerak emas.)
Authentication -> Sign In / Providers -> **Email** yoqilgan bo'lsin (foydalanuvchiga xat yuborilmaydi).

## 2. Environment Variables (Vercel: Settings -> Environment Variables)
| Nomi | Qiymati |
|---|---|
| `TELEGRAM_BOT_TOKEN` | BotFather tokeni |
| `TELEGRAM_WEBHOOK_SECRET` | o'zingiz o'ylagan uzun matn |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase `service_role` / `secret` kalit |
| `ALLOWED_ORIGIN` | `https://quiz-test-full.vercel.app` (saytingiz manzili) |
| `AUTH_PEPPER` | uzun tasodifiy matn (ixtiyoriy, tavsiya etiladi) |

Kiritgandan keyin **Deployments -> Redeploy** qiling, aks holda eski qiymatlar ishlaydi.

## 3. Webhook'ni ulash (bir marta)
Brauzer manzil qatoriga yozing (`TOKEN`, `SAYT`, `SECRET` o'rniga o'zingiznikini):
```
https://api.telegram.org/botTOKEN/setWebhook?url=https://SAYT/api/telegram-webhook&secret_token=SECRET
```
`"ok":true` chiqsa tayyor. Tekshirish: `https://api.telegram.org/botTOKEN/getWebhookInfo` (`last_error_message` bo'sh bo'lsin).

Bitta botga bitta webhook ulanadi. Vercel va Netlify bir xil Supabase va bir xil kalitlar bilan ishlasa,
webhook qaysi birida turishi muhim emas: jarayon holati Supabase'da saqlanadi.

## Render (ixtiyoriy)
API'ni Vercel'da emas, Render'da ishlatmoqchi bo'lsangiz:
1. Render -> New -> **Blueprint** -> shu GitHub repo'ni tanlang (`render.yaml` tayyor).
2. 2-bo'limdagi o'zgaruvchilarni Render'da kiriting. `ALLOWED_ORIGIN` ga saytingiz manzilini yozing.
3. `js/config.js` da `API_BASE: "https://quiz-api.onrender.com"` (Render bergan manzil) deb yozing.
4. Webhook manzili: `https://quiz-api.onrender.com/api/telegram-webhook`.

Bepul Render tarifi 15 daqiqa harakatsizlikdan keyin uxlaydi, birinchi so'rov ~1 daqiqa kutadi.
Foydalanuvchi uchun shu sababli Vercel yoki pullik Render tavsiya etiladi.

## Sinash
Kompyuterda internetsiz: `node tools/test-telegram-auth.js` (Supabase va Telegram'siz butun oqimni tekshiradi).

## Muammo bo'lsa
- **"Telegram orqali kirish hozir ishlamayapti":** Environment Variables to'liq emas yoki Redeploy qilinmagan.
  Vercel -> Logs da `Sozlanmagan: ...` yozuvi chiqadi.
- **"Sayt manzili serverda ruxsat etilmagan":** `ALLOWED_ORIGIN` saytingiz manziliga aynan teng bo'lsin
  (`https://` bilan, oxirida `/` siz).
- **Bot javob bermayapti:** webhook ulanmagan yoki secret mos emas (`getWebhookInfo` ni oching).
- **Birinchi kirishda server xatosi:** Logda `email_address_invalid` ko'rinsa, `TELEGRAM_EMAIL_DOMAIN`
  o'zgaruvchisini yarating (qiymati haqiqiy domen, masalan `telegram.org`).

## Xavfsizlik
- Raqam faqat botdagi **kontakt tugmasi** orqali qabul qilinadi va kontakt aynan yuboruvchiniki ekani tekshiriladi.
- Kod 6 xonali, 5 daqiqa amal qiladi, 5 urinishdan keyin bloklanadi, bir marta ishlaydi. Bazada faqat hash turadi.
- Cheklovlar: bir raqamga 15 soniyada 1 so'rov va soatiga 8 ta, bir qurilmadan soatiga 30 ta, kod 45 soniyada 1 marta.
- Username va Chat ID bilan kirish olib tashlandi (ularni topish oson).
- Webhook faqat maxfiy sarlavhasi to'g'ri bo'lgan Telegram so'rovlarini qabul qiladi.
- `SUPABASE_SERVICE_ROLE_KEY` va bot tokeni faqat serverda turadi. `.env` GitHub'ga chiqmaydi.
