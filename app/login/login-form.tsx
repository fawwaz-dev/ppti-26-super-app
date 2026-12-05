'use client'

import { useActionState } from 'react'
import { Command, Loader2 } from 'lucide-react'
import { signInAction, type AuthActionState } from '@/app/actions/auth'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const initialState: AuthActionState = {}

export function LoginForm() {
  const [signInState, signInFormAction, signInPending] = useActionState(
    signInAction,
    initialState
  )

  return (
    <div className="flex w-full max-w-[24rem] flex-col gap-6">
      <div className="flex items-center gap-2.5 self-center text-sm font-semibold tracking-[-0.015em]">
        <div className="bg-primary text-primary-foreground flex size-6 items-center justify-center rounded-md">
          <Command className="size-3.5" />
        </div>
        <span>PPTI 26</span>
      </div>

      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl leading-tight font-semibold tracking-[-0.02em]">
            Masuk ke PPTI 26
          </CardTitle>
          <CardDescription>
            Masukkan email dan password anggota kelas Anda
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form action={signInFormAction} className="grid gap-5">
            {signInState.error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm leading-snug text-destructive">
                {signInState.error}
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="signin-email">Email</Label>
              <Input
                id="signin-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="nama@email.com"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="signin-password">Password</Label>
              <Input
                id="signin-password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
              />
            </div>

            <Button type="submit" className="w-full" disabled={signInPending}>
              {signInPending && <Loader2 className="animate-spin" />}
              Masuk
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
