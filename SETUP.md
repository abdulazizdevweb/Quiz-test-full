# quiz.dev: loyihani sozlash

**Fayllar tuzilmasi** (papka nomlari aynan shunday, kichik harflar bilan):

```
quiz/
├── index.html
├── css/main.css
├── img/logo.svg
├── js/config.js        <- bu yerga Supabase URL va anon kalit yoziladi
├── js/i18n.js          <- interfeys matnlari (uz / ru / en)
├── js/questions.js     <- fanlar va savollar
├── js/auth.js
├── js/history.js       <- natijalar tarixi
├── js/main.js
├── netlify/functions/send-result.js
├── netlify/functions/send-sms-hook.js
├── supabase/quiz_results.sql
├── tools/sync-answer-key.js
├── netlify.toml
├── .gitignore
└── .env.example        <- faqat kompyuterda sinash uchun namuna
```

Sayt endi 3 ta tashqi xizmat bilan ishlaydi. Hammasi bepul boshlanadi (SMS bundan mustasno).

| Nima uchun | Xizmat |
|---|---|
| Foydalanuvchilar, parollar, Google, SMS kod tekshiruvi | **Supabase** |
| SMS yuborish (o'zbek raqamlariga) | **Eskiz** (eskiz.uz) |
| Natijani Telegram botga yuborish, Telegram orqali kirish | bot + **Vercel** (yoki Netlify / Render), qarang: TELEGRAM.md |

Parollar sizning kodingizda emas, Supabase serverida xavfsiz (hash qilingan) holda turadi.

---

## 1. Supabase loyihasini yaratish
1. supabase.com ga kiring (GitHub bilan kirsangiz bo'ladi) va **New project** bosing.
2. Nom bering (masalan `quiz`), ma'lumotlar bazasi uchun parol o'ylab toping (bu parolni saqlab qo'ying), Region: Frankfurt yoki yaqin joyni tanlang.
3. Loyiha tayyor bo'lguncha 1-2 daqiqa kuting.

Eslatma: bepul loyiha uzoq vaqt ishlatilmasa pauza qilinadi. Pauza bo'lsa, Supabase panelidan **Restore** bosing.

## 2. Kalitlarni joylash
Supabase: **Project Settings → API** (yoki **API Keys**) bo'limidan oling:
- **Project URL**
- **anon** (yoki **publishable**) kalit. Bu kalit ochiq bo'lishi mumkin, xavfsiz.

Ularni yozing:
1. `js/config.js` fayliga: `SUPABASE_URL` va `SUPABASE_ANON_KEY`.
2. Netlify'ga (4-bo'limdagi jadval bo'yicha): `SUPABASE_URL` va `SUPABASE_ANON_KEY`.

> `service_role` yoki `secret` kalitni hech qachon kodga yozmang va hech kimga bermang.

## 2b. Natijalar tarixi jadvali
Supabase: **SQL Editor → New query**. `supabase/quiz_results.sql` faylidagi hamma matnni qo'ying va **Run** bosing.

Bu qadam bajarilmasa ham sayt ishlaydi, lekin tarix faqat o'sha qurilmaning brauzerida saqlanadi.

Eslatma: tarix foydalanuvchining shaxsiy daftari. Uni brauzer yozadi, shuning uchun bilimdon foydalanuvchi o'z tarixiga soxta ball qo'shishi mumkin. Reyting yoki imtihon uchun ishlatmang. Telegramga boradigan ball esa serverda hisoblanadi.

## 3. Sayt manzillarini ruxsat etish
Supabase: **Authentication → URL Configuration**
- **Site URL**: `https://quiz-2-1buf.netlify.app` (o'zingizning Netlify manzilingiz)
- **Redirect URLs** ga qo'shing:
  - `https://quiz-2-1buf.netlify.app/**`
  - `http://127.0.0.1:5500/**` (VS Code Live Server uchun)

Bu Google orqali kirgandan keyin saytga qaytish uchun kerak.

## 4. Telefon orqali kirishni yoqish
Supabase: **Authentication → Sign In / Providers → Phone**
1. **Enable Phone provider** ni yoqing.
2. **Enable phone confirmations** (telefonni SMS kod bilan tasdiqlash) yoqilgan tursin.
3. Parol uzunligini 8 qiling (**Minimum password length**, Sign In / Providers sahifasida yoki Policies bo'limida).

### Pulsiz sinab ko'rish (test raqami)
Phone sozlamalarida **Test Phone Numbers and OTPs** maydoni bor. Unga o'zingizning raqamingizni qat'iy kod bilan yozing (Supabase ko'rsatgan `raqam=kod` formatida, masalan `998901234567=123456`). Bu raqamga SMS yuborilmaydi, kod har doim shu bo'ladi. Ro'yxatdan o'tish va parolni tiklashni shu bilan sinab ko'ring.

Saytni odamlarga bergan paytda test raqamlarini o'chirib qo'ying.

## 5. Google orqali kirish
**Google Cloud tomoni** (console.cloud.google.com):
1. Yangi loyiha yarating.
2. **APIs & Services → OAuth consent screen**: User type **External**, ilova nomi va o'zingizning emailingizni kiriting, saqlang.
3. Shu sahifada **Publish app** bosing. Aks holda faqat "Test users" ro'yxatidagilar kira oladi.
4. **Credentials → Create credentials → OAuth client ID → Web application**.
5. **Authorized redirect URIs** ga Supabase callback manzilini qo'shing. U Supabase'da **Authentication → Sign In / Providers → Google** sahifasida ko'rsatilgan (`https://XXXX.supabase.co/auth/v1/callback` ko'rinishida).
6. **Client ID** va **Client secret** ni nusxalang.

**Supabase tomoni:** **Authentication → Sign In / Providers → Google** ni yoqing va Client ID bilan Client secret ni qo'ying.

## 6. SMS yuborish (Eskiz)
Haqiqiy SMS uchun provayder kerak. Supabase o'zi yuborolmaydi, shuning uchun o'zbek provayderi Eskiz ulanadi (`send-sms-hook.js` funksiyasi).

1. eskiz.uz da ro'yxatdan o'ting va hisobingizni to'ldiring.
2. Eskiz SMS matnlarini oldindan tasdiqlaydi. O'zingizning matningizni (masalan `Tasdiqlash kodi: {code}`) Eskiz'da shablon sifatida tasdiqlating. Aniq talablarni Eskiz yordamidan so'rang.
3. Saytni Netlify'ga deploy qiling, funksiya manzili: `https://SAYTINGIZ.netlify.app/.netlify/functions/send-sms-hook`
4. Supabase: **Authentication → Hooks → Send SMS hook → HTTPS** turini tanlang va yuqoridagi manzilni yozing. **Generate secret** bosib, chiqqan `v1,whsec_...` qiymatni nusxalang.
5. Netlify'ga yozing: `SEND_SMS_HOOK_SECRET` (shu qiymat), `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, kerak bo'lsa `ESKIZ_MESSAGE`.

Hook yoqilgach, Supabase'ning o'z SMS provayderi ishlatilmaydi. Funksiya faqat `+998` raqamlariga yuboradi.

Agar Phone sozlamalarida provayder maydonlari majburiy bo'lib saqlashga ruxsat bermasa, avval hook'ni ulang.

## 7. Netlify Environment variables (hammasi)
**Site configuration → Environment variables**

| Nomi | Qiymati |
|---|---|
| `TELEGRAM_BOT_TOKEN` | BotFather tokeni |
| `TELEGRAM_CHAT_ID` | natija keladigan chat ID |
| `SUPABASE_URL` | Supabase Project URL |
| `SUPABASE_ANON_KEY` | Supabase anon/publishable kalit |
| `ALLOWED_ORIGIN` | `https://quiz-2-1buf.netlify.app` (ixtiyoriy) |
| `SEND_SMS_HOOK_SECRET` | Supabase hook secret |
| `ESKIZ_EMAIL` | Eskiz email |
| `ESKIZ_PASSWORD` | Eskiz parol |

Kiritgach: **Deploys → Trigger deploy → Deploy site**.

## 8. Tekshirish
1. Saytni oching, **Ro'yxatdan o'tish**: ism, familiya, telefon, parol → SMS kod → testga kirasiz.
2. **Chiqish**, so'ng **Kirish** (telefon + parol).
3. **Parolni unutdingizmi?** → telefon → SMS kod → yangi parol → yangi parol bilan kirish.
4. **Google orqali kirish**.
5. Fan kartasini tanlab testni yeching va **Telegram botga yuborish** ni bosing: xabarda ism, telefon (yoki email) va fan bo'ladi.
6. **Tarix** da natija sana bilan chiqadi.
7. **Sozlamalar** da til va mavzuni, o'ng yuqoridagi **Profil** da nik nom va parolni o'zgartirib ko'ring.

## Xavfsizlik va xarajat
- SMS pullik. Supabase: **Authentication → Rate Limits** da soatiga yuboriladigan SMS sonini kamaytiring.
- Bitta odam telefon va Google bilan alohida ikkita hisob ochishi mumkin, ular bir-biriga bog'lanmaydi.
- Savol yoki to'g'ri javobni `js/questions.js` da o'zgartirsangiz, `node tools/sync-answer-key.js` ni ishga tushiring.

## 9. Kompyuterda sinash (ixtiyoriy)
Oddiy Live Server Netlify funksiyalarini ishga tushirmaydi. Natijani Telegramga yuborishni joylashdan oldin sinash uchun:

1. `.env.example` ni `.env` deb nusxalang va qiymatlarni to'ldiring.
2. Node.js o'rnatilgan bo'lsin, terminalda: `npm install -g netlify-cli`
3. Loyiha papkasida: `netlify dev --offline`
4. Brauzerda `http://localhost:8888` ni oching (5500 emas).

Supabase **Redirect URLs** ichiga `http://localhost:8888/**` ni ham qo'shing, aks holda Google orqali kirgandan keyin saytga qaytib bo'lmaydi.
