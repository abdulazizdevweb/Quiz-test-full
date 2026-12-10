// ============================================================
//  NATIJALAR TARIXI
//  Asosiy joy: Supabase'dagi quiz_results jadvali (supabase/quiz_results.sql).
//  Jadval hali yaratilmagan yoki internet yo'q bo'lsa, natija shu
//  qurilmaning localStorage'ida saqlanadi va tarixda baribir ko'rinadi.
// ============================================================
(function () {
    "use strict";

    const LOCAL_PREFIX = "quizdev:results:";
    const MAX_LOCAL = 200;
    const FIELDS = "id,subject,score,total,percent,seconds,details,created_at";

    function userId() {
        const user = window.Auth && window.Auth.getUser();
        return user ? user.id : null;
    }

    function readLocal(uid) {
        try {
            const list = JSON.parse(localStorage.getItem(LOCAL_PREFIX + uid) || "[]");
            return Array.isArray(list) ? list : [];
        } catch (e) {
            return [];
        }
    }

    function writeLocal(uid, list) {
        try {
            localStorage.setItem(LOCAL_PREFIX + uid, JSON.stringify(list.slice(0, MAX_LOCAL)));
        } catch (e) {
            // xotira to'lgan yoki taqiqlangan: e'tibor bermaymiz
        }
    }

    function toItem(r, local) {
        return {
            id: r.id,
            subject: r.subject,
            score: Number(r.score),
            total: Number(r.total),
            percent: Number(r.percent),
            seconds: Number(r.seconds),
            created_at: r.created_at,
            details: Array.isArray(r.details) ? r.details : null,
            local: Boolean(local)
        };
    }

    const byDateDesc = (a, b) => new Date(b.created_at) - new Date(a.created_at);

    // { items, remote, hasLocal, error }
    async function load() {
        const uid = userId();
        if (!uid) return { items: [], remote: false, hasLocal: false, error: false };

        const local = readLocal(uid).map((r) => toItem(r, true));
        const sb = window.Auth.client();
        let remoteItems = [];
        let remote = false;
        let error = false;

        if (sb) {
            try {
                const { data, error: dbError } = await sb
                    .from("quiz_results")
                    .select(FIELDS)
                    .order("created_at", { ascending: false })
                    .limit(200);
                if (dbError) throw dbError;
                remoteItems = (data || []).map((r) => toItem(r, false));
                remote = true;
            } catch (e) {
                error = !isMissingTable(e); // jadval hali yaratilmagan bo'lsa, ogohlantirmaymiz
                console.warn("Tarixni yuklab bo'lmadi:", e && e.message);
            }
        }

        return {
            items: remoteItems.concat(local).sort(byDateDesc),
            remote,
            hasLocal: local.length > 0,
            error
        };
    }

    // rec: { subject, score, total, percent, seconds, details }
    // Qaytaradi: { where: "remote" | "local", item }
    async function save(rec) {
        const uid = userId();
        if (!uid) throw new Error("not signed in");
        const sb = window.Auth.client();

        if (sb) {
            try {
                const { data, error } = await sb
                    .from("quiz_results")
                    .insert({ user_id: uid, ...rec })
                    .select(FIELDS)
                    .single();
                if (error) throw error;
                return { where: "remote", item: toItem(data, false) };
            } catch (e) {
                console.warn("Natijani onlayn saqlab bo'lmadi, qurilmada saqlanadi:", e && e.message);
            }
        }

        const item = toItem(
            { ...rec, id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, created_at: new Date().toISOString() },
            true
        );
        writeLocal(uid, [item, ...readLocal(uid)]);
        return { where: "local", item };
    }

    // Jadval umuman yo'q bo'lsa (hali SQL ishga tushirilmagan) xato deb hisoblanmaydi
    function isMissingTable(e) {
        const code = (e && e.code) || "";
        const msg = ((e && e.message) || "").toLowerCase();
        return code === "42P01" || code === "PGRST205" || msg.includes("does not exist") || msg.includes("schema cache");
    }

    // Qaytaradi: true (hammasi tozalandi) yoki false (onlayn qismi o'chmadi)
    async function clear() {
        const uid = userId();
        if (!uid) return false;
        try {
            localStorage.removeItem(LOCAL_PREFIX + uid);
        } catch (e) {
            // e'tibor bermaymiz
        }
        const sb = window.Auth.client();
        if (!sb) return true;
        try {
            const { error } = await sb.from("quiz_results").delete().eq("user_id", uid);
            if (error && !isMissingTable(error)) throw error;
            return true;
        } catch (e) {
            console.warn("Tarixni tozalab bo'lmadi:", e && e.message);
            return false;
        }
    }

    function stats(items) {
        const list = items || [];
        const count = list.length;
        if (!count) return { count: 0, avg: null, best: null, seconds: 0 };
        const sum = list.reduce((acc, r) => acc + r.percent, 0);
        return {
            count,
            avg: Math.round(sum / count),
            best: Math.max(...list.map((r) => r.percent)),
            seconds: list.reduce((acc, r) => acc + (r.seconds || 0), 0)
        };
    }

    window.ResultsStore = { load, save, clear, stats };
})();
