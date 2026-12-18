'use client'

import { useMemo, useState } from 'react'
import { Download, Search, Loader2, KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import {
  updateMemberRoleAction,
  resetMemberPasswordAction,
} from '@/app/actions/admin'
import type { Profile, UserRole } from '@/lib/types'
import { formatProfileHandle } from '@/lib/username-auth'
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

export function MemberMasterSection({
  adminId,
  members,
}: MemberMasterSectionProps) {
  const [query, setQuery] = useState('')

  // Reset Password Modal
  const [passwordTarget, setPasswordTarget] = useState<Profile | null>(null)
  const [resetPasswordValue, setResetPasswordValue] = useState('')
  const [resettingPassword, setResettingPassword] = useState(false)

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return members
    return members.filter((m) => {
      const handle = formatProfileHandle(m).toLowerCase()
      return (
        (m.full_name ?? '').toLowerCase().includes(q) ||
        handle.includes(q) ||
        m.role.toLowerCase().includes(q)
      )
    })
  }, [members, query])

  function notify(res: { error?: string; success?: string }) {
    if (res.error) toast.error(res.error)
    else if (res.success) toast.success(res.success)
  }

  function handleExportMembersCsv() {
    const headers = ['nama_lengkap', 'username', 'role', 'tanggal_dibuat']
    const rows = members.map((m) => [
      `"${(m.full_name ?? '').replace(/"/g, '""')}"`,
      `"${formatProfileHandle(m).replace(/"/g, '""')}"`,
      m.role,
      formatDateId(m.created_at),
    ])
    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'anggota-ppti26.csv'
    link.click()
    URL.revokeObjectURL(url)
    toast.success(`Berhasil mengekspor ${members.length} anggota ke CSV`)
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
      {/* Toolbar: Pencarian & Export CSV (Tanpa Tambah/Import/Hapus User) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau @username..."
            className="h-9 pl-9"
          />
        </div>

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
      </div>

      {/* Tabel Anggota Tetap PPTI 26 */}
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Nama Lengkap</TableHead>
              <TableHead>Username</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead className="w-24 pr-5 text-right">Password</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredMembers.map((m) => {
              const isSelf = m.id === adminId
              const handle = formatProfileHandle(m)

              return (
                <TableRow key={m.id}>
                  <TableCell className="pl-5">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-8 border">
                        <AvatarFallback>
                          {getInitials(m.full_name || handle)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="font-medium">
                        {m.full_name || handle}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground font-mono text-xs">
                    {handle}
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
                  </TableCell>
                </TableRow>
              )
            })}

            {filteredMembers.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-muted-foreground py-12 text-center text-sm"
                >
                  Tidak ada anggota yang sesuai dengan pencarian.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* DIALOG RESET / GANTI PASSWORD ANGGOTA OLEH ADMIN */}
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
                {passwordTarget?.full_name || ''}
              </strong>{' '}
              ({passwordTarget ? formatProfileHandle(passwordTarget) : ''}).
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
    </div>
  )
}
