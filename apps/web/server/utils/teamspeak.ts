import type { TsEnvDefaults } from '../lib/teamspeak/config'

/**
 * Vorbelegung des TeamSpeak-Abgleichs aus NUXT_TEAMSPEAK_*. Ohne eigene Angabe kommen Adresse und Server-Port aus
 * der öffentlichen TS-Adresse (NUXT_PUBLIC_TEAMSPEAK_ADDRESS, z. B. ts42.nitrado.net:12950).
 */
export function useTsEnv(): TsEnvDefaults {
  const { teamspeak, public: pub, secretKey } = useRuntimeConfig()
  const [pubHost = '', pubPort = ''] = String(pub.teamspeakAddress ?? '').split(':')
  return {
    host: String(teamspeak.host || pubHost),
    queryPort: Number(teamspeak.queryPort) || 10011,
    serverPort: Number(teamspeak.serverPort) || Number(pubPort) || 9987,
    queryUser: String(teamspeak.queryUser ?? ''),
    queryPassword: String(teamspeak.queryPassword ?? ''),
    nickname: String(teamspeak.nickname || 'EUDEF-Portal'),
    secretKey: String(secretKey ?? ''),
  }
}
