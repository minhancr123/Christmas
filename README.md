# Merry Christmas, em yêu ✦

Một món quà Giáng sinh làm bằng **Three.js**: một cô gái nhỏ được "nặn" hoàn toàn bằng code, đứng giữa khu rừng tuyết có cây thông, ông già tuyết, hộp quà, mặt trăng, cực quang và một lá thư gửi riêng em.

> Không cần ảnh, không cần model 3D bên ngoài — nhân vật được dựng theo phong cách hoạt hình 3D (kính tròn gọng bạc, tóc đen buộc thấp, áo sơ mi sọc xanh trắng có cổ sen và nơ, quần ống rộng màu kem, giày sneaker trắng, hai tay bắt heart).

## Chạy thử

Yêu cầu: Node.js 20+.

```bash
npm install
npm run dev
```

Mở địa chỉ Vite in ra (mặc định `http://localhost:5173`).

- **Mở món quà** → bật nhạc hộp Giáng sinh và bay vào khung cảnh 3D.
- **Kéo chuột / vuốt ngang** → xoay cô ấy 360° (thả ra một lúc sẽ tự quay về phía bạn).
- **Cuộn chuột / chụm hai ngón** → thu phóng.
- **Chạm vào cô ấy** → cô ấy nói một câu ngọt ngào, tim bay lên và chuông ngân.
- **Chạm vào ngôi sao trên đỉnh cây thông** hoặc nút **Lá thư** → mở lá thư Giáng sinh.
- Nút **Nhạc** để tắt / bật nhạc.

## Tùy chỉnh quà tặng

Mở `src/config.js` — mọi nội dung đều nằm ở một chỗ:

```js
export const CONFIG = {
  herName: 'em yêu',      // tên cô ấy
  yourName: 'Anh',        // tên / cách bạn tự gọi mình
  intro: { ... },         // lời mở đầu trên màn hình chờ
  bubbles: [ ... ],       // những câu cô ấy nói khi bạn chạm vào
  letter: { ... },        // tiêu đề, lời chào, các đoạn thư, chữ ký
};
```

Trong các đoạn văn có thể dùng `{herName}` và `{yourName}`, hệ thống sẽ tự thay bằng tên bạn đã điền.

Muốn đổi dáng nhân vật (màu tóc, kính, trang phục, biểu cảm…)? Phần dựng hình nằm trong `src/character.js`, còn sân khấu, cây thông, tuyết, ánh sáng nằm ở `src/world.js`.

## Build & chia sẻ

```bash
npm run build     # tạo thư mục dist/
npm run preview   # xem thử bản build
```

Thư mục `dist/` là web tĩnh hoàn chỉnh (đã cấu hình `base: './'`), có thể đưa lên GitHub Pages, Netlify, Vercel, Cloudflare Pages hoặc bất kỳ hosting tĩnh nào. Không cần backend.

## Điểm nhấn kỹ thuật

- **Three.js 0.188** + Vite 8, không dùng framework UI.
- Nhân vật 3D thủ công: đầu, tóc mái vuốt gọn + đuôi ngựa, mắt có tròng nâu, lông mi, kính tròn gọng kim loại, nốt tàn nhang, má hồng, áo sọc dệt bằng canvas texture, nơ lụa, quần ống rộng, sneaker, finger heart.
- Sân khấu: cây thông nhiều tầng phủ tuyết, 46 quả châu, dây kim tuyến, 210 đèn nháy (shader), 44+ cây thông nền (InstancedMesh), ông già tuyết, 7 hộp quà, vòng đèn quanh bệ tuyết, dấu chân, bokeh, sao băng, mặt trăng khuyết, cực quang, 1200 bông tuyết có gió.
- Hậu kỳ: `EffectComposer` + `UnrealBloomPass` + `OutputPass`, tone mapping ACES, shadow map.
- Âm thanh: **Web Audio API** tự tổng hợp bản nhạc hộp "Jingle Bells" (public domain) — tiếng chuông, pad ấm, bass, sleigh bell, reverb; không cần file mp3.
- Tối ưu: DPR có kiểm soát, tạm dừng vòng lặp khi ẩn tab, layout riêng cho desktop / tablet / điện thoại / điện thoại xoay ngang, tôn trọng `prefers-reduced-motion`.
- Font tiếng Việt được bundle cục bộ (Cormorant Garamond, Be Vietnam Pro, Dancing Script — SIL Open Font License), không gọi mạng khi chạy.

## Cấu trúc thư mục

```
.
├── index.html
├── public/
│   └── favicon.svg
├── src/
│   ├── main.js          # điều phối UI, modal lá thư, bong bóng thoại, trái tim
│   ├── world.js         # cảnh 3D, ánh sáng, tuyết, cây thông, điều khiển xoay/zoom
│   ├── character.js     # mô hình cô gái 3D
│   ├── audio.js         # hộp nhạc Web Audio
│   ├── config.js        # ✎ nội dung & tên gọi — sửa ở đây
│   ├── fonts.css
│   ├── styles.css
│   └── assets/fonts/
├── vite.config.js
└── package.json
```

Chúc bạn và người ấy một mùa Giáng sinh thật ấm áp. ♥
