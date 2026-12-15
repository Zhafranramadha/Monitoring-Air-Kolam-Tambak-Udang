# Product Requirement Document (PRD)
# Website Monitoring Kualitas Air Tambak Udang (pH, Suhu, DO)

---

## 1. Informasi Dokumen & Ringkasan Proyek

| Atribut | Keterangan |
| :--- | :--- |
| **Nama Produk** | TambakGuard (Sistem Monitoring & Peringatan Dini Kualitas Air Tambak Udang) |
| **Tipe Produk** | Web Application (Mobile-first Responsive Web) |
| **Target Pengguna** | Orang Tambak (Petambak, Teknisi Kolam, Operator Lapangan) |
| **Fokus Utama** | Pencatatan parameter (pH, Suhu, DO), Peringatan Dini Status Lingkungan Air, Rekomendasi Tindakan Operasional Mitigasi Penyakit |
| **Batasan Utama** | **Bukan** untuk diagnosa klinis penyakit pada tubuh udang. Fokus 100% pada pemantauan kualitas lingkungan hidup udang. |
| **Status Dokumen** | Versi 1.0 (Final Draft) |

---

## 2. Latar Belakang & Masalah

### 2.1 Latar Belakang
Keberhasilan budidaya udang (khususnya Udang Vaname dan Windu) sangat ditentukan oleh kestabilan kualitas air tambak. Penurunan kualitas air sering terjadi secara tiba-tiba tanpa disadari oleh petambak. Fluktuasi pada tiga parameter kunci:
1. **pH** (Derajat Keasaman)
2. **Suhu Air** (°C)
3. **Dissolved Oxygen / DO** (Oksigen Terlarut dalam mg/L atau ppm)

Ketiga parameter ini adalah pemicu utama stres pada udang. Ketika udang mengalami stres fisiologis akibat lingkungan yang memburuk, sistem imunitas udang menurun drastis sehingga patogen oportunistik (seperti bakteri *Vibrio spp.*, virus WSSV, atau penyakit AHPND/EMS) dapat menginfeksi kolam dan memicu kematian massal.

### 2.2 Masalah yang Dihadapi Petambak
* **Pencatatan Masih Manual di Buku / Kertas:** Data tercecer, mudah rusak/basah, dan tidak langsung menghasilkan kesimpulan analisis.
* **Keterlambatan Interpretasi:** Petambak lapangan sering kali mencatat angka tanpa langsung menyadari bahwa kombinasi parameter tertentu (misal: suhu tinggi + DO rendah) merupakan kondisi darurat.
* **Kebingungan Tindakan Operasional:** Saat parameter memburuk, petambak pemula atau operator sering ragu menentukan tindakan apa yang harus segera dieksekusi (contoh: apakah menyalakan kincir, mematikan pakan, atau tebar kapur).

---

## 3. Tujuan Produk & Value Proposition

### 3.1 Tujuan Produk
1. Memfasilitasi petambak untuk menginput data pH, Suhu, dan Oksigen (DO) secara cepat dan mudah melalui ponsel di pinggir tambak.
2. Memberikan evaluasi kondisi tambak secara instan dengan klasifikasi **3 Kategori Status Lingkungan**.
3. Menyediakan **Peringatan Dini (Early Warning System)** dan **Rekomendasi Tindakan Operasional Konkret** guna menjaga kualitas air dan mencegah timbulnya wabah penyakit sebelum menyerang udang.

### 3.2 Value Proposition
* **Cepat & Lapangan-Friendly:** Desain antarmuka dibuat khusus untuk orang tambak (tulisan jelas, tombol besar, input cepat di smartphone).
* **Actionable Guidance:** Bukan sekadar menampilkan angka grafik rumit, melainkan instruksi kerja nyata: *"Nyalakan 2 kincir tambahan sekarang", "Hentikan pemberian pakan siang ini"*.
* **Pencegahan Berbasis Lingkungan:** Menghilangkan kebingungan antara diagnosa klinis bangkai udang dengan pencegahan dini lingkungan air tambak.

---

## 4. Profil Pengguna (Target User Persona)

