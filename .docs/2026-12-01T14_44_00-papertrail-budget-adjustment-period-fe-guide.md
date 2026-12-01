# Papertrail — Budget Adjustment Period

## Scope

Perubahan ini **hanya untuk Budget Adjustment (INCREASE / DECREASE)**. Budget Transfer tidak perlu mengirim periode dan tidak mengalami perubahan aturan bisnis.

Periode adjustment merepresentasikan **periode pencatatan/alokasi yang ditentukan operator**, dan berbeda dari `created_at` (waktu transaksi diinput) maupun `period_year` / `period_month` di `master_budgets` (periode master budget). Perubahan ini **tidak memindahkan budget antarperiode** dan **tidak mengubah periode master budget**.

## Migration

Jalankan migration baru `backend/database/migrations/033_budget_adjustment_period.sql` sebelum menjalankan backend versi baru.

Dari folder backend:

```bash
npm run migrate
```

Migration menambahkan dua kolom nullable pada `budget_management_transactions`:

- `period_year SMALLINT UNSIGNED NULL`
- `period_month TINYINT UNSIGNED NULL`

Keduanya nullable untuk menjaga transaksi lama dan transaksi `TRANSFER` tetap kompatibel. Adjustment lama dengan periode NULL **tidak otomatis diisi**; butuh rekonsiliasi manual apabila periode historisnya tersedia.

## Tambah / Kurangi Budget

Endpoint existing (tidak berubah):

```http
POST /api/master/budgets/:id/adjust
Content-Type: application/json
```

Contoh INCREASE untuk periode November 2026:

```json
{
  "operation": "INCREASE",
  "amount": "2500000.00",
  "reason": "Penambahan alokasi kampanye November",
  "period_year": 2026,
  "period_month": 11
}
```

Untuk pengurangan, gunakan `"operation": "DECREASE"`. Validasi existing (saldo mencukupi, permission, nominal positif, reason) tetap berlaku. **Kedua field periode wajib diisi**, dan `period_year` harus 2000–2100 serta `period_month` 1–12. Periode tidak otomatis diambil dari tanggal hari ini.

Contoh response sukses (dibungkus response util existing):

```json
{
  "success": true,
  "message": "Budget adjusted",
  "data": {
    "id": "uuid-transaksi",
    "transaction_type": "ADJUSTMENT",
    "budget_id": 15,
    "operation": "INCREASE",
    "amount": "2500000.00",
    "period_year": 2026,
    "period_month": 11
  }
}
```

Jika periode tidak dikirim, backend mengembalikan error 400 dari global error middleware. FE disarankan menggunakan input bulan/tahun terpisah atau month picker yang menghasilkan kedua nilai tersebut.

## Riwayat dan filter

Endpoint existing:

```http
GET /api/master/budgets/transactions
GET /api/master/budgets/:id/transactions
```

Tambahan filter opsional:

```http
GET /api/master/budgets/transactions?transaction_type=ADJUSTMENT&period_year=2026&period_month=11&page=1&limit=20
GET /api/master/budgets/15/transactions?transaction_type=ADJUSTMENT&period_year=2026&period_month=11
```

Kolom `period_year` dan `period_month` otomatis ikut dalam setiap item response riwayat karena query memilih `t.*`. Filter dapat dipakai terpisah atau bersama-sama. Transaction type hanya `TRANSFER` atau `ADJUSTMENT`.

Contoh ilustratif item riwayat:

```json
{
  "id": "uuid-transaksi",
  "transaction_type": "ADJUSTMENT",
  "source_budget_id": 15,
  "destination_budget_id": null,
  "amount": "2500000.00",
  "reason": "Penambahan alokasi kampanye November",
  "period_year": 2026,
  "period_month": 11,
  "created_at": "2026-12-01 15:00:00",
  "lines": [{ "movement_type": "INCREASE", "budget_id": 15 }]
}
```

## Audit trail

- `budget_management_transactions`: menyimpan periode numerik, identitas user, reason, dan tanggal transaksi.
- `budget_management_transaction_lines`: mencatat saldo sebelum/sesudah seperti semula.
- `budget_usage_logs`: note adjustment menyertakan `period=YYYY-MM` supaya terbaca pada endpoint log existing tanpa perubahan schema.
- `activity_logs`: `metadata` adjustment menyertakan `period_year` dan `period_month`.
- Seluruh perubahan saldo dan catatan dilakukan dalam satu DB transaction; kegagalan menggagalkan semuanya.

## Budget Transfer

Endpoint tetap:

```http
POST /api/master/budgets/transfer
```

Tidak ada parameter baru dan tidak ada kewajiban periode. Transaksi transfer baru menyimpan `period_year = NULL` dan `period_month = NULL`.

## Checklist test

1. Jalankan migration `033` setelah `031`.
2. Adjustment INCREASE + periode valid: sukses dan periode tersimpan.
3. Adjustment DECREASE + periode valid: sukses bila sisa budget mencukupi.
4. Adjustment tanpa satu/dua periode: error 400.
5. Periode bulan 0/13 atau tahun tidak valid: error 400.
6. Riwayat dengan filter tahun/bulan hanya mengembalikan adjustment yang cocok.
7. Transfer lama dan transfer baru tetap berjalan tanpa periode.
8. Cek `budget_usage_logs` dan `activity_logs.metadata` mencatat periode adjustment.
9. Periksa transaksi sebelum migration: periode NULL, data lainnya tetap utuh.
