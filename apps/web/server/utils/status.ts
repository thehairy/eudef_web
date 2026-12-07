import type { StatusEnv } from '../lib/status/settings'

/** Vorbelegung des Serverstatus: Gameserver aus NUXT_PUBLIC_GAMESERVER_ADDRESS, Skilltree aus NUXT_PUBLIC_SKILLTREE_URL */
export function useStatusEnv(): StatusEnv {
  const { public: pub } = useRuntimeConfig()
  return { gameserverAddress: String(pub.gameserverAddress ?? ''), skilltreeUrl: String(pub.skilltreeUrl ?? '') }
}
