# Papertrail — Multi-Company Vendor: Backend & FE Guide

**Baseline:** `backend(6).zip` (28 Desember 2026). Patch hanya berisi file yang berubah dan migration 039.

## Tujuan & keputusan

- Satu `master_vendors` dapat berelasi dengan banyak company via `master_vendor_companies` (UNIQUE `vendor_id,company_id`). Tidak duplikasi vendor.
- Rekening vendor tetap **global per vendor**: seluruh company terhubung memakai daftar rekening yang sama. Tidak ada assignment rekening per company.
- Nama company snapshot disimpan dari `auth/me`, bukan dipercaya dari input FE.
- Filter vendor dan rekening vendor mengutamakan `company_id` aktif, lalu dibatasi lagi ke company pada `auth/me`.
- FRP/RP yang memilih vendor master memvalidasi relasi vendor–company dokumen di backend; RP vendor manual tetap mengikuti alur lama.
- Modifikasi relasi dan CRUD vendor tetap tercatat di `activity_logs`.

## Langkah deployment

1. **Backup database** sebelum menerapkan migration.
2. Verifikasi `SHOW CREATE TABLE master_vendors;` — migration menggunakan FK `vendor_id INT` dan harus sama persis dengan tipe kolom `master_vendors.id`. Sesuaikan tipe SQL sebelum dijalankan jika berbeda.
3. Jalankan `database/migrations/039_vendor_companies.sql` dengan mekanisme migration project (cek file `scripts/migrate.js`).
4. **PENTING: mapping vendor existing.** Migration **tidak** secara otomatis mengasumsikan semua vendor milik PNM atau semua company. Vendor yang belum memiliki baris `master_vendor_companies` tidak muncul pada dropdown dan tidak bisa dipilih di FRP/RP. Tentukan company yang benar untuk vendor lama, lalu masukkan mapping melalui SQL terverifikasi atau import sheet `VendorCompanies`. Sebaiknya lakukan sebelum mengaktifkan frontend yang memakai filter baru.
5. Copy file patch ke backend sesuai path, restart proses backend, dan uji pada development.
6. `database/schema/export-full-schema.sh` dari SOT existing bisa digunakan untuk mengekspor struktur seluruh tabel setelah migration. SOT tidak membawa DDL lengkap sebelumnya, jadi tidak ada file full schema yang direkonstruksi berdasarkan tebakan.

## Endpoint Vendor

| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/api/master/vendors?company_id=comp-pnm-0001` | List untuk company aktif, dipaginate; company dibatasi dengan `auth/me`. Tanpa `company_id`, hasil gabungan company user. |
| GET | `/api/master/vendors/:id` | Detail vendor termasuk `companies[]`; hanya untuk user dengan company terkait. |
| POST | `/api/master/vendors` | Create vendor + wajib `company_ids`; butuh `MASTER_VENDOR.create` (atau bypass IT existing). |
| PUT | `/api/master/vendors/:id` | Edit nama; `company_ids` opsional; butuh `MASTER_VENDOR.update`. |
| GET | `/api/master/vendors/:id/companies` | List relasi company. |
| PUT | `/api/master/vendors/:id/companies` | Ganti assignment **hanya** untuk company yang terdaftar pada user; relasi ke company lain tidak dihapus. Butuh `MASTER_VENDOR.update`. |
| GET | `/api/master/vendor-bank-accounts?company_id=comp-pnm-0001` | Rekening vendor untuk company aktif. Tidak mengubah kepemilikan rekening. |

**Create vendor**:

```json
{"name":"PT Supplier Sample","company_ids":["comp-pnm-0001","comp-kpi-0001"]}
```

**Update company links**:

```json
{"company_ids":["comp-pnm-0001"]}
```

Untuk user dengan akses PNM saja, perubahan tidak menghapus assignment KPI yang berada di luar scope user. Untuk mengganti seluruh relasi, gunakan akun yang memiliki semua company terkait. `company_ids` tidak boleh kosong dalam operasi ini.

## FRP / RP

- FRP Direct create/update memvalidasi `vendor_id` terhadap `company_id` dokumen.
- RP create/update/checker menggunakan `company_id` RP untuk memvalidasi vendor master; RP vendor manual tetap berjalan seperti sebelumnya.
- Create FRP from RP memvalidasi vendor terhadap company RP.
- `GET /api/master/vendor-bank-accounts` juga terfilter ke company user. Rekening yang dipilih tetap perlu sesuai vendor.
- Jika vendor sudah dipakai di FRP/RP lama tetapi belum dimapping, detail historis tetap menggunakan snapshot lama; penggunaan vendor untuk dokumen baru harus menunggu mapping.

## Import / Export Vendor & Banking

Grup `vendor_banking` sekarang terdiri dari:

1. `Vendors`
2. `Banks`
3. `VendorCompanies` (baru, kolom `id`, `vendor_id`, `company_id`, `company_name_snapshot`)
4. `VendorBankAccounts`

Gunakan endpoint existing:

```http
GET /api/master/data-exchange/groups
GET /api/master/data-exchange/template?group=vendor_banking
GET /api/master/data-exchange/export?group=vendor_banking
GET /api/master/data-exchange/export?group=vendor_banking&sheet=VendorCompanies
POST /api/master/data-exchange/validate
POST /api/master/data-exchange/import
```

**Penting:** sheet `VendorCompanies` mensyaratkan `vendor_id` yang **sudah ada di database** pada tahap validasi. Untuk vendor yang baru dibuat melalui sheet `Vendors`, lakukan import `Vendors` dahulu, lalu export/ambil ID vendor baru dan import `VendorCompanies` pada langkah kedua. Ini merupakan batasan patch ini, bukan satu-langkah import master baru berikut relasinya.

- `company_id` pada `VendorCompanies` wajib termasuk daftar company user `auth/me`.
- Export `Vendors`, `VendorCompanies`, dan `VendorBankAccounts` dibatasi company user.
- Import tetap menggunakan izin modul masing-masing dan mencatat `IMPORT_CREATE`/`IMPORT_UPDATE` per record ke `activity_logs` seperti mekanisme existing.
- Import tidak secara otomatis menghapus relasi yang **tidak** tercantum di Excel. Penghapusan relasi dilakukan melalui `PUT /vendors/:id/companies`.

## Checklist UAT

- [ ] Migration terpasang dan UNIQUE vendor–company terbukti.
- [ ] Vendor lama mendapat company assignment yang benar sebelum digunakan.
- [ ] User PNM tidak bisa mendapatkan vendor khusus KPI melalui `GET` maupun memaksakan `vendor_id` saat membuat RP/FRP PNM.
- [ ] User multi-company bisa memilih vendor PNM/KPI saat mengganti company aktif.
- [ ] Create/Edit Vendor dengan company_ids mengembalikan daftar relasi.
- [ ] Relasi company lain tidak ikut terhapus ketika user terbatas memperbarui assignment.
- [ ] Rekening vendor terlihat pada seluruh company yang terhubung dan tidak bisa diakses oleh user yang tidak punya relasi company.
- [ ] Export/validate/import `VendorCompanies` berjalan, dan perubahan tercatat di activity logs.
- [ ] Flow Create FRP from RP, approve, attachment, serta budget tidak berubah.

**Verifikasi:** seluruh JS di patch lulus `node --check`. Integrasi MariaDB, permission nyata, serta import Excel belum diuji di lingkungan ini.
