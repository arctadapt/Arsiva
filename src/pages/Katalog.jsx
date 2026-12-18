import InventoryHero from '../components/InventoryHero.jsx'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, DoorOpen, Minus, Package, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { api } from '../lib/api.js'
import { useFetch, refreshCounts } from '../lib/hooks.js'
import { isAdmin } from '../lib/format.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import AssetTag from '../components/AssetTag.jsx'
import Modal from '../components/Modal.jsx'
import { EmptyState, ErrorState, ListSkeleton, PageHeader, Tabs } from '../components/ui.jsx'

function BorrowDialog({ target, onClose, onDone }) {
  const toast = useToast()
  const [jumlah, setJumlah] = useState(1)
  const [tanggalMulai, setTanggalMulai] = useState('')
  const [tanggalSelesai, setTanggalSelesai] = useState('')
  const [keperluan, setKeperluan] = useState('')
  const [catatan, setCatatan] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const item = target?.item
  const isBarang = target?.jenis === 'barang'

  async function submit() {
    if (!isBarang) {
      const mulai = new Date(tanggalMulai)
      const selesai = new Date(tanggalSelesai)
      if (!tanggalMulai || !tanggalSelesai || !Number.isFinite(mulai.getTime()) || !Number.isFinite(selesai.getTime())) {
        setError('Isi tanggal dan jam mulai serta selesai dengan lengkap.')
        return
      }
      if (mulai.getTime() <= Date.now()) {
        setError('Waktu mulai harus lebih dari waktu sekarang. Periksa tanggal dan jam yang dipilih.')
        return
      }
      if (selesai.getTime() <= mulai.getTime()) {
        setError('Waktu selesai harus setelah waktu mulai.')
        return
      }
      if (keperluan.trim().length < 3) {
        setError('Keperluan harus diisi minimal 3 karakter.')
        return
      }
    }
    setBusy(true)
    setError('')
    try {
      await api.post('/loans/requests', { jenis: target.jenis, id: item.id,
        jumlah: isBarang ? jumlah : undefined,
        ...(!isBarang ? {tanggal_mulai: new Date(tanggalMulai).toISOString(),
          tanggal_selesai: new Date(tanggalSelesai).toISOString(),keperluan,catatan} : {}) })
      toast.success('Permintaan terkirim. Kamu akan dapat notifikasi saat admin memutuskan.')
      refreshCounts()
      onDone()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={!!target}
      onClose={() => !busy && onClose()}
      title={item ? `Pinjam ${item.nama}` : ''}
      footer={
        <>
          <button className="btn-quiet" onClick={onClose} disabled={busy}>Batal</button>
          <button className="btn-primary" onClick={submit} disabled={busy}>{busy ? 'Mengirim...' : 'Kirim permintaan'}</button>
        </>
      }
    >
      {item && (
        <div className="space-y-4">
          <AssetTag jenis={target.jenis} id={item.id} />
          {isBarang ? (
            <div>
              <label htmlFor="jumlah" className="label">Jumlah</label>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-quiet px-3" onClick={() => setJumlah((j) => Math.max(1, j - 1))} disabled={jumlah <= 1} aria-label="Kurangi jumlah">
                  <Minus className="h-4 w-4" />
                </button>
                <input id="jumlah" type="number" inputMode="numeric" min={1} max={item.stok} value={jumlah} data-autofocus
                  onChange={(e) => setJumlah(Math.min(item.stok, Math.max(1, Number(e.target.value) || 1)))}
                  className="input w-20 text-center" />
                <button type="button" className="btn-quiet px-3" onClick={() => setJumlah((j) => Math.min(item.stok, j + 1))} disabled={jumlah >= item.stok} aria-label="Tambah jumlah">
                  <Plus className="h-4 w-4" />
                </button>
                <span className="text-sm text-muted">dari {item.stok} tersedia</span>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p>Permintaan ruangan memerlukan konfirmasi PIC kelas sebelum keputusan admin.</p>
              <label className="label" htmlFor="mulai">Mulai</label>
              <input id="mulai" type="datetime-local" className="input" min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16)} value={tanggalMulai} onChange={e=>setTanggalMulai(e.target.value)} />
              <label className="label" htmlFor="selesai">Selesai</label>
              <input id="selesai" type="datetime-local" className="input" min={tanggalMulai || undefined} value={tanggalSelesai} onChange={e=>setTanggalSelesai(e.target.value)} />
              <label className="label" htmlFor="keperluan">Keperluan</label>
              <textarea id="keperluan" className="input" maxLength={500} value={keperluan} onChange={e=>setKeperluan(e.target.value)} />
              <label className="label" htmlFor="catatan">Catatan (opsional)</label>
              <textarea id="catatan" className="input" maxLength={500} value={catatan} onChange={e=>setCatatan(e.target.value)} />
            </div>
          )}
          <p className="text-sm text-muted">{isBarang ? 'Admin akan meninjau permintaanmu dan menentukan lama peminjaman.' : 'Pastikan tanggal dan jam mulai masih di masa depan. Admin akan meninjau jadwal dan meminta konfirmasi PIC.'}</p>
          {error && <p role="alert" className="rounded-lg border border-bad/30 bg-bad/5 p-3 text-sm">{error}</p>}
        </div>
      )}
    </Modal>
  )
}

