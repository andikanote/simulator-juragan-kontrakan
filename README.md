<div align="center">

# Juragan Kontrakan

**Game simulasi 3D di browser. Ketik namamu, isi tiga pintu warisan, lalu besarkan jadi juragan kontrakan se-Jakarta.**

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

Buka handphone dengan tombol `P` atau tombol HP di kanan bawah, lalu masuk ke aplikasi **Kontrak.in**. Pasang iklan untuk kamar kosong, dan calon penyewa akan mengirim pesan: menanyakan harga, menanyakan isi kamar, atau langsung minta survei. Balas, sepakati waktunya, dan dia datang sesuai janji. Pesan yang tidak dibalas selama sehari membuat dia mencari tempat lain. Tanpa iklan, hanya sedikit orang yang kebetulan lewat. Aturannya ada di `src/sim/kontrakin.ts`.

Calon datang dari gerbang, melihat kamar, lalu menunggu kamu di depan kamar kalau cocok. Dia tidak membuntuti: kalau kamu tidak datang dalam empat jam permainan, dia pamit dan pulang. Pertanyaannya dipilih pemain. KTP, kartu keluarga (kalau sudah menikah), dan penilaian pemilik lama harus diperiksa dulu, karena ada calon yang berbohong.

![KTP calon penyewa diperiksa saat ngobrol](docs/gambar/periksa-ktp.jpg)

### Penyewa juga bisa menolak

Tanyakan apakah calon sudah punya perabot, lalu tawarkan kamar kosongan atau lengkap dengan perabot. Calon bisa setuju, menawar, atau pergi mencari tempat lain.

![Dua pilihan tawaran, kosongan dan dengan perabot](docs/gambar/tawaran.jpg)

### Isi kamar dari toko

Ada 13 barang: perabot, dinding dan ruangan, serta fasilitas. Gambar kamarnya ikut berubah setiap ada barang yang dibeli.

![Toko dengan gambar isi kamar](docs/gambar/toko.jpg)

### Bangun kontrakan baru

Kompleksnya punya dua deret. Blok A di kiri (A-01 sampai A-08) sudah berisi tiga pintu, dan Blok B di kanan (B-01 sampai B-08) masih kosong semua. Lantai atas memakai nomor yang ditambah 10, misalnya B-17 di atas B-07.

Klik lahan bertanda "Area Ekspansi" dan pilih desainnya.

| Desain | Biaya per pintu | Lama | Sudah termasuk |
|---|---:|---:|---|
| Petak Kampung | Rp5.000.000 | 6 hari | Kosongan |
| Petak Modern | Rp8.000.000 | 9 hari | Kamar mandi, dapur, keramik |
| Kontrakan Dua Lantai | Rp5.500.000 | 14 hari | Kamar mandi, pintu dua kali lipat |
| Griya Premium | Rp10.500.000 | 18 hari | Tingkat teratas: dua lantai, kamar mandi, dapur, keramik, AC, meteran token |

![Empat pilihan desain bangunan](docs/gambar/pilih-desain.jpg)

Tukang mengerjakannya dari pondasi, dinding, atap, sampai finishing. Truk mengantar material di setiap tahap.

![Tukang memasang dinding di belakang papan proyek](docs/gambar/proses-bangun.jpg)

### Naikkan tingkat bangunan

Bangunan yang belum di tingkat teratas bisa direnovasi, termasuk deret lama yang jadi modal awal. Klik salah satu pintunya, lalu buka bagian Bangunan.

| Tingkat | Bangunan |
|---:|---|
| 1 | Deret Lama, Petak Kampung |
| 2 | Petak Modern |
| 3 | Kontrakan Dua Lantai |
| 4 | Griya Premium |

Tingkatnya boleh dilompati. Biayanya harga bangunan baru dikurangi setengah nilai bangunan lama, dan lamanya 70% dari membangun baru. Penyewa tetap tinggal selama renovasi dengan harga sewa yang sama sampai kontraknya habis. Aturannya di `src/sim/build.ts`, angkanya di `src/data/designs.json`.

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

Warga menyapu, menyiram tanaman, belanja di warung, mendorong gerobak, dan mengobrol di pos ronda. Anak-anak main bola, penyewa berangkat pagi lalu pulang sore, dan kucing berkeliaran.

