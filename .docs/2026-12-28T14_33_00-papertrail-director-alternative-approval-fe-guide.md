# Papertrail — Director sebagai Alternatif Approver RP/FRP

SOT: `backend(7).zip` (28 Desember 2026). Patch ini **tidak menambah tahap approval baru** dan **tidak mengubah endpoint**.

## Aturan

| Dokumen/tahap | Approver normal | Alternatif Director |
|---|---|---|
| FRP Direct, department IT (8), HCGA (1), Finance (7) | Asst. Manager/Manager/Senior Manager sesuai department | Finance Director |
| FRP Direct, department lain | Asst. Manager/Manager/Senior Manager sesuai department | President Director |
| RP, tahap Requester Manager | Manager pada department approver existing (mempertimbangkan `for_department_id` atau budget department existing) | Finance Director jika department tahap = IT/HCGA/Finance; selain itu President Director |
| RP, tahap Destination Manager | Manager department tujuan/pemroses | Finance Director jika tujuan = IT/HCGA/Finance; selain itu President Director |
| Create FRP from RP (`source_module=RP`) | Asst./Manager Product (existing) | **President Director** |

- Identitas Director dibaca **persis** dari `auth/me.job_position`: `Finance Director` atau `President Director` (case-insensitive, whitespace dinormalisasi). Jangan memakai job level saja untuk menentukan jenis Director.
- Manager department tetap harus memiliki scope company/department sesuai aturan existing; Director menjadi alternatif **tanpa wajib terdaftar di department tujuan**.
- Pembuat RP tidak boleh approve RP sendiri; pembuat FRP dari RP juga tidak boleh approve sendiri.
- FRP Direct yang dibuat manager masih memakai **auto-approval existing**; tidak diubah patch ini.
- Jalur Destination Checker RP tetap memakai rule checker; Director bukan checker otomatis.
- Hak approve/reject Director mengikuti tahap manager yang sama, bukan memotong beberapa tahap sekaligus. Revert existing juga diperluas pada department yang cocok.
- Pergerakan budget RP/FRP existing tidak diubah.

## API existing

```http
GET /api/frp?status=PENDING
GET /api/frp/:id
POST /api/frp/:id/approve
POST /api/frp/:id/reject
GET /api/rp?status=PENDING_REQUESTER_MANAGER
GET /api/rp?status=PENDING_DESTINATION_MANAGER
GET /api/rp/:id
POST /api/rp/:id/requester-manager-approve
POST /api/rp/:id/requester-manager-reject
POST /api/rp/:id/destination-manager-approve
POST /api/rp/:id/destination-manager-reject
```

List/detail scope diperluas agar Director bisa membaca dokumen dalam area approval-nya. FE tidak boleh menyembunyikan semua tombol hanya karena Director tidak menjadi member department dokumen; tetap cocokkan jabatan dan department tahap. Backend adalah sumber kebenaran akses.

## Tes minimal sebelum deploy

1. Staff IT membuat FRP Direct: Finance Director boleh approve; President Director ditolak.
2. Staff Product membuat FRP Direct: President Director boleh approve; Finance Director ditolak.
3. FRP hasil RP masih `PENDING`: Asst. Manager Product dan President Director boleh approve; Finance Director ditolak.
4. RP `PENDING_REQUESTER_MANAGER` dengan `for_department_id=8`: Finance Director boleh approve; President Director ditolak.
5. RP `PENDING_DESTINATION_MANAGER` dengan `destination_department_id=13`: President Director boleh approve; Finance Director ditolak.
6. Senior Manager yang terdaftar di department sesuai tetap bisa approve; Staff tetap tidak bisa approve.
7. RP tetap mengikuti tahap checker/manager existing. Tidak ada perubahan transaksi budget atau status saat Director hanya membuka detail.
8. Validasi list/detail dan reject/revert menggunakan user auth/me nyata.

## File dalam patch

```text
backend/src/utils/directorApproval.util.js
backend/src/services/frp/frp.service.js
backend/src/services/rp/rp.service.js
backend/src/models/frp/frp.model.js
backend/src/models/rp/rp.model.js
tests/approval-director.test.js
docs/director-alternative-approval-fe-guide.md
```

Tidak memerlukan SQL migration. Jalankan tes dasar `node tests/approval-director.test.js` dari folder akar patch. Pengujian DB/SSO end-to-end tetap wajib.
