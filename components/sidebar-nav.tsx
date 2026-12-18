'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Home,
  Wallet,
  CheckSquare,
  Upload,
  FileSpreadsheet,
  ShieldAlert,
  LogOut,
  Loader2,
  Command,
  CalendarRange,
  ListTodo,
  BookOpen,
  Clock,
  PanelLeft,
  MoreVertical,
  KeyRound,
  Eye,
  EyeOff,
  ChevronRight,
} from 'lucide-react'
import { toast } from 'sonner'
import { changeOwnPasswordAction, signOutAction } from '@/app/actions/auth'
import { createClient } from '@/lib/supabase/client'
import type { Profile } from '@/lib/types'
import { formatProfileHandle } from '@/lib/username-auth'
import {
  cn,
  getInitials,
  isBillableRole,
  isStaffRole,
  ROLE_LABELS,
} from '@/lib/utils'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'
import { HeaderClock } from './header-clock'
import { ThemeToggle } from './theme-toggle'

export interface SidebarDataProps {
  profile: Profile
  classNameTitle: string
  activeCawu?: number
  pendingAdminCount: number
  pendingTaskCount?: number
}

interface RouteMeta {
  group: string
  title: string
}

const ROUTE_META: Record<string, RouteMeta> = {
  '/': { group: 'Utama', title: 'Beranda' },
  '/waktu': { group: 'Utama', title: 'Waktu Sekarang' },
  '/kalender': { group: 'Akademik', title: 'Kalender Pendidikan PPTI 26' },
  '/tugas': { group: 'Akademik', title: 'Tugas & Reminder' },
  '/kurikulum': { group: 'Akademik', title: 'Catatan Kurikulum' },
  '/kas': { group: 'Keuangan Kas', title: 'Buku Kas & Anggaran' },
  '/iuran': { group: 'Keuangan Kas', title: 'Ceklis Iuran' },
  '/bayar': { group: 'Keuangan Kas', title: 'Bayar Kas' },
  '/pengajuan': { group: 'Keuangan Kas', title: 'Pengajuan Dana' },
  '/admin': { group: 'Pengurus', title: 'Panel Pengurus' },
}

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname === '/') return ROUTE_META['/']
  const found = Object.entries(ROUTE_META).find(
    ([route]) => route !== '/' && pathname.startsWith(route)
  )
  return found?.[1] ?? { group: 'PPTI 26', title: 'Halaman' }
}

interface NavItemDef {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  badge?: number
  exact?: boolean
}