| Kriteria | Deskripsi |
| :--- | :--- |
| **Peran Pengguna** | Petambak Udang, Teknisi Tambak, Operator Lapangan |
| **Karakteristik Lingkungan Kerja** | Bekerja di area terbuka/outdoor pinggir tambak, terpapar sinar matahari terik, seringkali tangan basah atau mengenakan sarung tangan. |
| **Perangkat Utama** | Smartphone Android (layar sentuh, variasi spesifikasi menengah ke bawah, konektivitas seluler fluktuatif). |
| **Tingkat Kemahiran Digital** | Menengah hingga dasar (terbiasa dengan aplikasi pesan instan WhatsApp, tidak menyukai menu bertingkat yang rumit). |
| **Kebutuhan Utama** | Tahu dalam hitungan detik: *"Apakah air kolam saya aman hari ini?"* dan *"Apa yang harus saya kerjakan sekarang?"*. |

---

## 5. Ruang Lingkup Sistem (Scope Boundaries)

### 5.1 In-Scope (Termasuk dalam Sistem)
* Antarmuka input data harian untuk 3 parameter: pH, Suhu (°C), dan Oksigen Terlarut (DO dlm mg/L atau ppm).
* Pemilihan identitas kolam/petak (misal: Kolam 1, Kolam 2).
* Pengelompokan status tambak ke dalam **3 Kategori**:
  1. **Aman / Optimal (Hijau)**
  2. **Waspada / Perhatian (Kuning)**
  3. **Bahaya / Kritis (Merah)**
* Ringkasan parameter dan detail penyimpangan (parameter mana yang keluar dari batas normal).
* Rekomendasi operasional pencegahan penyakit (manajemen aerasi/kincir, manajemen pakan, manajemen kapur/air).
* Riwayat pencatatan terakhir per kolam agar petambak dapat melihat riwayat kondisi tambak.

### 5.2 Out-of-Scope (TIDAK Termasuk dalam Sistem)
* **Diagnosa Klinis Penyakit Udang:** Sistem **TIDAK** mendeteksi penyakit berdasarkan organ udang (misal: usus kosong, bercak putih di karapas, nekrosis hepatopankreas).
* **Integrasi Sensor IoT Realtime Otomatis:** Input dilakukan secara manual oleh orang tambak (menggunakan alat ukur handheld/DO meter/pH meter yang biasa dibawa keliling kolam).
* **Sistem Manajemen Stok Gudang / Akuntansi Keuangan Tambak:** Aplikasi difokuskan murni pada kesehatan lingkungan air tambak.

---

## 6. Logika Bisnis & Matriks Parameter Kualitas Air

Standar parameter mengacu pada acuan teknis budidaya udang vaname (*Litopenaeus vannamei*) & udang windu (*Penaeus monodon*):

### 6.1 Ambang Batas Parameter Berbasis Musim (Data Empiris 1 Tahun / 3 Siklus)

Sistem mengadopsi ambang batas dinamis berdasarkan analisis data 1 tahun (Kolam B6 PT Agel Kencana) dengan pemisahan antara **Musim Kemarau** dan **Musim Penghujan**:

#### A. Musim Kemarau (Data Siklus April – Agustus)
Pada musim kemarau, suhu air relatif stabil hangat, fotosintesis fitoplankton tinggi sehingga air cenderung lebih basa (pH tinggi), dan kelarutan oksigen terkontrol.
* **pH Air:**
  * 🟢 **Aman / Optimal:** `7.50` – `8.50`
  * 🟡 **Waspada:** `7.20` – `< 7.50` (Waspada Rendah) atau `> 8.50` – `8.80` (Waspada Tinggi)
  * 🔴 **Bahaya / Kritis:** `< 7.20` atau `> 8.80` (Bahaya keracunan amonia $NH_3$)
* **Suhu Air (°C):**
  * 🟢 **Aman / Optimal:** `28.0°C` – `31.5°C`
  * 🟡 **Waspada:** `26.0°C` – `< 28.0°C` atau `> 31.5°C` – `33.0°C`
  * 🔴 **Bahaya / Kritis:** `< 26.0°C` atau `> 33.0°C` (Stres termal panas akut)
* **Oksigen Terlarut (DO):**
  * 🟢 **Aman / Optimal:** `5.0` – `8.5 mg/L`
  * 🟡 **Waspada:** `3.8` – `< 5.0 mg/L`
  * 🔴 **Bahaya / Kritis:** `< 3.8 mg/L` (Hipoksia darurat) atau `> 8.8 mg/L` (Supersaturasi alga)

