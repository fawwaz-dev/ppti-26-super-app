import { connection } from 'next/server'

export async function GET() {
  await connection()

  return Response.json(
    { serverTimeMs: Date.now() },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      },
    }
  )
}
