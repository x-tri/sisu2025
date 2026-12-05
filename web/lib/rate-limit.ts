const PRUNE_THRESHOLD = 5000

export function createRateLimiter(
  max: number,
  windowMs: number,
  now: () => number = Date.now,
): { hit(key: string): boolean } {
  const map = new Map<string, { count: number; resetAt: number }>()

  return {
    hit(key: string): boolean {
      const t = now()
      if (map.size > PRUNE_THRESHOLD) {
        map.forEach((v, k) => { if (v.resetAt <= t) map.delete(k) })
      }
      const entry = map.get(key)
      if (!entry || entry.resetAt <= t) {
        map.set(key, { count: 1, resetAt: t + windowMs })
        return true
      }
      entry.count += 1
      return entry.count <= max
    },
  }
}

// O IP é só chave em memória: nunca logar nem gravar.
export function clientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || headers.get('x-real-ip')?.trim() || 'unknown'
}
