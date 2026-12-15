// ============================================================
//  KIRISH / RO'YXATDAN O'TISH (Supabase Auth)
//  - Telefon + parol bilan ro'yxatdan o'tish (SMS kod bilan tasdiqlanadi)
//  - Telefon + parol bilan kirish
//  - Google orqali kirish
//  - "Parolni unutdingizmi?" -> SMS kod -> yangi parol
//  - Profil: nik nom, ism, avatar rangi, parolni o'zgartirish
// Parollar brauzerda saqlanmaydi, Supabase serverida xavfsiz (hash) holda turadi.
// Matnlar js/i18n.js ichida (uz / ru / en).
// ============================================================
(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);
    const t = (key, params) => window.I18n.t(key, params);
    const cfg = window.APP_CONFIG || {};
    const configured =
        Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) &&
        !/BU_YERGA/.test(`${cfg.SUPABASE_URL}${cfg.SUPABASE_ANON_KEY}`);
    const sdkReady = Boolean(window.supabase && window.supabase.createClient);

    const sb =
        configured && sdkReady
            ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
                  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
              })
            : null;

    const RESEND_SECONDS = 60; // Supabase bir xil raqamga 60 soniyada bir marta kod yuboradi
    const AVATAR_COLORS = ["#8b7cf6", "#7aa2ff", "#5fc8f2", "#c0a2ff", "#6f8ff0", "#f472b6", "#4ade80", "#fbbf24"];

    let currentUser = null;
    let resetting = false; // parolni tiklash jarayonida kirish hodisalari e'tiborga olinmaydi
    let pending = null;    // { phone, flow: "signup" | "reset", verified: boolean }
    let resendTimer = null;
    let busy = false;
    let currentPanel = "login";
    let noticeState = null; // { key, params, type } yoki { text, type }

    // ---------- Panellar ----------
    const PANELS = {
        login: { form: "login-form", tabs: true, focus: "login-phone" },
        register: { form: "register-form", tabs: true, focus: "reg-first" },
        verify: { form: "verify-form", tabs: false, focus: "verify-code" },
        forgot: { form: "forgot-form", tabs: false, focus: "forgot-phone" },
        reset: { form: "reset-form", tabs: false, focus: "reset-code" },
        telegram: { form: "telegram-form", tabs: false, focus: "tg-who" },
        tgcode: { form: "tgcode-form", tabs: false, focus: "tg-code" }
    };

    function paintPanelTexts(name) {
        $("auth-title").textContent = t(`auth.title.${name}`);
        $("auth-sub").textContent = t(`auth.sub.${name}`);
    }

    function showPanel(name, keepNotice) {
        currentPanel = name;
        Object.keys(PANELS).forEach((key) => {
            $(PANELS[key].form).hidden = key !== name;
        });
        const meta = PANELS[name];
        $("tabs").hidden = !meta.tabs;
        $("oauth-block").hidden = !meta.tabs;
        $("tab-login").classList.toggle("active", name === "login");
        $("tab-register").classList.toggle("active", name === "register");
        $("tab-login").setAttribute("aria-selected", String(name === "login"));
        $("tab-register").setAttribute("aria-selected", String(name === "register"));
        paintPanelTexts(name);
        // Sozlama kiritilmagan bo'lsa, sababini ko'rsatuvchi xabar yo'qolib ketmasin
        if (!keepNotice && sb) setNotice("");
        const first = $(meta.focus);
        if (first && !$("auth-screen").hidden) first.focus();
    }

    // Xabar kalit orqali berilsa, til almashganda qayta tarjima qilinadi
    function setNotice(content, type, params) {
        const el = $("auth-notice");
        if (!content) {
            noticeState = null;
            el.hidden = true;
            el.textContent = "";
            el.className = "notice";
            return;
        }
        noticeState = { content, type: type || "info", params };
        paintNotice();
    }

    function paintNotice() {
        const el = $("auth-notice");
        if (!noticeState) return;
        const { content, type, params } = noticeState;
        el.textContent = content.startsWith("@") ? content.slice(1) : t(content, params);
        el.className = `notice ${type}`;
        el.hidden = false;
    }

    // Tayyor matnni (tarjimasiz) ko'rsatish uchun "@" bilan boshlanadi
    const raw = (text) => `@${text}`;

    function setBusy(btnId, on, labelKey) {
        busy = on;
        const btn = $(btnId);
        if (!btn) return;
        if (on) {
            btn.dataset.label = btn.textContent;
            btn.textContent = t(labelKey);
            btn.disabled = true;
        } else {
            if (btn.dataset.label) btn.textContent = btn.dataset.label;
            btn.disabled = false;
        }
    }

    // ---------- Tekshiruvlar ----------
    const NAME_RE = /^[\p{L}][\p{L}\p{M}'’ʻʼ\- ]{1,29}$/u;
    const NICK_RE = /^[\p{L}\d._]{3,20}$/u;

    function formatPhoneInput(input) {
        let d = input.value.replace(/\D/g, "");
        if (d.startsWith("998") && d.length > 9) d = d.slice(3);
        d = d.slice(0, 9);
        input.value = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)]
            .filter(Boolean)
            .join(" ");
    }

    function readPhone(input) {
        const d = input.value.replace(/\D/g, "");
        return /^\d{9}$/.test(d) ? `+998${d}` : null;
    }

    function maskPhone(phone) {
        return `+998 ${phone.slice(4, 6)} *** ** ${phone.slice(-2)}`;
    }

    // Xato bo'lsa matn qaytaradi, to'g'ri bo'lsa bo'sh satr
    function checkPassword(p) {
        if (p.length < 8) return t("auth.e.passmin");
        if (p.length > 72) return t("auth.e.passmax");
        if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return t("auth.e.passmix");
        return "";
    }

    function humanKey(err) {
        const rawMsg = err && err.message ? String(err.message) : String(err || "");
        const msg = rawMsg.toLowerCase();
        const status = err && err.status;

        if (msg.includes("invalid login credentials")) return ["err.creds"];
        if (msg.includes("already registered") || msg.includes("already been registered")) return ["err.exists"];
        if (msg.includes("expired") || (msg.includes("otp") && msg.includes("invalid"))) return ["err.code"];
        if (msg.includes("security purposes") || msg.includes("rate limit") || status === 429) return ["err.rate"];
        if (msg.includes("same password") || msg.includes("different from the old")) return ["err.same"];
        if (msg.includes("password") && (msg.includes("least") || msg.includes("weak") || msg.includes("short"))) return ["err.weak"];
        if (msg.includes("phone") && msg.includes("disabled")) return ["err.phoneoff"];
        if (msg.includes("failed to fetch") || msg.includes("network")) return ["err.network"];
        if (msg.includes("sms") || msg.includes("hook")) return ["err.sms"];
        console.error("[quiz.dev] xato:", rawMsg || err);
        return ["err.generic"];
    }

    function humanError(err) {
        const [key, params] = humanKey(err);
        return t(key, params);
    }

    function showError(err) {
        const [key, params] = humanKey(err);
        setNotice(key, "error", params);
    }

    function isUnknownUserError(err) {
        return /signups? not allowed|user not found|not found/i.test((err && err.message) || "");
    }

    // ---------- Foydalanuvchi ma'lumotlari ----------
    function meta(user) {
        return (user && user.user_metadata) || {};
    }

    function nickname(user) {
        return String(meta(user).nickname || "").trim();
    }

    function fullName(user) {
        const m = meta(user);
        return [m.first_name, m.last_name].filter(Boolean).join(" ") || m.full_name || m.name || "";
    }

    function displayName(user) {
        const nick = nickname(user);
        if (nick) return nick;
        const full = fullName(user);
        if (full) return full;
        const tg = telegram(user);
        if (tg) return tg.label;
        if (user && user.phone) return `+${String(user.phone).replace(/^\+/, "")}`;
        if (user && user.email) return user.email;
        return t("user.fallback");
    }

    function shortName(user) {
        return nickname(user) || meta(user).first_name || displayName(user);
    }

    function initials(user) {
        const nick = nickname(user);
        const m = meta(user);
        let letters = "";
        if (m.first_name || m.last_name) {
            letters = `${(m.first_name || "").charAt(0)}${(m.last_name || "").charAt(0)}`;
        } else if (nick) {
            letters = nick.slice(0, 2);
        } else {
            const full = fullName(user).split(/\s+/).filter(Boolean);
            letters = full.length > 1 ? `${full[0].charAt(0)}${full[1].charAt(0)}` : (full[0] || "").slice(0, 2);
        }
        return (letters || "U").toUpperCase();
    }

    function avatarColor(user) {
        const c = meta(user).avatar_color;
        return AVATAR_COLORS.includes(c) ? c : AVATAR_COLORS[0];
    }

    // Parol bilan kirgan (telefon) foydalanuvchimi? Google foydalanuvchilarida parol yo'q
    function hasPassword(user) {
        return Boolean(user && user.phone);
    }

    function provider(user) {
        return (user && user.app_metadata && user.app_metadata.provider) || "";
    }

    // Telegram orqali ochilgan hisobmi? (app_metadata'ni faqat server yozadi)
    function telegram(user) {
        const m = (user && user.app_metadata) || {};
        if (!m.telegram_id) return null;
        return { id: m.telegram_id, label: m.telegram_username ? `@${m.telegram_username}` : `ID ${m.telegram_id}` };
    }

    // ---------- Sessiya va hodisalar ----------
    function emit(name, detail) {
        document.dispatchEvent(new CustomEvent(name, { detail }));
    }

    function applySession(session) {
        if (resetting) return;
        const user = session && session.user ? session.user : null;
        if (user) {
            const isNew = !currentUser;
            currentUser = user;
            emit(isNew ? "auth:login" : "auth:update", { user });
        } else if (currentUser) {
            currentUser = null;
            showPanel("login");
            emit("auth:logout");
        }
    }

    async function getAccessToken() {
        if (!sb) return null;
        const { data } = await sb.auth.getSession();
        return data && data.session ? data.session.access_token : null;
    }

    async function signOut() {
        if (!sb) return;
        await sb.auth.signOut();
        applySession(null);
        setNotice("auth.loggedout", "info");
    }

    // Profil ma'lumotlarini yangilash (user_metadata)
    async function updateProfile(data) {
        if (!sb || !currentUser) throw new Error("not signed in");
        const { data: res, error } = await sb.auth.updateUser({ data });
        if (error) throw error;
        if (res && res.user) {
            currentUser = res.user;
            emit("auth:update", { user: currentUser });
        }
        return currentUser;
    }

    // Parolni o'zgartirish: avval joriy parol tekshiriladi
    async function changePassword(current, next) {
        if (!sb || !currentUser || !hasPassword(currentUser)) throw new Error("no password account");
        const phone = `+${String(currentUser.phone).replace(/^\+/, "")}`;
        const { error: checkError } = await sb.auth.signInWithPassword({ phone, password: current });
        if (checkError) {
            if (/invalid login credentials/i.test(checkError.message || "")) {
                const wrong = new Error("wrong password");
                wrong.code = "wrong";
                throw wrong;
            }
            throw checkError;
        }
        const { error } = await sb.auth.updateUser({ password: next });
        if (error) throw error;
    }

    window.Auth = {
        getUser: () => currentUser,
        client: () => sb,
        getAccessToken,
        signOut,
        showPanel,
        updateProfile,
        changePassword,
        checkPassword,
        humanError,
        displayName,
        shortName,
        nickname,
        initials,
        avatarColor,
        hasPassword,
        provider,
        telegram,
        isValidName: (v) => NAME_RE.test(v),
        isValidNick: (v) => NICK_RE.test(v),
        AVATAR_COLORS
    };

    // ---------- SMS kod uchun sanoq ----------
    function startResendCountdown(btn) {
        clearInterval(resendTimer);
        let left = RESEND_SECONDS;
        btn.disabled = true;
        btn.textContent = `${t("auth.resend")} (${left})`;
        resendTimer = setInterval(() => {
            left -= 1;
            if (left <= 0) {
                clearInterval(resendTimer);
                btn.disabled = false;
                btn.textContent = t("auth.resend");
            } else {
                btn.textContent = `${t("auth.resend")} (${left})`;
            }
        }, 1000);
    }

    function openVerify(key, params) {
        showPanel("verify", true);
        $("verify-text").textContent = t(key, params);
        $("verify-code").value = "";
        $("verify-code").focus();
        startResendCountdown($("verify-resend"));
    }

    // ---------- Ro'yxatdan o'tish ----------
    async function handleRegister(e) {
        e.preventDefault();
        if (busy) return;

        const first = $("reg-first").value.trim().replace(/\s+/g, " ");
        const last = $("reg-last").value.trim().replace(/\s+/g, " ");
        const phone = readPhone($("reg-phone"));
        const pass = $("reg-password").value;
        const pass2 = $("reg-password2").value;

        if (!NAME_RE.test(first)) return setNotice("auth.e.first", "error");
        if (!NAME_RE.test(last)) return setNotice("auth.e.last", "error");
        if (!phone) return setNotice("auth.e.phone", "error");
        const passError = checkPassword(pass);
        if (passError) return setNotice(raw(passError), "error");
        if (pass !== pass2) return setNotice("auth.e.mismatch", "error");

        setNotice("");
        setBusy("register-btn", true, "auth.busy.send");
        try {
            const { data, error } = await sb.auth.signUp({
                phone,
                password: pass,
                options: { data: { first_name: first, last_name: last, full_name: `${first} ${last}` } }
            });
            if (error) throw error;

            if (data && data.session) {
                // Serverda telefon tasdiqlash o'chirilgan bo'lsa, darhol kiradi
                applySession(data.session);
                return;
            }
            pending = { phone, flow: "signup", verified: false };
            openVerify("auth.sent.verify", { phone: maskPhone(phone) });
        } catch (err) {
            showError(err);
        } finally {
            setBusy("register-btn", false);
        }
    }

    async function handleVerify(e) {
        e.preventDefault();
        if (busy || !pending) return;

        const code = $("verify-code").value.replace(/\D/g, "");
        if (code.length !== 6) return setNotice("auth.e.code", "error");

        setNotice("");
        setBusy("verify-btn", true, "auth.busy.verify");
        try {
            const { data, error } = await sb.auth.verifyOtp({ phone: pending.phone, token: code, type: "sms" });
            if (error) throw error;
            clearInterval(resendTimer);
            pending = null;
            applySession(data && data.session);
        } catch (err) {
            showError(err);
        } finally {
            setBusy("verify-btn", false);
        }
    }

    // ---------- Kirish ----------
    async function handleLogin(e) {
        e.preventDefault();
        if (busy) return;

        const phone = readPhone($("login-phone"));
        const pass = $("login-password").value;
        if (!phone) return setNotice("auth.e.phone", "error");
        if (!pass) return setNotice("auth.e.nopass", "error");

        setNotice("");
        setBusy("login-btn", true, "auth.busy.login");
        try {
            const { data, error } = await sb.auth.signInWithPassword({ phone, password: pass });
            if (error) {
                if (/not confirmed/i.test(error.message || "")) {
                    // Ro'yxatdan o'tgan, lekin telefonni tasdiqlamagan: yangi kod yuboramiz
                    pending = { phone, flow: "signup", verified: false };
                    const res = await sb.auth.resend({ type: "sms", phone });
                    if (res.error) throw res.error;
                    openVerify("auth.unverified", { phone: maskPhone(phone) });
                    return;
                }
                throw error;
            }
            applySession(data.session);
        } catch (err) {
            showError(err);
        } finally {
            setBusy("login-btn", false);
        }
    }

    // ---------- Google ----------
    async function handleGoogle() {
        if (busy) return;
        setNotice("");
        setBusy("google-btn", true, "auth.busy.google");
        try {
            const { error } = await sb.auth.signInWithOAuth({
                provider: "google",
                options: { redirectTo: `${window.location.origin}${window.location.pathname}` }
            });
            if (error) throw error;
            // Muvaffaqiyatli bo'lsa sahifa Google'ga o'tib ketadi
        } catch (err) {
            showError(err);
            setBusy("google-btn", false);
        }
    }

    // ---------- Telegram ----------
    const TG_ENDPOINT = "/.netlify/functions/telegram-auth";
    let tgWho = "";
    let tgBot = "";

    function paintBotLink() {
        const link = $("tg-bot-link");
        link.hidden = !tgBot;
        if (!tgBot) return;
        link.href = `https://t.me/${tgBot}?start=login`;
        link.textContent = t("tg.open", { bot: tgBot });
    }

    async function openTelegram() {
        showPanel("telegram");
        if (tgBot) return;
        try {
            const data = await (await fetch(TG_ENDPOINT)).json();
            tgBot = (data && data.bot) || "";
            paintBotLink();
        } catch (e) {
            // havola chiqmaydi, xato kod yuborishda ko'rsatiladi
        }
    }

    // Muvaffaqiyatda javobni qaytaradi, aks holda xabar ko'rsatib null qaytaradi
    async function callTelegram(payload) {
        const res = await fetch(TG_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data && data.ok) return data;

        if (data && data.bot) {
            tgBot = data.bot;
            paintBotLink();
        }
        const keys = { who: "tg.e.who", not_started: "tg.e.start", rate: "err.rate", code: "err.code" };
        setNotice((data && keys[data.reason]) || "tg.e.server", "error");
        return null;
    }

    function showCodePanel() {
        showPanel("tgcode", true);
        $("tg-code").value = "";
        $("tg-code").focus();
        setNotice("tg.sent", "success");
        startResendCountdown($("tg-resend"));
    }

    async function handleTelegramSend(e) {
        e.preventDefault();
        if (busy) return;
        const who = $("tg-who").value.trim();
        if (!who) return setNotice("tg.e.who", "error");

        setNotice("");
        setBusy("tg-send-btn", true, "auth.busy.send");
        try {
            if (await callTelegram({ action: "send", who })) {
                tgWho = who;
                showCodePanel();
            }
        } catch (err) {
            showError(err);
        } finally {
            setBusy("tg-send-btn", false);
        }
    }

    async function handleTelegramResend() {
        if (busy) return;
        const btn = $("tg-resend");
        btn.disabled = true;
        busy = true;
        try {
            if (await callTelegram({ action: "send", who: tgWho })) showCodePanel();
            else btn.disabled = false;
        } catch (err) {
            showError(err);
            btn.disabled = false;
        } finally {
            busy = false;
        }
    }

    async function handleTelegramVerify(e) {
        e.preventDefault();
        if (busy) return;
        const code = $("tg-code").value.replace(/\D/g, "");
        if (code.length !== 6) return setNotice("auth.e.code", "error");

        setNotice("");
        setBusy("tg-verify-btn", true, "auth.busy.verify");
        try {
            const result = await callTelegram({ action: "verify", who: tgWho, code });
            if (!result) return;
            const { data, error } = await sb.auth.verifyOtp({ token_hash: result.token_hash, type: "magiclink" });
            if (error) throw error;
            clearInterval(resendTimer);
            applySession(data && data.session);
        } catch (err) {
            showError(err);
        } finally {
            setBusy("tg-verify-btn", false);
        }
    }

    // ---------- Parolni tiklash ----------
    async function handleForgot(e) {
        e.preventDefault();
        if (busy) return;

        const phone = readPhone($("forgot-phone"));
        if (!phone) return setNotice("auth.e.phone", "error");

        setNotice("");
        setBusy("forgot-btn", true, "auth.busy.send");
        try {
            const { error } = await sb.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
            // Raqam bazada yo'q bo'lsa ham bir xil javob beramiz (raqamlarni aniqlab bo'lmasligi uchun)
            if (error && !isUnknownUserError(error)) throw error;

            pending = { phone, flow: "reset", verified: false };
            showPanel("reset", true);
            $("reset-text").textContent = t("auth.reset.sent", { phone: maskPhone(phone) });
            ["reset-code", "reset-password", "reset-password2"].forEach((id) => ($(id).value = ""));
            $("reset-code").focus();
            startResendCountdown($("reset-resend"));
        } catch (err) {
            showError(err);
        } finally {
            setBusy("forgot-btn", false);
        }
    }

    async function handleReset(e) {
        e.preventDefault();
        if (busy || !pending) return;

        const code = $("reset-code").value.replace(/\D/g, "");
        const pass = $("reset-password").value;
        const pass2 = $("reset-password2").value;

        if (!pending.verified && code.length !== 6) return setNotice("auth.e.code", "error");
        const passError = checkPassword(pass);
        if (passError) return setNotice(raw(passError), "error");
        if (pass !== pass2) return setNotice("auth.e.mismatch", "error");

        setNotice("");
        resetting = true;
        setBusy("reset-btn", true, "auth.busy.reset");
        try {
            if (!pending.verified) {
                const { error } = await sb.auth.verifyOtp({ phone: pending.phone, token: code, type: "sms" });
                if (error) throw error;
                pending.verified = true;
            }
            const { error: updateError } = await sb.auth.updateUser({ password: pass });
            if (updateError) throw updateError;

            await sb.auth.signOut();
            clearInterval(resendTimer);
            pending = null;
            showPanel("login");
            setNotice("auth.reset.done", "success");
        } catch (err) {
            showError(err);
        } finally {
            resetting = false;
            setBusy("reset-btn", false);
        }
    }

    async function leaveReset() {
        clearInterval(resendTimer);
        if (pending && pending.verified) {
            // Kod tasdiqlangan, lekin parol o'zgarmagan: vaqtinchalik sessiyani yopamiz
            resetting = true;
            try {
                await sb.auth.signOut();
            } finally {
                resetting = false;
            }
        }
        pending = null;
        showPanel("login");
    }

    async function resendCode() {
        if (busy || !pending) return;
        const btn = $(pending.flow === "signup" ? "verify-resend" : "reset-resend");
        btn.disabled = true;
        busy = true;
        try {
            if (pending.flow === "signup") {
                const { error } = await sb.auth.resend({ type: "sms", phone: pending.phone });
                if (error) throw error;
            } else {
                const { error } = await sb.auth.signInWithOtp({
                    phone: pending.phone,
                    options: { shouldCreateUser: false }
                });
                if (error && !isUnknownUserError(error)) throw error;
            }
            setNotice("auth.newcode", "success");
            startResendCountdown(btn);
        } catch (err) {
            showError(err);
            btn.disabled = false;
        } finally {
            busy = false;
        }
    }

    // ---------- Google xatosini URL'dan o'qish ----------
    function readUrlError() {
        const source = window.location.hash.replace(/^#/, "") || window.location.search.replace(/^\?/, "");
        const params = new URLSearchParams(source);
        const description = params.get("error_description");
        if (description) {
            setNotice("auth.google.err", "error", { msg: description });
            window.history.replaceState(null, "", window.location.pathname);
        }
    }

    // ---------- Parol "Ko'rsat / Yashir" tugmalari ----------
    function syncToggles() {
        document.querySelectorAll(".pass-toggle").forEach((btn) => {
            const input = $(btn.dataset.target);
            btn.textContent = input && input.type === "text" ? t("common.hide") : t("common.show");
        });
    }

    // ---------- Hodisalarni ulash ----------
    function wireEvents() {
        ["login-phone", "reg-phone", "forgot-phone"].forEach((id) => {
            $(id).addEventListener("input", () => formatPhoneInput($(id)));
        });
        ["verify-code", "reset-code", "tg-code"].forEach((id) => {
            $(id).addEventListener("input", () => {
                $(id).value = $(id).value.replace(/\D/g, "").slice(0, 6);
            });
        });

        document.addEventListener("click", (e) => {
            const toggle = e.target.closest(".pass-toggle");
            if (!toggle) return;
            const input = $(toggle.dataset.target);
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            toggle.setAttribute("aria-pressed", String(show));
            syncToggles();
        });

        // Til almashganda dinamik matnlarni yangilash
        document.addEventListener("i18n:change", () => {
            paintPanelTexts(currentPanel);
            paintNotice();
            syncToggles();
            paintBotLink();
        });

        $("tab-login").addEventListener("click", () => showPanel("login"));
        $("tab-register").addEventListener("click", () => showPanel("register"));
        $("forgot-link").addEventListener("click", () => {
            $("forgot-phone").value = $("login-phone").value;
            showPanel("forgot");
        });
        $("forgot-back").addEventListener("click", () => showPanel("login"));
        $("reset-back").addEventListener("click", leaveReset);
        $("verify-back").addEventListener("click", () => {
            clearInterval(resendTimer);
            pending = null;
            showPanel("register");
        });
        $("verify-resend").addEventListener("click", resendCode);
        $("reset-resend").addEventListener("click", resendCode);

        $("login-form").addEventListener("submit", handleLogin);
        $("register-form").addEventListener("submit", handleRegister);
        $("verify-form").addEventListener("submit", handleVerify);
        $("forgot-form").addEventListener("submit", handleForgot);
        $("reset-form").addEventListener("submit", handleReset);
        $("google-btn").addEventListener("click", handleGoogle);

        $("telegram-btn").addEventListener("click", openTelegram);
        $("telegram-form").addEventListener("submit", handleTelegramSend);
        $("tgcode-form").addEventListener("submit", handleTelegramVerify);
        $("tg-resend").addEventListener("click", handleTelegramResend);
        $("tg-back").addEventListener("click", () => showPanel("login"));
        $("tgcode-back").addEventListener("click", () => {
            clearInterval(resendTimer);
            showPanel("telegram");
        });
    }

    // ---------- Ishga tushirish ----------
    // DOMContentLoaded'da: shunda main.js ham hodisalarni tinglashga ulangan bo'ladi.
    async function init() {
        wireEvents();
        syncToggles();
        showPanel("login");

        if (!configured || !sdkReady) {
            setNotice(configured ? "auth.nosdk" : "auth.noconfig", "error");
            document
                .querySelectorAll("#auth-screen button[type=submit], #google-btn, #telegram-btn")
                .forEach((btn) => (btn.disabled = true));
            emit("auth:logout");
            return;
        }

        sb.auth.onAuthStateChange((_event, session) => applySession(session));

        const { data } = await sb.auth.getSession();
        if (data && data.session) applySession(data.session);
        else emit("auth:logout");
        readUrlError();
    }

    document.addEventListener("DOMContentLoaded", init);
})();