export default function Katalog() {
  const { user } = useAuth()
  const admin = isAdmin(user)
  const items = useFetch('/catalog/items')
  const rooms = useFetch('/catalog/rooms')
  const [tab, setTab] = useState('barang')
  const [q, setQ] = useState('')
  const [onlyFree, setOnlyFree] = useState(false)
  const [target, setTarget] = useState(null)

  const source = tab === 'barang' ? items : rooms
  const rows = useMemo(() => {
    const list = (tab === 'barang' ? items.data?.items : rooms.data?.rooms) ?? []
    const needle = q.trim().toLowerCase()
    return list.filter((r) => {
      if (needle && !`${r.nama} ${r.tipe}`.toLowerCase().includes(needle)) return false
      if (onlyFree && (tab === 'barang' ? r.stok < 1 : !r.tersedia)) return false
      return true
    })
  }, [tab, q, onlyFree, items.data, rooms.data])

  const done = () => { setTarget(null); items.reload(); rooms.reload() }

  const allItems = items.data?.items ?? []
  const allRooms = rooms.data?.rooms ?? []
  const itemCount = allItems.length
  const roomCount = allRooms.length
  const readyCount = tab === 'barang' ? allItems.filter((item) => item.stok > 0).length : allRooms.filter((room) => room.tersedia).length
  const AssetIcon = tab === 'barang' ? Package : DoorOpen

  return (
    <>
      <PageHeader title="Katalog inventaris" description="Temukan barang dan ruangan yang tersedia untuk kegiatan sekolah.">
        {admin && <Link to="/kelola" className="btn-quiet group">Kelola aset <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden /></Link>}
      </PageHeader>

      <section data-hero className="relative isolate mb-6 overflow-hidden rounded-[22px] bg-[#263b2b] text-white">
        <InventoryHero className="absolute inset-0 h-full w-full object-cover object-right" sizes="100vw" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#17291c]/95 via-[#17291c]/80 to-[#17291c]/25" aria-hidden="true" />
        <div className="relative flex min-h-[170px] flex-col justify-between gap-5 p-6 sm:min-h-[190px] sm:flex-row sm:items-end sm:p-8">
          <div className="max-w-xl">
<h2 className="text-[28px] font-semibold leading-tight tracking-[-0.035em] text-white sm:text-[34px]">Cari yang kamu perlukan.</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/85">Lihat ketersediaan aset sebelum mengajukan peminjaman.</p>
          </div>
          <div className="flex gap-2 sm:gap-3">
            <div className="min-w-[92px] rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
              <p className="text-xs text-white/70">Barang</p>
              <p className="mt-1 text-2xl font-semibold text-white">{items.loading ? '—' : itemCount}</p>
            </div>
            <div className="min-w-[92px] rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
              <p className="text-xs text-white/70">Ruangan</p>
              <p className="mt-1 text-2xl font-semibold text-white">{rooms.loading ? '—' : roomCount}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mb-6 rounded-2xl border border-line/80 bg-surface p-3 shadow-[0_8px_26px_rgba(30,32,30,0.035)] sm:p-4" aria-label="Filter katalog">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Tabs label="Jenis aset" value={tab} onChange={setTab} items={[{ value: 'barang', label: 'Barang' }, { value: 'ruangan', label: 'Ruangan' }]} />
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input className="input rounded-xl bg-bg/60 pl-10" type="search" value={q} onChange={(e) => setQ(e.target.value)}
              placeholder={tab === 'barang' ? 'Cari nama atau kategori barang' : 'Cari nama atau jenis ruangan'} aria-label="Cari di katalog" />
          </div>
          <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 text-sm font-medium transition-colors ${onlyFree ? 'border-primary bg-sunken' : 'border-line bg-bg/50 hover:bg-sunken'}`}>
            <SlidersHorizontal className="h-4 w-4 text-muted" aria-hidden />
            <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--primary))]" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
            Tersedia saja
          </label>
        </div>
      </section>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="mt-1 text-xl font-semibold tracking-tight">{tab === 'barang' ? 'Daftar barang' : 'Daftar ruangan'}</h2>
        </div>
        <p className="text-sm text-muted">{source.loading ? 'Memuat…' : `${rows.length} hasil · ${readyCount} tersedia`}</p>
      </div>

      {source.loading ? <ListSkeleton rows={4} /> : source.error ? <ErrorState error={source.error} onRetry={source.reload} /> : rows.length === 0 ? (
        <EmptyState
          title={q || onlyFree ? 'Tidak ada yang cocok' : tab === 'barang' ? 'Belum ada barang' : 'Belum ada ruangan'}
          action={!q && !onlyFree && admin ? <Link to="/kelola" className="btn-primary btn-sm">Tambah di Kelola inventaris</Link> : null}
        >
          {q || onlyFree ? 'Coba kata kunci lain atau matikan filter.' : admin ? 'Tambahkan yang pertama agar bisa dipinjam.' : 'Admin belum menambahkan data ke katalog.'}
        </EmptyState>
      ) : (
        <ul className="grid grid-flow-dense gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const free = tab === 'barang' ? r.stok > 0 : r.tersedia
            return (
              <li key={r.id} className="group flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-3.5 shadow-[0_8px_26px_rgba(30,32,30,0.035)] transition-[transform,border-color,box-shadow] duration-200 motion-safe:hover:-translate-y-0.5 hover:border-[#697565]/60 hover:shadow-[0_14px_34px_rgba(30,32,30,0.08)] sm:p-4">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sunken text-primary transition-transform duration-300 motion-safe:group-hover:scale-105 sm:h-14 sm:w-14" aria-hidden>
                    <AssetIcon className="h-6 w-6" strokeWidth={1.6} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-lg font-semibold leading-tight tracking-tight">{r.nama}</h3>
                    <p className="mt-1 break-words text-sm text-muted">{r.tipe}</p>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sunken/65 px-3 py-2.5">
                  <AssetTag jenis={tab} id={r.id} />
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold ${free ? 'bg-ok/10 text-ok' : 'bg-surface text-muted'}`}>
                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                    {tab === 'barang' ? (free ? 'Tersedia' : 'Stok habis') : free ? 'Siap digunakan' : 'Sedang dipakai'}
                  </span>
                </div>
                <div className="mt-auto flex flex-col pt-3">
                  <p className="text-sm text-muted">{tab === 'barang' ? `${r.stok} unit tercatat` : free ? 'Ruangan siap untuk digunakan' : 'Ruangan sedang digunakan'}</p>
                  <button className="btn-primary mt-4 w-full justify-between rounded-xl text-left" disabled={!free} onClick={() => setTarget({ jenis: tab, item: r })}
                    aria-label={`Ajukan pinjam ${r.nama}`}>
                    Ajukan peminjaman <ArrowUpRight className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <BorrowDialog key={target?.item?.id ?? 'none'} target={target} onClose={() => setTarget(null)} onDone={done} />
    </>
  )
}

