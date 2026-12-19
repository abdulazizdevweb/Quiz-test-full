// Telegram orqali kirish oynasi: username, Chat ID va telefon raqam alohida maydonlarda.
// Foydalanuvchi bittasini to'ldiradi (ikkalasini ham emas). Tanlangan qiymat yashirin
// #tg-who maydoniga yoziladi, shuning uchun js/auth.js o'zgarmaydi.
(function () {
    "use strict";

    var TEXT = {
        uz: {
            botTitle: "Avval botni ishga tushiring",
            openBot: "Botni ochish",
            chooseTitle: "Kirish usulini tanlang",
            chooseSub: "Bittasini to'ldirish yetarli. Qaysi biri qulay bo'lsa, o'shani yozing.",
            userLabel: "Telegram username",
            userHint: "Masalan: @ali_dev",
            idLabel: "Telegram ID (Chat ID)",
            idHint: "Botda Start bossangiz, bot ID raqamingizni yozib beradi.",
            phoneLabel: "Telegramga ulangan telefon raqam",
            phoneHint: "Keyingi qadamda botga o'z kontaktingizni ulashasiz.",
            badUser: "Username 4-32 belgi: harflar, raqamlar va _ bo'lishi mumkin.",
            badId: "ID faqat raqamlardan iborat, 5-15 ta.",
            badPhone: "Raqamni to'liq yozing: +998 dan keyin 9 ta raqam.",
            empty: "Usullardan birini to'ldiring.",
            sub: "Username, Chat ID yoki telefon raqamdan birini tanlang. Kod Telegramga keladi.",
            stepsTitle: "Telefon raqamni botda tasdiqlang",
            step1: "Botni oching va Start tugmasini bosing.",
            step2: "\u00abTelefon raqamni ulashish\u00bb tugmasini bosing. Kod botga keladi.",
            step3: "Botga kelgan kodni shu yerga yozing."
        },
        ru: {
            botTitle: "Сначала запустите бота",
            openBot: "Открыть бота",
            chooseTitle: "Выберите способ входа",
            chooseSub: "Достаточно заполнить одно поле. Выберите то, что удобнее.",
            userLabel: "Telegram username",
            userHint: "Например: @ali_dev",
            idLabel: "Telegram ID (Chat ID)",
            idHint: "После Start бот пришлёт ваш ID.",
            phoneLabel: "Номер телефона, привязанный к Telegram",
            phoneHint: "На следующем шаге вы поделитесь контактом с ботом.",
            badUser: "Username: 4-32 символа, буквы, цифры и _.",
            badId: "ID состоит только из цифр, 5-15 штук.",
            badPhone: "Введите номер полностью: 9 цифр после +998.",
            empty: "Заполните один из способов.",
            sub: "Выберите одно: username, Chat ID или номер телефона. Код придёт в Telegram.",
            stepsTitle: "Подтвердите номер в боте",
            step1: "Откройте бота и нажмите Start.",
            step2: "Нажмите \u00abПоделиться номером телефона\u00bb. Код придёт в бота.",
            step3: "Введите код из бота здесь."
        },
        en: {
            botTitle: "Start the bot first",
            openBot: "Open bot",
            chooseTitle: "Choose how to sign in",
            chooseSub: "Filling in one is enough. Use whichever is convenient.",
            userLabel: "Telegram username",
            userHint: "For example: @ali_dev",
            idLabel: "Telegram ID (Chat ID)",
            idHint: "After you press Start, the bot sends you your ID.",
            phoneLabel: "Phone number linked to Telegram",
            phoneHint: "On the next step you will share your contact with the bot.",
            badUser: "Username: 4-32 characters, letters, digits and _.",
            badId: "ID is digits only, 5-15 of them.",
            badPhone: "Enter the full number: 9 digits after +998.",
            empty: "Fill in one of the options.",
            sub: "Choose one: username, Chat ID or phone number. The code arrives in Telegram.",
            stepsTitle: "Confirm your number in the bot",
            step1: "Open the bot and press Start.",
            step2: "Press \u201cShare phone number\u201d. The code arrives in the bot.",
            step3: "Enter the code from the bot here."
        }
    };

    var $ = function (id) { return document.getElementById(id); };
    var form = $("telegram-form");
    var codeForm = $("tgcode-form");
    var who = $("tg-who");
    var sendBtn = $("tg-send-btn");
    var steps = $("tg-phone-steps");
    var formErr = $("tg-err-form");
    if (!form || !codeForm || !who || !steps) return;

    var FIELDS = ["user", "id", "phone"];
    var inputs = { user: $("tg-username"), id: $("tg-chatid"), phone: $("tg-phone") };
    var errors = { user: $("tg-err-user"), id: $("tg-err-id"), phone: $("tg-err-phone") };
    for (var f = 0; f < FIELDS.length; f++) if (!inputs[FIELDS[f]] || !errors[FIELDS[f]]) return;

    var active = "user";   // oxirgi tahrirlangan maydon
    var method = "user";   // oxirgi yuborilgan usul (user | id | phone)
    var botName = "";
    var botPromise = null;

    function lang() {
        var l = document.documentElement.lang;
        return TEXT[l] ? l : "uz";
    }
    function t(key) { return TEXT[lang()][key] || ""; }

    function applyTexts() {
        var nodes = document.querySelectorAll("[data-tgf]");
        for (var i = 0; i < nodes.length; i++) nodes[i].textContent = t(nodes[i].getAttribute("data-tgf"));
        if (!form.hidden) setSub();
    }
    function setSub() {
        var sub = $("auth-sub");
        if (sub) sub.textContent = t("sub");
    }

    // ---------- Maydon qiymatlari ----------
    function phoneRest() {
        var d = inputs.phone.value.replace(/\D/g, "");
        if (d.length > 9 && d.indexOf("998") === 0) d = d.slice(3);
        if (d.length === 10 && d.charAt(0) === "0") d = d.slice(1);
        return d.slice(0, 9);
    }
    function formatPhone(d) {
        return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");
    }
    function idDigits() { return inputs.id.value.replace(/\D/g, ""); }
    function userText() { return inputs.user.value.trim(); }

    function filled(name) {
        if (name === "phone") return phoneRest().length > 0;
        if (name === "id") return inputs.id.value.trim() !== "";
        return userText() !== "";
    }
    function chosen() {
        if (filled(active)) return active;
        for (var i = 0; i < FIELDS.length; i++) if (filled(FIELDS[i])) return FIELDS[i];
        return "";
    }

    // ---------- Xatolar va tanlangan maydonni ko'rsatish ----------
    function setError(name, text) {
        errors[name].textContent = text;
        errors[name].hidden = !text;
        if (name === "phone") inputs.phone.setAttribute("aria-invalid", text ? "true" : "false");
        else inputs[name].setAttribute("aria-invalid", text ? "true" : "false");
    }
    function clearErrors() {
        for (var i = 0; i < FIELDS.length; i++) setError(FIELDS[i], "");
        formErr.textContent = "";
        formErr.hidden = true;
    }
    function markActive() {
        var now = chosen();
        var cards = form.querySelectorAll(".tg-opt");
        for (var i = 0; i < cards.length; i++) {
            cards[i].classList.toggle("is-active", cards[i].getAttribute("data-opt") === now);
        }
    }

    inputs.phone.addEventListener("input", function () {
        inputs.phone.value = formatPhone(phoneRest());
        active = "phone"; setError("phone", ""); formErr.hidden = true; markActive();
    });
    inputs.id.addEventListener("input", function () {
        inputs.id.value = inputs.id.value.replace(/[^\d\s]/g, "");
        active = "id"; setError("id", ""); formErr.hidden = true; markActive();
    });
    inputs.user.addEventListener("input", function () {
        active = "user"; setError("user", ""); formErr.hidden = true; markActive();
    });

    // ---------- Yuborishdan oldin: tanlangan usulni #tg-who ga yozish ----------
    // Telefon 998XXXXXXXXX ko'rinishida ketadi, server uni telefon deb taniydi.
    function stop(e) { e.preventDefault(); e.stopImmediatePropagation(); }

    function sync(e) {
        clearErrors();
        var name = chosen();
        if (!name) {
            stop(e);
            formErr.textContent = t("empty");
            formErr.hidden = false;
            inputs.user.focus();
            return;
        }

        if (name === "phone") {
            var rest = phoneRest();
            if (rest.length !== 9) { stop(e); setError("phone", t("badPhone")); inputs.phone.focus(); return; }
            who.value = "998" + rest;
        } else if (name === "id") {
            var id = idDigits();
            if (!/^\d{5,15}$/.test(id)) { stop(e); setError("id", t("badId")); inputs.id.focus(); return; }
            who.value = id;
        } else {
            var u = userText().replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, "").replace(/^@/, "");
            if (!/^[A-Za-z0-9_]{4,32}$/.test(u)) { stop(e); setError("user", t("badUser")); inputs.user.focus(); return; }
            who.value = u;
        }
        method = name;
        active = name;
        markActive();
    }

    document.addEventListener("submit", function (e) {
        if (e.target === form) sync(e);
    }, true);
    document.addEventListener("click", function (e) {
        if (sendBtn && (e.target === sendBtn || sendBtn.contains(e.target))) sync(e);
    }, true);

    // ---------- Botga havola ----------
    function loadBot() {
        if (botName) return Promise.resolve(botName);
        var legacy = $("tg-bot-link");
        var fromLink = legacy && legacy.textContent.replace(/^@/, "").trim();
        if (fromLink) { botName = fromLink; return Promise.resolve(botName); }
        if (!botPromise) {
            botPromise = fetch("/.netlify/functions/telegram-auth")
                .then(function (r) { return r.json(); })
                .then(function (d) { botName = (d && d.bot) || ""; return botName; })
                .catch(function () { return ""; })
                .then(function (name) { if (!name) botPromise = null; return name; });
        }
        return botPromise;
    }

    function showBotLinks() {
        loadBot().then(function (name) {
            if (!name) return;
            var links = [$("tg-bot-open"), $("tg-open-bot")];
            for (var i = 0; i < links.length; i++) {
                if (!links[i]) continue;
                links[i].href = "https://t.me/" + name;
                links[i].setAttribute("aria-label", t("openBot") + " @" + name);
                links[i].hidden = false;
            }
        });
    }

    // ---------- Kod oynasi: telefon usulida botdagi qadamlar ----------
    function updateSteps() {
        if (codeForm.hidden || method !== "phone") { steps.hidden = true; return; }
        steps.hidden = false;
        showBotLinks();
    }

    new MutationObserver(function () {
        if (form.hidden) return;
        setSub();
        showBotLinks();
        markActive();
    }).observe(form, { attributes: true, attributeFilter: ["hidden"] });
    new MutationObserver(updateSteps).observe(codeForm, { attributes: true, attributeFilter: ["hidden"] });
    new MutationObserver(applyTexts).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

    applyTexts();
    if (!form.hidden) { showBotLinks(); markActive(); }
})();
