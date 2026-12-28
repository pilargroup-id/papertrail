# Papertrail — Budget Logs & Vendor/Banking permissions (SOT backend(6).zip)

## Scope

Patch ini hanya mengubah tiga file JS. Tidak ada migration database atau endpoint baru.

### Budget Usage Logs

- `GET /api/logs/budget-usages`
- `GET /api/logs/budget-usages/filter-options`

Seluruh user yang login dan memiliki akses aplikasi Papertrail boleh melihat **budget usage logs milik company + department + class department yang dimiliki dari auth/me**. User IT tetap bisa melihat semua budget logs (existing IT bypass). Multi-department: gabungan konteks department/class yang terdaftar. Multi-company: gabungan company yang terdaftar pada user.

Pembatasan berdasarkan **pemilik master_budgets**, bukan aktor pembuat transaksi. Filter FE (`company_id`, `department_id`, dll.) hanya mempersempit hasil, tidak dapat memperluas akses. Pagination `total` dan semua filter-options memakai pembatasan yang sama. User tanpa company atau department/class valid mendapatkan daftar kosong.

**Catatan konteks:** payload auth/me menyediakan daftar `companies` dan `departments` terpisah, tanpa mapping pasangan spesifik company/department. Saat ini scope adalah company terdaftar x pasangan department/class terdaftar, konsisten dengan cara multi-context pada SOT. Jika bisnis kelak membatasi kombinasi lintas-company, identitas pasangan yang diizinkan harus disediakan server auth.

### Activity Logs

Tidak berubah: endpoint `GET /api/logs/activities` dan `/activities/filter-options` tetap hanya IT.

### Vendor & Vendor Banking permissions

Perbaikan `POST /api/master/vendors` menggunakan `requireModulePermission('MASTER_VENDOR','create')`. User non-IT tanpa `can_create=1` sekarang menerima HTTP 403. IT bypass masih aktif.

Sudah ada di SOT dan **tidak diubah**:
- `POST /api/master/banks` → `MASTER_BANK.create`
- `POST /api/master/vendor-bank-accounts` → `MASTER_VENDOR_BANK_ACCOUNT.create`
- `PUT` serta deactivate masing-masing tetap memakai permission existing.

Assign permission dari menu master User Module Permissions menggunakan modul kode di atas; tidak diperlukan tabel baru.

### Vendor & Banking Import / Export (existing)

- `GET /api/master/data-exchange/groups`
- `GET /api/master/data-exchange/template?group=vendor_banking`
- `GET /api/master/data-exchange/export?group=vendor_banking`
- `POST /api/master/data-exchange/validate` (multipart `file`, form `group=vendor_banking`, `mode`)
- `POST /api/master/data-exchange/import` (multipart `file`, form `group=vendor_banking`, `mode`)

Grup Excel `vendor_banking` berisi `Vendors`, `Banks`, `VendorBankAccounts`. Bisa pilih satu via `sheet=Vendors`, `sheet=Banks` atau `sheet=VendorBankAccounts`. Izin import diperiksa **per sheet** (`can_create`, dan `can_update` untuk `UPSERT`); export perlu `can_view`. Pencatatan import per record sudah ada di source existing.

Untuk FE, tidak perlu membangun endpoint baru. Tampilkan fitur import/export di halaman Master Data Exchange dan tombol Create sesuai hasil permission user. Endpoint list Vendor dan Vendor Bank Accounts tidak diubah.

## UAT

1. Staff Finance akses budget log: hanya milik company/department/class Finance.
2. Staff Finance kirim `department_id=8`: tetap tidak bisa melihat IT.
3. User multi-department: hanya pasangan department/class dari auth/me.
4. IT: bisa melihat semua budget logs dan seluruh opsi filter.
5. Non-IT: Activity Logs tetap ditolak (existing behavior).
6. Non-IT tanpa `MASTER_VENDOR.create`: POST vendor → 403.
7. Non-IT berizin `MASTER_VENDOR.create`: POST vendor → sesuai validasi business existing.
8. Permission Bank dan Vendor Bank Account tetap bekerja.
9. Import/export `vendor_banking` per sheet dapat diakses menurut izin existing.

## Penerapan

Salin tiga file JS sesuai path `backend/`, restart service backend, lalu tes endpoint memakai auth user beberapa department. Tidak ada SQL migration baru.
