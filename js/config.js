// ============================================================
//  SUPABASE SOZLAMASI (bu yerga yoziladi)
// ============================================================
//  Bu fayl brauzerga yuboriladi, uni hamma ko'ra oladi.
//  Shuning uchun bu yerga FAQAT ochiq (public) qiymatlar yoziladi.
//
//  Supabase -> loyihangiz -> Project Settings -> API (yoki "API Keys"):
//    Project URL                     ->  SUPABASE_URL
//    anon (yoki publishable) kalit   ->  SUPABASE_ANON_KEY
//
//  DIQQAT: "service_role" yoki "secret" kalitni bu yerga HECH QACHON yozmang!
// ============================================================
window.APP_CONFIG = {
    SUPABASE_URL: "https://bwcmxsjxnuaxnmymzxcs.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_RfcOex9MkH1OY1k83oVIUA_K7nGqxAJ",
    // Server (API) manzili. Sayt va API bir joyda (Vercel yoki Netlify) bo'lsa, BO'SH qoldiring.
    // API Render'da turgan bo'lsa, shu yerga uning manzilini yozing: "https://quiz-api.onrender.com"
    API_BASE: ""
};
