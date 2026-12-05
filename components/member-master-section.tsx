'use client'

import { useMemo, useState } from 'react'
import {
  UserPlus,
  Trash2,
  Download,
  FileUp,
  Search,
  Loader2,
  FileSpreadsheet,
  KeyRound,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  createMemberAccountAction,
  bulkImportMembersAction,
  updateMemberRoleAction,
  deleteMemberAccountAction,
  resetMemberPasswordAction,
  type CsvMemberImportRow,
} from '@/app/actions/admin'
import type { Profile, UserRole } from '@/lib/types'
import { formatDateId, getInitials, ROLE_LABELS } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface MemberMasterSectionProps {
  adminId: string
  members: Profile[]
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

function parseMembersCsv(
  csvText: string,
  fallbackPassword: string
): CsvMemberImportRow[] {
  const cleaned = csvText.replace(/^\uFEFF/, '').trim()
  if (!cleaned) return []

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (lines.length === 0) return []

  // Deteksi pemisah ';' (Excel Indonesia) atau ','
  const firstLine = lines[0]
  const delimiter =
    firstLine.split(';').length > firstLine.split(',').length ? ';' : ','

  const headerCols = splitCsvLine(firstLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9_]/g, '')
  )

  const hasHeader =
    headerCols.some((h) => h.includes('email')) ||
    headerCols.some((h) => h.includes('nama') || h.includes('name'))

  const findColIdx = (candidates: string[], fallbackIdx: number) => {
    if (!hasHeader) return fallbackIdx
    const idx = headerCols.findIndex((h) =>
      candidates.some((cand) => h === cand || h.includes(cand))
    )
    return idx
  }

  const nameIdx = findColIdx(['nama_lengkap', 'namalengkap', 'nama', 'name'], 0)
  const nimIdx = findColIdx(['nim', 'absen', 'nomor'], 1)
  const emailIdx = findColIdx(['email', 'surel'], 2)
  const passIdx = findColIdx(['password', 'sandi', 'pass'], 3)
  const roleIdx = findColIdx(['role', 'peran', 'jabatan'], 4)

  const dataLines = hasHeader ? lines.slice(1) : lines
  const parsed: CsvMemberImportRow[] = []

  for (const line of dataLines) {
    const cols = splitCsvLine(line, delimiter)
    const fullName = (nameIdx >= 0 ? cols[nameIdx] : '')?.trim() ?? ''
    const nim = (nimIdx >= 0 ? cols[nimIdx] : '')?.trim() ?? ''
    const email = (emailIdx >= 0 ? cols[emailIdx] : '')?.trim().toLowerCase() ?? ''
    const rawPass = (passIdx >= 0 ? cols[passIdx] : '')?.trim() ?? ''
    const rawRole = (roleIdx >= 0 ? cols[roleIdx] : '')?.trim().toLowerCase() ?? ''

    if (!email || !email.includes('@')) continue

    const role: UserRole =
      rawRole === 'admin'
        ? 'admin'
        : rawRole === 'bendahara'
          ? 'bendahara'
          : rawRole === 'sekretaris'
            ? 'sekretaris'
            : rawRole === 'kurikulum' ||
                rawRole === 'tim kurikulum' ||
                rawRole === 'tim_kurikulum'
              ? 'kurikulum'
              : 'member'

    parsed.push({
      fullName: fullName || email.split('@')[0],
      nim,
      email,
      password: rawPass || fallbackPassword,
      role,
    })
  }

  return parsed
}