#### B. Musim Penghujan (Data Siklus Oktober – Februari)
Pada musim penghujan, air tambak mengalami ancaman asidifikasi akibat guyuran air hujan lebat, fluktuasi suhu ekstrem siang-malam, dan risiko kematian massal fitoplankton (*algae crash*) yang memicu hipoksia akut.
* **pH Air:**
  * 🟢 **Aman / Optimal:** `7.50` – `8.40`
  * 🟡 **Waspada:** `7.00` – `< 7.50` (Waspada Rendah) atau `> 8.40` – `8.70` (Waspada Tinggi)
  * 🔴 **Bahaya / Kritis:** `< 7.00` (Asam akut air hujan; karapas lunak & gagal molting) atau `> 8.70`
* **Suhu Air (°C):**
  * 🟢 **Aman / Optimal:** `27.5°C` – `31.5°C`
  * 🟡 **Waspada:** `26.0°C` – `< 27.5°C` atau `> 31.5°C` – `33.0°C`
  * 🔴 **Bahaya / Kritis:** `< 26.0°C` (Udang mogok makan) atau `> 33.0°C`
* **Oksigen Terlarut (DO):**
  * 🟢 **Aman / Optimal:** `4.8` – `8.5 mg/L`
  * 🟡 **Waspada:** `3.5` – `< 4.8 mg/L` atau `> 8.5` – `10.0 mg/L`
  * 🔴 **Bahaya / Kritis:** `< 3.5 mg/L` (Hipoksia darurat) atau `> 10.0 mg/L` (Supersaturasi ekstrem)

---

### 6.2 Logika Penentuan 3 Kategori Status Tambak (Worst-Case Priority)
Sistem menggunakan prinsip **Worst-Case Evaluation** (prioritas kondisi terburuk). Jika salah satu parameter jatuh ke level Bahaya, maka status akhir tambak adalah **Bahaya**.

```mermaid
flowchart TD
    Start([User Input Data: pH, Suhu, DO]) --> CheckBahaya{Apakah ada parameter masuk rentang Bahaya?}
    CheckBahaya -- Ya --> StatusBahaya[Status: BAHAYA / KRITIS - Merah]
    CheckBahaya -- Tidak --> CheckWaspada{Apakah ada parameter masuk rentang Waspada?}
    CheckWaspada -- Ya --> StatusWaspada[Status: WASPADA / PERHATIAN - Kuning]
    CheckWaspada -- Tidak --> StatusAman[Status: AMAN / OPTIMAL - Hijau]
    
    StatusBahaya --> ActionBahaya[Keluarkan Peringatan Darurat & Tindakan Mitigasi Cepat]
    StatusWaspada --> ActionWaspada[Keluarkan Peringatan Dini & Penyesuaian Operasional]
    StatusAman --> ActionAman[Tampilkan Rekomendasi Rutin / Pertahankan Kondisi]
```

#### Definisi Kategori:
1. **🟢 AMAN (Optimal):**
   * **Kriteria:** Ketiga parameter (pH, Suhu, DO) seluruhnya berada pada rentang ideal.
   * **Arti Lingkungan:** Kualitas air prima, udang aktif makan, risiko stres lingkungan sangat rendah.
2. **🟡 WASPADA (Perhatian):**
   * **Kriteria:** Minimal 1 parameter berada di zona waspada dan tidak ada parameter yang berada di zona bahaya.
   * **Arti Lingkungan:** Terjadi pergeseran kualitas air. Jika dibiarkan berlarut, udang akan stres, nafsu makan turun, dan bakteri patogen mudah berkembang biak.
3. **🔴 BAHAYA (Kritis):**
   * **Kriteria:** Minimal 1 parameter telah menembus batas bahaya (misal: DO anjlok < 3.5 mg/L, atau pH drop < 7.0).
   * **Arti Lingkungan:** Kondisi lingkungan mengancam kelangsungan hidup udang secara langsung. Risiko mortalitas tinggi dan memicu infeksi akut.

---

### 6.3 Matriks Peringatan Dini & Rekomendasi Tindakan Operasional

