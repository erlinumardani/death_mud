# AI Handover Guide — Three.js 3D Product/Toy Showcase Architecture

Dokumen ini merupakan panduan teknis (*handover*) bagi AI agent lain ketika menerima permintaan serupa: **membuat ulang sebuah mainan/produk dari gambar referensi menjadi model 3D interaktif menggunakan Three.js** dengan pola arsitektur, kualitas visual, dan alur verifikasi yang sama seperti proyek ini.

---

## 1. Ringkasan Arsitektur Proyek

Proyek ini menggunakan **Vanilla ES Modules + Three.js via `importmap` CDN (`v0.170.0`)** tanpa *bundler* sehingga bisa langsung dijalankan dengan server statis sederhana (`python3 -m http.server`).

### Pemetaan Modul & Tanggung Jawab

| File | Tanggung Jawab | Export Utama |
| :--- | :--- | :--- |
| `index.html` | Kerangka DOM, `importmap` Three.js & `three/addons/`, preset kamera, dan panel kontrol | — |
| `styles.css` | Tema Lumpur Maut (sama dengan `game.css`), panel kontrol responsif, indikator status tombol | — |
| `src/materials.js` | Material PBR (`MeshPhysicalMaterial`, `MeshStandardMaterial`) dan *procedural CanvasTexture* untuk dekal & asap | `createCarMaterials()`, `createMistTexture()` |
| `src/chassisAndWheels.js` | Konstruksi bagian bawah/mekanis (ban, tapak 3D instanced, pelek, gardan, linkage, shock heliks) | `buildChassisAndWheels(materials)`, konstanta dimensi |
| `src/carBody.js` | Konstruksi bodi utama, geometri *custom*, *roll cage* tubular, interior, lampu LED, dan fitur efek khusus | `buildCarBody(materials)` |
| `src/sprayJet.js` | Sistem partikel berbasis `THREE.Sprite` untuk asap/uap/api/efek atmosferik | `createSprayJetSystem(origin)` |
| `src/rcController.js` | Properti pendamping/aksesori opsional yang bisa di-*toggle* | `buildRcController(materials)` |
| `src/main.js` | Setup `WebGLRenderer`, `RoomEnvironment` PMREM, pencahayaan studio, *turntable*, *state* UI, dan *render loop* | — |

---

## 2. Pola Teknis yang Harus Dipertahankan untuk Model 3D Baru

Saat mengadaptasi arsitektur ini untuk objek mainan/produk 3D yang berbeda (mis. robot, pesawat RC, action figure, drone, alat musik, kendaraan lain), ikuti prinsip berikut:

### A. Dekomposisi Geometri (Jangan Hanya Primitif Polos)
1. **Profil Putar (`LatheGeometry`)**: Gunakan untuk komponen silindris berkontur seperti ban, roda gigi, nosel roket, helm, atau bodi botol.
2. **Detail Berulang (`InstancedMesh`)**: Gunakan untuk tapak ban, paku/baut *beadlock*, kisi-kisi radiator, atau gigi roda agar performa tetap ringan dalam satu *draw call*.
3. **Bentuk Sudut Tajam (`ExtrudeGeometry` dengan `bevelEnabled: true`)**: Gunakan untuk sirip sayap, pelindung bodi, bracket, atau rangka bersudut.
4. **Permukaan Melengkung/Sculpted (`BufferGeometry` + *cross-section rows*)**: Seperti `createSculptedHoodGeometry()` di `src/carBody.js`, bangun penampang berurutan dengan koordinat UV terpetakan `[0..1, 0..1]` sehingga tekstur dekal jatuh presisi di permukaan melengkung.
5. **Rangka Pipa & Pegas (`CylinderGeometry` + `SphereGeometry` joints / `HelixCurve` + `TubeGeometry`)**:
   - Helper `addTubeBar(parent, p1, p2, radius, material)` menyambungkan dua titik 3D secara presisi dengan bola sambungan (*joint*) di kedua ujung agar tidak ada celah terbuka.
   - `HelixCurve` + `TubeGeometry` menghasilkan pegas koil nyata untuk suspensi atau mekanisme per.

### B. Tekstur & Dekal Prosedural (`src/materials.js`)
Karena proyek berjalan mandiri tanpa aset gambar eksternal, semua dekal, logo, teks produk, *bump map*, dan tekstur partikel dibuat secara prosedural menggunakan `<canvas>` 2D -> `THREE.CanvasTexture`:
- Set `tex.colorSpace = THREE.SRGBColorSpace` untuk tekstur warna/albedo (`map`), dan `THREE.NoColorSpace` untuk `bumpMap`/`roughnessMap`.
- Set `tex.anisotropy = 8` agar tulisan/dekal tetap tajam pada sudut pandang miring.
- **Aturan Anti-Mirroring Teks**: Untuk panel kiri & kanan yang menampilkan tulisan (seperti `"ROCK"` / `"MASTER MAX"`), buat dua variasi tekstur atau transformasi terpisah (`createSidePanelTexture(false)` dan `createSidePanelTexture(true)`) agar grafis simetris mengikuti arah bodi tetapi teks tetap terbaca normal (tidak terbalik) di kedua sisi.
- **Aturan Anti-Z-Fighting**: Jika panel dekal (`PlaneGeometry`) ditempel di atas *backing box*, bungkus keduanya dalam satu `THREE.Group` yang sama lalu rotasikan grupnya (jangan merotasi *plane* dan *backing* dengan urutan Euler berbeda), dan beri *offset* `~0.02` unit.

