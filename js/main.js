// ============================================================
//  quiz.dev: asosiy dastur
//  Oynalar: bosh sahifa, kirish, boshqaruv paneli, test, natija,
//           tarix, sozlamalar, profil.
// DIQQAT: bu faylga Telegram TOKEN YOZILMAYDI!
// Bu fayl brauzerga yuboriladi, uni hamma ko'ra oladi.
// Token va chat ID faqat Netlify'dagi Environment variables ichida turadi
// (netlify/functions/send-result.js ichidagi izohga qarang).
// ============================================================
(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const t = (key, params) => window.I18n.t(key, params);

    const RESULT_ENDPOINT = "/.netlify/functions/send-result";
    const SETTINGS_KEY = "quizdev:settings";
    const DEFAULT_SETTINGS = { lang: "uz", theme: "dark", size: "normal", timer: true, shuffle: true };
    const LETTERS = ["A", "B", "C", "D"];

    const SUBJECTS = window.SUBJECTS || [];
    const QUESTIONS = window.QUESTIONS || [];
    const MIX_SIZE = window.MIX_SIZE || 10;

    const SCREENS = ["boot", "landing", "auth", "dashboard", "quiz", "result", "history", "settings", "profile"];

    // ---------- Holat ----------
    let settings = loadSettings();
    let user = null;
    let authState = "unknown"; // "unknown" | "guest" | "user"
    let activeScreen = "boot";
    let history = null;        // { items, remote, hasLocal, error } yoki yuklanmagan bo'lsa null
    let historyLoading = null;

    let quizSubject = null;
    let order = [];      // aralashtirilgan savollar
    let current = 0;     // joriy savol raqami
    let answers = [];    // foydalanuvchi tanlagan variantlar
    let times = [];      // har bir savolga sarflangan vaqt (soniya)
    let startTime = 0;
    let tick = null;
    let finalStats = null;
    let sending = false; // yuborish jarayonida
    let sent = false;    // Telegramga yuborilgan
    let saveState = "idle"; // "idle" | "saving" | "remote" | "local"
    let profileColor = null;
    let profileBusy = false;
    let runId = 0;       // har bir yangi test urinishi raqami

    // ---------- Sozlamalar ----------
    function loadSettings() {
        try {
            const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
            return { ...DEFAULT_SETTINGS, ...stored };
        } catch (e) {
            return { ...DEFAULT_SETTINGS };
        }
    }

    function saveSettings() {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch (e) {
            // xotiraga yozib bo'lmasa, sozlama faqat shu sessiya uchun ishlaydi
        }
    }

    function isDark() {
        return (
            settings.theme === "dark" ||
            (settings.theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches)
        );
    }

    function applySettings() {
        const root = document.documentElement;
        root.dataset.theme = isDark() ? "dark" : "light";
        root.dataset.size = settings.size === "large" ? "large" : "normal";
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", isDark() ? "#0b1020" : "#f1f3fc");
    }

    function setLanguage(lang) {
        settings.lang = lang;
        saveSettings();
        window.I18n.setLang(lang);
        $("guest-lang").value = lang;
    }

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        if (settings.theme === "auto") applySettings();
    });

    // ---------- Yordamchi funksiyalar ----------
    const subjectById = (id) => SUBJECTS.find((s) => s.id === id);
    const subjectName = (s) => window.I18n.pick(s.name);
    const countFor = (s) => (s.id === "mix" ? MIX_SIZE : QUESTIONS.filter((q) => q.subject === s.id).length);

    function shuffle(list) {
        const arr = [...list];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    function formatTime(sec) {
        if (sec >= 60) {
            const total = Math.round(sec);
            return t("time.min", { m: Math.floor(total / 60), s: total % 60 });
        }
        return t("time.sec", { s: sec.toFixed(1) });
    }

    // Ko'p brauzerlarda o'zbekcha oy nomlari yo'q ("M12" chiqadi), shuning uchun o'zimiz yozamiz
    const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

    function formatDate(iso, withTime) {
        try {
            if (window.I18n.getLang() === "uz") {
                const d = new Date(iso);
                if (Number.isNaN(d.getTime())) return String(iso || "");
                const pad = (n) => String(n).padStart(2, "0");
                const date = `${d.getDate()}-${UZ_MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
                return withTime ? `${date}, ${pad(d.getHours())}:${pad(d.getMinutes())}` : date;
            }
            const opts = { day: "numeric", month: "short", year: "numeric" };
            if (withTime) {
                opts.hour = "2-digit";
                opts.minute = "2-digit";
            }
            return new Date(iso).toLocaleString(window.I18n.locale(), opts);
        } catch (e) {
            return String(iso || "");
        }
    }

    function formatPhone(phone) {
        const d = String(phone || "").replace(/\D/g, "");
        if (/^998\d{9}$/.test(d)) return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`;
        return d ? `+${d}` : "";
    }

    const percentClass = (p) => (p >= 85 ? "good" : p >= 60 ? "mid" : "low");

    function setNote(id, text, type) {
        const el = $(id);
        if (!text) {
            el.hidden = true;
            el.textContent = "";
            return;
        }
        el.textContent = text;
        el.className = `notice ${type || "info"}`;
        el.hidden = false;
    }

    // Tugma ishlayotganda aylanuvchi belgi ko'rsatadi (yuklanish holati)
    function setLoading(btn, on) {
        btn.classList.toggle("loading", on);
        btn.setAttribute("aria-busy", String(on));
    }

    function makeEl(tag, className, text) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined) el.textContent = text;
        return el;
    }

    // ---------- Oynalar (ekranlar) ----------
    function showScreen(name) {
        activeScreen = name;
        SCREENS.forEach((s) => {
            $(`${s}-screen`).hidden = s !== name;
        });
        $("app").dataset.screen = name;
        renderTopbar();
        window.scrollTo(0, 0);
    }

    function openScreen(name) {
        if (authState !== "user" && !["landing", "auth", "boot"].includes(name)) {
            name = authState === "guest" ? "landing" : "boot";
        }
        showScreen(name);
        switch (name) {
            case "landing": renderLanding(); break;
            case "dashboard": renderDashboard(); ensureHistory(); break;
            case "history": renderHistory(); break;
            case "settings": renderSettings(); break;
            case "profile": renderProfile(); ensureHistory(); break;
            default: break;
        }
    }

    // Foydalanuvchi o'zi bosgan o'tishlar: test paytida tasdiq so'raladi
    function go(name) {
        if (activeScreen === "quiz") {
            if (!window.confirm(t("quiz.exit.confirm"))) return;
            clearInterval(tick);
        }
        openScreen(name);
    }

    function openAuth(panel) {
        showScreen("auth");
        window.Auth.showPanel(panel === "register" ? "register" : "login");
    }

    // ---------- Yuqori panel ----------
    function paintAvatar(el, u, color) {
        el.textContent = window.Auth.initials(u);
        el.style.background = color || window.Auth.avatarColor(u);
    }

    function renderTopbar() {
        $("guest-actions").hidden = authState !== "guest";
        $("user-menu").hidden = authState !== "user";
        $("main-nav").hidden = !(authState === "user" && activeScreen !== "quiz");
        $("guest-lang").value = settings.lang;

        document.querySelectorAll(".nav-btn").forEach((btn) => {
            const target = btn.dataset.nav;
            const active =
                target === activeScreen ||
                (target === "dashboard" && (activeScreen === "quiz" || activeScreen === "result"));
            if (active) btn.setAttribute("aria-current", "page");
            else btn.removeAttribute("aria-current");
        });

        if (user) {
            const name = window.Auth.displayName(user);
            $("user-name").textContent = name;
            $("menu-name").textContent = name;
            const tg = window.Auth.telegram(user);
            $("menu-sub").textContent = tg ? tg.label : user.phone ? formatPhone(user.phone) : user.email || "";
            paintAvatar($("avatar"), user);
        }
    }

    function toggleMenu(open) {
        const menu = $("menu");
        const show = open === undefined ? menu.hidden : open;
        menu.hidden = !show;
        $("avatar-btn").setAttribute("aria-expanded", String(show));
    }

    // ---------- Bosh sahifa ----------
    function renderLanding() {
        const realSubjects = SUBJECTS.filter((s) => s.id !== "mix").length;
        const facts = $("land-facts");
        facts.innerHTML = "";
        [
            [realSubjects, t("land.fact.subjects")],
            [QUESTIONS.length, t("land.fact.questions")],
            [window.I18n.LANGS.length, t("land.fact.langs")]
        ].forEach(([value, label]) => {
            const box = makeEl("div", "fact");
            box.append(makeEl("b", "", String(value)), makeEl("span", "", label));
            facts.appendChild(box);
        });

        $("land-subjects-lead").textContent = t("land.subjects.lead", { n: MIX_SIZE });

        const grid = $("land-subjects");
        grid.innerHTML = "";
        SUBJECTS.forEach((s) => {
            const chip = makeEl("div", "chip");
            chip.style.setProperty("--c", s.color);
            const info = makeEl("div", "chip-info");
            info.append(makeEl("strong", "", subjectName(s)), makeEl("span", "", t("card.questions", { n: countFor(s) })));
            chip.append(makeEl("span", "glyph", s.glyph), info);
            grid.appendChild(chip);
        });
    }

    // ---------- Statistika bloklari ----------
    function renderStats(container, items, opts) {
        container.innerHTML = "";
        const loaded = Array.isArray(items);
        const s = loaded ? window.ResultsStore.stats(items) : null;
        const dash = t("common.dash");
        const rows = [
            [loaded ? String(s.count) : dash, t("stat.count")],
            [loaded && s.count ? `${s.avg}%` : dash, t("stat.avg")],
            [loaded && s.count ? `${s.best}%` : dash, t("stat.best")]
        ];
        if (opts && opts.withTime) rows.push([loaded && s.count ? formatTime(s.seconds) : dash, t("stat.time")]);
        rows.forEach(([value, label]) => {
            const box = makeEl("div", "stat");
            box.append(makeEl("span", "stat-value", value), makeEl("span", "stat-label", label));
            container.appendChild(box);
        });
    }

    // ---------- Tarixni yuklash ----------
    function ensureHistory(force) {
        if (!user) return Promise.resolve(null);
        if (history && !force) return Promise.resolve(history);
        if (historyLoading) return historyLoading;
        const uid = user.id;
        historyLoading = window.ResultsStore.load()
            .then((h) => {
                if (user && user.id === uid) history = h;
                return h;
            })
            .catch(() => {
                history = { items: [], remote: false, hasLocal: false, error: true };
                return history;
            })
            .finally(() => {
                historyLoading = null;
                if (activeScreen === "dashboard") renderDashboard();
                if (activeScreen === "history") renderHistory();
                if (activeScreen === "profile") renderProfileStats();
            });
        return historyLoading;
    }

    // ---------- Boshqaruv paneli ----------
    function renderDashboard() {
        if (!user) return;
        $("dash-title").textContent = t("dash.hello", { name: window.Auth.shortName(user) });
        $("dash-sub").textContent = t("dash.sub");
        renderStats($("dash-stats"), history && history.items);
        setNote("dash-notice", history && history.error ? t("hist.error") : "", "info");

        const grid = $("subject-grid");
        grid.innerHTML = "";
        SUBJECTS.forEach((s) => {
            const last = history ? history.items.find((r) => r.subject === s.id) : null;

            const card = makeEl("button", s.id === "mix" ? "subject-card mix" : "subject-card");
            card.type = "button";
            card.style.setProperty("--c", s.color);

            const body = makeEl("div", "card-body");
            body.append(makeEl("h3", "", subjectName(s)), makeEl("p", "", window.I18n.pick(s.desc)));

            const foot = makeEl("div", "card-foot");
            foot.appendChild(makeEl("span", "", t("card.questions", { n: countFor(s) })));
            if (last) {
                foot.appendChild(makeEl("span", `pill ${percentClass(last.percent)}`, t("card.last", { p: last.percent })));
            } else {
                foot.appendChild(makeEl("span", "pill none", history ? t("card.none") : ""));
            }

            card.append(makeEl("span", "glyph", s.glyph), body, foot);
            card.addEventListener("click", () => startQuiz(s.id));
            grid.appendChild(card);
        });
    }

    // ---------- Test jarayoni ----------
    function startQuiz(subjectId) {
        let list;
        if (subjectId === "mix") {
            list = shuffle(QUESTIONS).slice(0, MIX_SIZE);
        } else {
            list = QUESTIONS.filter((q) => q.subject === subjectId);
            if (settings.shuffle) list = shuffle(list);
        }
        if (!list.length) return;

        runId++;
        quizSubject = subjectId;
        order = list;
        current = 0;
        answers = new Array(order.length).fill(null);
        times = new Array(order.length).fill(0);
        sending = false;
        sent = false;
        saveState = "idle";
        finalStats = null;

        showScreen("quiz");
        renderQuestion();
    }

    function updateTimer() {
        $("timer").textContent = formatTime((performance.now() - startTime) / 1000);
    }

    function renderQuestion() {
        const item = order[current];
        const subject = subjectById(quizSubject);

        $("counter").textContent = `${current + 1} / ${order.length}`;
        $("quiz-subject").textContent = subject ? subjectName(subject) : "";
        $("timer").hidden = !settings.timer;
        $("progress-bar").style.width = `${(current / order.length) * 100}%`;
        $("question").textContent = item.q;

        const box = $("options");
        box.innerHTML = "";
        item.options.forEach((text, i) => {
            const btn = makeEl("button", "option");
            btn.type = "button";
            btn.dataset.index = i;
            btn.append(makeEl("span", "letter", LETTERS[i]), makeEl("span", "", text));
            btn.addEventListener("click", () => selectOption(i));
            box.appendChild(btn);
        });

        $("next-btn").disabled = true;
        $("pick-hint").hidden = false;
        paintNextLabel();

        startTime = performance.now();
        clearInterval(tick);
        tick = setInterval(updateTimer, 100);
        updateTimer();
    }

    function paintNextLabel() {
        $("next-btn").textContent = t(current === order.length - 1 ? "quiz.finish" : "quiz.next");
    }

    function selectOption(index) {
        answers[current] = index;
        document.querySelectorAll("#options .option").forEach((btn) => {
            btn.classList.toggle("selected", Number(btn.dataset.index) === index);
        });
        $("next-btn").disabled = false;
        $("pick-hint").hidden = true;
    }

    function nextQuestion() {
        if (answers[current] === null) return;
        times[current] = (performance.now() - startTime) / 1000;
        if (current < order.length - 1) {
            current++;
            renderQuestion();
        } else {
            finishQuiz();
        }
    }

    // ---------- Natija ----------
    function finishQuiz() {
        clearInterval(tick);

        let correct = 0;
        order.forEach((item, i) => {
            if (answers[i] === item.answer) correct++;
        });
        const total = order.length;
        finalStats = {
            correct,
            total,
            percent: Math.round((correct / total) * 100),
            seconds: times.reduce((sum, v) => sum + v, 0)
        };

        showScreen("result");
        resetSendUi();
        fillResult();
        renderReview($("review"), order.map((q, i) => ({ q, choice: answers[i], seconds: times[i] })));
        saveToHistory();
    }

    function fillResult() {
        if (!finalStats) return;
        const { correct, total, percent, seconds } = finalStats;
        $("score").textContent = `${correct} / ${total}`;
        $("percent").textContent = `${percent}%`;
        $("total-time").textContent = formatTime(seconds);
        $("verdict").textContent = t(percent >= 85 ? "res.verdict.high" : percent >= 60 ? "res.verdict.mid" : "res.verdict.low");
        paintSaveStatus();
        if (!sending && !sent) {
            $("send-btn").textContent = t("res.send");
            if (!$("send-status").dataset.error) $("send-status").textContent = t("res.send.hint");
        }
    }

    function paintSaveStatus() {
        const text = { idle: "", saving: t("res.saving"), remote: t("res.saved"), local: t("res.saved.local") }[saveState];
        $("save-status").textContent = text || "";
    }

    function resetSendUi() {
        const status = $("send-status");
        delete status.dataset.error;
        status.textContent = t("res.send.hint");
        $("send-btn").disabled = false;
        $("send-btn").textContent = t("res.send");
    }

    // Test oxirida natija avtomatik tarixga yoziladi (bir marta)
    async function saveToHistory() {
        if (saveState !== "idle" || !finalStats) return;
        const run = runId;
        saveState = "saving";
        paintSaveStatus();

        const rec = {
            subject: quizSubject,
            score: finalStats.correct,
            total: finalStats.total,
            percent: finalStats.percent,
            seconds: Math.round(finalStats.seconds * 10) / 10,
            details: order.map((q, i) => ({
                id: q.id,
                choice: answers[i],
                seconds: Math.round(times[i] * 10) / 10
            }))
        };

        try {
            const result = await window.ResultsStore.save(rec);
            if (run === runId) saveState = result.where;
            if (history) {
                history.items.unshift(result.item);
                if (result.where === "local") history.hasLocal = true;
            }
        } catch (e) {
            if (run === runId) saveState = "idle";
            console.warn("Natijani saqlab bo'lmadi:", e && e.message);
        }
        paintSaveStatus();
    }

    function renderReview(list, rows) {
        list.innerHTML = "";
        rows.forEach((row, i) => {
            const { q, choice, seconds } = row;
            const isCorrect = choice === q.answer;

            const li = makeEl("li", `review-item ${isCorrect ? "correct" : "wrong"}`);
            li.appendChild(makeEl("p", "review-q", `${i + 1}. ${q.q}`));

            const yours = choice === null || choice === undefined ? "-" : `${LETTERS[choice]}) ${q.options[choice]}`;
            li.appendChild(makeEl("p", "review-line", `${t("review.yours")}: ${yours}`));
            if (!isCorrect) {
                li.appendChild(makeEl("p", "review-line", `${t("review.right")}: ${LETTERS[q.answer]}) ${q.options[q.answer]}`));
            }

            const foot = makeEl("div", "review-foot");
            foot.append(
                makeEl("span", "badge", t(isCorrect ? "review.ok" : "review.bad")),
                makeEl("span", "", `${t("review.time")}: ${formatTime(Number(seconds) || 0)}`)
            );
            li.appendChild(foot);
            list.appendChild(li);
        });
    }

    // ---------- Natijani Telegram botga yuborish (tugma bosilganda) ----------
    async function sendResult() {
        if (sending || sent) return;

        const status = $("send-status");
        const btn = $("send-btn");

        const run = runId;
        sending = true;
        delete status.dataset.error;
        btn.disabled = true;
        setLoading(btn, true);
        btn.textContent = t("res.sending");
        status.textContent = t("res.sending.status");

        // Serverga faqat fan va tanlangan javoblar ketadi. Ism va telefonni server
        // kirish tokenidan o'zi oladi, ball va foizni ham o'zi hisoblaydi.
        const payload = {
            subject: quizSubject,
            answers: order.map((item, i) => ({
                id: item.id,
                choice: answers[i],
                seconds: Math.round(times[i] * 10) / 10
            }))
        };

        try {
            const token = window.Auth ? await window.Auth.getAccessToken() : null;
            if (!token) throw new Error(t("send.e.nosession"));

            const res = await fetch(RESULT_ENDPOINT, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(payload)
            });

            if (res.status === 404) throw new Error(t("send.e.404"));
            if (res.status === 401) throw new Error(t("send.e.401"));

            let data = null;
            try {
                data = await res.json();
            } catch (e) {
                // javob JSON emas
            }

            if (!res.ok || !data || !data.ok) {
                throw new Error(res.status === 429 ? t("send.e.wait") : t("send.e.server"));
            }

            if (run !== runId) return;
            sent = true;
            btn.textContent = t("res.sent");
            status.textContent = t("res.sent.status");
        } catch (err) {
            if (run !== runId) return;
            btn.disabled = false;
            btn.textContent = t("res.resend");
            status.dataset.error = "1";
            const msg = err instanceof TypeError ? t("send.e.network") : err.message;
            status.textContent = t("res.fail", { msg });
        } finally {
            setLoading(btn, false);
            if (run === runId) sending = false;
        }
    }

    // ---------- Tarix oynasi ----------
    function buildFilter() {
        const select = $("history-filter");
        const previous = select.value || "all";
        select.innerHTML = "";
        const all = document.createElement("option");
        all.value = "all";
        all.textContent = t("hist.all");
        select.appendChild(all);
        SUBJECTS.forEach((s) => {
            const option = document.createElement("option");
            option.value = s.id;
            option.textContent = subjectName(s);
            select.appendChild(option);
        });
        select.value = [...select.options].some((o) => o.value === previous) ? previous : "all";
    }

    function historyItem(r) {
        const subject = subjectById(r.subject);
        const li = makeEl("li", "h-item");
        li.style.setProperty("--c", subject ? subject.color : "#8b98a9");

        const head = makeEl("div", "h-head");
        const main = makeEl("div", "h-main");
        main.append(
            makeEl("strong", "h-title", subject ? subjectName(subject) : r.subject),
            makeEl("span", "h-date", formatDate(r.created_at, true))
        );
        if (r.local) main.appendChild(makeEl("span", "tag", t("hist.device")));
        head.append(main, makeEl("span", `pill big ${percentClass(r.percent)}`, `${r.percent}%`));
        li.appendChild(head);

        const meta = makeEl("div", "h-meta");
        const scoreBox = makeEl("div");
        scoreBox.append(makeEl("span", "h-label", t("hist.score")), makeEl("b", "", `${r.score} / ${r.total}`));
        const timeBox = makeEl("div");
        timeBox.append(makeEl("span", "h-label", t("hist.time")), makeEl("b", "", formatTime(r.seconds || 0)));
        meta.append(scoreBox, timeBox);
        li.appendChild(meta);

        const bar = makeEl("div", "h-bar");
        const fill = makeEl("div", `h-bar-fill ${percentClass(r.percent)}`);
        fill.style.width = `${Math.max(0, Math.min(100, r.percent))}%`;
        bar.appendChild(fill);
        li.appendChild(bar);

        const rows = (r.details || [])
            .map((d) => ({ q: QUESTIONS.find((q) => q.id === d.id), choice: d.choice, seconds: d.seconds }))
            .filter((row) => row.q);

        if (rows.length) {
            const toggle = makeEl("button", "link", t("hist.show"));
            toggle.type = "button";
            toggle.setAttribute("aria-expanded", "false");
            const review = makeEl("ol", "review");
            review.hidden = true;
            toggle.addEventListener("click", () => {
                const open = review.hidden;
                if (open && !review.childElementCount) renderReview(review, rows);
                review.hidden = !open;
                toggle.setAttribute("aria-expanded", String(open));
                toggle.textContent = t(open ? "hist.hide" : "hist.show");
            });
            li.append(toggle, review);
        }
        return li;
    }

    function renderHistory() {
        buildFilter();
        const list = $("history-list");
        list.innerHTML = "";
        $("history-empty").hidden = true;
        $("history-toolbar").hidden = false;
        setNote("history-notice", "");

        if (!history) {
            renderStats($("history-stats"), null, { withTime: true });
            const loadingRow = makeEl("li", "loading");
            loadingRow.setAttribute("role", "status");
            loadingRow.append(makeEl("span", "spinner"), makeEl("span", "", t("hist.loading")));
            list.appendChild(loadingRow);
            ensureHistory();
            return;
        }

        renderStats($("history-stats"), history.items, { withTime: true });

        if (history.error) setNote("history-notice", t("hist.error"), "info");
        else if (history.hasLocal) setNote("history-notice", t("hist.local"), "info");

        if (!history.items.length) {
            $("history-toolbar").hidden = true;
            $("history-empty-title").textContent = t("hist.empty.t");
            $("history-empty-text").textContent = t("hist.empty.d");
            $("history-empty-cta").hidden = false;
            $("history-empty").hidden = false;
            return;
        }

        const filter = $("history-filter").value;
        const items = filter === "all" ? history.items : history.items.filter((r) => r.subject === filter);
        if (!items.length) {
            $("history-empty-title").textContent = t("hist.none.filter");
            $("history-empty-text").textContent = "";
            $("history-empty-cta").hidden = true;
            $("history-empty").hidden = false;
            return;
        }
        items.forEach((r) => list.appendChild(historyItem(r)));
    }

    // ---------- Sozlamalar oynasi ----------
    function pressSegment(groupId, value) {
        document.querySelectorAll(`#${groupId} button`).forEach((btn) => {
            btn.setAttribute("aria-pressed", String(btn.dataset.value === value));
        });
    }

    function renderSettings() {
        pressSegment("seg-lang", settings.lang);
        pressSegment("seg-theme", settings.theme);
        pressSegment("seg-size", settings.size);
        $("sw-timer").setAttribute("aria-checked", String(Boolean(settings.timer)));
        $("sw-shuffle").setAttribute("aria-checked", String(Boolean(settings.shuffle)));
    }

    function wireSettings() {
        document.querySelectorAll("#seg-lang button").forEach((btn) => {
            btn.addEventListener("click", () => {
                setLanguage(btn.dataset.value);
                renderSettings();
            });
        });
        document.querySelectorAll("#seg-theme button").forEach((btn) => {
            btn.addEventListener("click", () => {
                settings.theme = btn.dataset.value;
                saveSettings();
                applySettings();
                renderSettings();
            });
        });
        document.querySelectorAll("#seg-size button").forEach((btn) => {
            btn.addEventListener("click", () => {
                settings.size = btn.dataset.value;
                saveSettings();
                applySettings();
                renderSettings();
            });
        });
        [["sw-timer", "timer"], ["sw-shuffle", "shuffle"]].forEach(([id, key]) => {
            $(id).addEventListener("click", () => {
                settings[key] = !settings[key];
                saveSettings();
                renderSettings();
            });
        });

        $("clear-history").addEventListener("click", async () => {
            if (!window.confirm(t("set.clear.confirm"))) return;
            const ok = await window.ResultsStore.clear();
            history = null;
            if (ok) {
                setNote("settings-notice", t("set.clear.done"), "success");
                ensureHistory(true);
            } else {
                setNote("settings-notice", t("set.clear.fail"), "error");
            }
        });
    }

    // ---------- Profil oynasi ----------
    function buildSwatches() {
        const box = $("swatches");
        box.innerHTML = "";
        window.Auth.AVATAR_COLORS.forEach((color) => {
            const btn = makeEl("button", "swatch");
            btn.type = "button";
            btn.style.background = color;
            btn.setAttribute("role", "radio");
            btn.setAttribute("aria-label", color);
            btn.setAttribute("aria-checked", String(color === profileColor));
            btn.addEventListener("click", () => {
                profileColor = color;
                box.querySelectorAll(".swatch").forEach((el) => el.setAttribute("aria-checked", String(el === btn)));
                paintProfileAvatar();
            });
            box.appendChild(btn);
        });
    }

    function paintProfileAvatar() {
        if (!user) return;
        paintAvatar($("profile-avatar"), user, profileColor);
        $("profile-name").textContent = window.Auth.displayName(user);
    }

    function renderProfileMeta() {
        if (!user) return;
        const phone = formatPhone(user.phone);
        $("acc-phone-row").hidden = !phone;
        $("acc-phone").textContent = phone;
        const tg = window.Auth.telegram(user);
        $("acc-email-row").hidden = Boolean(tg) || !user.email;
        $("acc-email").textContent = user.email || "";

        const provider = window.Auth.provider(user);
        $("acc-method").textContent = tg
            ? `${t("prof.method.telegram")} (${tg.label})`
            : window.Auth.hasPassword(user)
            ? t("prof.method.phone")
            : provider === "google"
              ? t("prof.method.google")
              : provider || t("common.dash");
        $("acc-joined").textContent = user.created_at ? formatDate(user.created_at, false) : t("common.dash");
    }

    function renderProfileStats() {
        renderStats($("profile-stats"), history && history.items);
    }

    function renderProfile() {
        if (!user) return;
        const meta = user.user_metadata || {};
        $("prof-nick").value = meta.nickname || "";
        $("prof-first").value = meta.first_name || "";
        $("prof-last").value = meta.last_name || "";
        profileColor = window.Auth.avatarColor(user);
        buildSwatches();
        paintProfileAvatar();
        renderProfileMeta();
        renderProfileStats();

        setNote("profile-notice", "");
        setNote("pass-notice", "");
        ["pass-cur", "pass-new", "pass-new2"].forEach((id) => {
            $(id).value = "";
            $(id).type = "password";
        });
        document.querySelectorAll("#pass-form .pass-toggle").forEach((btn) => {
            btn.setAttribute("aria-pressed", "false");
            btn.textContent = t("common.show");
        });

        const canChange = window.Auth.hasPassword(user);
        $("pass-fields").hidden = !canChange;
        $("pass-google").hidden = canChange;
        $("pass-google").dataset.i18n = window.Auth.telegram(user) ? "prof.pass.telegram" : "prof.pass.google";
        $("pass-google").textContent = t($("pass-google").dataset.i18n);
    }

    async function saveProfile(e) {
        e.preventDefault();
        if (profileBusy || !user) return;

        const nick = $("prof-nick").value.trim();
        const first = $("prof-first").value.trim().replace(/\s+/g, " ");
        const last = $("prof-last").value.trim().replace(/\s+/g, " ");

        if (nick && !window.Auth.isValidNick(nick)) return setNote("profile-notice", t("prof.e.nick"), "error");
        if ((first && !window.Auth.isValidName(first)) || (last && !window.Auth.isValidName(last))) {
            return setNote("profile-notice", t("prof.e.name"), "error");
        }

        const data = { nickname: nick, avatar_color: profileColor };
        // Ism-familiya bo'sh qoldirilsa (masalan Google hisobi), mavjud ma'lumot o'chirilmaydi
        if (first || last) {
            data.first_name = first;
            data.last_name = last;
            data.full_name = [first, last].filter(Boolean).join(" ");
        }

        setNote("profile-notice", "");
        profileBusy = true;
        const btn = $("profile-save");
        btn.disabled = true;
        setLoading(btn, true);
        btn.textContent = t("prof.saving");
        try {
            await window.Auth.updateProfile(data);
            setNote("profile-notice", t("prof.saved"), "success");
        } catch (err) {
            setNote("profile-notice", window.Auth.humanError(err), "error");
        } finally {
            profileBusy = false;
            btn.disabled = false;
            setLoading(btn, false);
            btn.textContent = t("prof.save");
        }
    }

    async function changePassword(e) {
        e.preventDefault();
        if (profileBusy || !user) return;

        const current = $("pass-cur").value;
        const next = $("pass-new").value;
        const next2 = $("pass-new2").value;

        if (!current) return setNote("pass-notice", t("auth.e.nopass"), "error");
        const problem = window.Auth.checkPassword(next);
        if (problem) return setNote("pass-notice", problem, "error");
        if (next !== next2) return setNote("pass-notice", t("auth.e.mismatch"), "error");

        setNote("pass-notice", "");
        profileBusy = true;
        const btn = $("pass-btn");
        btn.disabled = true;
        setLoading(btn, true);
        btn.textContent = t("prof.pass.busy");
        try {
            await window.Auth.changePassword(current, next);
            ["pass-cur", "pass-new", "pass-new2"].forEach((id) => ($(id).value = ""));
            setNote("pass-notice", t("prof.pass.done"), "success");
        } catch (err) {
            setNote("pass-notice", err && err.code === "wrong" ? t("prof.pass.wrong") : window.Auth.humanError(err), "error");
        } finally {
            profileBusy = false;
            btn.disabled = false;
            setLoading(btn, false);
            btn.textContent = t("prof.pass.btn");
        }
    }

    // ---------- Kirish holati (auth.js hodisalari) ----------
    document.addEventListener("auth:login", (e) => {
        user = e.detail.user;
        authState = "user";
        history = null;
        historyLoading = null;
        ensureHistory();
        if (["boot", "landing", "auth"].includes(activeScreen)) openScreen("dashboard");
        else renderTopbar();
    });

    document.addEventListener("auth:update", (e) => {
        user = e.detail.user;
        renderTopbar();
        if (activeScreen === "dashboard") renderDashboard();
        if (activeScreen === "profile") {
            paintProfileAvatar();
            renderProfileMeta();
        }
    });

    document.addEventListener("auth:logout", () => {
        clearInterval(tick);
        user = null;
        authState = "guest";
        history = null;
        order = [];
        finalStats = null;
        toggleMenu(false);
        openScreen("landing");
    });

    // Til almashganda ko'rinib turgan oynani qayta chizish
    document.addEventListener("i18n:change", () => {
        renderTopbar();
        switch (activeScreen) {
            case "landing": renderLanding(); break;
            case "dashboard": renderDashboard(); break;
            case "quiz":
                $("quiz-subject").textContent = subjectById(quizSubject) ? subjectName(subjectById(quizSubject)) : "";
                paintNextLabel();
                updateTimer();
                break;
            case "result":
                fillResult();
                renderReview($("review"), order.map((q, i) => ({ q, choice: answers[i], seconds: times[i] })));
                break;
            case "history": renderHistory(); break;
            case "settings": renderSettings(); break;
            case "profile":
                renderProfileMeta();
                renderProfileStats();
                break;
            default: break;
        }
    });

    // ---------- Hodisalarni ulash ----------
    $("brand").addEventListener("click", () => go(authState === "user" ? "dashboard" : "landing"));

    document.querySelectorAll(".nav-btn").forEach((btn) => {
        btn.addEventListener("click", () => go(btn.dataset.nav));
    });

    document.addEventListener("click", (e) => {
        const opener = e.target.closest("[data-open-auth]");
        if (opener) {
            openAuth(opener.dataset.openAuth);
            return;
        }
        if (!$("user-menu").contains(e.target)) toggleMenu(false);
    });

    $("auth-home").addEventListener("click", () => openScreen("landing"));

    $("quick-theme").addEventListener("click", () => {
        settings.theme = isDark() ? "light" : "dark";
        saveSettings();
        applySettings();
    });

    $("guest-lang").addEventListener("change", (e) => setLanguage(e.target.value));

    $("avatar-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        toggleMenu();
    });

    document.querySelectorAll("#menu [data-go]").forEach((btn) => {
        btn.addEventListener("click", () => {
            toggleMenu(false);
            go(btn.dataset.go);
        });
    });

    $("logout-btn").addEventListener("click", () => {
        toggleMenu(false);
        if (activeScreen === "quiz" && !window.confirm(t("quiz.exit.confirm"))) return;
        if (window.Auth) window.Auth.signOut();
    });

    $("profile-logout").addEventListener("click", () => {
        if (window.Auth) window.Auth.signOut();
    });

    $("quiz-exit").addEventListener("click", () => go("dashboard"));
    $("next-btn").addEventListener("click", nextQuestion);
    $("send-btn").addEventListener("click", sendResult);
    $("retry-btn").addEventListener("click", () => startQuiz(quizSubject));
    $("res-subjects-btn").addEventListener("click", () => openScreen("dashboard"));
    $("res-history-btn").addEventListener("click", () => openScreen("history"));
    $("history-filter").addEventListener("change", renderHistory);
    $("history-empty-cta").addEventListener("click", () => openScreen("dashboard"));
    $("profile-form").addEventListener("submit", saveProfile);
    $("pass-form").addEventListener("submit", changePassword);
    wireSettings();

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") toggleMenu(false);
        if ($("quiz-screen").hidden) return;

        const idx = ["a", "b", "c", "d"].indexOf(e.key.toLowerCase());
        if (idx !== -1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            selectOption(idx);
        } else if (e.key === "Enter" && !$("next-btn").disabled) {
            e.preventDefault();
            nextQuestion();
        }
    });

    // ---------- Ishga tushirish ----------
    applySettings();
    window.I18n.apply();
    $("guest-lang").value = settings.lang;
    renderLanding();
    showScreen("boot");

    // Agar kirish moduli yuklanmasa, foydalanuvchi qotib qolmasligi uchun
    setTimeout(() => {
        if (activeScreen === "boot") {
            const text = $("boot-text");
            text.removeAttribute("data-i18n");
            text.textContent = t("boot.fail");
            const spin = document.querySelector("#boot-screen .spinner");
            if (spin) spin.hidden = true;
        }
    }, 10000);
})();