| Kondisi Parameter | Peringatan Dini Lingkungan | Rekomendasi Tindakan Operasional (Pencegahan Penyakit) |
| :--- | :--- | :--- |
| **DO Rendah (< 3.5 mg/L)** | *Hipoksia* (kekurangan oksigen). Udang lemas, naik ke permukaan, rentan terserang bakteri *Vibrio* dan kram otot (*cramp*). | 1. **Nyalakan segera seluruh kincir air & blower cadangan**.<br>2. **Hentikan sementara pemberian pakan** (pakan yang tidak dimakan akan membusuk dan menghabiskan sisa oksigen).<br>3. Bersihkan kotoran/sifon dasar kolam setelah kondisi stabil. |
| **DO Kurang Optimal (3.5 - 4.9 mg/L)** | Oksigen menipis. Nafsu makan udang mulai turun, metabolisme melambat. | 1. Tambah durasi operasi kincir air terutama pada malam/dini hari.<br>2. Kurangi porsi pakan sebanyak 20% - 30% pada sesi berikutnya.<br>3. Cek kondisi kincir apakah ada lilitan lumut atau dinamo macet. |
| **pH Asam (< 7.0)** | Keasaman air tinggi. Menghambat proses molting (ganti kulit), udang lembek, cangkang rapuh, toksisitas asam meningkat. | 1. **Aplikasikan kapur pertanian (Dolomit / Kaptan)** bertahap sesuai luas kolam.<br>2. Hindari pergantian air drastis.<br>3. Pantau kembali pH setelah 2-4 jam pasca tebar kapur. |
| **pH Basa Tinggi (> 8.5)** | Air terlalu basa, biasanya akibat *blooming* alga berlebih. Berisiko meningkatkan racun Amonia Tak Terionisasi ($NH_3$). | 1. Lakukan sirkulasi air tipis-tipis (buang air permukaan / alga).<br>2. Berikan molase/probiotik pengurai atau gula merah untuk menyeimbangkan C/N ratio.<br>3. Tambahkan kalsium klorida atau lakukan pengenceran bertahap. |
| **Suhu Dingin (< 26°C)** | Udang poikilotermik (berdarah dingin). Pencernaan udang melambat drastis, feses menumpuk jika diberi pakan normal. | 1. **Pangkas pemberian pakan 30% - 50%** untuk menghindari penumpukan pakan busuk di dasar kolam.<br>2. Hindari aktivitas yang memicu stres seperti sampling jala.<br>3. Jaga kedalaman air kolam agar suhu dasar tetap stabil. |
| **Suhu Panas (> 32°C)** | Kebutuhan metabolisme udang meningkat pesat, konsumsi oksigen melonjak tajam, laju dekomposisi organik naik. | 1. Maksimalkan aerasi kincir air untuk membantu pelepasan panas dan suplai DO.<br>2. Naikkan level air kolam (tambah air baru yang lebih sejuk secara perlahan).<br>3. Atur waktu pemberian pakan agar tidak bertumpuk di jam-jam terpanas (11.00 - 14.00). |
| **Kondisi Normal (Semua Optimal)** | Lingkungan seimbang, kondisi optimum untuk pertumbuhan udang dan efisiensi pakan (FCR). | 1. Jalankan SOP pemberian pakan dan jadwal operasional kincir reguler.<br>2. Lanjutkan monitoring rutin sesuai jadwal (pagi & sore hari). |

---

## 7. Fitur Utama & Kebutuhan Fungsional (Functional Requirements)

### 7.1 Modul Pemilihan & Manajemen Kolam Sederhana (FR-01)
* **Deskripsi:** Pengguna dapat memilih petak tambak yang sedang diukur.
* **Fitur:**
  * Pilihan dropdown/kartu cepat nama kolam (misal: "Kolam A1", "Kolam A2", "Kolam B1").
  * Opsi tambah nama kolam baru jika ada petak tambahan.

