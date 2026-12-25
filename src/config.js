/**
 * ─────────────────────────────────────────────────────────────
 *  TÙY CHỈNH MÓN QUÀ  ✎
 *  Đổi tên, lời chúc, lời nhắn trong lá thư ở ngay bên dưới.
 *  (Không cần sửa gì khác — mọi chỗ sẽ tự cập nhật theo.)
 * ─────────────────────────────────────────────────────────────
 */
export const CONFIG = {
  // Tên hiển thị trên trang
  herName: 'em yêu',
  yourName: 'Anh',

  intro: {
    eyebrow: 'Một món quà nhỏ giữa mùa Giáng sinh',
    // Dùng {herName} để chèn tên người nhận
    description:
      'Anh không có cả thế giới để trao em, nên đã tự tay dựng một thế giới nhỏ — có tuyết, có cây thông, có nhạc, và có một phiên bản nhỏ xinh của {herName} ở ngay giữa.',
    // Tên nút mở quà
    button: 'Mở món quà',
    note: 'Có nhạc · Bật âm lượng để nghe nhé',
  },

  // Những câu cô ấy "nói" khi bạn chạm vào cô ấy (hiện lần lượt)
  bubbles: [
    'Giáng sinh vui vẻ nhé, người thương của em 💛',
    'Anh phải luôn ở bên em đấy, hứa nhé?',
    'Em thích được ở cạnh anh hơn mọi món quà trên đời.',
    'Nhìn gì mà nhìn? … Em biết em xinh rồi mà 😌',
    'Ước gì Giáng sinh năm nào cũng có anh.',
    'Cảm ơn anh vì đã luôn thương em.',
  ],

  ui: {
    brandSub: '{herName} · 25.12',
    letterButton: 'Lá thư của anh',
    letterButtonShort: 'Lá thư',
    hintDesktop: 'Kéo để xoay 360°  ·  Cuộn để thu phóng  ·  Chạm vào em để nghe em nói',
    hintMobile: 'Kéo để xoay  ·  Chạm vào em để nghe em nói',
  },

  // Lá thư Giáng sinh
  letter: {
    eyebrow: '25 · 12 · Giáng sinh',
    titleLead: 'Lá thư',
    titleItalic: 'Giáng sinh',
    salutation: 'Gửi {herName},',
    paragraphs: [
      'Giáng sinh này anh không ước một món quà thật to. Anh chỉ ước được ở cạnh em — người đã làm cho những ngày bình thường của anh trở nên đáng mong chờ.',
      'Cảm ơn em vì đã xuất hiện, vì những lần em cười, những câu chuyện vu vơ và cả những lúc chỉ cần ở bên nhau là đủ. Mùa đông năm nay lạnh hơn một chút, nhưng có em, lòng anh lúc nào cũng ấm.',
      'Chúc em một Giáng sinh an lành, thật nhiều sức khỏe, luôn rạng rỡ và làm được những điều em thích. Mong rằng năm nào anh cũng được cùng em đón thêm một mùa Giáng sinh nữa.',
    ],
    signoff: 'Yêu em thật nhiều,',
    signature: '{yourName}',
    footerNote: 'Mong mùa Giáng sinh nào cũng có anh ở cạnh em',
    closeButton: 'Đóng lại',
  },
};

/** Thay {herName}, {yourName} trong một đoạn văn. */
export function fill(text) {
  return String(text)
    .replaceAll('{herName}', CONFIG.herName)
    .replaceAll('{yourName}', CONFIG.yourName);
}
