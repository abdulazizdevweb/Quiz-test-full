// ============================================================
//  FANLAR VA SAVOLLAR
// ============================================================
//  Yangi savol qo'shish:
//    1) Pastdagi tegishli fan bo'limiga Q(...) qatorini qo'shing.
//    2) Terminalda ishga tushiring:  node tools/sync-answer-key.js
//       (u serverdagi javoblar kalitini avtomatik yangilaydi)
//
//  Q(fan, id, savol, [A, B, C, D], to'g'ri variant indeksi)
//  Indeks: 0 = A, 1 = B, 2 = C, 3 = D. Har bir id takrorlanmas bo'lsin.
//
//  Yangi fan qo'shish: SUBJECTS ro'yxatiga yangi obyekt qo'shing va
//  QUESTIONS ichida shu fan nomi bilan savollar yozing.
//
//  Hozir 4 ta fan bor (HTML, CSS, JavaScript, Python), har birida 10 tadan savol.
// ============================================================

// Aralash test olib tashlangan; qiymat faqat tools/sync-answer-key.js uchun qoldirilgan
window.MIX_SIZE = 10;

// name va desc: [o'zbekcha, ruscha, inglizcha]
window.SUBJECTS = [
    {
        id: "html",
        glyph: "</>",
        color: "#8ea2ff",
        name: ["HTML", "HTML", "HTML"],
        desc: [
            "Teglar, atributlar va sahifa tuzilishi.",
            "Теги, атрибуты и структура страницы.",
            "Tags, attributes and page structure."
        ]
    },
    {
        id: "css",
        glyph: "{ }",
        color: "#5fc8f2",
        name: ["CSS", "CSS", "CSS"],
        desc: [
            "Selektorlar, xossalar va joylashuv.",
            "Селекторы, свойства и вёрстка.",
            "Selectors, properties and layout."
        ]
    },
    {
        id: "js",
        glyph: "JS",
        color: "#c0a2ff",
        name: ["JavaScript", "JavaScript", "JavaScript"],
        desc: [
            "O'zgaruvchilar, funksiyalar, massivlar va DOM.",
            "Переменные, функции, массивы и DOM.",
            "Variables, functions, arrays and the DOM."
        ]
    },
    {
        id: "python",
        glyph: "py",
        color: "#6f8ff0",
        name: ["Python", "Python", "Python"],
        desc: [
            "Python asoslari: sintaksis, ro'yxatlar va funksiyalar.",
            "Основы Python: синтаксис, списки и функции.",
            "Python basics: syntax, lists and functions."
        ]
    }
];

const Q = (subject, id, q, options, answer) => ({ subject, id, q, options, answer });

