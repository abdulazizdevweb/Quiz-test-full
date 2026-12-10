// js/questions.js dagi savollardan serverdagi javoblar kalitini yangilaydi.
// Loyiha papkasida ishga tushiring:  node tools/sync-answer-key.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const target = path.join(root, "netlify/functions/send-result.js");

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "js/questions.js"), "utf8"), sandbox);
const { SUBJECTS, QUESTIONS, MIX_SIZE } = sandbox.window;

const names = {};
SUBJECTS.forEach((s) => (names[s.id] = s.name[0]));

const key = {};
const seen = new Set();
for (const q of QUESTIONS) {
    if (seen.has(q.id)) throw new Error(`Takrorlangan id: ${q.id}`);
    if (!names[q.subject] || q.subject === "mix") throw new Error(`Noma'lum fan: ${q.subject} (${q.id})`);
    if (q.options.length !== 4 || !(q.answer >= 0 && q.answer <= 3)) throw new Error(`Xato savol: ${q.id}`);
    seen.add(q.id);
    (key[q.subject] = key[q.subject] || {})[q.id] = q.answer;
}

const block = [
    "// SYNC-START (bu qismni qo'lda o'zgartirmang: node tools/sync-answer-key.js)",
    `const MIX_SIZE = ${Number(MIX_SIZE)};`,
    `const SUBJECT_NAMES = ${JSON.stringify(names)};`,
    `const ANSWER_KEY = ${JSON.stringify(key, null, 4)};`,
    "// SYNC-END"
].join("\n");

const source = fs.readFileSync(target, "utf8");
const pattern = /\/\/ SYNC-START[\s\S]*?\/\/ SYNC-END/;
if (!pattern.test(source)) throw new Error("send-result.js ichida SYNC-START / SYNC-END topilmadi");
fs.writeFileSync(target, source.replace(pattern, () => block));
console.log(`Yangilandi: ${seen.size} ta savol.`);