### 7.2 Modul Form Input Data (FR-02)
* **Deskripsi:** Antarmuka cepat untuk memasukkan 3 parameter kualitas air.
* **Field Input:**
  1. **Kolam:** Dropdown pemilihan kolam.
  2. **Jam Pengukuran:** Pilihan 2 jadwal pengukuran baku: *Pagi jam 06.00* dan *Sore jam 17.00*.
  3. **pH Air:** Input angka numerik (desimal, presisi hingga 3 angka di belakang koma, rentang: `0.0` – `14.0`, step `any` / `0.001`).
  4. **Suhu Air (°C):** Input angka numerik (desimal, presisi hingga 3 angka di belakang koma, rentang: `0.0` – `50.0`, step `any` / `0.001`).
  5. **Oksigen Terlarut (DO mg/L):** Input angka numerik (desimal, presisi hingga 3 angka di belakang koma, rentang: `0.0` – `15.0`, step `any` / `0.001`).
  6. **Catatan Tambahan (Opsional):** Textfield singkat (contoh: *"Kincir 2 mati", "Air tampak keruh/hijau pekat"*).
* **Validasi:** Peringatan jika nilai di luar logika akuakultur (mencegah salah ketik, misal suhu 300°C). Tombol Submit berukuran besar ("Cek Kondisi Tambak").

### 7.3 Modul Evaluasi Kondisi & Status Tambak (FR-03)
* **Deskripsi:** Setelah tombol submit ditekan, sistem langsung memproses dan menampilkan hasil analisis dalam satu layar tanpa reload lambat.
* **Komponen Tampilan Hasil:**
  1. **Badge Status Utama:** Menampilkan salah satu dari 3 kategori dengan indikator warna yang kontras:
     * 🟢 **AMAN / OPTIMAL** (Background hijau lembut, teks tegas)
     * 🟡 **WASPADA** (Background kuning/oranye, teks tegas)
     * 🔴 **BAHAYA / KRITIS** (Background merah menyala, icon seru)
  2. **Kartu Rincian 3 Parameter:**
     * Menampilkan nilai pH, Suhu, dan DO yang baru diinput.
     * Label indikator per parameter (misal: `DO: 3.2 mg/L [Kritis]`, `pH: 7.8 [Optimal]`, `Suhu: 29.5°C [Optimal]`).
  3. **Banner Peringatan Dini Lingkungan:**
     * Menjelaskan ancaman lingkungan yang sedang terjadi (misal: *"Peringatan: Potensi hipoksia dan kematian udang akibat kekurangan oksigen di dasar tambak!"*).
  4. **Kotak Rekomendasi Tindakan Operasional Lapangan:**
     * Daftar checklist tindakan operasional terurut berdasarkan prioritas darurat (Manajemen Aerasi, Manajemen Pakan, Tindakan Kimia/Air).
     * Tombol centang *"Sudah Dilakukan"* untuk checklist lapangan operator.

### 7.4 Modul Riwayat & Log Pencatatan (FR-04)
* **Deskripsi:** Menampilkan riwayat pencatatan pengukuran sebelumnya untuk tiap kolam.
* **Fitur:**
  * Tabel log harian dengan badge status per jam pengukuran (Pagi jam 06.00 dan Sore jam 17.00).
  * Filter berdasarkan Kolam dan Rentang Tanggal (7 hari terakhir / 30 hari terakhir).
  * Grafik tren sederhana untuk melihat kecenderungan naik-turunnya DO, pH, dan Suhu dalam beberapa hari terakhir.

---

## 8. Kebutuhan Non-Fungsional (Non-Functional Requirements)

### 8.1 Kegunaan & Antarmuka (Usability & UX)
* **Desain Khusus Pekerja Lapangan (Field-First UI):**
  * Ukuran tombol minimal `48px` untuk memudahkan sentuhan jari saat operator berada di lapangan.
  * Tipe input keyboard otomatis berganti ke **Numeric Keypad** di smartphone saat kolom pH, Suhu, atau DO disentuh.
  * Rasio kontras tinggi (sesuai standar WCAG AA) agar teks tetap terbaca di bawah terik sinar matahari tambak.
  * Bahasa yang digunakan adalah **Bahasa Indonesia praktis** khas tambak (menghindari istilah biologi molekuler rumit).

### 8.2 Performa (Performance)
* Waktu kalkulasi logika status < 100 ms setelah data disubmit.
* Ukuran halaman web ringan (< 1 MB total payload) agar cepat dibuka pada jaringan seluler 3G/4G pinggiran pantai.

