import type { SkilltreeEnv } from '../lib/skilltree'

/** Adresse des Skilltree (NUXT_PUBLIC_SKILLTREE_URL) als Vorbelegung und Schlüssel für die Projekt-Secrets */
export function useSkilltreeEnv(): SkilltreeEnv {
  const { public: pub, secretKey } = useRuntimeConfig()
  return { defaultUrl: String(pub.skilltreeUrl ?? ''), secretKey: String(secretKey ?? '') }
}