Penyewa keluar masuk dengan jalan kaki, motor, atau mobil, dan saling menyapa saat berpapasan. Mulai jam 8 malam warga berjaga di pos ronda, dan dari jam 9 dua peronda berkeliling membawa senter dan kentongan. Obrolan dan kentongannya terdengar kalau pemain dekat. Suara obrolan ini, dan suara juragan serta penyewa saat melihat kamar, wawancara, dan menagih, dibuat dengan [ElevenLabs](https://elevenlabs.io).

Kendaraan di dalam kompleks berjalan satu arah: masuk di kiri, memutar di belakang, lalu keluar di kanan. Palang gerbang terangkat sendiri saat ada orang atau truk yang mendekat.

![Gerbang masuk Kampung Melati saat sore](docs/gambar/kampung-sore.jpg)

![Hujan saat senja dengan pantulan di jalan](docs/gambar/hujan-senja.jpg)

## Mulai main

Perlu [Node.js](https://nodejs.org) 24 atau lebih baru dan browser yang mendukung WebGL 2.

```bash
npm install
npm run dev
```

Buka http://localhost:5173. Permainan tersimpan otomatis di browser.

Setiap permainan baru mulai tanggal 1 Januari dan mengikuti kalender biasa: Januari 31 hari, Februari 28 hari, dan seterusnya. Biaya rutin ditagih tiap awal bulan baru, dan sewa berakhir di tanggal yang sama di bulan berikutnya.

Kecepatan waktu dipilih di Settings atau dengan tombol `X`: x1 (satu hari 10 menit), x2 (5 menit), atau x4 (2,5 menit). Angkanya di `clockSpeed` pada `src/data/economy.json`. Jam berhenti selama ada panel yang terbuka. Tombol Tunggu melompat ke calon berikutnya, sore, atau pagi, dan dari rumah juragan hari bisa dipercepat. Kecepatan waktu, grafis, cuaca, kamera, dan suara lingkungan diatur di Settings.

| Grafis | Yang aktif |
|---|---|
| Ultra | Bayangan, pantulan, kabut, dan penghalus tepi paling rapat |
| Tinggi | Semua efek, bawaan mode otomatis |
| Sedang | Tanpa ambient occlusion, pantulan lebih ringan |
| Rendah | Tanpa pantulan, kabut volumetrik, dan efek akhir |

Di semua tingkat, fps dijaga oleh [governor.ts](src/world/governor.ts). Kalau komputer kewalahan, penghalus tepi dikurangi dulu, lalu resolusi adegannya turun bertahap sampai 60%. Tulisan dan tombol tetap tajam, dan gambarnya kembali penuh saat sudah longgar. Pilihan "otomatis" juga boleh menurunkan tingkatnya.

Beban gambar juga dibagi: kedalaman bangunan digambar lebih dulu ([prepass.ts](src/world/prepass.ts)) supaya yang tertutup tembok dilewati, dan bayangan, pantulan, serta probe bergiliran di frame yang berbeda (`draw()` di `src/main.ts`).

Kanan atas layar menampilkan fps, penilaiannya, dan kualitas grafis yang sedang aktif. Batasnya dipilih di Settings: 60 (bawaan), hemat (40 fps di layar 120 Hz dan 30 fps di 60 Hz, supaya perangkat lebih dingin), atau maks. Saat panel terbuka atau satu menit tanpa sentuhan, game menggambar 20 fps. Saat jendela lain dipakai lebih dari 3 detik, cukup satu gambar per detik dan jam permainan tetap jalan. Semua ini tidak mengubah kualitas gambar.

## Nama, sewa, dan benda padat

- Berlari memakai stamina: 14 detik dari penuh sampai habis. Kalau habis, juragan berjalan pelan dan baru bisa lari lagi di atas 30%. Diam memulihkan lebih cepat daripada berjalan. Aturannya di `src/sim/stamina.ts`.
- Permainan baru wajib diawali dengan mengetik nama. Penyewa, warga, dan papan rumah memakainya. Di kode, teksnya memakai penanda `{juragan}` yang diganti di `src/sim/owner.ts`. Simpanan lama ditanya sekali saat dilanjutkan.
- Sisa sewa dan tanggal bayar berikutnya tampil di kiri layar, di Buku sewa, dan di panel pintu.
- Bangunan, perabot luar, tanaman, warga, hewan, dan kendaraan tidak bisa ditembus. Rumput, sandal, dan polisi tidur tetap bisa diinjak. Benda baru cukup ditandai dengan `guard()` di `src/world/build.ts`.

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
| Kecepatan waktu x1, x2, x4 | `X` |
| Peta Jakarta | `M` |
| Pulang atau ke kontrakan | `H` |
| Jeda: permainan beku, klik di mana saja atau tekan lagi untuk lanjut | `Esc` |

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
scripts/   Ekspor karakter, peringan model gerobak dan musala, dan penyusun data peta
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
| Obrolan warga yang ronda | [ronda.json](src/world/ronda.json) |

### Karakter

Setiap karakter punya 35 tulang, mesh terpisah per bagian, dan animasi termasuk 120 frame ekspresi. Garis grafitnya hanya ada di berkas GLB, tidak digambar di dalam game. Kodenya di [character.ts](src/world/character.ts).

![Studio karakter](docs/gambar/studio-karakter.jpg)

- Wajah: 30 blendshape bernama ARKit, 12 ekspresi, dan gerak bibir dari teks ([face.ts](src/world/face.ts)). Ekspresi mengikuti kejadian di permainan ([mood.ts](src/world/mood.ts)).
- Badan: linear blend skinning di GPU, blendshape korektif di siku dan lutut, serta IK dua tulang untuk kaki dan tangan ([ik.ts](src/world/ik.ts)).
- Bahan: normal map tangent-space dan kekasaran per texel untuk kulit, kain, rambut, kulit sepatu, karet, dan logam, dengan GGX bawaan Three.js ([materials.ts](src/world/materials.ts)).

Buka `/karakter.html` di server pengembangan untuk memeriksa karakter: wireframe, UV checker, statistik mesh, blendshape, IK, tiga lampu, dan depth of field. Di dalam game, tambahkan `?debug` pada alamat, lalu pilih tampilannya di menu Jeda.

### Model Pak Juned

Pak Juned di dalam game memakai `public/pak-juned.glb`: 56.000 segitiga, tekstur, dan rangka 35 tulang yang sama dengan karakter lain, jadi semua gerakan dan IK-nya sama. `src/world/juned.ts` memuatnya dan memasang ekspresi wajah serta kelopak mata. Kalau berkasnya gagal dimuat, game memakai Pak Juned bentuk lama. Berkas itu dibuat dari model patung tanpa tulang:

```bash
blender -b --factory-startup -P scripts/rig-juned.py -- patung.glb public/pak-juned.glb
```

Letak sendi, mata, dan mulut ditulis khusus untuk model ini, jadi perlu diukur ulang kalau patungnya diganti. Halaman `/karakter.html` dan `models/pak-juned.glb` masih memakai bentuk lama.

### Model gerobak bakso

Dua gerobak keliling memakai satu berkas, `public/gerobak.glb` (sekitar 2 MB). Isinya dua tingkat kerapatan: sekitar 37.000 segitiga untuk dilihat dari dekat, dan versi ringan untuk dari jauh. `src/world/cart.ts` memuatnya sekali lalu membuat dua gerobak: gerobak kayu seperti aslinya, dan gerobak Bakso Malang yang dicat toska dengan atap terpal melengkung, spatbor merah, dan kursi plastik. Bagian tambahan itu dibuat dari kode, jadi ukuran berkasnya tidak bertambah. Kalau berkasnya gagal dimuat, game memakai gerobak bentuk lama.

Model aslinya sekitar 235.000 segitiga dengan tekstur 4K. Untuk meringankannya lagi, kecilkan dulu teksturnya menjadi `color.webp`, `normal.webp`, `orm.webp`, dan `clear.webp` di satu folder, lalu jalankan:

```bash
node scripts/gerobak.mjs gerobak-asli.glb folder-tekstur public/gerobak.glb
```

### Benda basah saat hujan

Semua benda yang memakai `enhance()` di `src/world/materials.ts` ikut basah: warnanya lebih gelap, permukaannya mengkilap, dan air mengalir di dinding. `src/world/shelter.ts` memetakan tinggi atap dari atas, sehingga lantai di bawah kanopi dan dinding di bawah teritisan tetap kering. Garis hujan juga berhenti di peta itu, lalu memercik di atasnya. Gerobak, mobil, dan payung ditambahkan tiap frame lewat `Shelter.move()`. Peta itu dibuat ulang hanya kalau ada bangunan yang berubah.

### Model musala dan Rumah Juragan

Musala di seberang jalan memakai `public/musala.glb`, sekitar 0,5 MB dan 7.700 segitiga. Model aslinya 50 MB dan 62.000 segitiga. `src/world/mosque.ts` memuatnya dan menyalakan jendelanya saat malam. Papan nama, lampu serambi, dan panel bawah pintunya dibuat di `src/world/kampung.ts`. Kalau berkasnya gagal dimuat, game memakai musala bentuk lama.

Rumah Juragan memakai `public/rumah.glb`, sekitar 0,6 MB dan 9.400 segitiga. Model aslinya 11,5 MB dan 61.000 segitiga. Rumahnya dimuat di `src/world/house.ts`, sedangkan halaman yang bisa dimasuki diatur lewat `YARD` di `src/world/layout.ts`. Kalau berkasnya gagal dimuat, game memakai rumah bentuk lama.

Untuk meringankannya lagi, kecilkan dulu teksturnya sesuai daftar nama di awal `scripts/bangunan.mjs`, lalu jalankan:

```bash
node scripts/bangunan.mjs musala small_mosque_hero_4k.glb folder-tekstur public/musala.glb
node scripts/bangunan.mjs rumah cluster_house_hero_1k.glb folder-tekstur public/rumah.glb
```

### Layar pembuka

Selama dunia 3D disiapkan, `index.html` menampilkan gambar sampul `public/loading.jpg` dengan garis kemajuan di bawahnya. `src/boot.ts` menunggu gambarnya siap, lalu memuat permainan, dan `src/loading.ts` mengatur garis kemajuan serta peralihan ke menu. Judul permainan sudah menyatu di gambar.

### Catatan

- Buka `http://localhost:5173/?uang` untuk mengisi kas jadi Rp1 miliar saat mencoba-coba, atau tulis jumlahnya, misalnya `?uang=5000000000`. Hanya jalan di mode pengembangan.
- Tombol **Goodhand** berisi alat tester: tambah kas, selesaikan bangunan, bangun semua lahan, naikkan semua bangunan ke tingkat teratas, dan isi semua kamar. Tombolnya muncul di mode pengembangan, dan di versi rilis kalau alamatnya ditambah `?debug`.
- Denah ada di `src/world/layout.ts`. Kalau ada bangunan besar yang dipindah, perbarui juga `BLOCKS` dan `NODES` di `src/world/nav.ts`, lalu jalankan `tests/denah.test.ts`.
- Lintasan kendaraan penyewa ada di `legs()` pada `src/world/commute.ts`. `tests/warga.test.ts` memeriksa bahwa lintasannya searah panah dan tidak menyentuh bangunan.
- Rekaman obrolan ronda ada di `public/suara/ronda`, satu berkas per kalimat, misalnya `kopi-1.mp3`. Kalau kalimatnya diganti di `ronda.json`, rekamannya dan angka `sec` (lamanya dalam detik) ikut diganti. Obrolan tanpa `sec` belum direkam dan belum muncul di game. Obrolan dengan `nama` menyebut nama itu di rekamannya, jadi hanya muncul kalau nama pemiliknya sama. Suaranya dibuat di paket gratis ElevenLabs, jadi tidak boleh dipakai komersial dan perlu mencantumkan elevenlabs.io.
- Suara juragan dan penyewa ada di `public/suara/dialog`, satu berkas per suara. Rekaman penyewa pria dan wanita masing-masing punya versi `-berat` dan `-ringan` (nadanya diubah dengan ffmpeg `rubberband`), dan `voiceOf` di `src/world/dialog.ts` membagikannya menurut nama supaya tiap penyewa terdengar berbeda. Kalau rekaman aslinya diganti, kedua versinya ikut dibuat ulang. Letak tiap kalimatnya ada di `src/world/dialog.json`. Nama, alamat, dan angka rupiah hanya muncul di teks, karena berubah di tiap permainan.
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

## Kredit model 3D

Gerobak bakso, musala, dan Rumah Juragan karya PandhuWibowo, lisensi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Bentuk dan teksturnya diringankan, dan salah satu gerobaknya dicat ulang serta diberi atap dan papan nama baru untuk permainan ini. Kredit di menu Settings wajib tetap tampil.

## Kredit suara adzan

Rekaman "The Adhan - Muslim Call to Prayer" oleh Aaqib Azeez dari [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Adhan_-_Muslim_Call_to_Prayer_-_Aaqib_Azeez.mp3), domain publik (CC0). Yang dipakai 26,5 detik pertama, dijadikan mono dan volumenya disesuaikan.

## Data peta

Data peta berasal dari © Kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright), lisensi ODbL. Tulisan atribusi di peta dalam game wajib tetap tampil.
