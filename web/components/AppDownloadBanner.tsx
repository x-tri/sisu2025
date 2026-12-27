'use client'

import {
  SISU_APP_ANDROID_URL,
  SISU_APP_IOS_URL,
  trackAppStoreClick,
} from '@/lib/app-stores'
import styles from './AppDownloadBanner.module.css'

interface AppDownloadBannerProps {
  variant: 'hero' | 'showcase'
}

function AppleIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  )
}

function AndroidIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M17.523 15.341a.88.88 0 1 1 0-1.76.88.88 0 0 1 0 1.76m-11.046 0a.88.88 0 1 1 0-1.76.88.88 0 0 1 0 1.76m11.405-6.02 1.997-3.459a.416.416 0 0 0-.152-.567.416.416 0 0 0-.568.152L17.136 8.95a11.9 11.9 0 0 0-5.136-1.14 11.9 11.9 0 0 0-5.136 1.14L4.841 5.447a.416.416 0 0 0-.568-.152.416.416 0 0 0-.152.567l1.997 3.459C2.688 11.186.343 14.658 0 18.761h24c-.343-4.103-2.688-7.575-6.118-9.44" />
    </svg>
  )
}

export default function AppDownloadBanner({ variant }: AppDownloadBannerProps) {
  if (variant === 'hero') {
    return (
      <div className={styles.heroStrip} aria-label="Baixar o app oficial XTRI SISU">
        <div className={styles.heroIdentity}>
          <img
            src="/app-sisu-icon.png"
            alt=""
            width={40}
            height={40}
            className={styles.heroIcon}
          />
          <div className={styles.heroMeta}>
            <strong>App oficial XTRI SISU</strong>
            <span>Grátis para iOS e Android</span>
          </div>
        </div>
        <div className={styles.heroActions}>
          <a
            href={SISU_APP_IOS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.heroButton}
            aria-label="Baixar app Passei no SISU na App Store para iPhone e iPad"
            onClick={() => trackAppStoreClick('ios', 'hero')}
          >
            <AppleIcon size={16} />
            <span>App Store</span>
          </a>
          <a
            href={SISU_APP_ANDROID_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.heroButton}
            aria-label="Baixar app Passei no SISU no Google Play para Android"
            onClick={() => trackAppStoreClick('android', 'hero')}
          >
            <span className={styles.androidTint}>
              <AndroidIcon size={16} />
            </span>
            <span>Google Play</span>
          </a>
        </div>
      </div>
    )
  }

  return (
    <div id="baixar-app" className={styles.showcase}>
      <img
        src="/app-sisu-icon.png"
        alt="Ícone do aplicativo Passei no SISU"
        width={88}
        height={88}
        className={styles.showcaseIcon}
      />
      <div className={styles.copy}>
        <p className={styles.kicker}>APP OFICIAL · IOS E ANDROID · GRÁTIS</p>
        <h2 id="baixar-app-title" className={styles.title}>
          LEVE O SIMULADOR SISU <span>NO BOLSO</span>
        </h2>
        <p className={styles.subtitle}>
          Calcule sua nota ponderada no celular, compare dois cursos lado a lado, salve favoritos
          e acompanhe o histórico de cortes sem cadastro.
        </p>
        <div className={styles.chips}>
          <span>Pesos oficiais por curso</span>
          <span>Ampla e cotas</span>
          <span>Notas salvas no aparelho</span>
        </div>
      </div>
      <div className={styles.actions}>
        <a
          href={SISU_APP_IOS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.storeButton}
          aria-label="Baixar app Passei no SISU na App Store para iPhone e iPad"
          onClick={() => trackAppStoreClick('ios', 'banner')}
        >
          <AppleIcon size={24} />
          <span className={styles.storeText}>
            <small>Baixar na</small>
            <strong>App Store</strong>
          </span>
        </a>
        <a
          href={SISU_APP_ANDROID_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.storeButton}
          aria-label="Baixar app Passei no SISU no Google Play para Android"
          onClick={() => trackAppStoreClick('android', 'banner')}
        >
          <span className={styles.androidTint}>
            <AndroidIcon size={24} />
          </span>
          <span className={styles.storeText}>
            <small>Disponível no</small>
            <strong>Google Play</strong>
          </span>
        </a>
      </div>
    </div>
  )
}
