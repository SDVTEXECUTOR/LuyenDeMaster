/* ══════════════════════════════════════════════════════════════════════
   💻 TINHOC.JS — TIN HỌC 9 · ÔN TẬP HỌC KÌ I · 27 câu
   Câu 1–17  : chọn MỘT đáp án
   Câu 18–25 : chọn NHIỀU đáp án
   Câu 26–27 : NỐI HAI CỘT
   Trắc nghiệm: [ "câu hỏi", [A,B,C,D], [chỉ số đúng], "giải thích" ]
   Nối cột    : [ "câu hỏi", [cột A], "match", { right:[cột B], key:[chỉ số cột B của từng ý cột A], explain:"..." } ]
   Chỉ số: 0 = A · 1 = B · 2 = C ...
   ══════════════════════════════════════════════════════════════════════ */

/* Bảng nhỏ mô phỏng hộp thoại Data Validation trong đề */
const dv = (cols) => '<span class="dv">' + cols.map(([k, v]) =>
  '<span class="dv-f"><small>' + k + '</small><span>' + v + '</span></span>').join("") + '</span>';

export default {
  questions: [
    /* ── A. Chọn một đáp án ── */
    ["Thiết bị nào có bộ xử lí để tự điều chỉnh chu trình giặt?",
      ["Bàn chải.","Máy giặt tự động.","Chậu nhựa.","Giá phơi đồ."], [1],
      "<b>Máy giặt tự động</b> có bộ xử lí để điều khiển chu trình giặt."],
    ["Trước khi quyết định theo một thông báo trên mạng, em cần làm gì?",
      ["Đếm lượt thích.","Đếm lượt chia sẻ.","Kiểm tra nguồn tin.","Đọc tiêu đề."], [2],
      "Lượt thích, chia sẻ hay tiêu đề không chứng minh tin đúng. Phải <b>kiểm tra nguồn tin</b>."],
    ["Ai có trách nhiệm đăng kí và giám sát việc sử dụng mạng xã hội của học sinh 14 tuổi?",
      ["Cha, mẹ hoặc người giám hộ.","Bạn cùng lớp.","Lớp trưởng.","Anh chị khóa trên."], [0],
      "Trẻ dưới 16 tuổi do <b>cha, mẹ hoặc người giám hộ</b> đăng kí và giám sát."],
    ["Phần mềm nào giúp em vẽ tam giác và kéo các đỉnh để quan sát hình thay đổi?",
      ["Paint.","Word.","PowerPoint.","GeoGebra."], [3],
      "<b>GeoGebra</b> là phần mềm hình học động."],
    ["Trang nào cho phép em lắp thử mạch điện trên mô hình ảo?",
      ["Google Dịch.","PhET.","Google Maps.","Gmail."], [1],
      "<b>PhET</b> cung cấp các mô phỏng khoa học, trong đó có lắp mạch điện."],
    ["Nhóm muốn chia sẻ màn hình và thảo luận bằng giọng nói. Em chọn phần mềm nào?",
      ["UniKey.","Paint.","Google Meet.","Excel."], [2],
      "<b>Google Meet</b> hỗ trợ họp trực tuyến và chia sẻ màn hình."],
    ["Trên thẻ Insert của PowerPoint, em chọn lệnh nào để tạo sơ đồ dòng thời gian?",
      ["SmartArt.","Pictures.","Table.","Audio."], [0],
      "<b>SmartArt</b> có sẵn các mẫu dòng thời gian."],
    ["Trong MindMaple Lite, em chọn lệnh nào để đính kèm tệp bảng tính vào một nhánh?",
      ["Picture.","Print.","Save.","Attachment."], [3],
      "<b>Attachment</b> nghĩa là đính kèm tệp."],
    ["Trong Excel, lệnh Data Validation nằm trên thẻ nào?",
      ["Home.","Data.","Insert.","View."], [1],
      "Data Validation thuộc thẻ <b>Data</b>, nhóm Data Tools."],
    ["Trong Excel, khi chọn List tại mục Allow, em nhập danh sách vào mục nào?",
      ["Minimum.","Maximum.","Source.","Length."], [2],
      "Danh sách được nhập vào ô <b>Source</b>."],
    ["Trong Excel, ô B2 chỉ nhận số nguyên từ 1 đến 45. Giá trị nào không hợp lệ?",
      ["1.","25.","45.","2,5."], [3],
      "<b>2,5</b> không phải số nguyên."],
    ["Cột mã thẻ chỉ nhận mã có đúng 5 kí tự. Mã nào hợp lệ?",
      ["A1234.","A123.","A12345.","A12."], [0],
      "<b>A1234</b> có đúng 5 kí tự: A, 1, 2, 3, 4. (A12345 có 6 kí tự.)"],
    ["Trong PowerPoint, để chèn phim rồi chèn nhạc, em lần lượt chọn gì trên thẻ Insert?",
      ["Audio, Video.","Pictures, Audio.","Video, Audio.","Video, Pictures."], [2],
      "Phim là <b>Video</b>, nhạc là <b>Audio</b>. Đề hỏi phim trước, nhạc sau."],
    ["Nhóm cần cùng sửa một bài trình chiếu trực tuyến. Em chọn phần mềm nào?",
      ["Google Docs.","Google Slides.","Google Sheets.","Zalo."], [1],
      "<b>Google Slides</b> dành cho bài trình chiếu."],
    ["Ô B2 có danh sách như hình. Em có thể chọn khoản chi nào?" +
      dv([["Allow","List"],["Source","Ăn uống, Đi lại, Học tập"]]),
      ["Tiền điện.","Quần áo.","Đi lại.","Y tế."], [2],
      "Chỉ chọn được mục có trong Source, ở đây là <b>Đi lại</b>."],
    ["Để giới hạn giờ trả sách như hình, em chọn gì thay cho dấu hỏi ở mục Allow?" +
      dv([["Allow","?"],["Data","between"],["Start time","07:30"],["End time","11:00"]]),
      ["Time.","Date.","List.","Text length."], [0],
      "Dữ liệu là giờ nên chọn <b>Time</b>."],
    ["Theo quy tắc, ngày đăng kí nào hợp lệ?" +
      dv([["Allow","Date"],["Data","between"],["Start date","01/12/2026"],["End date","10/12/2026"]]),
      ["30/11/2026.","11/12/2026.","15/12/2026.","10/12/2026."], [3],
      "between tính cả hai đầu, nên <b>10/12/2026</b> hợp lệ."],

    /* ── B. Chọn nhiều đáp án ── */
    ["Thiết bị nào dùng bộ xử lí để điều khiển hoạt động tự động?",
      ["Rô-bốt hút bụi.","Gương cầu lồi.","Đèn giao thông tự động.","Máy giặt tự động."], [0,2,3],
      "<b>Gương cầu lồi</b> không có bộ xử lí."],
    ["Vì sao cần đánh giá thông tin trước khi ra quyết định?",
      ["Để tăng lượt chia sẻ.","Để tránh dùng số liệu sai.","Để bài viết dài hơn.","Để chọn giải pháp phù hợp."], [1,3],
      "Đánh giá thông tin giúp <b>tránh số liệu sai</b> và <b>chọn giải pháp phù hợp</b>."],
    ["Phần mềm mô phỏng hỗ trợ học tập như thế nào?",
      ["Thử nhiều tỉ lệ pha màu.","Quan sát bên trong cơ thể người.","Tự kết luận thay người học.","Lắp thử mạch điện ảo."], [0,1,3],
      "Mô phỏng giúp thử và quan sát, <b>không</b> kết luận thay người học."],
    ["Công cụ nào hỗ trợ họp trực tuyến và chia sẻ màn hình?",
      ["Google Meet.","Paint.","Microsoft Teams.","Zoom."], [0,2,3],
      "<b>Paint</b> chỉ là phần mềm vẽ."],
    ["Cặp lệnh và công dụng nào đúng trong MindMaple Lite?",
      ["Picture – Chèn hình ảnh.","Attachment – Tạo nhánh mới.","Picture – Đính kèm bảng tính.","Attachment – Đính kèm tệp."], [0,3],
      "<b>Picture</b> để chèn ảnh, <b>Attachment</b> để đính kèm tệp."],
    ["Trong Excel, phát biểu nào đúng về Data Validation?",
      ["Lệnh nằm trên thẻ Insert.","Lệnh thuộc nhóm Data Tools của thẻ Data.","Allow dùng để chọn kiểu dữ liệu.","Source dùng để đổi màu ô."], [1,2],
      "Lệnh ở thẻ <b>Data</b>; <b>Source</b> dùng để nhập danh sách."],
    ["Ô điểm dùng Decimal, từ 0 đến 10, kể cả hai đầu mút. Giá trị nào hợp lệ?",
      ["0.","8,5.","10.","10,5."], [0,1,2],
      "<b>10,5</b> lớn hơn 10 nên không hợp lệ."],
    ["Minh chưa đồng ý cho đăng ảnh và giấy khen. Em nên làm gì?",
      ["Đăng ngay để chúc mừng.","Từ chối đăng và giải thích lí do.","Hỏi ý kiến Minh trước khi chia sẻ.","Gửi ảnh vào nhóm khác."], [1,2],
      "Chưa được Minh đồng ý thì <b>không đăng, không gửi đi</b>."],

    /* ── C. Nối hai cột ── */
    ["Nối mỗi tình huống với tiêu chí chất lượng thông tin <u>chưa đáp ứng</u>.",
      ["Dùng dự báo tuần trước cho hôm nay.","Lịch thi thiếu giờ bắt đầu.","Tệp bài giảng bị lỗi, không mở được.","Lớp có 38 học sinh nhưng báo cáo ghi 35."],
      "match",
      { right: ["Tính đầy đủ.","Tính chính xác.","Tính mới.","Tính sử dụng được."], key: [2,0,3,1],
        explain: "Tin cũ → <b>tính mới</b>. Thiếu giờ → <b>đầy đủ</b>. Không mở được → <b>sử dụng được</b>. Sai sĩ số → <b>chính xác</b>." }],
    ["Trong Excel, nối yêu cầu nhập dữ liệu với lựa chọn tại mục Allow.",
      ["Sĩ số là số nguyên từ 1 đến 45.","Điểm từ 0 đến 10, cho phép nhập 7,5.","Chọn nhóm chi từ danh sách có sẵn.","Ngày đăng kí từ 01/12 đến 10/12 năm 2026.","Giờ trả sách từ 7 giờ 30 đến 11 giờ.","Mã thẻ có đúng 5 kí tự."],
      "match",
      { right: ["List.","Time.","Whole number.","Text length.","Date.","Decimal."], key: [2,5,0,4,1,3],
        explain: "Số nguyên → <b>Whole number</b>, số lẻ → <b>Decimal</b>, danh sách → <b>List</b>, ngày → <b>Date</b>, giờ → <b>Time</b>, độ dài chuỗi → <b>Text length</b>." }]
  ]
};
