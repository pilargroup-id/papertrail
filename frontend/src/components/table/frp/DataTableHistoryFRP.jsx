import DataTableFrp from './DataTableFrp.jsx'

// Tabel History FRP: FRP yang sudah diproses atau masih menunggu orang lain. Kolom dan tombol aksi mengikuti DataTableFrp.
function DataTableHistoryFrp({ rows = [], ...props }) {
  return (
    <DataTableFrp
      rows={rows}
      showRejectedReason
      tableLabel="History FRP table"
      emptyMessage="Belum ada riwayat FRP."
      pagination={{
        summary: `${rows.length} riwayat FRP`,
        pageSize: 50,
        pageSizeOptions: [50, 100, 250, 500],
      }}
      {...props}
    />
  )
}

export default DataTableHistoryFrp
