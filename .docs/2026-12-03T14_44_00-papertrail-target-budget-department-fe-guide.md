# Papertrail — Target Department untuk filter Budget (FRP & RP)

SOT: `backend(2).zip` (3 Desember 2026). Patch hanya berisi file terdampak.

## Konsep

- Context pembuat (`company_id`, `department_id`, `class_department_id`) **tetap dari user login** dan divalidasi dari `auth/me`.
- **Target Department** adalah pemilik budget yang akan digunakan pada item. Field baru terpisah dari:
  - `destination_department_id` RP: divisi pemroses / checker;
  - `for_department_id` RP: "Untuk Divisi", berpengaruh pada alur requester-manager approval.
- Izin untuk mengganti target dibaca dari `master_budget_access_rules`, berdasarkan **module FRP/RP + department aktif (pembuat) + CROSS_BUDGET + is_active=1**.
- Jika rule aktif, user dapat memilih target department/class dari budget aktif **dalam company yang sedang dipilih**. Jika rule tidak ada, target otomatis sama dengan department/class aktif milik user dan FE harus men-disable select target.
- Seluruh item dalam satu FRP/RP harus sesuai target department **dan class** yang dipilih, selain company yang sama.
- Perubahan `target_department_id` **tidak** mengubah actor/requester/approval department. Budget validation ditegakkan backend, bukan cuma filter dropdown.
- Multi-company / multi-department: ketika switch context, reload target options dan budget eligible. Jangan pakai cache option dari context lain.
- Endpoint master budget lama (`GET /api/master/budgets`) tetap ada untuk master/admin; untuk form FRP/RP **gunakan endpoint eligible** di bawah.

## Data master dan permission

Rule tidak memiliki kolom company_id. Artinya izin cross ditentukan oleh department di module, sedangkan hasil budget selalu dibatasi oleh `company_id` yang divalidasi berdasarkan auth. Jika di masa depan rule harus khusus PNM saja, schema `master_budget_access_rules` harus diperluas; patch ini **tidak** mengasumsikan pembatasan PNM pada rule existing.

Dari data rule yang diberikan user:

| Module | Department dengan rule CROSS_BUDGET aktif |
|---|---|
| FRP | HCGA (1), IT (8), Marketing (14), Product (13) |
| RP | HCGA (1), IT (8), Product (13) |

**Finance (7) belum ada rule**, untuk kedua module. Marketing juga belum ada rule RP. Tambahkan melalui menu master Budget Access Rule jika memang ingin memberi akses.

## 1. Target options (dinamis)

```http
GET /api/master/budgets/target-options?module=FRP&company_id=comp-pnm-0001&department_id=8&class_department_id=8
```

Untuk RP pakai `module=RP`.

`department_id` dan `class_department_id` harus konteks yang *dimiliki user login*. Backend menolak kombinasi company/context yang tidak tersedia pada auth user.

Response contoh (ilustrasi):

```json
{
  "success": true,
  "message": "Target departments retrieved",
  "data": {
    "module": "FRP",
    "company_id": "comp-pnm-0001",
    "department_id": 8,
    "class_department_id": 8,
    "can_switch_target": true,
    "selected_target": {"department_id": 8, "class_department_id": 8},
    "targets": [
      {
        "department_id": 2,
        "department_name_snapshot": "Legal",
        "department_class_snapshot": "Legal",
        "department_code_snapshot": "LGL",
        "class_department_id": 2,
        "class_name_snapshot": "Legal",
        "class_class_snapshot": "Legal",
        "class_code_snapshot": "LGL",
        "total_budgets": 3
      }
    ]
  }
}
```

`targets` berasal dari kelompok department/class yang mempunyai budget aktif di company tersebut. Jika department tidak punya budget aktif, ia tidak tampil di pilihan dari database. Untuk user non-cross, FE dapat menampilkan department auth sebagai target yang terkunci sekalipun hasil `targets` kosong.

## 2. Budget eligible untuk input item

```http
GET /api/master/budgets/eligible?module=FRP&company_id=comp-pnm-0001&department_id=8&class_department_id=8&target_department_id=2&target_class_department_id=2&page=1&limit=20
```

- Jika user bukan CROSS_BUDGET, hilangkan `target_*` atau set sama seperti department/class context auth.
- `target_department_id` **dan** `target_class_department_id` harus dikirim berpasangan ketika memilih target lain.
- Backend membatasi budget aktif, company, target department, target class. Query filter lain seperti `period_year`, `period_month`, `budget_type_id` tetap berlaku.
- Response mengikuti format `R.paginated`: `success`, `message`, `data` array dan `meta`.
- Endpoint ini dilindungi authentication dan akses aplikasi melalui `master/index.js`.

## 3. Create FRP Direct

```http
POST /api/frp
```

Body lama tetap digunakan, dengan field tambahan opsional:

```json
{
  "company_id": "comp-pnm-0001",
  "department_id": 8,
  "class_department_id": 8,
  "target_department_id": 2,
  "target_class_department_id": 2,
  "items": [{"budget_id": 101, "quantity": 1, "unit_price": 500000, "amount": 500000}]
}
```