export function SidebarContentList({
  profile,
  classNameTitle,
  activeCawu = 1,
  pendingAdminCount,
  pendingTaskCount = 0,
  onNavigate,
}: SidebarDataProps & { onNavigate?: () => void }) {
  const pathname = usePathname()
  const router = useRouter()
  const [signingOut, startSignOut] = useTransition()

  const [passwordOpen, setPasswordOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)

  function resetPasswordForm() {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setShowPasswords(false)
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault()
    if (newPassword.length < 6) {
      toast.error('Password baru minimal 6 karakter.')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('Konfirmasi password baru tidak cocok.')
      return
    }

    setSavingPassword(true)
    try {
      const res = await changeOwnPasswordAction({
        currentPassword,
        newPassword,
      })
      if (res.error) {
        toast.error(res.error)
      } else if (res.success) {
        toast.success(res.success)
        resetPasswordForm()
        setPasswordOpen(false)
      }
    } finally {
      setSavingPassword(false)
    }
  }

  function handleSignOut() {
    startSignOut(async () => {
      try {
        const supabase = createClient()
        await supabase.auth.signOut()
      } catch {
        // ignore client signout error and let server action clear cookies
      }
      await signOutAction()
      router.replace('/login')
      router.refresh()
    })
  }

  const isBillable = isBillableRole(profile.role)

  const navGroups: { label: string; items: NavItemDef[] }[] = [
    {
      label: 'Utama',
      items: [
        {
          href: '/',
          label: 'Beranda',
          icon: Home,
          exact: true,
        },
        {
          href: '/waktu',
          label: 'Waktu Sekarang',
          icon: Clock,
        },
      ],
    },
    {
      label: 'Akademik',
      items: [
        {
          href: '/kalender',
          label: 'Kalender Pendidikan',
          icon: CalendarRange,
        },
        {
          href: '/tugas',
          label: 'Tugas & Reminder',
          icon: ListTodo,
          badge: pendingTaskCount,
        },
        {
          href: '/kurikulum',
          label: 'Catatan Kurikulum',
          icon: BookOpen,
        },
      ],
    },
    {
      label: 'Keuangan Kas',
      items: [
        {
          href: '/kas',
          label: 'Buku Kas',
          icon: Wallet,
        },
        {
          href: '/iuran',
          label: 'Ceklis Iuran',
          icon: CheckSquare,
        },
        ...(isBillable
          ? [
              {
                href: '/bayar',
                label: 'Bayar Kas',
                icon: Upload,
              },
            ]
          : []),
        {
          href: '/pengajuan',
          label: 'Pengajuan Dana',
          icon: FileSpreadsheet,
        },
      ],
    },
    ...(isStaffRole(profile.role)
      ? [
          {
            label: 'Pengurus',
            items: [
              {
                href: '/admin',
                label:
                  profile.role === 'admin'
                    ? 'Panel Admin & Kas'
                    : 'Panel Bendahara',
                icon: ShieldAlert,
                badge: pendingAdminCount,
              },
            ],
          },
        ]
      : []),
  ]

  return (
    <div className="bg-sidebar text-sidebar-foreground flex h-full flex-col">
      {/* Brand Identity Header (shadcn/ui sidebar-07 style) */}
      <div className="flex h-14 shrink-0 items-center px-4">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="bg-foreground text-background flex size-7 shrink-0 items-center justify-center rounded-lg">
            <Command className="size-4" />
          </div>
          <div className="grid leading-tight">
            <span className="truncate text-sm font-semibold tracking-[-0.015em]">
              {classNameTitle}
            </span>
            <span className="text-muted-foreground truncate text-[11px]">
              Super App &bull; Cawu {activeCawu}
            </span>
          </div>
        </Link>
      </div>

      {/* 4-Group Structured Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="text-muted-foreground px-2.5 pb-1 text-xs font-medium">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon
              const active = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href)

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    'flex h-8.5 items-center justify-between rounded-md px-2.5 text-sm transition-colors',
                    active
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                      : 'text-muted-foreground font-normal hover:bg-sidebar-accent/70 hover:text-sidebar-foreground'
                  )}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="size-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <Badge
                      variant="secondary"
                      className="h-5 px-1.5 text-xs font-medium tabular-nums"
                    >
                      {item.badge}
                    </Badge>
                  )}
                </Link>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Account Footer */}
      <div className="border-sidebar-border/60 shrink-0 border-t p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground flex w-full cursor-pointer items-center gap-2.5 rounded-lg p-2 text-left text-sm transition-colors"
            >
              <Avatar className="size-8 rounded-lg border">
                <AvatarFallback className="rounded-lg text-xs font-medium">
                  {getInitials(profile.full_name || profile.email)}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left leading-snug">
                <span className="truncate text-sm font-medium">
                  {profile.full_name || profile.email}
                </span>
                <span className="text-muted-foreground truncate text-xs font-normal">
                  {ROLE_LABELS[profile.role] || 'Anggota'}
                </span>
              </div>
              <MoreVertical className="text-muted-foreground ml-auto size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            side="top"
            className="w-56 rounded-lg"
          >
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col gap-1">
                <p className="text-sm leading-none font-medium">
                  {profile.full_name || 'Anggota'}
                </p>
                <p className="text-muted-foreground font-mono text-xs leading-none">
                  {formatProfileHandle(profile)}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                resetPasswordForm()
                setPasswordOpen(true)
              }}
            >
              <KeyRound className="size-4" />
              <span>Ganti password</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={signingOut}
              onSelect={(e) => {
                e.preventDefault()
                handleSignOut()
              }}
              className="text-destructive focus:text-destructive"
            >
              {signingOut ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <LogOut className="size-4" />
              )}
              <span>{signingOut ? 'Mengeluarkan...' : 'Keluar dari akun'}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Dialog Ganti Password Pengguna */}
      <Dialog
        open={passwordOpen}
        onOpenChange={(open) => {
          setPasswordOpen(open)
          if (!open) resetPasswordForm()
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ganti Password Akun</DialogTitle>
            <DialogDescription>
              Masukkan password saat ini lalu buat password baru minimal 6
              karakter.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="curr-pass">Password Saat Ini</Label>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="text-muted-foreground hover:text-foreground inline-flex cursor-pointer items-center gap-1 text-xs"
                >
                  {showPasswords ? (
                    <>
                      <EyeOff className="size-3.5" />
                      Sembunyikan
                    </>
                  ) : (
                    <>
                      <Eye className="size-3.5" />
                      Tampilkan
                    </>
                  )}
                </button>
              </div>
              <Input
                id="curr-pass"
                type={showPasswords ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan password lama"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-pass">Password Baru</Label>
              <Input
                id="new-pass"
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="conf-pass">Konfirmasi Password Baru</Label>
              <Input
                id="conf-pass"
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setPasswordOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={savingPassword}>
                {savingPassword && <Loader2 className="animate-spin" />}
                Simpan Password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function AppShellFrame({
  sidebarSlot,
  children,
}: {
  sidebarSlot: React.ReactNode
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const [desktopCollapsed, setDesktopCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const currentMeta = getRouteMeta(pathname)

  return (
    <div className="bg-sidebar flex min-h-svh w-full">
      {!desktopCollapsed && (
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-0 h-svh">{sidebarSlot}</div>
        </aside>
      )}

      <div className="bg-background relative flex min-w-0 flex-1 flex-col lg:m-2 lg:rounded-xl lg:border lg:shadow-xs">
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-1.5 size-8 lg:hidden"
                >
                  <PanelLeft className="size-4" />
                  <span className="sr-only">Buka sidebar</span>
                </Button>
              </SheetTrigger>
              <SheetContent
                className="w-64 p-0"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a')) {
                    setMobileOpen(false)
                  }
                }}
              >
                <SheetTitle className="sr-only">Menu Navigasi</SheetTitle>
                {sidebarSlot}
              </SheetContent>
            </Sheet>

            <Button
              variant="ghost"
              size="icon"
              className="-ml-1.5 hidden size-8 lg:inline-flex"
              onClick={() => setDesktopCollapsed((v) => !v)}
              title="Sembunyikan / tampilkan sidebar"
            >
              <PanelLeft className="size-4" />
              <span className="sr-only">Toggle Sidebar</span>
            </Button>

            <Separator
              orientation="vertical"
              className="mx-1.5 data-[orientation=vertical]:h-4"
            />

            {/* 2-Level Breadcrumb */}
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-1.5 text-sm"
            >
              <span className="text-muted-foreground hidden sm:inline">
                {currentMeta.group}
              </span>
              <ChevronRight className="text-muted-foreground/60 hidden size-3.5 shrink-0 sm:inline" />
              <span className="text-foreground truncate font-medium">
                {currentMeta.title}
              </span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <HeaderClock />
            <ThemeToggle />
          </div>
        </header>

        <main className="flex flex-1 flex-col p-5 md:p-8">
          <div className="mx-auto w-full max-w-5xl space-y-8">{children}</div>
        </main>
      </div>
    </div>
  )
}
