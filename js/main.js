// ---------- Sozlama ----------
// DIQQAT: bu faylga Telegram TOKEN YOZILMAYDI!
// Bu fayl brauzerga yuboriladi, uni hamma ko'ra oladi.
// Token va chat ID faqat Netlify'dagi Environment variables ichida turadi
// (netlify/functions/send-result.js ichidagi izohga qarang).
const RESULT_ENDPOINT = "/.netlify/functions/send-result";

// ---------- Savollar ----------
// id — savolning nomi (serverdagi javoblar kaliti bilan bir xil bo'lishi shart)
// answer — to'g'ri variantning indeksi (0 = A, 1 = B, 2 = C, 3 = D)
// Savol yoki javobni o'zgartirsangiz, netlify/functions/send-result.js
// ichidagi ANSWER_KEY ni ham yangilang.
const QUESTIONS = [
    // ----- Kompyuter savodxonligi -----
    {
        id: "c1",
        q: "Fayllarni doimiy saqlash uchun qaysi qurilma ishlatiladi?",
        options: ["Operativ xotira (RAM)", "Protsessor", "Monitor", "SSD yoki qattiq disk (HDD)"],
        answer: 3
    },
    {
        id: "c2",
        q: "Ctrl + V klavishalar birikmasi nima qiladi?",
        options: ["Nusxa olish", "Kesib olish", "Joylashtirish", "Hammasini belgilash"],
        answer: 2
    },
    {
        id: "c3",
        q: "1 kilobayt (KB) kompyuterda necha baytga teng hisoblanadi?",
        options: ["1024 bayt", "10 bayt", "100 bayt", "1 000 000 bayt"],
        answer: 0
    },
    {
        id: "c4",
        q: "Quyidagilardan qaysi parol eng xavfsiz hisoblanadi?",
        options: ["T7#kP!9vLq2$", "12345678", "qwerty", "Ism2005"],
        answer: 0
    },
    {
        id: "c5",
        q: "Brauzer (Chrome, Firefox, Edge) nima?",
        options: [
            "Antivirus dasturi",
            "Veb-sahifalarni ochib ko'rsatuvchi dastur",
            "Operatsion tizim",
            "Qattiq disk turi"
        ],
        answer: 1
    },
    {
        id: "c6",
        q: "Quyidagilardan qaysi biri operatsion tizim hisoblanadi?",
        options: ["Google Chrome", "Microsoft Word", "Photoshop", "Windows"],
        answer: 3
    },

    // ----- HTML -----
    {
        id: "h1",
        q: "Sahifaning ko'rinadigan asosiy mazmuni qaysi teg ichiga yoziladi?",
        options: ["<head>", "<body>", "<meta>", "<footer>"],
        answer: 1
    },
    {
        id: "h2",
        q: "Oddiy matn bloki (paragraf) yaratish uchun qaysi teg ishlatiladi?",
        options: ["<br>", "<text>", "<para>", "<p>"],
        answer: 3
    },
    {
        id: "h3",
        q: "<a> tegida havola manzili qaysi atributda yoziladi?",
        options: ["src", "link", "href", "url"],
        answer: 2
    },
    {
        id: "h4",
        q: "Tartiblangan (raqamlangan) ro'yxat yaratish uchun qaysi teg ishlatiladi?",
        options: ["<ol>", "<ul>", "<dl>", "<li>"],
        answer: 0
    },
    {
        id: "h5",
        q: "Bir qatorli matn kiritish maydoni qaysi yozuv bilan yaratiladi?",
        options: ["<textfield>", "<input type=\"text\">", "<field type=\"text\">", "<text-input>"],
        answer: 1
    },

    // ----- CSS -----
    {
        id: "s1",
        q: "CSS'da izoh (comment) qanday yoziladi?",
        options: ["// izoh", "<!-- izoh -->", "# izoh", "/* izoh */"],
        answer: 3
    },
    {
        id: "s2",
        q: "Elementni id bo'yicha tanlash uchun CSS'da qaysi belgi ishlatiladi?",
        options: ["#nomi", ".nomi", "*nomi", "&nomi"],
        answer: 0
    },
    {
        id: "s3",
        q: "Elementning tashqarisidagi bo'sh joyni (boshqa elementlardan masofasini) qaysi xossa belgilaydi?",
        options: ["padding", "border", "margin", "gap"],
        answer: 2
    },
    {
        id: "s4",
        q: "Matn o'lchamini o'zgartirish uchun qaysi CSS xossasi ishlatiladi?",
        options: ["text-size", "font-size", "font-style", "text-scale"],
        answer: 1
    },
    {
        id: "s5",
        q: "Element burchaklarini yumaloq qilish uchun qaysi xossa ishlatiladi?",
        options: ["corner-radius", "border-corner", "round-border", "border-radius"],
        answer: 3
    },

    // ----- JavaScript -----
    {
        id: "j1",
        q: "Qiymatini keyinchalik o'zgartirish mumkin bo'lgan o'zgaruvchi qaysi kalit so'z bilan e'lon qilinadi?",
        options: ["const", "static", "let", "final"],
        answer: 2
    },
    {
        id: "j2",
        q: "Massivning oxiriga yangi element qo'shish uchun qaysi metod ishlatiladi?",
        options: ["add()", "push()", "append()", "insert()"],
        answer: 1
    },
    {
        id: "j3",
        q: "JavaScript'da ikki qiymatni turi bilan birga qat'iy solishtirish uchun qaysi operator ishlatiladi?",
        options: ["===", "=", "==", "!="],
        answer: 0
    },
    {
        id: "j4",
        q: "console.log(typeof 42) konsolga nimani chiqaradi?",
        options: ["\"integer\"", "\"digit\"", "\"number\"", "\"string\""],
        answer: 2
    }
];

