import { decryptSecret, encryptSecret, hasSecretKey, tryDecryptSecret } from '../lib/secret-box'

/** Schlüssel aus NUXT_SECRET_KEY (siehe nuxt.config.ts) */
export function useSecretKey(): string {
  return String(useRuntimeConfig().secretKey ?? '')
}

export const secrets = {
  available: () => hasSecretKey(useSecretKey()),
  encrypt: (plain: string) => encryptSecret(useSecretKey(), plain),
  decrypt: (box: string) => decryptSecret(useSecretKey(), box),
  tryDecrypt: (box: string | null | undefined, label: string) => tryDecryptSecret(useSecretKey(), box, label),
}