Contoh di atas merupakan **fragment** body, bukan payload FRP lengkap. Field FRP lama yang required tetap harus dikirim. Tidak perlu kirim nama target; seluruh snapshot nama/code target diambil dari budget resmi di database.

Tanpa `target_*`, backend otomatis menggunakan department/class aktif pembuat. Jika user mencoba mengirim budget ID department lain di luar target, request ditolak/di-rollback.

## 4. Create RP

```http
POST /api/rp
```

Field tambahan sama:

```json
{
  "company_id": "comp-pnm-0001",
  "department_id": 8,
  "class_department_id": 8,
  "target_department_id": 2,
  "target_class_department_id": 2,
  "destination_department_id": 8,
  "for_department_id": 2,
  "items": [{"budget_id": 101, "quantity": 1, "unit_price": 500000, "amount": 500000}]
}
```

Ini **fragment** body RP. Penting:

- `target_department_id=2`: budget item Legal.
- `destination_department_id=8`: pemroses / checker IT (contoh saja).
- `for_department_id=2`: "Untuk Divisi" Legal, digunakan pada jalur approval requester manager (opsional, logic lama).

Ketiganya **tidak disamakan**. FE jangan otomatis menyamakan nilainya. Pada RP, departemen target budget adalah pilihan baru untuk mengontrol budget secara khusus.

## 5. Update dan approval

- `PUT /api/frp/:id` dan `PUT /api/rp/:id` dapat menerima pasangan `target_*`. Tanpa field itu, backend mempertahankan target tersimpan; untuk record lama tanpa target, fallback ke department pembuat.
- Pindah target pada update masih tunduk pada aturan lama: nomor dokumen RP/FRP diikat ke department budget pertama; jika department pemilik budget berubah, validasi `Budget department cannot be changed` dapat menolak update. Untuk pindah budget lintas department, buat dokumen baru atau putuskan proses bisnis perubahan nomor dokumen terlebih dulu.
- Checker RP mempertahankan target yang tersimpan ketika mengubah item. Pergerakan RESERVED / RELEASE / FINALIZE existing tidak berubah.
- Saat General Procurement membuat FRP dari RP, target budget RP dibawa ke header FRP, namun FRP hasil RP tetap mengikuti approval Asst. Manager Product yang sudah ada dan **tidak** melakukan budget release di tahap Create.
- Migration menyimpan target nullable demi kompatibilitas record historis.

## 6. FE logic

1. Ambil context company/department/class dari `auth/me` (jangan mengandalkan hardcode jabatan atau nama divisi).
2. Setelah switch context, call `GET /api/master/budgets/target-options` dengan `module` masing-masing.
3. Jika `can_switch_target=false`, disable target dropdown dan set nilai sama department/class auth context.
4. Jika `true`, tampilkan `targets` sebagai pasangan department/class; pilih default milik auth bila tersedia.
5. Call `GET /api/master/budgets/eligible` sesuai company + selected department/class + target.
6. Saat target/company/context berubah, kosongkan pilihan item budget lama agar tidak mengirim budget ID dari scope sebelumnya.
7. Submit `target_department_id` dan `target_class_department_id` di body create/update FRP atau RP.
8. Pesan error backend harus ditampilkan: tidak punya CROSS_BUDGET, target tidak punya budget aktif, atau item budget di luar target.

## 7. Deploy dan cek

```bash
cd /var/www/papertrail/backend
npm run migrate
```

Migration baru: `backend/database/migrations/034_target_budget_department.sql`.
Jalankan sebelum mengaktifkan endpoint yang membaca/menulis kolom target. Restart PM2 sesuai nama proses backend sebenarnya.

Checklist:

- [ ] IT/FRP (rule aktif) memilih target Legal, eligible hanya budget Legal di company dipilih
- [ ] IT/RP memilih target Legal, item budget Legal diterima, budget Finance ditolak
- [ ] Finance/FRP (tanpa rule) dropdown nonaktif, tidak bisa memilih target Legal
- [ ] Marketing/FRP cross aktif; Marketing/RP cross tidak aktif
- [ ] User multi-department: switch auth department mengubah izin cross sesuai department aktif
- [ ] User multi-company: switch company mengubah budget eligible sesuai company
- [ ] `for_department_id` RP tetap independen dari target, tidak mengubah jalur approval
- [ ] Checker RP dapat memperbarui item pada target tersimpan
- [ ] Create FRP from RP tetap `PENDING`, reserve RP tidak dilepas sampai Asst Manager Product approve
- [ ] Data historis tanpa target tetap dapat dibaca

**Status QA:** Syntax JS, konsistensi jumlah kolom/value SQL INSERT, jumlah placeholder/parameter SQL UPDATE, dan uji isolated target-rule dasar sudah lulus. Belum diuji end-to-end terhadap MariaDB + auth middleware nyata. Jangan menyatakan production PASS sebelum checklist diuji di dev.