### C. Pencahayaan Studio & Material PBR
Agar material hitam metalik, kaca, plastik *matte*, dan krom terlihat realistis (tidak gelap total atau datar):
1. Gunakan `THREE.RoomEnvironment` melalui `PMREMGenerator` sebagai `scene.environment` — ini wajib agar komponen logam (`metalness > 0.7`, `clearcoat: 1.0`) memantulkan *highlight* studio.
2. Gunakan `ACESFilmicToneMapping` (`toneMappingExposure ~ 1.15 - 1.25`) dan `PCFSoftShadowMap` (`2048x2048`).
3. Kombinasikan 4 sumber cahaya dasar: `HemisphereLight` (ambient langit/lantai), `DirectionalLight` *key light* dengan bayangan, `DirectionalLight` *rim light* berwarna dingin dari belakang untuk memisahkan siluet gelap dari latar belakang, dan `DirectionalLight` *fill light* hangat.
4. Untuk LED atau bagian bercahaya, pasangkan material `emissive` + `emissiveIntensity > 2.5` bersama `THREE.PointLight` lokal agar memancarkan cahaya ke komponen sekitar.

### D. Sistem Partikel Efek Khusus (`src/sprayJet.js`)
- Gunakan *object pool* `THREE.Sprite` (sekitar 60–100 sprite) dengan tekstur gradasi radial lembut dari `createMistTexture()` dan `depthWrite: false`.
- Hindari ketergantungan pada ukuran `THREE.Points` yang sering dibatasi maksimal `1px` atau terbatas di beberapa implementasi WebGL/ANGLE.
- Animasikan ukuran, rotasi, peredaman kecepatan (*damping*), gradien warna sepanjang umur partikel (`age / life`), dan *fade-in / fade-out* alfa.

### E. Framing Kamera & UI Interaktif (`src/main.js`, `index.html`)
1. Definisikan minimal 4–5 **preset kamera** (`hero`, `front`, `side`, `detail/rear`, `top`) dengan transisi *cubic ease-out* (`lerpVectors` posisi & `controls.target`).
2. Pastikan kamera awal (`hero`) dan target tidak menyebabkan objek utama tertutup oleh panel HUD kiri-bawah (`hud-controls`). Jika ada tombol yang memunculkan aksesori pendamping (seperti `Remot RC`), sesuaikan posisi aksesori di area kosong bingkai atau transisikan kamera sedikit mundur agar keduanya muat utuh di layar.
3. Simpan semua referensi bagian animasi (roda yang berputar, sendi kemudi, grup suspensi yang memantul, intensitas lampu) ke objek referensi yang dikembalikan oleh fungsi `build*()` dan diupdate di *animation loop* dengan `Math.min(clock.getDelta(), 0.05)` agar stabil saat tab berpindah fokus.

---

## 3. Langkah Adaptasi untuk Permintaan Model Baru

Ketika menerima prompt baru dengan gambar mainan/produk yang berbeda:

1. **Analisis Gambar Referensi**:
   - Identifikasi **proporsi utama** & tentukan satuan skala kanonik (mis. lantai `y = 0`, sumbu depan `+Z` atau `-Z`).
   - Pecah objek menjadi: (a) struktur dasar/kaki/roda, (b) bodi utama & panel dekal, (c) detail mekanis/persendian yang bisa digerakkan, (d) elemen cahaya/efek khusus, dan (e) aksesori pendamping dari gambar.
   - Catat warna dominan, material (*glossy alloy*, *matte plastic*, karet, krom, kaca transparan), dan teks/logo khas yang wajib muncul.
2. **Duplikasi & Refactor Struktur File**:
   - Pertahankan struktur `index.html`, `styles.css`, `src/materials.js`, `src/main.js`.
   - Ganti nama/isi modul geometri sesuai domain baru (misal `chassisAndWheels.js` -> `legsAndBase.js`, `carBody.js` -> `torsoAndHead.js`, `sprayJet.js` -> `thrusterEffect.js`).
   - Pastikan label UI di `index.html` relevan dengan fitur mainan baru (tetap pertahankan kontrol kamera + kontrol aksi interaktif).
3. **Validasi Sintaks & Verifikasi Visual Wajib**:
   - Jalankan `node --check` pada semua file `.js` di `src/`.
   - Jalankan server lokal (`python3 -m http.server <port>`) dan buka di browser/subagent browser.
   - **Periksa langsung screenshot hasil render** dari sudut `Hero`, sudut detail utama, dan saat aksesori/efek diaktifkan:
     - Cek `0` *console error* dan `0` *failed network request*.
     - Cek apakah ada *clipping* antar komponen (misal pegas menembus bodi, sambungan mengambang).
     - Cek apakah teks dekal terbaca benar (tidak terbalik atau terpotong *z-fighting*).
     - Cek apakah objek utama & aksesori terbingkai bersih dan tidak terpotong oleh HUD.
   - Lakukan iterasi perbaikan sebelum menyerahkan hasil ke pengguna.
