# Snapzy Mobil RC Spray Jet — Model 3D Three.js

Visualisasi 3D interaktif mainan **Mobil RC Spray Jet (Body Alloy Premium)** yang dibangun menggunakan **Three.js** (`v0.170.0`) berbasis ES Modules murni tanpa proses *build*.

---


## Game: Lumpur Maut

Buka `http://localhost:4173/game.html`, atau tekan **Main game** di halaman koleksi. Balap tempur dari atas dengan empat mobil, terinspirasi *Death Rally* (1996), memakai keenam model di koleksi ini.

- **Tujuan:** naik dari peringkat 20 ke puncak klasemen, lalu menangkan duel melawan Si Hantu Kawah.
- **Trek:** lima medan offroad (gurun, rawa, tambang, salju, hutan) dan satu arena duel, masing-masing dengan cuaca, bangunan, dan rintangan sendiri. Ada lumpur, genangan, pasir, es, bebatuan, gundukan, dan lompatan.
- **Benda di jalur:** tabrak peti suplai hijau untuk mendapat peluru, rudal, ranjau, turbo, perbaikan, atau uang. Peluru lewat di atasnya. Peti cokelat di pinggir jalan hanya hiasan. Drum merah meledak dan bisa menyambar drum di dekatnya. Mobil yang hancur menjatuhkan barang. Item yang tersentuh mobil mana pun langsung hilang seluruhnya, lalu petinya jatuh lagi dari langit di tempat yang sama setelah 30 detik.
- **Garasi:** perbaikan, lima jenis upgrade, tukar tambah mobil, pasar gelap, dan rentenir. Saat berangkat, mobil keluar lewat pintu garasi (tekan apa saja untuk melewatinya). Karier tersimpan di browser.
- **Duel terakhir:** setiap kali kalah, mobil Si Hantu Kawah sedikit melemah di duel berikutnya.

| Fungsi | Keyboard | Gamepad (nama tombol Xbox) |
| --- | --- | --- |
| Gas, rem, belok | Panah atau WASD | RT, LT, stik kiri (atau D-pad) |
| Tembak | Spasi | A atau RB |
| Rudal | Q | X |
| Jatuhkan ranjau | E | Y |
| Turbo | Shift | B atau LB |
| Kembali ke jalur | R | View |
| Jeda | P | Menu |
| Semua suara | N | lewat tombolnya di garasi atau layar jeda |
| Musik | B | lewat tombolnya di menu |
| Layar penuh | L | lewat tombolnya di menu |
| Menu garasi | 1 sampai 5, panah, Enter | LB/RB pindah tab, stik atau D-pad memilih, A menekan, B kembali |

**Di HP** muncul gamepad layar: stik kemudi di kiri; tembak, rem, turbo, rudal, dan ranjau di kanan. Gas berjalan otomatis. Tombol bergambar gamepad di dekat **Jeda** menyembunyikannya; tombol **Tampilkan tombol** di kiri bawah memunculkannya lagi. Pilihan itu diingat.

**Gamepad fisik** (Xbox, PlayStation, Nintendo, dan lainnya yang dikenali browser) langsung terbaca begitu salah satu tombolnya ditekan. Petunjuk tombol di layar mengikuti mereknya. Di HP, gamepad layar otomatis bersembunyi saat gamepad fisik dipakai. Browser hanya mengizinkan gamepad fisik lewat `https://` atau `localhost`.

**Layar penuh:** tekan `L`, atau tombol bergambar empat sudut di menu utama, garasi, layar jeda, dan (di HP) saat balapan. Keluar dengan Esc atau gerakan kembali saat balapan otomatis menjeda balapan. Safari di iPhone tidak menyediakan layar penuh untuk halaman web, jadi di sana tombolnya tidak muncul. Sebagai gantinya, tambahkan game ke Layar Utama lewat menu Bagikan, lalu buka dari ikonnya.

**Musik:** garasi memakai blues lambat, balapan memakai lagu cepat yang mulai tepat saat aba-aba "Gas!", makin galak di putaran terakhir, dan teredam saat jeda. Tempo dan nadanya sedikit berbeda di tiap trek. Tekan `B` atau tombol bergambar not untuk mematikannya; pilihan itu diingat. Browser baru mengizinkan suara setelah sentuhan atau tombol pertama.

### Tingkat upgrade

Setiap tingkat punya model 3D sendiri. Di bengkel, ketuk satu tingkat untuk mencobanya di mobil sebelum membeli. Bagian yang sama ikut terlihat di balapan, juga pada mobil lawan.