const LETTERS = ["A", "B", "C", "D"];

// ---------- Yordamchi funksiyalar ----------
const $ = (id) => document.getElementById(id);

const SCREENS = ["boot-screen", "auth-screen", "start-screen", "quiz-screen", "result-screen"];
let activeScreen = "boot-screen";

let order = [];      // aralashtirilgan savollar
let current = 0;     // joriy savol raqami
let answers = [];    // foydalanuvchi tanlagan variantlar
let times = [];      // har bir savolga sarflangan vaqt (soniya)
let startTime = 0;
let tick = null;
let sending = false; // yuborish jarayonida ekanini bildiradi
let sent = false;    // natija allaqachon yuborilganini bildiradi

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
        const m = Math.floor(sec / 60);
        const s = Math.round(sec - m * 60);
        return `${m} daq ${s} s`;
    }
    return `${sec.toFixed(1)} s`;
}

function showScreen(id) {
    activeScreen = id;
    SCREENS.forEach((screenId) => {
        $(screenId).hidden = screenId !== id;
    });
    window.scrollTo(0, 0);
}

// ---------- Foydalanuvchi (kirish holati) ----------
function renderUser(user) {
    const name = window.Auth ? window.Auth.displayName(user) : "Foydalanuvchi";
    $("user-name").textContent = name;
    $("start-user").textContent = name;
    $("topbar").hidden = false;
}

function resetQuizState() {
    clearInterval(tick);
    order = [];
    current = 0;
    answers = [];
    times = [];
    sending = false;
    sent = false;
}

// auth.js shu hodisalarni yuboradi
document.addEventListener("auth:login", (e) => {
    renderUser(e.detail.user);
    if (activeScreen === "boot-screen" || activeScreen === "auth-screen") showScreen("start-screen");
});

document.addEventListener("auth:update", (e) => {
    renderUser(e.detail.user);
});

document.addEventListener("auth:logout", () => {
    resetQuizState();
    $("topbar").hidden = true;
    showScreen("auth-screen");
});

$("logout-btn").addEventListener("click", () => {
    if (window.Auth) window.Auth.signOut();
});

// Agar kirish moduli yuklanmasa, foydalanuvchi qotib qolmasligi uchun
setTimeout(() => {
    if (activeScreen === "boot-screen") {
        $("boot-text").textContent = "$ yuklanmadi. Internetni tekshirib, sahifani yangilang.";
    }
}, 10000);

// ---------- Test jarayoni ----------
function startQuiz() {
    order = shuffle(QUESTIONS);
    current = 0;
    answers = new Array(order.length).fill(null);
    times = new Array(order.length).fill(0);
    sending = false;
    sent = false;
    showScreen("quiz-screen");
    renderQuestion();
}

function updateTimer() {
    $("timer").textContent = formatTime((performance.now() - startTime) / 1000);
}

function renderQuestion() {
    const item = order[current];

    $("counter").textContent = `${current + 1} / ${order.length}`;
    $("progress-bar").style.width = `${(current / order.length) * 100}%`;
    $("question").textContent = item.q;

    const box = $("options");
    box.innerHTML = "";

    item.options.forEach((text, i) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "option";
        btn.dataset.index = i;

        const letter = document.createElement("span");
        letter.className = "letter";
        letter.textContent = LETTERS[i];

        const label = document.createElement("span");
        label.textContent = text;

        btn.append(letter, label);
        btn.addEventListener("click", () => selectOption(i));
        box.appendChild(btn);
    });

    $("next-btn").disabled = true;
    $("next-btn").textContent = current === order.length - 1 ? "Yakunlash" : "Keyingisi";

    startTime = performance.now();
    clearInterval(tick);
    tick = setInterval(updateTimer, 100);
    updateTimer();
}

