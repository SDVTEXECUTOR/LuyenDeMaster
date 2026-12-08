/* ══════════════════════════════════════════════════════════════════════
   📚 ENGLISH/INDEX.JS — DANH SÁCH ĐỀ TIẾNG ANH 9
   ══════════════════════════════════════════════════════════════════════
   THÊM ĐỀ MỚI (chỉ 2 bước):
     1) Copy ss1.js → ss2.js, sửa nội dung câu hỏi.
     2) Thêm 1 dòng vào mảng EXAMS bên dưới.
   Không cần sửa index.html / profile.html / firebase-rules.json.

   Quy ước:
     id      : mã đề hiển thị (VD "TA-SS1")
     file    : tên file trong js/data/english/ (không có .js)
     subject : key lưu điểm + bảng xếp hạng, BẮT BUỘC dạng english_xxx
               (chữ thường + số, VD english_ss1) để khớp firebase-rules
     term    : một id trong TERMS
   ══════════════════════════════════════════════════════════════════════ */

export const TERMS = [
  { id: "cuoiki1", label: "Cuối kì I"   },
  { id: "giuaki2", label: "Giữa kì II"  },
  { id: "cuoiki2", label: "Cuối kì II"  }
];

export const EXAMS = [
  { id: "TA-SS1", file: "ss1", subject: "english_ss1", term: "cuoiki1",
    title: "Đề 1", desc: "Đề kiểm tra cuối kì I · 35 câu · 45 phút", count: 35 }
  /* ➕ Thêm đề mới ở đây, ví dụ:
  { id: "TA-SS2", file: "ss2", subject: "english_ss2", term: "cuoiki1",
    title: "Đề 2", desc: "Đề kiểm tra cuối kì I · 35 câu", count: 35 },
  */
];

export const examById      = (id)  => EXAMS.find(e => e.id === id) || null;
export const examBySubject = (sub) => EXAMS.find(e => e.subject === sub) || null;