| Bagian | Bawaan | Tingkat 1 | Tingkat 2 | Tingkat 3 | Pengaruh |
| --- | --- | --- | --- | --- | --- |
| Senapan | Senapan tua | Laras kembar | Gatling | Gatling berat | Peluru lebih menyakitkan |
| Peluncur | Rel tunggal | Tabung kembar | Kotak enam | Menara rudal | Rudal lebih banyak dan lebih kuat |
| Mesin | Mesin bawaan | Corong udara | Turbo ganda | Supercharger | Laju dan tarikan |
| Ban | Ban bawaan | Ban lumpur | Ban beadlock | Ban paku | Cengkeraman di semua medan |
| Pelindung | Bodi polos | Bemper besi | Pelat baja | Zirah perang | Tahan peluru dan benturan |

### Tahap kerusakan

| Bodi | Tahap | Yang terjadi |
| --- | --- | --- |
| 100–86% | Mulus | Tidak ada bekas |
| 85–71% | Lecet | Cat tergores, penyok di titik benturan |
| 70–56% | Penyok | Bagian pertama lepas, kaca retak, satu lampu mati |
| 55–41% | Berasap | Uap dari kap, suspensi turun, bagian kedua lepas |
| 40–26% | Pincang | Asap hitam, roda goyang, oli menetes, mesin tersendat, bagian ketiga lepas |
| 25–13% | Terbakar | Api di ruang mesin, bodi menghitam |
| 12–1% | Sekarat | Api sampai kabin, letupan, alarm |

Kotak kunci pas mengembalikan bodi, termasuk bagian yang sudah lepas.

Kode game ada di `src/game/`:

- Aturan main: `race.js` (fisika, senjata, AI), `tracks.js` (bentuk trek), `career.js` (uang dan klasemen), `cars.js` (data mobil), `damage.js` (tahap kerusakan dan bagian yang lepas)
- Tampilan balapan: `raceView.js`, `world.js` (suasana tiap trek), `ground.js` (permukaan tanah), `props.js` (bangunan dan papan nama), `loose.js` (benda yang bisa terpental), `effects.js` (api, asap, debu, percikan), `vehicles.js` (versi ringan model 3D dan letak bagian yang bisa lepas), `wear.js` (penyok, goresan, kaca retak, jelaga)
- Suara: `synth.js` (membuat semua suara lewat perhitungan, tanpa berkas rekaman), `audio.js` (pemutar, gema, mesin dengan girboks), `raceSound.js` (kejadian balapan ke suara), `song.js` (lagu dalam bentuk tablatur beserta alat musiknya), `music.js` (pemutar lagu: urutan, jeda, pergantian)
- Kendali: `controls.js` (keyboard dan gamepad layar), `gamepad.js` (gamepad fisik dan gerak sorotan di menu), `fullscreen.js` (layar penuh)
- Garasi: `garage.js` (kamera, pengerjaan, mobil masuk dan keluar), `room.js` (ruangan bengkel dan halaman di luar pintu), `ride.js` (cara mobil menyala, berbelok, mengerem, dan mengayun), `gear.js` (model senjata, peluncur, mesin, ban, dan pelindung per tingkat, dipakai di garasi dan balapan)
- Antarmuka: `menu.js`, `hud.js`, `icons.js`, `mud.js` (tekstur lumpur dan percikan yang menutup layar saat berangkat), `main.js`

File baru harus ditambahkan ke daftar `modules` di `game.html` (dan di `index.html` jika dipakai halaman koleksi).

## Fitur Utama

- **Pilihan Model**: Spray Jet, **MN128**, **MN212**, dan **MN300** (crawler 4WD), **Xinlehong 9145** (monster truck, warna hijau atau merah), serta **GPT Mobil Batman** (mobil semprot hitam dengan jet kabut). Tombol ada di bagian atas, atau buka langsung lewat `#mn128`, `#mn212`, `#mn300`, `#xlh9145`, `#xlh9145-red`, `#batman`.
- **Model 3D Detail**:
  - Bodi *alloy* hitam metalik (*clearcoat*) dengan dekal kap mesin, panel samping **ROCK / MASTER MAX**, dan atap.
  - *Roll cage* tubular hitam, kokpit terbuka dengan 2 kursi *bucket* & setir, serta 3 lampu LED atap.
  - 4 ban *off-road* dengan blok tapak 3D, pelek *multi-spoke* silver, as roda dengan batang kemudi putih, suspensi 4-link, dan 4 *coilover shock* pegas krom.
  - Unit *spray jet* belakang dengan cincin LED merah/magenta menyala, tutup tangki air, sirip sayap belakang, dan partikel uap/asap pink-ungu.
  - Model **Remot RC** *pistol-grip* opsional yang dapat ditampilkan di sebelah mobil.
