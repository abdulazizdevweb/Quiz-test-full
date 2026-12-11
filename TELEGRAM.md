# Telegram orqali kirishni yoqish

Telegram bot odamga **birinchi bo'lib yozolmaydi**. Foydalanuvchi bir marta botda
**Start** bosadi (saytdagi oynada botga havola bor), keyin username yoki ID yozadi.

## 1. Jadval
Supabase -> **SQL Editor -> New query** -> `supabase/telegram_login.sql` matnini qo'ying -> **Run**.

## 2. Email provider
Supabase -> **Authentication -> Sign In / Providers -> Email** yoqilgan bo'lsin
(odatda yoqilgan). Foydalanuvchiga email yuborilmaydi.

## 3. Netlify Environment variables
| Nomi | Qiymati |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase -> Project Settings -> API Keys: `service_role` yoki `secret` kalit |
| `TELEGRAM_WEBHOOK_SECRET` | o'zingiz o'ylagan uzun so'z (faqat A-Z, a-z, 0-9, `_`, `-`) |

`TELEGRAM_BOT_TOKEN` va `SUPABASE_URL` allaqachon bor.

**`service_role` / `secret` kalit juda maxfiy:** faqat Netlify'ga yozing, kodga yoki
`js/config.js` ga yozmang.

Keyin: **Deploys -> Trigger deploy -> Deploy site**.

## 4. Webhook'ni ulash (bir marta)
Brauzer manzil qatoriga yozing (`TOKEN`, `SAYT`, `SECRET` o'rniga o'zingiznikini):

```
https://api.telegram.org/botTOKEN/setWebhook?url=https://SAYT.netlify.app/.netlify/functions/telegram-webhook&secret_token=SECRET
```

`"ok":true` chiqsa tayyor.

## 5. Tekshirish
Sayt -> **Telegram orqali kirish** -> botni oching -> **Start** -> username yoki ID ->
Telegramga kelgan kodni saytga yozing.

Eslatma: Telegram hisobi telefon yoki Google hisobidan alohida hisob bo'ladi.

## Muammo bo'lsa
- **Birinchi kirishda "server xatosi" chiqsa:** Netlify -> Deploys -> Functions -> `telegram-auth` loglarini oching.
  Logda `email_address_invalid` yoki `admin/users` xatosi ko'rinsa, Netlify'da `TELEGRAM_EMAIL_DOMAIN`
  nomli o'zgaruvchi yarating (qiymati haqiqiy domen, masalan `telegram.org`), qayta deploy qiling.
  Bu manzilga hech qachon xat yuborilmaydi.
- **"Bot sizga yoza olmayapti":** foydalanuvchi botda hali **Start** bosmagan (yoki botni bloklagan).
- **Webhook ishlayaptimi:** `https://api.telegram.org/botTOKEN/getWebhookInfo` ni oching: `url` to'g'ri bo'lsin,
  `last_error_message` bo'sh bo'lsin.
