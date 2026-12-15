import { VEHICLE_KINDS, vehicleKindName, type VehicleKindView } from '@eudef/domain'

const FALLBACK: VehicleKindView[] = Object.entries(VEHICLE_KINDS).map(([key, name]) => ({ key, name, image: null }))

/**
 * Gepflegte Fahrzeugarten (Katalog › Fahrzeuge › Fahrzeugarten): Namen, Reihenfolge und Platzhalterbild. Einmal je
 * Seite geladen (gemeinsamer Schlüssel); solange nichts da ist, gelten die eingebauten Arten.
 */
export function useVehicleKinds() {
  const { data, refresh } = useFetch<{ kinds: VehicleKindView[], canEdit: boolean }>('/api/catalog/vehicle-kinds', { key: 'vehicle-kinds', dedupe: 'defer' })
  const kinds = computed(() => data.value?.kinds ?? FALLBACK)
  return {
    kinds,
    canEdit: computed(() => data.value?.canEdit ?? false),
    refresh,
    name: (key: string) => vehicleKindName(key, kinds.value),
    image: (key: string) => kinds.value.find(k => k.key === key)?.image ?? null,
  }
}
