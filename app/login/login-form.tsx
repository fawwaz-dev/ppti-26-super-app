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
            Masukkan username dan password akun kelas Anda
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form action={signInFormAction} className="grid gap-5">
            {signInState.error && (
              <div className="border-destructive/30 bg-destructive/10 text-destructive rounded-md border px-3.5 py-2.5 text-sm leading-snug">
                {signInState.error}
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="signin-username">Username</Label>
              <Input
                id="signin-username"
                name="username"
                type="text"
                required
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="username"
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