### 8.3 Keandalan & Toleransi Jaringan (Reliability)
* Sistem memiliki penanganan form yang tidak menghilangkan data input jika terjadi kegagalan koneksi sesaat (*cache form* di browser lokal/LocalStorage).

### 8.4 Aksesibilitas
* Tanpa alur login bertingkat yang menyulitkan; dapat menggunakan sistem sesi sederhana berbasis nama kolam atau PIN petambak.

---

## 9. Alur Pengguna (User Flow)

```mermaid
sequenceDiagram
    autonumber
    actor Petambak as Orang Tambak (Operator)
    participant Web as Halaman Web Monitoring
    participant Engine as Mesin Evaluasi Kualitas Air
    participant DB as Database / Penyimpanan Log

    Petambak->>Web: Buka web di smartphone
    Petambak->>Web: Pilih Kolam (misal: Kolam 2)
    Petambak->>Web: Masukkan nilai pH, Suhu, dan DO
    Petambak->>Web: Klik "Simpan & Analisis Kondisi"
    Web->>Engine: Kirim data parameter
    Engine->>Engine: Evaluasi ambang batas (pH, Suhu, DO)
    Engine->>Engine: Tentukan Kategori (Aman / Waspada / Bahaya)
    Engine->>Engine: Petakan Peringatan Dini & Rekomendasi Operasional
    Engine->>DB: Simpan log pengukuran ke histori
    Engine-->>Web: Kembalikan status & rekomendasi
    Web-->>Petambak: Tampilkan Status Tambak (Warna + Ikon)
    Web-->>Petambak: Tampilkan Rekomendasi Aksi Lapangan Segera
    Petambak->>Petambak: Lakukan tindakan (nyalakan kincir / kurangi pakan / dll.)
```

---

## 10. Desain Antarmuka Pengguna (Spesifikasi Layar / Mockup Layout)

### 10.1 Halaman Form Input (Mobile View)
```
+------------------------------------------------+
|  [Logo] TAMBAKGUARD - Monitoring Air           |
+------------------------------------------------+
|  PILIH KOLAM: [ Kolam A1              ▼ ]      |
|  WAKTU UKUR:  [ 16/09/2026 - 06:30 (Pagi)    ] |
+------------------------------------------------+
|  MASUKKAN HASIL UKUR:                          |
|                                                |
|  1. Oksigen Terlarut (DO)                      |
|     [ 3.2 ] mg/L  (Rekomendasi: >= 5.0)        |
|                                                |
|  2. Derajat Keasaman (pH)                      |
|     [ 7.8 ]       (Rekomendasi: 7.5 - 8.5)     |
|                                                |
|  3. Suhu Air                                   |
|     [ 29.0 ] °C   (Rekomendasi: 28 - 32°C)     |
|                                                |
|  Catatan (Opsional):                           |
|  [ Kincir nomor 2 tadi pagi mati ...         ] |
+------------------------------------------------+
|        [ CEK KONDISI TAMBAK & SIMPAN ]         |
|              (Tombol Besar Hijau)              |
+------------------------------------------------+
```

### 10.2 Halaman Hasil Evaluasi & Rekomendasi Operasional
```
+------------------------------------------------+
|  <- Kembali ke Form      Kolam A1 - 16 Sep 2026|
+------------------------------------------------+
|  ============================================  |
|  |             🔴 STATUS: BAHAYA            |  |
|  ============================================  |
|  "Kualitas air dalam kondisi kritis! Oksigen   |
|   terlarut terlalu rendah. Udang terancam      |
|   hipoksia dan kematian massal."               |
+------------------------------------------------+
|  RINGKASAN PARAMETER:                          |
|  * DO   : 3.2 mg/L   [ 🔴 KRITIS / RENDAH ]    |
|  * pH   : 7.8        [ 🟢 NORMAL / AMAN ]      |
|  * Suhu : 29.0 °C    [ 🟢 NORMAL / AMAN ]      |
+------------------------------------------------+
|  ⚡ REKOMENDASI TINDAKAN OPERASIONAL SEGERA:   |
|                                                |
|  [!] KINCIR AIR (PRIORITAS UTAMA):             |
|      -> Nyalakan SEMUA kincir air & aerator    |
|         sekarang juga untuk mendongkrak DO.    |
|                                                |
|  [!] MANAJEMEN PAKAN:                          |
|      -> STOP / MATIKAN pemberian pakan sesi    |
|         pagi ini. Jangan buang pakan saat      |
|         udang kekurangan oksigen!              |
|                                                |
|  [!] PENCEGAHAN PENYAKIT:                      |
|      -> Stres akibat hipoksia memicu infeksi   |
|         bakteri Vibrio. Siapkan probiotik      |
|         setelah DO kembali normal (>5 mg/L).   |
+------------------------------------------------+
|  [ V ] TANDAI TINDAKAN SUDAH DILAKSANAKAN      |
|  [ LIHAT GRAFIK RIWAYAT KOLAM A1 ]             |
+------------------------------------------------+
```

