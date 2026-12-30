<div align="center">

# Juragan Kontrakan

**Game simulasi 3D di browser. Jadi Pak Juned, isi tiga pintu warisan, lalu besarkan jadi juragan kontrakan se-Jakarta.**

[Fitur](#fitur) · [Mulai main](#mulai-main) · [Kontrol](#kontrol) · [Untuk pengembang](#untuk-pengembang) · [Status](#status)

![Kampung Melati dari atas](docs/gambar/kampung-melati.jpg)

</div>

Permainan dimulai dengan tiga pintu kosong di Kampung Melati, kas Rp3.000.000, dan reputasi 30. Cari penyewa yang bisa dipercaya, isi kamarnya, bangun kontrakan baru, lalu beli lokasi lain di Jakarta.

```mermaid
flowchart LR
  A[Calon melihat kamar] --> B[Ngobrol dan periksa berkas]
  B --> C[Tawarkan kosongan atau dengan perabot]
  C -->|Setuju| D[Terima uang sewa]
  C -->|Menolak| A
  D --> E[Belanja, bangun, dan ekspansi]
  E --> A
```

## Fitur

### Pilih penyewa dengan teliti

Calon datang dari gerbang, melihat kamar, lalu mencari Pak Juned kalau cocok. Pertanyaannya dipilih pemain. KTP, kartu keluarga (kalau sudah menikah), dan penilaian pemilik lama harus diperiksa dulu, karena ada calon yang berbohong.

![KTP calon penyewa diperiksa saat ngobrol](docs/gambar/periksa-ktp.jpg)

### Penyewa juga bisa menolak

Tanyakan apakah calon sudah punya perabot, lalu tawarkan kamar kosongan atau lengkap dengan perabot. Calon bisa setuju, menawar, atau pergi mencari tempat lain.

![Dua pilihan tawaran, kosongan dan dengan perabot](docs/gambar/tawaran.jpg)

### Isi kamar dari toko

Ada 13 barang: perabot, dinding dan ruangan, serta fasilitas. Gambar kamarnya ikut berubah setiap ada barang yang dibeli.

![Toko dengan gambar isi kamar K-01](docs/gambar/toko.jpg)

### Bangun kontrakan baru

Klik lahan bertanda "Area Ekspansi" dan pilih desainnya.

| Desain | Biaya per pintu | Lama | Sudah termasuk |
|---|---:|---:|---|
| Petak Kampung | Rp5.000.000 | 6 hari | Kosongan |
| Petak Modern | Rp8.000.000 | 9 hari | Kamar mandi, dapur, keramik |
| Kontrakan Dua Lantai | Rp5.500.000 | 14 hari | Kamar mandi, pintu dua kali lipat |

![Tiga pilihan desain bangunan](docs/gambar/pilih-desain.jpg)

Tukang mengerjakannya dari pondasi, dinding, atap, sampai finishing. Truk mengantar material di setiap tahap.

![Tukang memasang dinding di belakang papan proyek](docs/gambar/proses-bangun.jpg)

### Ekspansi ke seluruh Jakarta

Lokasi baru dibayar lunas, atau dicicil dengan uang muka 40% dan sisanya 12 bulan.

| Lokasi | Wilayah | Pintu | Harga | Reputasi minimal |
|---|---|---:|---:|---:|
| Dekat Stasiun | Manggarai, Jakarta Selatan | 5 | Rp25.000.000 | 40 |
| Gang Kampus | Grogol, Jakarta Barat | 8 | Rp60.000.000 | 60 |
| Kawasan Pabrik | Cilincing, Jakarta Utara | 10 | Rp110.000.000 | 75 |

![Peta Jakarta dengan lokasi yang bisa dibeli](docs/gambar/peta-jakarta.jpg)

### Kampung yang hidup

Langit berganti selama 24 jam, dari kabut pagi sampai malam dengan lampu 2700K. Cuacanya cerah, berawan, gerimis, atau hujan deras. Jalan menggelap dan tergenang sedikit demi sedikit, lalu mengering lagi setelah reda.

Warga menyapu, menyiram tanaman, belanja di warung, mendorong gerobak, dan mengobrol di saung. Anak-anak main bola, penyewa berangkat pagi lalu pulang sore, dan kucing berkeliaran.

![Kampung Melati saat sore dari dekat](docs/gambar/kampung-sore.jpg)

![Hujan saat senja dengan pantulan di jalan](docs/gambar/hujan-senja.jpg)

## Mulai main

Perlu [Node.js](https://nodejs.org) 24 atau lebih baru dan browser yang mendukung WebGL 2.

```bash
npm install
npm run dev
```

Buka http://localhost:5173. Permainan tersimpan otomatis di browser.

Jam berjalan seperti jam sungguhan. Tombol Tunggu melompat ke calon berikutnya, sore, atau pagi, dan dari rumah Pak Juned hari bisa dipercepat. Kecepatan jam, grafis, cuaca, kamera, dan suara lingkungan diatur di menu Jeda.

| Grafis | Yang aktif |
|---|---|
| Ultra | Resolusi, bayangan, dan pantulan paling rapat |
| Tinggi | Semua efek, bawaan mode otomatis |
| Sedang | Tanpa ambient occlusion, pantulan lebih ringan |
| Rendah | Tanpa pantulan, kabut volumetrik, dan efek akhir |

Pilihan "otomatis" menurunkan resolusi dulu, lalu kualitas, kalau komputer tidak sanggup menjaga sekitar 45 fps.

## Kontrol

| Aksi | Tombol |
|---|---|
| Berjalan | `W` `A` `S` `D` atau panah |
| Berlari | `Shift` |
| Memutar kamera | Tahan klik lalu geser |
| Zoom | Roda mouse |
| Ganti kamera: biasa, isometrik, sinematik | `C` |
| Mengetuk pintu, bicara, memeriksa | `E` |
| Memilih kalimat saat ngobrol | `1` sampai `9` |
| Membangun | Klik lahan kosong |
| Toko | `T` |
| Buku sewa | `B` |
| Menunggu | `N` |
| Peta Jakarta | `M` |
| Pulang atau ke kontrakan | `H` |
| Jeda | `Esc` |

## Untuk pengembang

Dibuat dengan TypeScript, [Three.js](https://threejs.org), dan [Vite](https://vite.dev). Bangunan, karakter, dan teksturnya dibuat lewat kode.

| Perintah | Kegunaan |
|---|---|
| `npm run dev` | Menjalankan game sambil mengembangkan |
| `npm test` | Menguji aturan sewa, tawaran, pembangunan, dan simulasi 24 bulan |
| `npm run build` | Membuat versi rilis di `dist/` |
| `npm run preview` | Mencoba versi rilis |
| `npm run model` | Mengekspor karakter ke `models/*.glb` untuk Blender |

```text
src/
  data/    Angka dan teks permainan (JSON), termasuk harga dan peta
  sim/     Aturan permainan, tanpa tampilan
  world/   Dunia 3D: kampung, karakter, tukang, cuaca, dan efek
  ui/      HUD, toko, wawancara, peta, dan buku sewa
  save.ts  Simpanan di browser
tests/     Tes aturan permainan
scripts/   Ekspor karakter dan penyusun data peta
models/    Karakter dalam format GLB
docs/      Gambar untuk README ini
```

### Mengubah angka permainan

| Yang diubah | Berkas |
|---|---|
| Kas awal, tenor, biaya bulanan, cicilan, kecepatan jam | [economy.json](src/data/economy.json) |
| Barang toko dan tambahan sewanya | [facilities.json](src/data/facilities.json) |
| Desain, lahan, dan tahap bangunan | [designs.json](src/data/designs.json) |
| Lokasi ekspansi | [locations.json](src/data/locations.json) |
| Sifat penyewa | [tenants.json](src/data/tenants.json) |
| Percakapan dan data diri | [profiles.json](src/data/profiles.json) |

### Karakter

Setiap karakter punya 35 tulang, mesh terpisah per bagian, dan animasi termasuk 120 frame ekspresi. Garis grafitnya hanya ada di berkas GLB, tidak digambar di dalam game. Kodenya di [character.ts](src/world/character.ts).

![Studio karakter](docs/gambar/studio-karakter.jpg)

- Wajah: 30 blendshape bernama ARKit, 12 ekspresi, dan gerak bibir dari teks ([face.ts](src/world/face.ts)). Ekspresi mengikuti kejadian di permainan ([mood.ts](src/world/mood.ts)).
- Badan: linear blend skinning di GPU, blendshape korektif di siku dan lutut, serta IK dua tulang untuk kaki dan tangan ([ik.ts](src/world/ik.ts)).
- Bahan: normal map tangent-space dan kekasaran per texel untuk kulit, kain, rambut, kulit sepatu, karet, dan logam, dengan GGX bawaan Three.js ([materials.ts](src/world/materials.ts)).

Buka `/karakter.html` di server pengembangan untuk memeriksa karakter: wireframe, UV checker, statistik mesh, blendshape, IK, tiga lampu, dan depth of field. Di dalam game, tambahkan `?debug` pada alamat, lalu pilih tampilannya di menu Jeda.

### Layar pembuka

Selama dunia 3D disiapkan, `index.html` memutar video kampung 10 detik dari `public/` (`loading.webm`, cadangan `loading.mp4`, dan gambar diam `loading.jpg`). `src/boot.ts` memulai videonya, lalu memuat permainan, dan `src/loading.ts` mengatur garis kemajuan serta peralihan ke menu. Video ini rekaman, jadi perlu direkam ulang kalau tampilan kampung berubah banyak.

### Catatan

- Rumus genangan di `src/world/splash.ts` harus sama dengan yang di `src/world/materials.ts`.
- Perabot hanya ditagih ke penyewa yang mengambil paket dengan perabot. Dinding, lantai, dan ruangan menaikkan harga dasar.

## Status

Versi 0.1.0, masih prototipe.

- [x] Wawancara, berkas, dan tawaran sewa
- [x] Toko dan isi kamar
- [x] Pembangunan di Kampung Melati
- [x] Peta Jakarta dan pembelian lokasi
- [ ] Dunia 3D untuk lokasi di luar Kampung Melati
- [ ] Cerita dan tokoh pendamping
- [ ] Uang jaminan dan melacak penyewa yang kabur
- [x] Suara lingkungan
- [ ] Musik

## Data peta

Data peta berasal dari © Kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright), lisensi ODbL. Tulisan atribusi di peta dalam game wajib tetap tampil.
