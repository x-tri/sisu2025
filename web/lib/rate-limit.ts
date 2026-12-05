// Limite em memória: o deploy é de instância única no Coolify, então um Map por
// processo basta. Com várias réplicas, cada uma contaria separado.
const MAX_KEYS = 10_000

export function createRateLimiter(
  max: number,
  windowMs: number,
  now: () => number = Date.now,
): { hit(key: string): boolean } {
  const map = new Map<string, { count: number; resetAt: number }>()

  return {
    hit(key: string): boolean {
      const t = now()
      const entry = map.get(key)
      if (!entry || entry.resetAt <= t) {
        if (!entry && map.size >= MAX_KEYS) {
          map.forEach((v, k) => { if (v.resetAt <= t) map.delete(k) })
          // Ainda cheio: descarta a chave mais antiga (ordem de inserção).
          if (map.size >= MAX_KEYS) map.delete(map.keys().next().value as string)
        }
        map.delete(key)
        map.set(key, { count: 1, resetAt: t + windowMs })
        return true
      }
      entry.count += 1
      return entry.count <= max
    },
  }
}

// O Traefik do Coolify sobrescreve X-Real-Ip com o IP do cliente e o container
// não tem porta pública, então só ele alcança o app. cf-connecting-ip é ignorado:
// o domínio não passa pela Cloudflare e o cabeçalho seria forjável. Sem X-Real-Ip,
// só o último valor de X-Forwarded-For (acrescentado pelo proxy) é confiável.
// O IP é só chave em memória: nunca logar nem gravar.
export function clientIp(headers: Headers): string {
  const real = headers.get('x-real-ip')?.trim()
  if (real) return real
  const forwarded = headers.get('x-forwarded-for')?.split(',').pop()?.trim()
  return forwarded || 'desconhecido'
}
