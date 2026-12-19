// ============================================================
//  TILLAR: O'zbekcha, Ruscha, Inglizcha (faqat interfeys)
// ============================================================
//  Har bir qator:  "kalit": [o'zbekcha, ruscha, inglizcha]
//  HTML'da:  data-i18n="kalit"          -> matn
//            data-i18n-ph="kalit"       -> placeholder
//            data-i18n-aria="kalit"     -> aria-label
//  JS'da:    I18n.t("kalit", { nom: qiymat })   ({nom} o'rniga qo'yiladi)
//  Savollar matni js/questions.js ichida (hozircha o'zbek tilida).
// ============================================================
(function () {
    "use strict";

    const LANGS = ["uz", "ru", "en"];
    const SETTINGS_KEY = "quizdev:settings";

    const D = {
        "meta.title": ["quiz.dev | Bilimingizni sinab ko'ring", "quiz.dev | Проверьте свои знания", "quiz.dev | Test your knowledge"],

        // ----- Umumiy -----
        "boot.text": ["Yuklanmoqda...", "Загрузка...", "Loading..."],
        "boot.fail": ["Yuklanmadi. Internetni tekshirib, sahifani yangilang.", "Не загрузилось. Проверьте интернет и обновите страницу.", "Failed to load. Check your connection and reload the page."],
        "nav.label": ["Asosiy menyu", "Главное меню", "Main menu"],
        "nav.tests": ["Testlar", "Тесты", "Tests"],
        "nav.history": ["Tarix", "История", "History"],
        "nav.settings": ["Sozlamalar", "Настройки", "Settings"],
        "top.login": ["Kirish", "Войти", "Log in"],
        "top.register": ["Ro'yxatdan o'tish", "Регистрация", "Sign up"],
        "top.theme": ["Mavzuni almashtirish", "Сменить тему", "Switch theme"],
        "top.lang": ["Til", "Язык", "Language"],
        "menu.account": ["Hisob menyusi", "Меню аккаунта", "Account menu"],
        "menu.profile": ["Profil", "Профиль", "Profile"],
        "menu.logout": ["Chiqish", "Выйти", "Log out"],
        "user.fallback": ["Foydalanuvchi", "Пользователь", "User"],
        "common.show": ["Ko'rsat", "Показать", "Show"],
        "common.hide": ["Yashir", "Скрыть", "Hide"],
        "common.dash": ["-", "-", "-"],
        "time.min": ["{m} daq {s} s", "{m} мин {s} с", "{m} min {s} s"],
        "time.sec": ["{s} s", "{s} с", "{s} s"],
        "stat.count": ["Yechilgan testlar", "Пройдено тестов", "Quizzes taken"],
        "stat.avg": ["O'rtacha natija", "Средний результат", "Average score"],
        "stat.best": ["Eng yaxshi natija", "Лучший результат", "Best score"],
        "stat.time": ["Jami vaqt", "Всего времени", "Total time"],

        // ----- Bosh sahifa (onboarding) -----
        "land.title": [
            "Bilimingizni sinab ko'ring: HTML, CSS, JavaScript va Python",
            "Проверьте знания: HTML, CSS, JavaScript и Python",
            "Test what you know: HTML, CSS, JavaScript and Python"
        ],
        "land.lead": ["Veb-dasturlash asoslari bo'yicha qisqa testlar. Fanni tanlang, savollarga javob bering va xatolaringizni ko'ring.", "Короткие тесты по основам веб-разработки. Выберите предмет, ответьте на вопросы и посмотрите свои ошибки.", "Short quizzes on web development basics. Pick a subject, answer the questions and see your mistakes."],
        "land.cta.start": ["Bepul boshlash", "Начать бесплатно", "Start for free"],
        "land.cta.login": ["Hisobim bor", "У меня есть аккаунт", "I have an account"],
        "land.note": [
            "Telefon raqam yoki Google hisobi bilan kirasiz.",
            "Вход по номеру телефона или через Google.",
            "Sign in with your phone number or Google."
        ],
        "land.fact.subjects": ["fan", "предметов", "subjects"],
        "land.fact.questions": ["savol", "вопросов", "questions"],
        "land.fact.langs": ["til", "языка", "languages"],
        "land.mock.q": ["Sahifaga rasm qo'yish uchun qaysi teg ishlatiladi?", "Какой тег вставляет изображение?", "Which tag inserts an image?"],
        "land.subjects.title": ["Qaysi fanlar bor", "Какие есть предметы", "Available subjects"],
        "land.subjects.lead": [
            "Har bir fanda 10 ta savol.",
            "В каждом предмете 10 вопросов.",
            "Each subject has 10 questions."
        ],
        "land.how.title": ["Qanday ishlaydi", "Как это работает", "How it works"],
        "land.how.1.t": ["Hisob oching", "Создайте аккаунт", "Create an account"],
        "land.how.1.d": [
            "Ism, telefon raqam va parol yoki Google orqali.",
            "Имя, номер телефона и пароль или вход через Google.",
            "Use your name, phone number and password, or Google."
        ],
        "land.how.2.t": ["Fanni tanlang", "Выберите предмет", "Pick a subject"],
        "land.how.2.d": [
            "Boshqaruv panelida kerakli fan kartasini bosing.",
            "На панели нажмите карточку нужного предмета.",
            "Click the card of the subject you want on your dashboard."
        ],
        "land.how.3.t": ["Natijani ko'ring", "Смотрите результат", "See your result"],
        "land.how.3.d": [
            "Ball, vaqt va xatolar tahlili tarixda saqlanadi.",
            "Балл, время и разбор ошибок сохраняются в истории.",
            "Your score, time and a breakdown of mistakes are saved to your history."
        ],
        "land.feat.title": ["Nimalar bor", "Что внутри", "What's inside"],
        "land.feat.1.t": ["Javoblar tahlili", "Разбор ответов", "Answer review"],
        "land.feat.1.d": [
            "Test oxirida har bir savol bo'yicha to'g'ri javob va sizning tanlovingiz ko'rsatiladi.",
            "В конце теста видно правильный ответ и ваш выбор по каждому вопросу.",
            "After each quiz you see the correct answer and your choice for every question."
        ],
        "land.feat.2.t": ["Vaqt hisobi", "Учёт времени", "Time tracking"],
        "land.feat.2.d": [
            "Har bir savolga sarflangan vaqt alohida hisoblanadi.",
            "Время на каждый вопрос считается отдельно.",
            "Time spent on each question is tracked separately."
        ],
        "land.feat.3.t": ["Natijalar tarixi", "История результатов", "Results history"],
        "land.feat.3.d": [
            "Barcha urinishlar sana bilan saqlanadi, o'sishingizni kuzatib borasiz.",
            "Все попытки сохраняются с датой, так что вы видите свой прогресс.",
            "Every attempt is saved with its date so you can follow your progress."
        ],
        "land.feat.4.t": ["Qulay sozlamalar", "Удобные настройки", "Comfortable settings"],
        "land.feat.4.d": [
            "Uch til, tungi va kunduzgi mavzu, matn o'lchami.",
            "Три языка, тёмная и светлая тема, размер текста.",
            "Three languages, dark and light mode, text size."
        ],
        "land.faq.title": ["Ko'p so'raladigan savollar", "Частые вопросы", "Questions"],
        "land.faq.1.q": ["Natijalarim qayerda saqlanadi?", "Где хранятся мои результаты?", "Where are my results stored?"],
        "land.faq.1.a": [
            "Hisobingizga bog'langan holda onlayn saqlanadi, shuning uchun istalgan qurilmadan kirib tarixni ko'rishingiz mumkin.",
            "Они привязаны к вашему аккаунту и хранятся онлайн, поэтому историю можно открыть с любого устройства.",
            "They are tied to your account and stored online, so you can open your history from any device."
        ],
        "land.faq.2.q": ["Parolim xavfsizmi?", "Мой пароль в безопасности?", "Is my password safe?"],
        "land.faq.2.a": [
            "Parol saytning kodida saqlanmaydi: u shifrlangan holda Supabase serverida turadi.",
            "Пароль не хранится в коде сайта: он лежит в зашифрованном виде на сервере Supabase.",
            "Your password is never kept in the site code: it is stored hashed on the Supabase server."
        ],
        "land.faq.3.q": ["Savollar tartibi har safar bir xilmi?", "Порядок вопросов всегда одинаковый?", "Is the question order always the same?"],
        "land.faq.3.a": [
            "Yo'q, savollar har safar aralashtiriladi. Buni sozlamalarda o'chirib qo'yish mumkin.",
            "Нет, вопросы каждый раз перемешиваются. Это можно отключить в настройках.",
            "No, questions are shuffled every time. You can turn this off in settings."
        ],
        "land.faq.4.q": ["Testlar qaysi tilda?", "На каком языке тесты?", "What language are the quizzes in?"],
        "land.faq.4.a": [
            "Savollar hozircha o'zbek tilida. Interfeysni o'zbek, rus yoki ingliz tiliga o'tkazish mumkin.",
            "Пока вопросы на узбекском. Интерфейс можно переключить на узбекский, русский или английский.",
            "Questions are currently in Uzbek. The interface can be switched between Uzbek, Russian and English."
        ],
        "land.final.title": ["Birinchi testni hozir yeching", "Пройдите первый тест прямо сейчас", "Take your first quiz now"],
        "land.final.d": ["Hisob ochish bir daqiqa oladi.", "Регистрация занимает минуту.", "Creating an account takes a minute."],
        "land.footer": [
            "quiz.dev. Veb-dasturlash asoslari testlari.",
            "quiz.dev. Тесты по основам веб-разработки.",
            "quiz.dev. Quizzes on web development basics."
        ],

        // ----- Kirish / ro'yxatdan o'tish -----
        "auth.home": ["Bosh sahifaga qaytish", "На главную", "Back to home"],
        "auth.title.login": ["Hisobga kirish", "Вход в аккаунт", "Log in"],
        "auth.sub.login": ["Telefon raqam va parolingiz bilan kiring.", "Войдите по номеру телефона и паролю.", "Log in with your phone number and password."],
        "auth.title.register": ["Yangi hisob yaratish", "Создание аккаунта", "Create an account"],
        "auth.sub.register": [
            "Ma'lumotlaringizni kiriting. Telefon raqamingizga SMS kod yuboriladi.",
            "Введите свои данные. На номер телефона придёт SMS-код.",
            "Enter your details. We will text a code to your phone number."
        ],
        "auth.title.verify": ["Telefonni tasdiqlash", "Подтверждение телефона", "Verify your phone"],
        "auth.sub.verify": [
            "Raqam sizniki ekanini SMS kod bilan tasdiqlaymiz.",
            "Подтвердим, что номер ваш, с помощью SMS-кода.",
            "We confirm the number is yours with an SMS code."
        ],
        "auth.title.forgot": ["Parolni tiklash", "Восстановление пароля", "Reset password"],
        "auth.sub.forgot": [
            "Ro'yxatdan o'tgan telefon raqamingizni yozing, SMS kod yuboramiz.",
            "Укажите номер телефона из регистрации, мы отправим SMS-код.",
            "Enter your registered phone number and we will text you a code."
        ],
        "auth.title.reset": ["Yangi parol o'rnatish", "Новый пароль", "Set a new password"],
        "auth.sub.reset": [
            "SMS kodni kiriting va yangi parol o'ylab toping.",
            "Введите SMS-код и придумайте новый пароль.",
            "Enter the SMS code and choose a new password."
        ],
        "f.phone": ["Telefon raqam", "Номер телефона", "Phone number"],
        "f.password": ["Parol", "Пароль", "Password"],
        "f.first": ["Ism", "Имя", "First name"],
        "f.last": ["Familiya", "Фамилия", "Last name"],
        "f.password2": ["Parolni takrorlang", "Повторите пароль", "Repeat password"],
        "f.newpass": ["Yangi parol", "Новый пароль", "New password"],
        "f.newpass2": ["Yangi parolni takrorlang", "Повторите новый пароль", "Repeat new password"],
        "f.sms": ["SMS kod", "SMS-код", "SMS code"],
        "ph.password": ["Parolingiz", "Ваш пароль", "Your password"],
        "ph.first": ["Ismingiz", "Ваше имя", "Your first name"],
        "ph.last": ["Familiyangiz", "Ваша фамилия", "Your last name"],
        "ph.min8": ["Kamida 8 ta belgi", "Минимум 8 символов", "At least 8 characters"],
        "ph.repeat": ["Parolni qayta yozing", "Введите пароль ещё раз", "Type the password again"],
        "auth.hint.pass": [
            "Kamida 8 ta belgi, ichida harf va raqam bo'lsin.",
            "Не меньше 8 символов, с буквой и цифрой.",
            "At least 8 characters, including a letter and a digit."
        ],
        "auth.forgot.link": ["Parolni unutdingizmi?", "Забыли пароль?", "Forgot your password?"],
        "auth.verify.btn": ["Tasdiqlash", "Подтвердить", "Verify"],
        "auth.resend": ["Kodni qayta yuborish", "Отправить код снова", "Resend code"],
        "auth.back": ["Orqaga", "Назад", "Back"],
        "auth.forgot.btn": ["SMS kod yuborish", "Отправить SMS-код", "Send SMS code"],
        "auth.forgot.back": ["Kirishga qaytish", "Вернуться ко входу", "Back to log in"],
        "auth.reset.btn": ["Parolni o'zgartirish", "Изменить пароль", "Change password"],
        "auth.cancel": ["Bekor qilish", "Отменить", "Cancel"],
        "auth.or": ["yoki", "или", "or"],
        "auth.google": ["Google orqali kirish", "Войти через Google", "Continue with Google"],
        "auth.busy.send": ["Yuborilmoqda...", "Отправка...", "Sending..."],
        "auth.busy.login": ["Kirilmoqda...", "Входим...", "Logging in..."],
        "auth.busy.verify": ["Tekshirilmoqda...", "Проверяем...", "Checking..."],
        "auth.busy.reset": ["O'zgartirilmoqda...", "Меняем...", "Changing..."],
        "auth.busy.google": ["Google ochilmoqda...", "Открываем Google...", "Opening Google..."],
        "auth.e.first": ["Ismni to'g'ri yozing (faqat harflar, kamida 2 ta).", "Введите имя правильно (только буквы, минимум 2).", "Enter a valid first name (letters only, at least 2)."],
        "auth.e.last": ["Familiyani to'g'ri yozing (faqat harflar, kamida 2 ta).", "Введите фамилию правильно (только буквы, минимум 2).", "Enter a valid last name (letters only, at least 2)."],
        "auth.e.phone": [
            "Telefon raqamni to'liq yozing (9 ta raqam, masalan 90 123 45 67).",
            "Введите номер полностью (9 цифр, например 90 123 45 67).",
            "Enter the full number (9 digits, for example 90 123 45 67)."
        ],
        "auth.e.passmin": ["Parol kamida 8 ta belgidan iborat bo'lsin.", "Пароль должен быть не короче 8 символов.", "The password must be at least 8 characters."],
        "auth.e.passmax": ["Parol 72 ta belgidan oshmasin.", "Пароль не должен быть длиннее 72 символов.", "The password must not exceed 72 characters."],
        "auth.e.passmix": ["Parolda kamida bitta harf va bitta raqam bo'lsin.", "В пароле нужна хотя бы одна буква и одна цифра.", "The password needs at least one letter and one digit."],
        "auth.e.mismatch": ["Parollar bir xil emas.", "Пароли не совпадают.", "The passwords do not match."],
        "auth.e.code": ["6 xonali SMS kodni kiriting.", "Введите 6-значный SMS-код.", "Enter the 6-digit SMS code."],
        "auth.e.nopass": ["Parolni yozing.", "Введите пароль.", "Enter your password."],
        "auth.sent.verify": ["{phone} raqamiga SMS kod yuborildi. Kodni kiriting.", "SMS-код отправлен на {phone}. Введите его.", "An SMS code was sent to {phone}. Enter it below."],
        "auth.unverified": ["{phone} raqami hali tasdiqlanmagan. SMS kod yubordik.", "Номер {phone} ещё не подтверждён. Мы отправили SMS-код.", "{phone} is not verified yet. We sent an SMS code."],
        "auth.reset.sent": ["Agar {phone} raqami ro'yxatdan o'tgan bo'lsa, SMS kod yuborildi.", "Если номер {phone} зарегистрирован, SMS-код отправлен.", "If {phone} is registered, an SMS code has been sent."],
        "auth.reset.done": ["Parol o'zgartirildi. Yangi parol bilan kiring.", "Пароль изменён. Войдите с новым паролем.", "Password changed. Log in with the new password."],
        "auth.newcode": ["Yangi kod yuborildi.", "Новый код отправлен.", "A new code was sent."],
        "auth.loggedout": ["Tizimdan chiqdingiz.", "Вы вышли из системы.", "You have logged out."],
        "auth.google.err": ["Google orqali kirib bo'lmadi: {msg}", "Не удалось войти через Google: {msg}", "Could not sign in with Google: {msg}"],
        "auth.noconfig": [
            "Sozlama kiritilmagan: js/config.js ichiga Supabase URL va kalitni yozing.",
            "Настройки не заданы: впишите URL и ключ Supabase в js/config.js.",
            "Not configured: add the Supabase URL and key to js/config.js."
        ],
        "auth.nosdk": [
            "Supabase kutubxonasi yuklanmadi. Internetni tekshirib, sahifani yangilang.",
            "Библиотека Supabase не загрузилась. Проверьте интернет и обновите страницу.",
            "The Supabase library did not load. Check your connection and reload."
        ],
        "err.creds": ["Telefon raqam yoki parol noto'g'ri.", "Неверный номер телефона или пароль.", "Wrong phone number or password."],
        "err.exists": [
            "Bu telefon raqam allaqachon ro'yxatdan o'tgan. \"Kirish\" bo'limidan foydalaning.",
            "Этот номер уже зарегистрирован. Используйте вкладку «Войти».",
            "This phone number is already registered. Use the log in tab."
        ],
        "err.code": ["Kod noto'g'ri yoki muddati tugagan.", "Код неверный или просрочен.", "The code is wrong or has expired."],
        "err.rate": ["Juda ko'p urinish bo'ldi. Bir ozdan keyin qayta urinib ko'ring.", "Слишком много попыток. Повторите чуть позже.", "Too many attempts. Please try again in a moment."],
        "err.same": ["Yangi parol eskisidan farq qilishi kerak.", "Новый пароль должен отличаться от старого.", "The new password must differ from the old one."],
        "err.weak": ["Parol juda qisqa yoki oddiy. Kuchliroq parol tanlang.", "Пароль слишком короткий или простой. Выберите надёжнее.", "The password is too short or too simple. Choose a stronger one."],
        "err.phoneoff": ["Telefon orqali kirish serverda yoqilmagan (Supabase sozlamasini tekshiring).", "Вход по телефону не включён на сервере (проверьте настройки Supabase).", "Phone sign-in is turned off on the server (check the Supabase settings)."],
        "err.network": ["Internetga ulanib bo'lmadi. Aloqani tekshiring.", "Нет подключения к интернету. Проверьте связь.", "Could not reach the internet. Check your connection."],
        "err.sms": ["SMS yuborib bo'lmadi. Keyinroq qayta urinib ko'ring.", "Не удалось отправить SMS. Попробуйте позже.", "Could not send the SMS. Please try again later."],
        "err.generic": ["Nimadir xato ketdi. Qayta urinib ko'ring.", "Что-то пошло не так. Попробуйте ещё раз.", "Something went wrong. Please try again."],
        "err.unknown": ["noma'lum xato", "неизвестная ошибка", "unknown error"],

        // ----- Telegram orqali kirish -----
        "auth.telegram": ["Telegram orqali kirish", "Войти через Telegram", "Continue with Telegram"],
        "auth.title.telegram": ["Telegram orqali kirish", "Вход через Telegram", "Log in with Telegram"],
        "auth.sub.telegram": ["Telegramga ulangan telefon raqamingizni yozing. Kod botga keladi.", "Введите номер телефона, привязанный к Telegram. Код придёт в бота.", "Enter the phone number linked to Telegram. The code arrives in the bot."],
        "auth.title.tgcode": ["Telegramda tasdiqlang", "Подтвердите в Telegram", "Confirm in Telegram"],
        "auth.sub.tgcode": ["Botdagi qadamlarni bajaring, kod shu yerga yoziladi.", "Выполните шаги в боте, затем введите код здесь.", "Follow the steps in the bot, then enter the code here."],
        "tg.start": ["Birinchi marta bo'lsa, avval botda Start tugmasini bosing.", "В первый раз сначала нажмите Start в боте.", "First time? Press Start in the bot first."],
        "tg.open": ["Botni ochish: @{bot}", "Открыть бота: @{bot}", "Open the bot: @{bot}"],
        "tg.who": ["Telegram username yoki ID", "Username или ID в Telegram", "Telegram username or ID"],
        "tg.send": ["Kodni olish", "Получить код", "Get code"],
        "tg.code": ["Botdan kelgan 6 xonali kod", "6-значный код из бота", "6-digit code from the bot"],
        "tg.sent": ["Kod botga yuborildi. Uni shu yerga yozing.", "Код отправлен в бота. Введите его здесь.", "The code was sent to the bot. Enter it here."],
        "tg.e.who": ["Username (masalan @ali_dev) yoki raqamli ID yozing.", "Введите username (например @ali_dev) или числовой ID.", "Enter a username (like @ali_dev) or a numeric ID."],
        "tg.e.start": ["Bot sizga yoza olmayapti. Avval botni ochib, Start bosing.", "Бот не может вам написать. Откройте бота и нажмите Start.", "The bot cannot message you. Open the bot and press Start."],
        "tg.e.server": ["Telegram orqali kirish hozir ishlamayapti. Keyinroq urinib ko'ring.", "Вход через Telegram сейчас не работает. Попробуйте позже.", "Telegram sign-in is not available right now. Try again later."],
        "tg.intro.title": ["Parolsiz va xavfsiz kirish", "Вход без пароля и безопасно", "Passwordless and secure sign-in"],
        "tg.intro.text": ["Raqamingiz botda kontakt orqali tasdiqlanadi. Ism va boshqa ma'lumotlar Telegramdan olinadi.", "Номер подтверждается в боте через контакт. Имя и другие данные берутся из Telegram.", "Your number is confirmed in the bot via contact. Your name and details come from Telegram."],
        "tg.phone": ["Telegramga ulangan telefon raqam", "Номер телефона, привязанный к Telegram", "Phone number linked to Telegram"],
        "tg.phone.hint": ["Raqam botda «Kontaktni ulashish» tugmasi bilan tekshiriladi.", "Номер проверяется в боте кнопкой «Поделиться контактом».", "The number is checked in the bot with the “Share contact” button."],
        "tg.busy.start": ["Tayyorlanmoqda...", "Готовим...", "Preparing..."],
        "tg.busy.verify": ["Tekshirilmoqda...", "Проверяем...", "Checking..."],
        "tg.busy.collect": ["Ma'lumotlar Telegramdan yig'ilmoqda...", "Собираем данные из Telegram...", "Collecting your details from Telegram..."],
        "tg.busy.enter": ["Kabinetingiz ochilmoqda...", "Открываем ваш кабинет...", "Opening your account..."],
        "tg.s1": ["Botni oching va Start bosing", "Откройте бота и нажмите Start", "Open the bot and press Start"],
        "tg.s2": ["Botda «Kontaktni ulashish» tugmasini bosing", "В боте нажмите «Поделиться контактом»", "In the bot, press “Share contact”"],
        "tg.s3": ["Raqam saytdagi raqam bilan solishtiriladi", "Номер сверяется с номером на сайте", "Your number is matched with the one on the site"],
        "tg.s4": ["Kod botga yuboriladi", "Код отправляется в бота", "The code is sent to the bot"],
        "tg.st.wait": ["Kutilmoqda...", "Ожидание...", "Waiting..."],
        "tg.st.check": ["Tekshirilmoqda...", "Проверяем...", "Checking..."],
        "tg.st.done": ["Tayyor", "Готово", "Done"],
        "tg.st.sent": ["Yuborildi", "Отправлено", "Sent"],
        "tg.st.fail": ["Bajarilmadi", "Не получилось", "Failed"],
        "tg.openbot": ["Telegram botni ochish", "Открыть Telegram-бота", "Open the Telegram bot"],
        "tg.known": ["Telegram hisobingiz tanildi. Kod botga yuborildi: botni ochib, kodni shu yerga yozing.", "Ваш аккаунт Telegram узнан. Код отправлен в бота: откройте его и введите код здесь.", "We recognised your Telegram account. The code was sent to the bot: open it and enter the code here."],
        "tg.slow": ["Hali ham kutilmoqda. Telegram ochilmagan bo'lsa, pastdagi tugmani bosing, so'ng botda tugmani bosing.", "Всё ещё ждём. Если Telegram не открылся, нажмите кнопку ниже, затем нажмите кнопку в боте.", "Still waiting. If Telegram did not open, press the button below, then press the button in the bot."],
        "tg.offline": ["Aloqa uzildi, qayta ulanmoqda...", "Связь прервалась, подключаемся снова...", "Connection lost, reconnecting..."],
        "tg.resent": ["Yangi kod botga yuborildi.", "Новый код отправлен в бота.", "A new code was sent to the bot."],
        "tg.e.phone": ["Raqamni to'liq yozing: +998 dan keyin 9 ta raqam.", "Введите номер полностью: 9 цифр после +998.", "Enter the full number: 9 digits after +998."],
        "tg.e.wait": ["Biroz kuting va qayta urinib ko'ring.", "Немного подождите и повторите.", "Please wait a moment and try again."],
        "tg.e.expired": ["Vaqt tugadi. Qaytadan «Kodni olish» ni bosing.", "Время вышло. Нажмите «Получить код» ещё раз.", "Time ran out. Press “Get code” again."],
        "tg.e.mismatch": ["Botga ulashilgan raqam siz yozgan raqamga mos kelmadi. Raqamni tekshirib, qayta urinib ko'ring.", "Номер из бота не совпал с введённым. Проверьте номер и попробуйте снова.", "The number shared in the bot did not match the one you entered. Check it and try again."],
        "tg.e.send": ["Botga kod yuborib bo'lmadi. Botni ochib Start bosing, so'ng yana urinib ko'ring.", "Не удалось отправить код в бота. Откройте бота, нажмите Start и повторите.", "Could not send the code to the bot. Open the bot, press Start and try again."],
        "tg.e.codeleft": ["Kod noto'g'ri. Qolgan urinish: {n}.", "Код неверный. Осталось попыток: {n}.", "Wrong code. Attempts left: {n}."],
        "tg.e.origin": ["Sayt manzili serverda ruxsat etilmagan (ALLOWED_ORIGIN). Sayt egasiga xabar bering.", "Адрес сайта не разрешён на сервере (ALLOWED_ORIGIN). Сообщите владельцу сайта.", "This site address is not allowed on the server (ALLOWED_ORIGIN). Tell the site owner."],
        "prof.method.telegram": ["Telegram", "Telegram", "Telegram"],
        "prof.pass.telegram": ["Siz Telegram orqali kirgansiz, bu hisobda parol yo'q.", "Вы вошли через Telegram, у этого аккаунта нет пароля.", "You signed in with Telegram, so this account has no password."],

        // ----- Boshqaruv paneli -----
        "dash.hello": ["Salom, {name}", "Привет, {name}", "Hi, {name}"],
        "dash.sub": ["Qaysi fandan test yechamiz?", "По какому предмету пройдём тест?", "Which subject do you want to practise?"],
        "card.questions": ["{n} ta savol", "Вопросов: {n}", "{n} questions"],
        "card.last": ["Oxirgi: {p}%", "Последний: {p}%", "Last: {p}%"],
        "card.none": ["Hali yechilmagan", "Ещё не проходили", "Not taken yet"],
        "card.start": ["Boshlash", "Начать", "Start"],

        // ----- Test -----
        "quiz.exit": ["Testdan chiqish", "Выйти из теста", "Leave quiz"],
        "quiz.exit.confirm": [
            "Testdan chiqsangiz, javoblaringiz saqlanmaydi. Chiqasizmi?",
            "Если выйти, ответы не сохранятся. Выйти?",
            "If you leave, your answers will not be saved. Leave the quiz?"
        ],
        "quiz.next": ["Keyingisi", "Далее", "Next"],
        "quiz.pick": ["Davom etish uchun javobni tanlang.", "Выберите ответ, чтобы продолжить.", "Pick an answer to continue."],
        "quiz.finish": ["Yakunlash", "Завершить", "Finish"],

        // ----- Natija -----
        "res.title": ["Test yakunlandi", "Тест завершён", "Quiz complete"],
        "res.correct": ["To'g'ri javoblar", "Правильные ответы", "Correct answers"],
        "res.score": ["Natija", "Результат", "Score"],
        "res.time": ["Umumiy vaqt", "Общее время", "Total time"],
        "res.verdict.high": ["Ajoyib natija! Bu fandan bilimingiz yuqori.", "Отличный результат! Вы хорошо знаете этот предмет.", "Excellent! You know this subject well."],
        "res.verdict.mid": ["Yaxshi natija. Xato qilgan savollarni qayta ko'rib chiqing.", "Хороший результат. Повторите вопросы, в которых ошиблись.", "Good result. Review the questions you got wrong."],
        "res.verdict.low": ["Hali o'rganadigan narsalar bor. Tahlilni ko'rib chiqing va qayta urinib ko'ring.", "Есть над чем поработать. Изучите разбор и попробуйте снова.", "There is room to grow. Read the review and try again."],
        "res.review": ["Javoblar tahlili", "Разбор ответов", "Answer review"],
        "res.saving": ["Natija tarixga saqlanmoqda...", "Результат сохраняется в историю...", "Saving the result to your history..."],
        "res.saved": ["Natija tarixga saqlandi.", "Результат сохранён в истории.", "Result saved to your history."],
        "res.saved.local": [
            "Natija faqat shu qurilmada saqlandi (onlayn tarix jadvali sozlanmagan).",
            "Результат сохранён только на этом устройстве (онлайн-таблица истории не настроена).",
            "Result saved on this device only (the online history table is not set up)."
        ],
        "res.send": ["Telegram botga yuborish", "Отправить в Telegram-бот", "Send to Telegram bot"],
        "res.send.hint": ["Natijani Telegram botga yuborish uchun tugmani bosing.", "Нажмите кнопку, чтобы отправить результат в Telegram-бот.", "Press the button to send the result to the Telegram bot."],
        "res.sending": ["Yuborilmoqda...", "Отправка...", "Sending..."],
        "res.sending.status": ["Natija yuborilmoqda...", "Результат отправляется...", "Sending the result..."],
        "res.sent": ["Yuborildi", "Отправлено", "Sent"],
        "res.sent.status": ["Natija Telegram botga yuborildi.", "Результат отправлен в Telegram-бот.", "The result was sent to the Telegram bot."],
        "res.resend": ["Qayta yuborish", "Отправить снова", "Send again"],
        "res.fail": ["Natijani yuborib bo'lmadi. {msg}", "Не удалось отправить результат. {msg}", "Could not send the result. {msg}"],
        "res.retry": ["Qayta urinish", "Попробовать снова", "Try again"],
        "res.subjects": ["Boshqa fan tanlash", "Выбрать другой предмет", "Pick another subject"],
        "res.history": ["Tarixni ko'rish", "Открыть историю", "Open history"],
        "send.e.nosession": ["sessiya topilmadi, chiqib qaytadan kiring", "сессия не найдена, выйдите и войдите снова", "session not found, log out and log in again"],
        "send.e.404": [
            "server funksiyasi topilmadi (Live Server'da ishlamaydi, faqat Netlify'da yoki 'netlify dev' bilan)",
            "серверная функция не найдена (не работает в Live Server, только на Netlify или через 'netlify dev')",
            "server function not found (it does not run on Live Server, only on Netlify or with 'netlify dev')"
        ],
        "send.e.401": ["sessiya tugagan, chiqib qaytadan kiring", "сессия истекла, выйдите и войдите снова", "session expired, log out and log in again"],
        "send.e.wait": ["Biroz kutib, qayta urinib ko'ring.", "Подождите немного и повторите.", "Wait a moment and try again."],
        "send.e.network": ["Internetga ulanib bo'lmadi. Aloqani tekshirib, qayta urinib ko'ring.", "Нет подключения к интернету. Проверьте связь и повторите.", "Could not reach the internet. Check your connection and try again."],
        "send.e.server": ["Server natijani qabul qilmadi. Keyinroq qayta urinib ko'ring.", "Сервер не принял результат. Попробуйте позже.", "The server did not accept the result. Please try again later."],
        "send.e.code": ["xato kodi {code}", "код ошибки {code}", "error code {code}"],
        "review.yours": ["Sizning javobingiz", "Ваш ответ", "Your answer"],
        "review.right": ["To'g'ri javob", "Правильный ответ", "Correct answer"],
        "review.ok": ["To'g'ri", "Верно", "Correct"],
        "review.bad": ["Noto'g'ri", "Неверно", "Wrong"],
        "review.time": ["Sarflangan vaqt", "Затрачено времени", "Time spent"],

        // ----- Tarix -----
        "hist.title": ["Natijalar tarixi", "История результатов", "Results history"],
        "hist.sub": ["Yechgan testlaringiz va ularning sanasi.", "Пройденные тесты и их даты.", "The quizzes you have taken and when you took them."],
        "hist.filter": ["Fan", "Предмет", "Subject"],
        "hist.all": ["Barcha fanlar", "Все предметы", "All subjects"],
        "hist.loading": ["Yuklanmoqda...", "Загрузка...", "Loading..."],
        "hist.error": ["Onlayn tarixni yuklab bo'lmadi. Faqat shu qurilmadagi natijalar ko'rsatilmoqda.", "Не удалось загрузить онлайн-историю. Показаны только результаты с этого устройства.", "Could not load your online history. Showing results saved on this device only."],
        "hist.local": ["Ba'zi natijalar faqat shu qurilmada saqlangan.", "Часть результатов сохранена только на этом устройстве.", "Some results are saved on this device only."],
        "hist.empty.t": ["Hali test yechilmagan", "Тестов пока нет", "No quizzes yet"],
        "hist.empty.d": ["Birinchi testni yeching, natija shu yerda paydo bo'ladi.", "Пройдите первый тест, и результат появится здесь.", "Take your first quiz and the result will show up here."],
        "hist.empty.cta": ["Test tanlash", "Выбрать тест", "Choose a quiz"],
        "hist.none.filter": ["Bu fan bo'yicha natija yo'q.", "По этому предмету результатов нет.", "No results for this subject."],
        "hist.score": ["Ball", "Баллы", "Score"],
        "hist.time": ["Vaqt", "Время", "Time"],
        "hist.show": ["Tahlilni ko'rish", "Показать разбор", "Show review"],
        "hist.hide": ["Tahlilni yashirish", "Скрыть разбор", "Hide review"],
        "hist.device": ["Shu qurilmada", "На этом устройстве", "On this device"],

        // ----- Sozlamalar -----
        "set.sub": ["Ko'rinish va test sozlamalari shu qurilmada saqlanadi.", "Настройки внешнего вида и тестов хранятся на этом устройстве.", "Appearance and quiz settings are saved on this device."],
        "set.appearance": ["Ko'rinish", "Внешний вид", "Appearance"],
        "set.lang": ["Til", "Язык", "Language"],
        "set.lang.d": ["Interfeys tili. Savollar hozircha o'zbek tilida.", "Язык интерфейса. Вопросы пока на узбекском.", "Interface language. Questions are currently in Uzbek."],
        "set.theme": ["Mavzu", "Тема", "Theme"],
        "set.theme.d": ["Sahifani tungi yoki kunduzgi rejimga o'tkazing.", "Переключите сайт на тёмный или светлый режим.", "Switch the site to dark or light mode."],
        "set.theme.dark": ["Tungi", "Тёмная", "Dark"],
        "set.theme.light": ["Kunduzgi", "Светлая", "Light"],
        "set.theme.auto": ["Qurilma bo'yicha", "Как в системе", "System"],
        "set.size": ["Matn o'lchami", "Размер текста", "Text size"],
        "set.size.d": ["Butun sayt matnini kattalashtiradi.", "Увеличивает текст на всём сайте.", "Makes text larger across the site."],
        "set.size.normal": ["Oddiy", "Обычный", "Normal"],
        "set.size.large": ["Katta", "Крупный", "Large"],
        "set.quiz": ["Test", "Тест", "Quiz"],
        "set.timer": ["Taymerni ko'rsatish", "Показывать таймер", "Show timer"],
        "set.timer.d": ["Savol vaqti test paytida ko'rinadi. Natijada vaqt baribir hisoblanadi.", "Время вопроса видно во время теста. В результате оно всё равно считается.", "The question time is visible during the quiz. It is still counted in the result."],
        "set.shuffle": ["Savollarni aralashtirish", "Перемешивать вопросы", "Shuffle questions"],
        "set.shuffle.d": ["O'chirilsa, savollar doim bir xil tartibda keladi.", "Если выключить, вопросы всегда идут в одном порядке.", "When off, questions always come in the same order."],
        "set.data": ["Ma'lumotlar", "Данные", "Data"],
        "set.clear": ["Tarixni tozalash", "Очистить историю", "Clear history"],
        "set.clear.d": ["Barcha saqlangan natijalaringiz o'chiriladi. Buni qaytarib bo'lmaydi.", "Все сохранённые результаты будут удалены. Это нельзя отменить.", "All your saved results will be deleted. This cannot be undone."],
        "set.clear.confirm": ["Haqiqatan ham barcha natijalarni o'chirasizmi?", "Вы точно хотите удалить все результаты?", "Do you really want to delete all results?"],
        "set.clear.done": ["Tarix tozalandi.", "История очищена.", "History cleared."],
        "set.clear.fail": ["Tarixni tozalab bo'lmadi.", "Не удалось очистить историю.", "Could not clear the history."],

        // ----- Profil -----
        "prof.sub": ["Hisob ma'lumotlaringizni shu yerda o'zgartiring.", "Изменяйте данные аккаунта здесь.", "Edit your account details here."],
        "prof.avatar": ["Avatar rangi", "Цвет аватара", "Avatar colour"],
        "prof.about": ["Shaxsiy ma'lumotlar", "Личные данные", "Personal details"],
        "prof.nick": ["Nik nom", "Никнейм", "Nickname"],
        "prof.nick.hint": ["3–20 ta belgi: harf, raqam, nuqta yoki pastki chiziq.", "3–20 символов: буквы, цифры, точка или подчёркивание.", "3–20 characters: letters, digits, dot or underscore."],
        "prof.save": ["O'zgarishlarni saqlash", "Сохранить изменения", "Save changes"],
        "prof.saved": ["Ma'lumotlar saqlandi.", "Данные сохранены.", "Details saved."],
        "prof.e.nick": ["Nik nom 3–20 ta belgidan iborat bo'lsin (harf, raqam, nuqta, pastki chiziq).", "Никнейм: 3–20 символов (буквы, цифры, точка, подчёркивание).", "The nickname must be 3–20 characters (letters, digits, dot, underscore)."],
        "prof.e.name": ["Ism va familiyani to'g'ri yozing (faqat harflar, kamida 2 ta).", "Введите имя и фамилию правильно (только буквы, минимум 2).", "Enter a valid first and last name (letters only, at least 2)."],
        "prof.account": ["Hisob", "Аккаунт", "Account"],
        "prof.email": ["Email", "Email", "Email"],
        "prof.method": ["Kirish usuli", "Способ входа", "Sign-in method"],
        "prof.method.phone": ["Telefon va parol", "Телефон и пароль", "Phone and password"],
        "prof.method.google": ["Google", "Google", "Google"],
        "prof.joined": ["Ro'yxatdan o'tgan sana", "Дата регистрации", "Member since"],
        "prof.stats": ["Faolligingiz", "Ваша активность", "Your activity"],
        "prof.pass.title": ["Parolni o'zgartirish", "Смена пароля", "Change password"],
        "prof.pass.cur": ["Joriy parol", "Текущий пароль", "Current password"],
        "prof.pass.btn": ["Parolni yangilash", "Обновить пароль", "Update password"],
        "prof.pass.busy": ["Yangilanmoqda...", "Обновляем...", "Updating..."],
        "prof.pass.done": ["Parol o'zgartirildi.", "Пароль изменён.", "Password changed."],
        "prof.pass.wrong": ["Joriy parol noto'g'ri.", "Текущий пароль неверный.", "The current password is wrong."],
        "prof.pass.google": [
            "Siz Google orqali kirgansiz, parol Google hisobingizda boshqariladi.",
            "Вы вошли через Google, пароль управляется в аккаунте Google.",
            "You signed in with Google, so your password is managed in your Google account."
        ],
        "prof.saving": ["Saqlanmoqda...", "Сохраняем...", "Saving..."]
    };

    function readStoredLang() {
        try {
            const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
            return LANGS.includes(s.lang) ? s.lang : "uz";
        } catch (e) {
            return "uz";
        }
    }

    let lang = readStoredLang();

    function t(key, params) {
        const entry = D[key];
        let text = entry ? (entry[LANGS.indexOf(lang)] || entry[0]) : key;
        if (params) {
            text = text.replace(/\{(\w+)\}/g, (m, name) => (name in params ? params[name] : m));
        }
        return text;
    }

    // [uz, ru, en] ko'rinishidagi massivdan joriy tildagisini tanlaydi
    function pick(list) {
        if (!Array.isArray(list)) return list;
        return list[LANGS.indexOf(lang)] || list[0];
    }

    function apply(root) {
        const scope = root || document;
        scope.querySelectorAll("[data-i18n]").forEach((el) => {
            el.textContent = t(el.dataset.i18n);
        });
        scope.querySelectorAll("[data-i18n-ph]").forEach((el) => {
            el.placeholder = t(el.dataset.i18nPh);
        });
        scope.querySelectorAll("[data-i18n-aria]").forEach((el) => {
            el.setAttribute("aria-label", t(el.dataset.i18nAria));
        });
        document.documentElement.lang = lang;
        document.title = t("meta.title");
    }

    function setLang(next) {
        if (!LANGS.includes(next) || next === lang) return;
        lang = next;
        apply();
        document.dispatchEvent(new CustomEvent("i18n:change", { detail: { lang } }));
    }

    window.I18n = {
        LANGS,
        t,
        pick,
        apply,
        setLang,
        getLang: () => lang,
        locale: () => ({ uz: "uz-UZ", ru: "ru-RU", en: "en-GB" }[lang])
    };
})();
