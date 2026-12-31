export const SISU_APP_IOS_URL =
  'https://apps.apple.com/br/app/passei-no-sisu-nota-de-corte/id6846774705'

export const SISU_APP_ANDROID_URL =
  'https://play.google.com/store/apps/details?id=com.xtri.sisu'

type AppStore = 'ios' | 'android'
type AppStorePosition = 'hero' | 'banner' | 'footer'

type GtagFn = (command: 'event', name: string, params: Record<string, string>) => void

export function trackAppStoreClick(store: AppStore, position: AppStorePosition): void {
  if (typeof window === 'undefined') return
  const { gtag } = window as unknown as { gtag?: GtagFn }
  if (typeof gtag !== 'function') return
  try {
    gtag('event', 'app_store_click', {
      app: 'xtri_sisu',
      store,
      position,
    })
  } catch {
    // analytics must never block navigation
  }
}
