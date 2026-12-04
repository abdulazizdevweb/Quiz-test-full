// ============================================================
//  KIRISH / RO'YXATDAN O'TISH (Supabase Auth)
//  - Telefon + parol bilan ro'yxatdan o'tish (SMS kod bilan tasdiqlanadi)
//  - Telefon + parol bilan kirish
//  - Google orqali kirish
//  - "Parolni unutdingizmi?" -> SMS kod -> yangi parol
// Parollar brauzerda saqlanmaydi, Supabase serverida xavfsiz (hash) holda turadi.
// ============================================================
(function () {
    "use strict";

    const $ = (id) => document.getElementById(id);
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

    let currentUser = null;
    let resetting = false; // parolni tiklash jarayonida kirish hodisalari e'tiborga olinmaydi
    let pending = null;    // { phone, flow: "signup" | "reset", verified: boolean }
    let resendTimer = null;
    let busy = false;

    // ---------- Panellar ----------
    const PANELS = {
        login: {
            form: "login-form", tabs: true, focus: "login-phone",
            title: "Hisobga kirish",
            sub: "Telefon raqam va parolingiz bilan kiring."
        },
        register: {
            form: "register-form", tabs: true, focus: "reg-first",
            title: "Yangi hisob yaratish",
            sub: "Ma'lumotlaringizni kiriting. Telefon raqamingizga SMS kod yuboriladi."
        },
        verify: {
            form: "verify-form", tabs: false, focus: "verify-code",
            title: "Telefonni tasdiqlash",
            sub: "Raqam sizniki ekanini SMS kod bilan tasdiqlaymiz."
        },
        forgot: {
            form: "forgot-form", tabs: false, focus: "forgot-phone",
            title: "Parolni tiklash",
            sub: "Ro'yxatdan o'tgan telefon raqamingizni yozing, SMS kod yuboramiz."
        },
        reset: {
            form: "reset-form", tabs: false, focus: "reset-code",
            title: "Yangi parol o'rnatish",
            sub: "SMS kodni kiriting va yangi parol o'ylab toping."
        }
    };

    function showPanel(name, keepNotice) {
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
        $("auth-title").textContent = meta.title;
        $("auth-sub").textContent = meta.sub;
        // Sozlama kiritilmagan bo'lsa, sababini ko'rsatuvchi xabar yo'qolib ketmasin
        if (!keepNotice && sb) setNotice("");
        const first = $(meta.focus);
        if (first && !$("auth-screen").hidden) first.focus();
    }

    function setNotice(text, type) {
        const el = $("auth-notice");
        if (!text) {
            el.hidden = true;
            el.textContent = "";
            el.className = "notice";
            return;
        }
        el.textContent = text;
        el.className = `notice ${type || "info"}`;
        el.hidden = false;
    }

    function setBusy(btnId, on, label) {
        busy = on;
        const btn = $(btnId);
        if (!btn) return;
        if (on) {
            btn.dataset.label = btn.textContent;
            btn.textContent = label;
            btn.disabled = true;
        } else {
            if (btn.dataset.label) btn.textContent = btn.dataset.label;
            btn.disabled = false;
        }
    }

    // ---------- Tekshiruvlar ----------
    const NAME_RE = /^[\p{L}][\p{L}\p{M}'’ʻʼ\- ]{1,29}$/u;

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

    function checkPassword(p) {
        if (p.length < 8) return "Parol kamida 8 ta belgidan iborat bo'lsin.";
        if (p.length > 72) return "Parol 72 ta belgidan oshmasin.";
        if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Parolda kamida bitta harf va bitta raqam bo'lsin.";
        return "";
    }

    function humanError(err) {
        const raw = err && err.message ? String(err.message) : String(err || "");
        const msg = raw.toLowerCase();
        const status = err && err.status;

        if (msg.includes("invalid login credentials")) return "Telefon raqam yoki parol noto'g'ri.";
        if (msg.includes("already registered") || msg.includes("already been registered"))
            return "Bu telefon raqam allaqachon ro'yxatdan o'tgan. \"Kirish\" bo'limidan foydalaning.";
        if (msg.includes("expired") || (msg.includes("otp") && msg.includes("invalid")))
            return "Kod noto'g'ri yoki muddati tugagan.";
        if (msg.includes("security purposes") || msg.includes("rate limit") || status === 429)
            return "Juda ko'p urinish bo'ldi. Bir ozdan keyin qayta urinib ko'ring.";
        if (msg.includes("same password") || msg.includes("different from the old"))
            return "Yangi parol eskisidan farq qilishi kerak.";
        if (msg.includes("password") && (msg.includes("least") || msg.includes("weak") || msg.includes("short")))
            return "Parol juda qisqa yoki oddiy. Kuchliroq parol tanlang.";
        if (msg.includes("phone") && msg.includes("disabled"))
            return "Telefon orqali kirish serverda yoqilmagan (Supabase sozlamasini tekshiring).";
        if (msg.includes("failed to fetch") || msg.includes("network"))
            return "Internetga ulanib bo'lmadi. Aloqani tekshiring.";
        if (msg.includes("sms") || msg.includes("hook"))
            return "SMS yuborib bo'lmadi. Keyinroq qayta urinib ko'ring.";
        return `Xatolik: ${raw || "noma'lum xato"}`;
    }

    function isUnknownUserError(err) {
        return /signups? not allowed|user not found|not found/i.test((err && err.message) || "");
    }

    // ---------- Sessiya va hodisalar ----------
    function emit(name, detail) {
        document.dispatchEvent(new CustomEvent(name, { detail }));
    }

    function displayName(user) {
        const m = (user && user.user_metadata) || {};
        const full = [m.first_name, m.last_name].filter(Boolean).join(" ") || m.full_name || m.name;
        if (full) return full;
        if (user && user.phone) return `+${String(user.phone).replace(/^\+/, "")}`;
        if (user && user.email) return user.email;
        return "Foydalanuvchi";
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
        setNotice("Tizimdan chiqdingiz.", "info");
    }

    window.Auth = {
        getUser: () => currentUser,
        getAccessToken,
        signOut,
        displayName
    };

    // ---------- SMS kod uchun sanoq ----------
    function startResendCountdown(btn) {
        clearInterval(resendTimer);
        const label = "Kodni qayta yuborish";
        let left = RESEND_SECONDS;
        btn.disabled = true;
        btn.textContent = `${label} (${left})`;
        resendTimer = setInterval(() => {
            left -= 1;
            if (left <= 0) {
                clearInterval(resendTimer);
                btn.disabled = false;
                btn.textContent = label;
            } else {
                btn.textContent = `${label} (${left})`;
            }
        }, 1000);
    }

    function openVerify(text) {
        showPanel("verify", true);
        $("verify-text").textContent = text;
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

        if (!NAME_RE.test(first)) return setNotice("Ismni to'g'ri yozing (faqat harflar, kamida 2 ta).", "error");
        if (!NAME_RE.test(last)) return setNotice("Familiyani to'g'ri yozing (faqat harflar, kamida 2 ta).", "error");
        if (!phone) return setNotice("Telefon raqamni to'liq yozing (9 ta raqam, masalan 90 123 45 67).", "error");
        const passError = checkPassword(pass);
        if (passError) return setNotice(passError, "error");
        if (pass !== pass2) return setNotice("Parollar bir xil emas.", "error");

        setNotice("");
        setBusy("register-btn", true, "Yuborilmoqda...");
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
            openVerify(`${maskPhone(phone)} raqamiga SMS kod yuborildi. Kodni kiriting.`);
        } catch (err) {
            setNotice(humanError(err), "error");
        } finally {
            setBusy("register-btn", false);
        }
    }

    async function handleVerify(e) {
        e.preventDefault();
        if (busy || !pending) return;

        const code = $("verify-code").value.replace(/\D/g, "");
        if (code.length !== 6) return setNotice("6 xonali SMS kodni kiriting.", "error");

        setNotice("");
        setBusy("verify-btn", true, "Tekshirilmoqda...");
        try {
            const { data, error } = await sb.auth.verifyOtp({ phone: pending.phone, token: code, type: "sms" });
            if (error) throw error;
            clearInterval(resendTimer);
            pending = null;
            applySession(data && data.session);
        } catch (err) {
            setNotice(humanError(err), "error");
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
        if (!phone) return setNotice("Telefon raqamni to'liq yozing (9 ta raqam, masalan 90 123 45 67).", "error");
        if (!pass) return setNotice("Parolni yozing.", "error");

        setNotice("");
        setBusy("login-btn", true, "Kirilmoqda...");
        try {
            const { data, error } = await sb.auth.signInWithPassword({ phone, password: pass });
            if (error) {
                if (/not confirmed/i.test(error.message || "")) {
                    // Ro'yxatdan o'tgan, lekin telefonni tasdiqlamagan: yangi kod yuboramiz
                    pending = { phone, flow: "signup", verified: false };
                    const res = await sb.auth.resend({ type: "sms", phone });
                    if (res.error) throw res.error;
                    openVerify(`${maskPhone(phone)} raqami hali tasdiqlanmagan. SMS kod yubordik.`);
                    return;
                }
                throw error;
            }
            applySession(data.session);
        } catch (err) {
            setNotice(humanError(err), "error");
        } finally {
            setBusy("login-btn", false);
        }
    }

    // ---------- Google ----------
    async function handleGoogle() {
        if (busy) return;
        setNotice("");
        setBusy("google-btn", true, "Google ochilmoqda...");
        try {
            const { error } = await sb.auth.signInWithOAuth({
                provider: "google",
                options: { redirectTo: `${window.location.origin}${window.location.pathname}` }
            });
            if (error) throw error;
            // Muvaffaqiyatli bo'lsa sahifa Google'ga o'tib ketadi
        } catch (err) {
            setNotice(humanError(err), "error");
            setBusy("google-btn", false);
        }
    }

    // ---------- Parolni tiklash ----------
    async function handleForgot(e) {
        e.preventDefault();
        if (busy) return;

        const phone = readPhone($("forgot-phone"));
        if (!phone) return setNotice("Telefon raqamni to'liq yozing (9 ta raqam, masalan 90 123 45 67).", "error");

        setNotice("");
        setBusy("forgot-btn", true, "Yuborilmoqda...");
        try {
            const { error } = await sb.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
            // Raqam bazada yo'q bo'lsa ham bir xil javob beramiz (raqamlarni aniqlab bo'lmasligi uchun)
            if (error && !isUnknownUserError(error)) throw error;

            pending = { phone, flow: "reset", verified: false };
            showPanel("reset", true);
            $("reset-text").textContent = `Agar ${maskPhone(phone)} raqami ro'yxatdan o'tgan bo'lsa, SMS kod yuborildi.`;
            ["reset-code", "reset-password", "reset-password2"].forEach((id) => ($(id).value = ""));
            $("reset-code").focus();
            startResendCountdown($("reset-resend"));
        } catch (err) {
            setNotice(humanError(err), "error");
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

        if (!pending.verified && code.length !== 6) return setNotice("6 xonali SMS kodni kiriting.", "error");
        const passError = checkPassword(pass);
        if (passError) return setNotice(passError, "error");
        if (pass !== pass2) return setNotice("Parollar bir xil emas.", "error");

        setNotice("");
        resetting = true;
        setBusy("reset-btn", true, "O'zgartirilmoqda...");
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
            setNotice("Parol o'zgartirildi. Yangi parol bilan kiring.", "success");
        } catch (err) {
            setNotice(humanError(err), "error");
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
            setNotice("Yangi kod yuborildi.", "success");
            startResendCountdown(btn);
        } catch (err) {
            setNotice(humanError(err), "error");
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
            setNotice(`Google orqali kirib bo'lmadi: ${description}`, "error");
            window.history.replaceState(null, "", window.location.pathname);
        }
    }

    // ---------- Hodisalarni ulash ----------
    function wireEvents() {
        ["login-phone", "reg-phone", "forgot-phone"].forEach((id) => {
            $(id).addEventListener("input", () => formatPhoneInput($(id)));
        });
        ["verify-code", "reset-code"].forEach((id) => {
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
            toggle.textContent = show ? "Yashir" : "Ko'rsat";
            toggle.setAttribute("aria-pressed", String(show));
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
    }

    // ---------- Ishga tushirish ----------
    // DOMContentLoaded'da: shunda main.js ham hodisalarni tinglashga ulangan bo'ladi.
    async function init() {
        wireEvents();
        showPanel("login");

        if (!configured || !sdkReady) {
            setNotice(
                configured
                    ? "Supabase kutubxonasi yuklanmadi. Internetni tekshirib, sahifani yangilang."
                    : "Sozlama kiritilmagan: js/config.js ichiga Supabase URL va kalitni yozing.",
                "error"
            );
            document
                .querySelectorAll("#auth-screen button[type=submit], #google-btn")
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