window.QUESTIONS = [
    // ----- HTML -----
    Q("html", "h1", "Sahifaning ko'rinadigan asosiy mazmuni qaysi teg ichiga yoziladi?",
        ["<head>", "<body>", "<meta>", "<footer>"], 1),
    Q("html", "h2", "Oddiy matn bloki (paragraf) yaratish uchun qaysi teg ishlatiladi?",
        ["<br>", "<text>", "<para>", "<p>"], 3),
    Q("html", "h3", "<a> tegida havola manzili qaysi atributda yoziladi?",
        ["src", "link", "href", "url"], 2),
    Q("html", "h4", "Tartiblangan (raqamlangan) ro'yxat yaratish uchun qaysi teg ishlatiladi?",
        ["<ol>", "<ul>", "<dl>", "<li>"], 0),
    Q("html", "h5", "Bir qatorli matn kiritish maydoni qaysi yozuv bilan yaratiladi?",
        ["<textfield>", "<input type=\"text\">", "<field type=\"text\">", "<text-input>"], 1),
    Q("html", "h6", "Sahifaga rasm qo'yish uchun qaysi teg ishlatiladi?",
        ["<picture-src>", "<image>", "<img>", "<src>"], 2),
    Q("html", "h7", "Eng katta sarlavha qaysi teg bilan yoziladi?",
        ["<h6>", "<h1>", "<head>", "<title>"], 1),
    Q("html", "h8", "Sahifaning brauzer yorlig'ida ko'rinadigan nomi qaysi teg ichiga yoziladi?",
        ["<title>", "<h1>", "<name>", "<header>"], 0),
    Q("html", "h9", "Formadagi ma'lumotlarni yuborish tugmasi qaysi yozuv bilan yaratiladi?",
        ["<button type=\"submit\">", "<input type=\"send\">", "<submit>", "<form-button>"], 0),
    Q("html", "h10", "Matnni qalin (bold) ko'rsatish uchun qaysi teg ishlatiladi?",
        ["<bold>", "<strong>", "<em>", "<mark>"], 1),

    // ----- CSS -----
    Q("css", "s1", "CSS'da izoh (comment) qanday yoziladi?",
        ["// izoh", "<!-- izoh -->", "# izoh", "/* izoh */"], 3),
    Q("css", "s2", "Elementni id bo'yicha tanlash uchun CSS'da qaysi belgi ishlatiladi?",
        ["#nomi", ".nomi", "*nomi", "&nomi"], 0),
    Q("css", "s3", "Elementning tashqarisidagi bo'sh joyni (boshqa elementlardan masofasini) qaysi xossa belgilaydi?",
        ["padding", "border", "margin", "gap"], 2),
    Q("css", "s4", "Matn o'lchamini o'zgartirish uchun qaysi CSS xossasi ishlatiladi?",
        ["text-size", "font-size", "font-style", "text-scale"], 1),
    Q("css", "s5", "Element burchaklarini yumaloq qilish uchun qaysi xossa ishlatiladi?",
        ["corner-radius", "border-corner", "round-border", "border-radius"], 3),
    Q("css", "s6", "Matn rangini o'zgartirish uchun qaysi xossa ishlatiladi?",
        ["font-color", "text-color", "color", "fill"], 2),
    Q("css", "s7", "display: flex qaysi maqsadda ishlatiladi?",
        ["Elementni yashirish uchun", "Elementlarni moslashuvchan qator yoki ustunga joylash uchun", "Matnni qalin qilish uchun", "Rasmni aylantirish uchun"], 1),
    Q("css", "s8", "Class bo'yicha elementni tanlash uchun CSS'da qaysi belgi ishlatiladi?",
        ["#nomi", "*nomi", "@nomi", ".nomi"], 3),
    Q("css", "s9", "Elementning ichki bo'sh joyini (matn bilan chegara orasidagi masofa) qaysi xossa belgilaydi?",
        ["margin", "gap", "spacing", "padding"], 3),
    Q("css", "s10", "background-color: red; qatori nimani o'zgartiradi?",
        ["Matn rangini", "Chegara rangini", "Orqa fon rangini", "Soya rangini"], 2),

    // ----- JavaScript -----
    Q("js", "j1", "Qiymatini keyinchalik o'zgartirish mumkin bo'lgan o'zgaruvchi qaysi kalit so'z bilan e'lon qilinadi?",
        ["const", "static", "let", "final"], 2),
    Q("js", "j2", "Massivning oxiriga yangi element qo'shish uchun qaysi metod ishlatiladi?",
        ["add()", "push()", "append()", "insert()"], 1),
    Q("js", "j3", "JavaScript'da ikki qiymatni turi bilan birga qat'iy solishtirish uchun qaysi operator ishlatiladi?",
        ["===", "=", "==", "!="], 0),
    Q("js", "j4", "console.log(typeof 42) konsolga nimani chiqaradi?",
        ["\"integer\"", "\"digit\"", "\"number\"", "\"string\""], 2),
    Q("js", "j5", "Funksiyani e'lon qilish uchun qaysi kalit so'z ishlatiladi?",
        ["func", "function", "def", "fn"], 1),
    Q("js", "j6", "console.log(2 + \"2\") konsolga nimani chiqaradi?",
        ["4", "22", "NaN", "Xato beradi"], 1),
    Q("js", "j7", "Massiv uzunligini qaysi xossa beradi?",
        ["size", "count", "length", "len"], 2),
    Q("js", "j8", "HTML elementini id orqali topish uchun qaysi metod ishlatiladi?",
        ["document.getElementById()", "document.findId()", "document.selectId()", "window.getId()"], 0),
    Q("js", "j9", "Massivning oxirgi elementini o'chirish uchun qaysi metod ishlatiladi?",
        ["pop()", "shift()", "remove()", "delete()"], 0),
    Q("js", "j10", "Elementga bosish (click) hodisasini tinglash uchun qaysi metod ishlatiladi?",
        ["onClickAdd()", "addEventListener()", "listen()", "attachClick()"], 1),

    // ----- Python -----
    Q("python", "p1", "Python'da ekranga matn chiqarish uchun qaysi funksiya ishlatiladi?",
        ["echo()", "print()", "console.log()", "write()"], 1),
    Q("python", "p2", "Python'da izoh (comment) qanday boshlanadi?",
        ["//", "/*", "#", "--"], 2),
    Q("python", "p3", "Quyidagilardan qaysi biri ro'yxat (list) hisoblanadi?",
        ["(1, 2, 3)", "{1, 2, 3}", "<1, 2, 3>", "[1, 2, 3]"], 3),
    Q("python", "p4", "len(\"salom\") nimani qaytaradi?",
        ["4", "5", "6", "Xato beradi"], 1),
    Q("python", "p5", "Funksiya qaysi kalit so'z bilan e'lon qilinadi?",
        ["function", "func", "define", "def"], 3),
    Q("python", "p6", "Python'da 7 // 2 ifodasining natijasi nima?",
        ["3.5", "4", "3", "1"], 2),
    Q("python", "p7", "Shart operatori qaysi kalit so'zlar bilan yoziladi?",
        ["when / else", "if / elif / else", "check / otherwise", "case / default"], 1),
    Q("python", "p8", "Foydalanuvchidan matn kiritishni so'rash uchun qaysi funksiya ishlatiladi?",
        ["input()", "scan()", "read()", "get()"], 0),
    Q("python", "p9", "Python'da lug'at (dictionary) qanday yoziladi?",
        ["[\"a\", 1]", "(\"a\", 1)", "{\"a\": 1}", "<\"a\": 1>"], 2),
    Q("python", "p10", "for i in range(3): print(i) kodi qaysi sonlarni chiqaradi?",
        ["1, 2, 3", "0, 1, 2", "0, 1, 2, 3", "1, 2"], 1)
];