---

## 11. Arsitektur Teknis yang Direkomendasikan

```mermaid
graph LR
    subgraph Frontend [Aplikasi Web - Mobile Friendly]
        UI[Antarmuka Input & Dashboard]
        Logic[Evaluator Status & Rule Engine]
    end

    subgraph Backend & Storage [Server & Basis Data]
        API[API Handler / Serverless Function]
        DB[(Database: PostgreSQL / SQLite / Supabase)]
    end

    UI --> Logic
    Logic --> UI
    UI -->|Kirim Catatan Pengukuran| API
    API --> DB
    DB -->|Tarik Riwayat 7 Hari| API
    API --> UI
```

* **Frontend:** HTML5, CSS3 (Tailwind CSS untuk styling mobile-first responsif), JavaScript / React / Next.js.
* **Komponen Evaluasi Status:** Logika dapat dijalankan langsung di sisi client (Client-side instant evaluation) agar petambak tidak perlu menunggu lama untuk melihat status dan rekomendasi tindakan.
* **Penyimpanan:** Database relasional sederhana (SQLite / PostgreSQL / Supabase) berisi tabel `ponds` (kolam) dan `water_measurements` (pencatatan air).

### 11.1 Skema Data Utama (Database Schema Preview)
```sql
CREATE TABLE ponds (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL, -- Contoh: "Kolam A1"
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE water_measurements (
    id SERIAL PRIMARY KEY,
    pond_id INTEGER REFERENCES ponds(id),
    measurement_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    session_period VARCHAR(20), -- 'PAGI' (06:00), 'SORE' (17:00)
    ph_value NUMERIC(4,2) NOT NULL,
    temperature_value NUMERIC(4,2) NOT NULL,
    do_value NUMERIC(4,2) NOT NULL,
    status_category VARCHAR(20) NOT NULL, -- 'AMAN', 'WASPADA', 'BAHAYA'
    warning_notes TEXT,
    operational_action_notes TEXT,
    is_action_taken BOOLEAN DEFAULT FALSE
);
```

---

## 12. Kriteria Keberhasilan Produk (Success Metrics)

1. **Kecepatan Input Data:** Petambak mampu menyelesaikan pengisian data dari membuka form hingga klik submit dalam waktu **kurang dari 30 detik**.
2. **Kejelasan Rekomendasi:** 100% rekomendasi tindakan operasional yang keluar dapat langsung dipahami oleh teknisi lapangan tanpa memerlukan buku pedoman tambahan.
3. **Pemberian Peringatan Tepat Waktu:** Setiap penurunan DO (< 3.5 mg/L) atau anomali pH langsung memicu peringatan status Merah/Bahaya secara instan untuk mencegah kematian udang di kolam.
4. **Adopsi Lapangan:** Operator rutin mencatat 2 kali sehari (Pagi jam 06.00 dan Sore jam 17.00) secara mandiri.

---

## 13. Kesimpulan

Dokumen PRD ini membatasi fungsi website secara tegas dan fokus:
* Pengguna murni **orang tambak**.
* Input difokuskan pada **pH, Suhu, dan Oksigen (DO)**.
* Output langsung mengklasifikasikan kondisi ke dalam **3 status** (Aman, Waspada, Bahaya).
* Fokus pada **peringatan dini kondisi lingkungan air** dan **rekomendasi aksi operasional pencegahan**, dengan penegasan bahwa sistem **tidak mendiagnosa penyakit klinis** pada tubuh udang.
