// Telegram orqali kirish: qadamlar ro'yxatini (Start -> Kontakt -> Tekshirish -> Kod) chizadi.
// Mantiq js/auth.js da, bu fayl faqat ko'rinishni boshqaradi: har bir kutish joyida
// aylanuvchi belgi va yozuv turadi, shunda sahifa "qotib qoldi" degan taassurot bermaydi.
(function () {
    "use strict";

    var SLOW_MS = 40000; // shuncha vaqt kutilsa, foydalanuvchiga yordam matni chiqadi
    var ORDER = ["waiting_start", "waiting_contact", "checking", "code_sent"];

    var $ = function (id) { return document.getElementById(id); };
    var t = function (key, params) { return window.I18n ? window.I18n.t(key, params) : key; };

    var slowTimer = null;
    var lastState = "";
    var last = null;
    var slow = false;

    // Hozirgi holat uchun: nechanchi qadam faol va xato bormi
    function position(state) {
        if (state === "code_sent") return { index: 4, error: -1 };   // hammasi tayyor
        if (state === "mismatch") return { index: 1, error: 1 };
        if (state === "send_failed") return { index: 3, error: 3 };
        var i = ORDER.indexOf(state);
        return { index: i < 0 ? -1 : i, error: -1 };
    }

    function paintSteps(state) {
        var list = $("tg-steps");
        var items = list.querySelectorAll("li");
        var pos = position(state);
        for (var i = 0; i < items.length; i++) {
            var li = items[i];
            var label = li.querySelector(".tg-st");
            var done = i < pos.index && i !== pos.error;
            var active = i === pos.index && i !== pos.error;
            var failed = i === pos.error;

            li.classList.toggle("is-done", done);
            li.classList.toggle("is-active", active);
            li.classList.toggle("is-error", failed);
            if (active) li.setAttribute("aria-current", "step");
            else li.removeAttribute("aria-current");

            if (failed) label.textContent = t("tg.st.fail");
            else if (done) label.textContent = i === 3 ? t("tg.st.sent") : t("tg.st.done");
            else if (active) label.textContent = i === 2 ? t("tg.st.check") : t("tg.st.wait");
            else label.textContent = "";
        }
    }

    function paintHint(view) {
        var hint = $("tg-hint");
        var waiting = view.state === "waiting_start" || view.state === "waiting_contact";
        var text = "";
        if (view.offline) text = t("tg.offline");
        else if (slow && waiting) text = t("tg.slow");
        hint.textContent = text;
        hint.hidden = !text;
    }

    function render(view) {
        last = view;
        var state = view.state;
        var codeStage = state === "code_sent";

        // Yangi holat: "uzoq kutilmoqda" hisoblagichi qaytadan boshlanadi
        if (state !== lastState) {
            lastState = state;
            slow = false;
            clearTimeout(slowTimer);
            if (state === "waiting_start" || state === "waiting_contact") {
                slowTimer = setTimeout(function () {
                    slow = true;
                    if (last) paintHint(last);
                }, SLOW_MS);
            }
        }

        // Bot avvaldan taniydigan foydalanuvchi: qadamlar kerak emas, kod darhol keladi
        var known = Boolean(view.known) && codeStage;
        $("tg-steps").hidden = known;
        var knownText = $("tg-known");
        knownText.hidden = !known;
        knownText.textContent = known ? t("tg.known") : "";

        paintSteps(state);
        paintHint(view);

        var link = $("tg-open-bot");
        if (view.url) link.href = view.url;
        link.hidden = !view.url || state === "mismatch";
        link.classList.toggle("is-primary", !codeStage);

        $("tg-code-block").hidden = !codeStage;
        $("tg-resend").hidden = !(codeStage || state === "send_failed");
    }

    window.TgUI = { render: render };
})();
