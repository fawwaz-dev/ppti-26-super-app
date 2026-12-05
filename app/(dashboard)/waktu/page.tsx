import { LiveClock } from '@/components/live-clock'

export default function WaktuSekarangPage() {
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-[1.4375rem] leading-[1.25] font-semibold tracking-[-0.025em]">
          Waktu Sekarang
        </h2>
        <p className="text-muted-foreground mt-1.5 text-sm leading-[1.618]">
          Jam referensi terkalibrasi server untuk keperluan kelas, kuis, ujian,
          dan tenggat pengumpulan tugas PPTI 26.
        </p>
      </div>

      <LiveClock />
    </div>
  )
}