- **Kontrol Interaktif**:
  - **Preset Kamera**: `3/4`, `Depan`, `Samping`, `Spray Jet`, dan `Atas`.
  - **Toggle**: `Spray Jet LED`, `Lampu LED`, `Putar Roda`, `Remot RC`, `Auto Putar`, dan `Tes Suspensi`.
  - **Slider Belok Depan**: Mengatur sudut belok roda depan dan pergerakan batang kemudi (`-28°` s.d. `+28°`).
  - **Navigasi Mouse/Trackpad**: Seret kiri untuk memutar, *scroll* untuk *zoom*, klik kanan + seret untuk menggeser (*pan*).

---

## Struktur Proyek

```text
rc-spray-jet-3d/
├── index.html              # Halaman utama & importmap Three.js CDN
├── styles.css              # Tampilan halaman koleksi (tema sama dengan game)
├── README.md               # Panduan menjalankan proyek secara lokal
├── AI_HANDOVER.md          # Dokumen handover arsitektur untuk AI lain
└── src/
    ├── main.js             # Inisialisasi scene, lighting, kamera, animasi, dan UI
    ├── materials.js        # Material PBR & tekstur kanvas prosedural (dekal & kabut)
    ├── chassisAndWheels.js # Roda, tapak 3D, pelek, gardan, kemudi, dan shockbreaker
    ├── crawlers.js         # Bodi dan detail crawler MN128 / MN212 / MN300
    ├── crawlerChassis.js   # Roda, gardan, suspensi, dan kemudi crawler
    ├── monsterTruck.js     # Xinlehong 9145: bodi, livery, sasis, remot, dan baterai
    ├── batCar.js           # GPT Mobil Batman: bodi, kokpit, sayap, jet, roda, dan remot
    ├── shapes.js           # Helper geometri bersama (panel, kap mesin, pipa)
    ├── carBody.js          # Bodi alloy, roll cage, interior, lampu LED, dan jet belakang
    ├── sprayJet.js         # Sistem partikel sprite uap/asap Spray Jet LED
    └── rcController.js     # Model 3D remot kontrol pistol-grip
```

---

## Prasyarat

1. **Browser modern** dengan dukungan WebGL dan ES Modules + `<script type="importmap">` (Chrome, Edge, Safari, atau Firefox versi terbaru).
2. **Koneksi internet** saat membuka halaman, karena library `three` dimuat dari CDN `cdn.jsdelivr.net` melalui `importmap` di `index.html`.
3. **Local HTTP server** (salah satu dari Python, Node.js, PHP, atau ekstensi VS Code).

> **Catatan Penting:** Jangan membuka `index.html` secara langsung melalui `file://` (double-click file) karena browser akan memblokir pemuatan modul ES (`src/*.js`) akibat kebijakan keamanan CORS. Selalu jalankan melalui server HTTP lokal (`http://localhost:...`).

---

## Deploy ke Vercel

Situs ini statis, jadi tidak ada langkah build. Pengaturannya ada di `vercel.json`.

Repo ini tertaut ke proyek Vercel `death-mud`: setiap push ke `main` langsung terbit, sedangkan push ke branch lain menghasilkan situs pratinjau. Untuk menerbitkan secara manual:

```bash
npx vercel --prod
```

Situs yang sudah terbit: [koleksi model](https://death-mud.vercel.app) dan [game](https://death-mud.vercel.app/game).

---

## Cara Menjalankan Secara Lokal

Buka terminal, lalu ambil proyek ini:

```bash
git clone https://github.com/erlinumardani/death_mud.git
cd death_mud
```

Lalu pilih **salah satu** cara berikut:

### Opsi 1 — Menggunakan Python 3 (Direkomendasikan di macOS/Linux)

```bash
python3 -m http.server 4173
```

Buka browser dan kunjungi:
**`http://localhost:4173/`**

### Opsi 2 — Menggunakan Node.js (`serve`)

```bash
npx serve -l 4173 .
```

Buka browser dan kunjungi:
**`http://localhost:4173/`**

### Opsi 3 — Menggunakan VS Code Live Server

1. Buka folder `rc-spray-jet-3d` di Visual Studio Code.
2. Pasang ekstensi **Live Server** (oleh Ritwick Dey).
3. Klik kanan `index.html` -> **Open with Live Server** (atau klik tombol **Go Live** di kanan bawah).

### Opsi 4 — Menggunakan PHP

```bash
php -S localhost:4173
```

---

## Menjalankan Secara Offline (Opsional)

Jika ingin menjalankan sepenuhnya tanpa koneksi internet:

1. Unduh paket Three.js (`v0.170.0`), lalu salin folder `build/` dan `examples/jsm/` ke folder lokal (misalnya `vendor/three/`).
2. Ubah `importmap` di `index.html`:

```json
{
  "imports": {
    "three": "./vendor/three/build/three.module.js",
    "three/addons/": "./vendor/three/examples/jsm/"
  }
}
```

---

## Menghentikan Server

Jika menjalankan server dari terminal, tekan `Ctrl + C` pada terminal tersebut untuk menghentikan server lokal.