function selectOption(index) {
    answers[current] = index;
    document.querySelectorAll("#options .option").forEach((btn) => {
        btn.classList.toggle("selected", Number(btn.dataset.index) === index);
    });
    $("next-btn").disabled = false;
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

    let correctCount = 0;
    order.forEach((item, i) => {
        if (answers[i] === item.answer) correctCount++;
    });

    const total = order.length;
    const percent = Math.round((correctCount / total) * 100);
    const totalSeconds = times.reduce((sum, t) => sum + t, 0);

    $("score").textContent = `${correctCount} / ${total}`;
    $("percent").textContent = `${percent}%`;
    $("total-time").textContent = formatTime(totalSeconds);

    let verdict;
    if (percent >= 85) verdict = "Ajoyib natija! Kompyuter savodxonligingiz yuqori.";
    else if (percent >= 60) verdict = "Yaxshi natija. Xato qilgan savollarni qayta ko'rib chiqing.";
    else verdict = "Hali o'rganadigan narsalar bor. Quyidagi tahlilni ko'rib chiqing va qayta urinib ko'ring.";
    $("verdict").textContent = verdict;

    // Yuborish tugmasini boshlang'ich holatga qaytarish
    $("send-status").textContent = "Natijani Telegram botga yuborish uchun pastdagi tugmani bosing.";
    $("send-btn").disabled = false;
    $("send-btn").textContent = "Telegram botga yuborish";

    renderReview();
    showScreen("result-screen");
}

function renderReview() {
    const list = $("review");
    list.innerHTML = "";

    order.forEach((item, i) => {
        const isCorrect = answers[i] === item.answer;

        const li = document.createElement("li");
        li.className = `review-item ${isCorrect ? "correct" : "wrong"}`;

        const q = document.createElement("p");
        q.className = "review-q";
        q.textContent = `${i + 1}. ${item.q}`;
        li.appendChild(q);

        const yours = document.createElement("p");
        yours.className = "review-line";
        yours.textContent = `Sizning javobingiz: ${LETTERS[answers[i]]}) ${item.options[answers[i]]}`;
        li.appendChild(yours);

        if (!isCorrect) {
            const right = document.createElement("p");
            right.className = "review-line";
            right.textContent = `To'g'ri javob: ${LETTERS[item.answer]}) ${item.options[item.answer]}`;
            li.appendChild(right);
        }

        const foot = document.createElement("div");
        foot.className = "review-foot";

        const badge = document.createElement("span");
        badge.className = "badge";
        badge.textContent = isCorrect ? "To'g'ri" : "Noto'g'ri";

        const time = document.createElement("span");
        time.textContent = `Sarflangan vaqt: ${formatTime(times[i])}`;

        foot.append(badge, time);
        li.appendChild(foot);

        list.appendChild(li);
    });
}

// ---------- Natijani Telegram botga yuborish (tugma bosilganda) ----------
async function sendResult() {
    if (sending || sent) return;

    const status = $("send-status");
    const btn = $("send-btn");

    sending = true;
    btn.disabled = true;
    btn.textContent = "Yuborilmoqda...";
    status.textContent = "Natija yuborilmoqda...";

    // Serverga faqat tanlangan javoblar ketadi. Ism va telefonni server
    // kirish tokenidan o'zi oladi, ball va foizni ham o'zi hisoblaydi.
    const payload = {
        answers: order.map((item, i) => ({
            id: item.id,
            choice: answers[i],
            seconds: Math.round(times[i] * 10) / 10
        }))
    };

    try {
        const token = window.Auth ? await window.Auth.getAccessToken() : null;
        if (!token) throw new Error("sessiya topilmadi, chiqib qaytadan kiring");

        const res = await fetch(RESULT_ENDPOINT, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });

        if (res.status === 404) {
            throw new Error("server funksiyasi topilmadi (Live Server'da ishlamaydi, faqat Netlify'da yoki 'netlify dev' bilan)");
        }
        if (res.status === 401) {
            throw new Error("sessiya tugagan, chiqib qaytadan kiring");
        }

        let data = null;
        try {
            data = await res.json();
        } catch (e) {
            // javob JSON emas
        }

        if (!res.ok || !data || !data.ok) {
            throw new Error((data && data.error) || `xato kodi ${res.status}`);
        }

        sent = true;
        btn.textContent = "Yuborildi";
        status.textContent = "Natija Telegram botga yuborildi.";
    } catch (err) {
        btn.disabled = false;
        btn.textContent = "Qayta yuborish";
        status.textContent = `Yuborib bo'lmadi: ${err.message}`;
    } finally {
        sending = false;
    }
}

// ---------- Hodisalar ----------
$("start-btn").addEventListener("click", startQuiz);
$("send-btn").addEventListener("click", sendResult);
$("next-btn").addEventListener("click", nextQuestion);
$("restart-btn").addEventListener("click", startQuiz);

document.addEventListener("keydown", (e) => {
    if ($("quiz-screen").hidden) return;

    const idx = ["a", "b", "c", "d"].indexOf(e.key.toLowerCase());
    if (idx !== -1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        selectOption(idx);
    } else if (e.key === "Enter" && !$("next-btn").disabled) {
        e.preventDefault();
        nextQuestion();
    }
});
