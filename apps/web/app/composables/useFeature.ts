import type { FeatureKey } from '@eudef/domain'

/*
 * 07 Feature-Schalter im Browser: Sieht die angemeldete Person den Schalter (useFeature) und trägt er gerade „BETA“
 * (useFeatureBeta)? Kommt mit /api/auth/me, also ohne eigene Abfrage; eine Umstellung sieht die Person beim nächsten
 * Laden der Seite. Nur zum Ausblenden: der Server prüft selbst (featureEnabled).
 */
function features() {
  const { me } = useAuth()
  return computed(() => (me.value && 'features' in me.value ? me.value.features : null))
}

export function useFeature(key: FeatureKey) {
  const f = features()
  return computed(() => !!f.value?.on.includes(key))
}

export function useFeatureBeta(key: FeatureKey) {
  const f = features()
  return computed(() => !!f.value?.beta.includes(key))
}
