import InventoryHero from '../components/InventoryHero.jsx'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Boxes, Clock3, PackageCheck, TrendingUp } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useFetch } from '../lib/hooks.js'
import { isAdmin, namaPanggilan, sisaWaktu, tgl } from '../lib/format.js'
import AssetTag from '../components/AssetTag.jsx'
import ReturnButton from '../components/ReturnButton.jsx'
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from '../components/ui.jsx'

function StatCard({ icon: Icon, label, value, note, tone = 'text-ink' }) {
  return (
    <div className="stat-card rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-col-reverse items-start justify-between gap-2 sm:flex-row">
        <dt className="min-h-8 text-xs font-medium text-muted sm:min-h-0 sm:text-sm">{label}</dt>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sunken text-ink" aria-hidden>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <dd className={`mt-2 text-[32px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[38px] ${tone}`}>{value}</dd>
      <p className="mt-2 text-xs text-muted">{note}</p>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const admin = isAdmin(user)
  const stats = useFetch('/stats')
  const loans = useFetch('/loans')

  const s = stats.data
  const aktif = (loans.data?.loans ?? []).filter((l) => l.status === 'dipinjam' || l.status === 'terlambat')
  const reloadAll = () => { stats.reload(); loans.reload() }
  const mainAction = admin ? '/kelola' : '/katalog'

  return (
    <>
      <PageHeader
        title={`Halo, ${namaPanggilan(user?.nama)}`}
        description={admin ? 'Ringkasan aktivitas inventaris sekolah.' : 'Pantau pinjamanmu dan temukan aset yang kamu perlukan.'}
      >
        <Link to={mainAction} className="btn-primary group">
          {admin ? 'Kelola inventaris' : 'Jelajahi katalog'}
          <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </PageHeader>

      <section data-hero className="relative isolate mb-6 min-h-[220px] overflow-hidden rounded-[22px] bg-[#263b2b] text-white">
        <InventoryHero className="absolute inset-0 h-full w-full object-cover object-[70%_center]" sizes="(min-width: 1024px) 80vw, 100vw" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#17291c]/95 via-[#17291c]/80 to-[#17291c]/25" aria-hidden="true" />
        <div className="relative flex min-h-[220px] flex-col justify-end gap-7 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-lg">
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-white/85">
              <img src="/smk-pi.png" alt="" className="h-7 w-7 rounded-full bg-white p-0.5" />
              SMK Prakarya Internasional
            </p>
            <h2 className="text-[28px] font-semibold leading-[1.12] tracking-[-0.045em] text-white sm:text-[36px]">Inventaris sekolah, dalam kendali.</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/85 sm:text-[15px]">Pantau ketersediaan aset dan peminjaman harian.</p>
          </div>
          <Link to="/katalog" className="group inline-flex w-fit items-center gap-3 rounded-xl border border-white/25 bg-white/15 px-4 py-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25">
            Buka katalog <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        </div>
      </section>

      {admin && s?.menunggu > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-sunken/70 px-5 py-4">
          <p className="font-semibold">{s.menunggu} permintaan menunggu keputusanmu.</p>
          <Link to="/permintaan" className="btn-quiet btn-sm">Tinjau permintaan</Link>
        </div>
      )}

      {stats.error ? <div className="mb-6"><ErrorState error={stats.error} onRetry={stats.reload} /></div> : (
        <dl className="mb-8 grid grid-flow-dense grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard icon={Clock3} label={admin ? 'Menunggu keputusan' : 'Menunggu persetujuan'} value={s?.menunggu ?? '—'} note="Perlu ditinjau" />
          <StatCard icon={Boxes} label={admin ? 'Sedang dipinjam' : 'Sedang kamu pinjam'} value={s?.dipinjam ?? '—'} note="Peminjaman aktif" />
          <StatCard icon={TrendingUp} label="Terlambat" value={s?.terlambat ?? '—'} note="Perlu tindak lanjut" tone={s?.terlambat > 0 ? 'text-bad' : 'text-ink'} />
          <StatCard icon={PackageCheck} label="Stok tersedia" value={s?.stok_total ?? '—'} note="Barang dalam katalog" />
        </dl>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.85fr)]">
        <section aria-labelledby="h-aktif" className="min-w-0 rounded-2xl border border-line/80 bg-surface p-5 shadow-[0_8px_26px_rgba(30,32,30,0.035)] sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 id="h-aktif" className="text-xl font-semibold tracking-tight">{admin ? 'Sedang dipinjam' : 'Pinjaman aktif'}</h2>
            </div>
            <Link to="/riwayat" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-muted">
              Riwayat <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          {loans.loading ? <ListSkeleton rows={3} /> : loans.error ? <ErrorState error={loans.error} onRetry={loans.reload} /> : aktif.length === 0 ? (
            <EmptyState
              title={admin ? 'Tidak ada yang sedang dipinjam' : 'Kamu belum meminjam apa pun'}
              action={<Link to="/katalog" className="btn-quiet btn-sm">Lihat katalog</Link>}
            >
              {admin ? 'Barang dan ruangan yang dipinjam akan muncul di sini.' : 'Pilih barang atau ruangan dari katalog, lalu ajukan ke admin.'}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line/80 bg-bg/45">
              {aktif.slice(0, 5).map((l) => {
                const sisa = sisaWaktu(l.jatuh_tempo)
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 first:rounded-t-xl last:rounded-b-xl">
                    <AssetTag jenis={l.jenis} id={l.item_id} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate font-semibold">{l.nama}{l.jenis === 'barang' && l.jumlah > 1 ? `, ${l.jumlah} buah` : ''}</p>
                      <p className="text-sm text-muted">
                        {admin ? `${l.peminjam}, ${l.kelas}. ` : ''}
                        {l.jatuh_tempo ? `Batas kembali ${tgl(l.jatuh_tempo)}` : `Dipinjam ${tgl(l.tanggal_pinjam)}`}
                        {sisa && <span className={sisa.telat ? 'font-semibold text-bad' : ''}>{`. ${sisa.teks}`}</span>}
                      </p>
                    </div>
                    <ReturnButton loan={l} onDone={reloadAll} />
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          <section aria-labelledby="h-asisten" className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h2 id="h-asisten" className="text-xl font-semibold tracking-tight">Akses cepat</h2>
            <div className="mt-4 divide-y divide-line">
              {(admin ? [
                { to: '/permintaan', label: 'Tinjau permintaan', text: 'Persetujuan peminjaman', icon: Clock3 },
                { to: '/kelola', label: 'Kelola inventaris', text: 'Barang, ruangan dan stok', icon: Boxes },
              ] : [
                { to: '/katalog', label: 'Ajukan peminjaman', text: 'Cari barang atau ruangan', icon: Boxes },
                { to: '/riwayat', label: 'Riwayat peminjaman', text: 'Pantau status permintaan', icon: Clock3 },
              ]).map(({ to, label, text, icon: Icon }) => (
                <Link key={to} to={to} className="group flex items-center gap-3 rounded-lg py-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sunken text-primary"><Icon className="h-5 w-5" aria-hidden /></span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className="block text-sm text-muted">{text}</span></span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-1" aria-hidden />
                </Link>
              ))}
            </div>
          </section>


        </div>
      </div>
    </>
  )
}