export function MemberMasterSection({
  adminId,
  members,
}: MemberMasterSectionProps) {
  const [query, setQuery] = useState('')

  // Single Create Modal
  const [addOpen, setAddOpen] = useState(false)
  const [newFullName, setNewFullName] = useState('')
  const [newNim, setNewNim] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState<UserRole>('member')
  const [creating, setCreating] = useState(false)

  // CSV Import Modal
  const [importOpen, setImportOpen] = useState(false)
  const [defaultPassword, setDefaultPassword] = useState('kelas123')
  const [rawCsvText, setRawCsvText] = useState('')
  const [csvFileName, setCsvFileName] = useState('')
  const [importing, setImporting] = useState(false)

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Reset Password Modal
  const [passwordTarget, setPasswordTarget] = useState<Profile | null>(null)
  const [resetPasswordValue, setResetPasswordValue] = useState('')
  const [resettingPassword, setResettingPassword] = useState(false)

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return members
    return members.filter(
      (m) =>
        (m.full_name ?? '').toLowerCase().includes(q) ||
        (m.nim ?? '').toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
    )
  }, [members, query])

  const parsedCsvRows = useMemo(
    () => parseMembersCsv(rawCsvText, defaultPassword),
    [rawCsvText, defaultPassword]
  )

  function notify(res: { error?: string; success?: string }) {
    if (res.error) toast.error(res.error)
    else if (res.success) toast.success(res.success)
  }

  function handleExportMembersCsv() {
    const headers = ['nama_lengkap', 'nim', 'email', 'role', 'tanggal_dibuat']
    const rows = members.map((m) => [
      `"${(m.full_name ?? '').replace(/"/g, '""')}"`,
      `"${(m.nim ?? '').replace(/"/g, '""')}"`,
      `"${m.email.replace(/"/g, '""')}"`,
      m.role,
      formatDateId(m.created_at),
    ])
    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'master-anggota-kelas.csv'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(`Berhasil mengekspor ${members.length} anggota ke CSV`)
  }

  function handleDownloadTemplateCsv() {
    const template = [
      'nama_lengkap,nim,email,password,role',
      'Budi Santoso,240101001,budi@kampus.ac.id,kelas123,member',
      'Siti Aminah,240101002,siti@kampus.ac.id,kelas123,bendahara',
      'Rina Putri,240101003,rina@kampus.ac.id,kelas123,sekretaris',
      'Dimas Pratama,240101004,dimas@kampus.ac.id,kelas123,kurikulum',
    ].join('\n')
    const blob = new Blob(['\uFEFF' + template], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'template-import-anggota.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  async function handleCsvFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const chosen = e.target.files?.[0]
    if (!chosen) return
    setCsvFileName(chosen.name)
    const text = await chosen.text()
    setRawCsvText(text)
  }

  async function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (parsedCsvRows.length === 0) {
      toast.error('Pilih file CSV yang memiliki minimal 1 baris email valid.')
      return
    }
    if (defaultPassword.length < 6) {
      toast.error('Password default minimal 6 karakter.')
      return
    }

    setImporting(true)
    try {
      const res = await bulkImportMembersAction(parsedCsvRows)
      notify(res)
      if (res.success) {
        setRawCsvText('')
        setCsvFileName('')
        setImportOpen(false)
      }
    } finally {
      setImporting(false)
    }
  }

  async function handleCreateMember(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      const res = await createMemberAccountAction({
        fullName: newFullName,
        nim: newNim,
        email: newEmail,
        password: newPassword,
        role: newRole,
      })
      notify(res)
      if (res.success) {
        setNewFullName('')
        setNewNim('')
        setNewEmail('')
        setNewPassword('')
        setNewRole('member')
        setAddOpen(false)
      }
    } finally {
      setCreating(false)
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await deleteMemberAccountAction(deleteTarget.id)
      notify(res)
      if (res.success) setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  async function handleResetMemberPassword(e: React.FormEvent) {
    e.preventDefault()
    if (!passwordTarget) return
    if (resetPasswordValue.length < 6) {
      toast.error('Password baru minimal 6 karakter.')
      return
    }
    setResettingPassword(true)
    try {
      const res = await resetMemberPasswordAction(
        passwordTarget.id,
        resetPasswordValue
      )
      notify(res)
      if (res.success) {
        setResetPasswordValue('')
        setPasswordTarget(null)
      }
    } finally {
      setResettingPassword(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar: Search on Left, Secondary CSV actions + 1 Primary CTA on Right */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:w-72">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama, NIM, atau email..."
            className="h-9 pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportMembersCsv}
            disabled={members.length === 0}
          >
            <Download className="size-4" />
            Export CSV
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setImportOpen(true)}
          >
            <FileUp className="size-4" />
            Import CSV
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setAddOpen(true)}
          >
            <UserPlus className="size-4" />
            Tambah Anggota
          </Button>
        </div>
      </div>

      {/* Master Anggota Table */}
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Nama Anggota</TableHead>
              <TableHead>NIM / No. Absen</TableHead>
              <TableHead>Email Login</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead className="w-28 pr-5 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredMembers.map((m) => {
              const isSelf = m.id === adminId
              return (
                <TableRow key={m.id}>
                  <TableCell className="pl-5">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8 border">
                        <AvatarFallback>
                          {getInitials(m.full_name || m.email)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium">
                        {m.full_name || m.email}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {m.nim || '-'}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {m.email}
                  </TableCell>
                  <TableCell>
                    {isSelf ? (
                      <Badge variant="secondary">
                        {ROLE_LABELS[m.role]} (Anda)
                      </Badge>
                    ) : (
                      <div className="w-40">
                        <Select
                          value={m.role}
                          onValueChange={async (val) => {
                            const res = await updateMemberRoleAction(
                              m.id,
                              val as UserRole
                            )
                            notify(res)
                          }}
                        >
                          <SelectTrigger className="h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="member">Anggota</SelectItem>
                            <SelectItem value="bendahara">Bendahara</SelectItem>
                            <SelectItem value="sekretaris">
                              Sekretaris
                            </SelectItem>
                            <SelectItem value="kurikulum">
                              Tim Kurikulum
                            </SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-foreground size-8"
                        onClick={() => {
                          setResetPasswordValue('')
                          setPasswordTarget(m)
                        }}
                        title="Ganti password anggota"
                      >
                        <KeyRound className="size-4" />
                        <span className="sr-only">Ganti password</span>
                      </Button>

                      {!isSelf && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-destructive size-8"
                          onClick={() => setDeleteTarget(m)}
                          title="Hapus akun anggota"
                        >
                          <Trash2 className="size-4" />
                          <span className="sr-only">Hapus anggota</span>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}

            {filteredMembers.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-muted-foreground py-12 text-center text-sm"
                >
                  Tidak ada anggota yang sesuai dengan pencarian.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* DIALOG 1: TAMBAH ANGGOTA TUNGGAL */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Akun Anggota</DialogTitle>
            <DialogDescription>
              Akun langsung aktif dan siap digunakan login tanpa verifikasi
              email.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateMember} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="m-name">Nama Lengkap</Label>
              <Input
                id="m-name"
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Budi Santoso"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="m-nim" className="text-muted-foreground">
                  NIM / Absen (Opsional)
                </Label>
                <Input
                  id="m-nim"
                  value={newNim}
                  onChange={(e) => setNewNim(e.target.value)}
                  placeholder="240101012"
                />
              </div>

              <div className="space-y-2">
                <Label>Peran</Label>
                <Select
                  value={newRole}
                  onValueChange={(v) => setNewRole(v as UserRole)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">Anggota Biasa</SelectItem>
                    <SelectItem value="bendahara">Bendahara</SelectItem>
                    <SelectItem value="sekretaris">Sekretaris</SelectItem>
                    <SelectItem value="kurikulum">Tim Kurikulum</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="m-email">Email Login</Label>
              <Input
                id="m-email"
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nama@email.com"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="m-pass">Password Awal</Label>
              <Input
                id="m-pass"
                type="text"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setAddOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="animate-spin" />}
                Simpan Anggota
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 2: IMPORT ANGGOTA VIA CSV */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Master Anggota dari CSV</DialogTitle>
            <DialogDescription>
              Unggah file CSV daftar kelas (mendukung pemisah koma maupun
              titik-koma dari Excel).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleImportSubmit} className="space-y-4">
            <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5">
              <div className="flex items-center gap-2.5 text-xs">
                <FileSpreadsheet className="text-muted-foreground size-4 shrink-0" />
                <span>
                  Kolom: <code className="font-mono">nama_lengkap, nim, email, password, role</code>
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadTemplateCsv}
              >
                <Download className="size-3.5" />
                Unduh Template CSV
              </Button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="csv-file">Pilih File CSV</Label>
                <Input
                  id="csv-file"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileSelect}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="csv-pass">
                  Password Default{' '}
                  <span className="text-muted-foreground font-normal">
                    (jika kosong di CSV)
                  </span>
                </Label>
                <Input
                  id="csv-pass"
                  type="text"
                  minLength={6}
                  required
                  value={defaultPassword}
                  onChange={(e) => setDefaultPassword(e.target.value)}
                />
              </div>
            </div>

            {csvFileName && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">
                    Pratinjau Data ({parsedCsvRows.length} baris siap diimpor)
                  </span>
                  <span className="text-muted-foreground">{csvFileName}</span>
                </div>

                {parsedCsvRows.length === 0 ? (
                  <div className="text-destructive rounded-lg border px-3.5 py-3 text-xs">
                    Tidak ditemukan baris dengan alamat email yang valid pada
                    file ini.
                  </div>
                ) : (
                  <div className="max-h-48 overflow-y-auto rounded-lg border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="pl-3">Nama</TableHead>
                          <TableHead>NIM</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead className="pr-3">Role</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {parsedCsvRows.slice(0, 20).map((row, idx) => (
                          <TableRow key={`${row.email}-${idx}`}>
                            <TableCell className="py-2 pl-3 text-xs font-medium">
                              {row.fullName}
                            </TableCell>
                            <TableCell className="text-muted-foreground py-2 text-xs">
                              {row.nim || '-'}
                            </TableCell>
                            <TableCell className="text-muted-foreground py-2 text-xs">
                              {row.email}
                            </TableCell>
                            <TableCell className="py-2 pr-3 text-xs">
                              {ROLE_LABELS[row.role]}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setImportOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={importing || parsedCsvRows.length === 0}
              >
                {importing && <Loader2 className="animate-spin" />}
                Import {parsedCsvRows.length > 0 ? `${parsedCsvRows.length} ` : ''}
                Anggota
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 3: RESET / GANTI PASSWORD ANGGOTA OLEH ADMIN */}
      <Dialog
        open={Boolean(passwordTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setPasswordTarget(null)
            setResetPasswordValue('')
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ganti Password Anggota</DialogTitle>
            <DialogDescription>
              Tetapkan password baru untuk akun{' '}
              <strong className="text-foreground font-medium">
                {passwordTarget?.full_name || passwordTarget?.email}
              </strong>{' '}
              ({passwordTarget?.email}).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleResetMemberPassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="admin-reset-pass">Password Baru</Label>
              <Input
                id="admin-reset-pass"
                type="text"
                required
                minLength={6}
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="Minimal 6 karakter"
              />
              <p className="text-muted-foreground text-xs">
                Bagikan password baru ini kepada anggota yang bersangkutan agar
                dapat login kembali.
              </p>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPasswordTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={resettingPassword}>
                {resettingPassword && <Loader2 className="animate-spin" />}
                Simpan Password Baru
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIALOG 4: KONFIRMASI HAPUS ANGGOTA */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Akun Anggota?</DialogTitle>
            <DialogDescription>
              Akun{' '}
              <strong className="text-foreground font-medium">
                {deleteTarget?.full_name || deleteTarget?.email}
              </strong>{' '}
              akan dihapus dari Master Anggota dan tidak dapat digunakan untuk
              login kembali.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting && <Loader2 className="animate-spin" />}
              Hapus Permanen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
