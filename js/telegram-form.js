// Telegram orqali kirish oynasi: username/ID va telefon raqam alohida maydonlarda.
// Foydalanuvchi ikkalasidan birini tanlaydi (ikkalasini to'ldirish shart emas).
// Tanlangan qiymat yashirin #tg-who maydoniga yoziladi, shuning uchun js/auth.js o'zgarmaydi.
(function () {
    "use strict";

    var TEXT = {
        uz: {
            choose: "O'zingizga qulay usulni tanlang. Ikkalasini to'ldirish shart emas.",
            phoneLabel: "Telegramga ulangan telefon raqam",
            phoneHint: "Keyingi qadamda botga o'z kontaktingizni ulashasiz.",
            badPhone: "Raqamni to'liq yozing: +998 dan keyin 9 ta raqam.",
            sub: "Username, ID yoki telefon raqamdan birini tanlang. Kod Telegramga keladi.",
            stepsTitle: "Telefon raqamni botda tasdiqlang",
            step1: "1. Botni oching va Start tugmasini bosing:",
            step2: "2. \u00abTelefon raqamni ulashish\u00bb tugmasini bosing. Kod botga keladi.",
            step3: "3. Kodni shu yerga yozing."
        },
        ru: {
            choose: "Выберите удобный способ. Заполнять оба поля не нужно.",
            phoneLabel: "Номер телефона, привязанный к Telegram",
            phoneHint: "На следующем шаге вы поделитесь своим контактом с ботом.",
            badPhone: "Введите номер полностью: 9 цифр после +998.",
            sub: "Выберите одно: username, ID или номер телефона. Код придёт в Telegram.",
            stepsTitle: "Подтвердите номер в боте",
            step1: "1. Откройте бота и нажмите Start:",
            step2: "2. Нажмите \u00abПоделиться номером телефона\u00bb. Код придёт в бота.",
            step3: "3. Введите код здесь."
        },
        en: {
            choose: "Pick whichever is convenient. You don't have to fill in both.",
            phoneLabel: "Phone number linked to Telegram",
            phoneHint: "On the next step you will share your contact with the bot.",
            badPhone: "Enter the full number: 9 digits after +998.",
            sub: "Choose one: username, ID or phone number. The code arrives in Telegram.",
            stepsTitle: "Confirm your number in the bot",
            step1: "1. Open the bot and press Start:",
            step2: "2. Press \u201cShare phone number\u201d. The code arrives in the bot.",
            step3: "3. Enter the code here."
        }
    };

    var $ = function (id) { return document.getElementById(id); };
    var form = $("telegram-form");
    var codeForm = $("tgcode-form");
    var who = $("tg-who");
    var userInput = $("tg-username");
    var phoneInput = $("tg-phone");
    var phoneErr = $("tg-phone-err");
    var steps = $("tg-phone-steps");
    var botLink = $("tg-open-bot");
    var sendBtn = $("tg-send-btn");
    if (!form || !codeForm || !who || !userInput || !phoneInput) return;

    var active = "user";   // oxirgi tahrirlangan maydon
    var method = "user";   // oxirgi yuborilgan usul
    var botName = "";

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

    // ---------- Telefon maydoni: faqat raqamlar, "90 123 45 67" ko'rinishida ----------
    function phoneRest() {
        var d = phoneInput.value.replace(/\D/g, "");
        if (d.length > 9 && d.indexOf("998") === 0) d = d.slice(3);
        if (d.length === 10 && d.charAt(0) === "0") d = d.slice(1);
        return d.slice(0, 9);
    }
    function formatPhone(d) {
        return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(" ");
    }
    function showErr(text) { phoneErr.textContent = text; phoneErr.hidden = false; }
    function hideErr() { phoneErr.hidden = true; }

    phoneInput.addEventListener("input", function () {
        phoneInput.value = formatPhone(phoneRest());
        active = "phone";
        hideErr();
    });
    userInput.addEventListener("input", function () { active = "user"; });

    // ---------- Tanlangan usulni #tg-who ga yozish ----------
    // Telefon raqam 998XXXXXXXXX ko'rinishida yuboriladi, server uni telefon deb taniydi.
    function sync(e) {
        var username = userInput.value.trim();
        var rest = phoneRest();
        var usePhone = rest.length > 0 && (username === "" || active === "phone");

        if (usePhone) {
            if (rest.length !== 9) {
                e.preventDefault();
                e.stopImmediatePropagation();
                showErr(t("badPhone"));
                phoneInput.focus();
                return;
            }
            who.value = "998" + rest;
            method = "phone";
        } else {
            who.value = username;
            method = "user";
        }
        hideErr();
    }

    document.addEventListener("submit", function (e) {
        if (e.target === form) sync(e);
    }, true);
    document.addEventListener("click", function (e) {
        if (sendBtn && (e.target === sendBtn || sendBtn.contains(e.target))) sync(e);
    }, true);

    // ---------- Kod oynasi: telefon usulida botga o'tish ko'rsatmasi ----------
    function loadBot() {
        if (botName) return Promise.resolve(botName);
        var link = $("tg-bot-link");
        var fromLink = link && link.textContent.replace(/^@/, "").trim();
        if (fromLink) { botName = fromLink; return Promise.resolve(botName); }
        return fetch("/.netlify/functions/telegram-auth")
            .then(function (r) { return r.json(); })
            .then(function (d) { botName = (d && d.bot) || ""; return botName; })
            .catch(function () { return ""; });
    }

    function updateSteps() {
        if (codeForm.hidden || method !== "phone") { steps.hidden = true; return; }
        steps.hidden = false;
        loadBot().then(function (name) {
            if (!name || !botLink) return;
            botLink.href = "https://t.me/" + name;
            botLink.textContent = "@" + name;
            botLink.hidden = false;
        });
    }

    new MutationObserver(function () { if (!form.hidden) setSub(); })
        .observe(form, { attributes: true, attributeFilter: ["hidden"] });
    new MutationObserver(updateSteps)
        .observe(codeForm, { attributes: true, attributeFilter: ["hidden"] });
    new MutationObserver(applyTexts)
        .observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

    applyTexts();
})();
