'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { track } from '@/lib/track'

let lastPath: string | null = null

export default function PageViewTracker() {
  const pathname = usePathname()
  useEffect(() => {
    if (lastPath === pathname) return
    lastPath = pathname
    track('page_view')
  }, [pathname])
  return null
}
