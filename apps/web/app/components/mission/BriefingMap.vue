<script setup lang="ts">
/**
 * Lagekarte im Briefing (PLANOPS): Vorschaubild vom Portal, Phasen-Chips, Live-Karte im Vollbild.
 * Datenschutz: Die eingebettete PLANOPS-Ansicht lädt erst nach Klick auf „Karte laden“ (Zwei-Klick-Lösung);
 * „Für dieses Gerät merken“ legt die Zustimmung im Browser ab. Das Vorschaubild kommt vom Portal selbst.
 */
import { type BriefingMap, mapPhaseChips, parsePlanopsLink, planopsEditUrl, planopsEmbedUrl, planopsViewUrl } from '@eudef/domain'

const props = defineProps<{
  missionId: number
  map: BriefingMap
  phases: { name: string, mapPhase?: number | null }[]
  canEdit: boolean
}>()

const CONSENT_KEY = 'eudef.planops.consent'
const ref0 = computed(() => parsePlanopsLink(props.map.view))
const editRef = computed(() => (props.map.edit ? parsePlanopsLink(props.map.edit, 'edit') : null))
const chips = computed(() => mapPhaseChips(props.phases))
const phase = ref<number | null>(null)
const bust = ref(0)
const failed = ref(false)
const loaded = ref(false)

const previewSrc = computed(() => {
  const p = new URLSearchParams()
  if (phase.value !== null) p.set('phase', String(phase.value))
  if (bust.value) {
    p.set('refresh', '1')
    p.set('v', String(bust.value))
  }
  const qs = p.toString()
  return `/api/missions/${props.missionId}/map-preview${qs ? `?${qs}` : ''}`
})
watch(previewSrc, () => {
  failed.value = false
  loaded.value = false
})
function choose(p: number | null) {
  phase.value = p
}
function refresh() {
  bust.value = Date.now()
}

/* Live-Karte im Vollbild */
const open = ref(false)
const consent = ref(false)
const remember = ref(false)
onMounted(() => {
  consent.value = localStorage.getItem(CONSENT_KEY) === '1'
})
function load() {
  consent.value = true
  if (remember.value) localStorage.setItem(CONSENT_KEY, '1')
}
function forget() {
  localStorage.removeItem(CONSENT_KEY)
  consent.value = false
}
const embed = computed(() => (ref0.value ? planopsEmbedUrl(ref0.value, phase.value) : ''))
const external = computed(() => (ref0.value ? planopsViewUrl(ref0.value) : ''))
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
watch(open, (o) => {
  if (o) window.addEventListener('keydown', onKey)
  else window.removeEventListener('keydown', onKey)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <EuCard
    v-if="ref0"
    data-testid="briefing-map"
  >
    <template #head>
      <span class="flex flex-wrap items-center gap-2"><EuLabel>LAGEKARTE</EuLabel><FeatureBeta flag="briefing.tacmap" /></span>
    </template>
    <div class="flex flex-col gap-3 px-4 py-3">
      <div
        v-if="chips.length > 1"
        class="flex flex-wrap gap-1.5"
        role="group"
        aria-label="Phase der Lagekarte"
      >
        <EuButton
          v-for="c in chips"
          :key="String(c.phase)"
          size="s"
          :aria-pressed="phase === c.phase"
          data-testid="map-phase"
          @click="choose(c.phase)"
        >
          {{ c.label }}
        </EuButton>
      </div>
      <button
        type="button"
        class="relative block cursor-pointer overflow-hidden rounded-md border border-line bg-bg p-0"
        :aria-label="'Live-Karte öffnen'"
        @click="open = true"
      >
        <img
          v-if="!failed"
          :src="previewSrc"
          alt="Vorschau der Lagekarte"
          class="block aspect-square w-full object-cover"
          :class="loaded ? '' : 'animate-pulse bg-surface-300'"
          data-testid="map-preview"
          @load="loaded = true"
          @error="failed = true"
        >
        <span
          v-else
          class="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 px-4 text-center font-mono text-[11px] text-ink-dim"
          data-testid="map-preview-failed"
        >
          Vorschaubild gerade nicht verfügbar.
          <span v-if="canEdit">Alternativ den PNG-Export aus PLANOPS unten als Anlage hochladen.</span>
        </span>
        <span class="absolute right-2 bottom-2 rounded-sm bg-bg-deep/85 px-2 py-1 font-mono text-[11px] text-ink">Live-Karte öffnen <EuGlyph name="expand" /></span>
      </button>
      <div class="flex flex-wrap items-center gap-2">
        <EuButton
          size="s"
          variant="primary"
          data-testid="map-open"
          @click="open = true"
        >
          Live-Karte öffnen
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          :href="external"
          target="_blank"
          rel="noopener noreferrer"
        >
          In PLANOPS öffnen <EuGlyph name="external" />
        </EuButton>
        <template v-if="canEdit">
          <EuButton
            v-if="editRef"
            size="s"
            variant="ghost"
            :href="planopsEditUrl(editRef)"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="map-edit"
          >
            In PLANOPS bearbeiten <EuGlyph name="external" />
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            data-testid="map-refresh"
            @click="refresh"
          >
            Vorschau neu holen
          </EuButton>
        </template>
      </div>
    </div>
  </EuCard>

  <Teleport to="body">
    <div
      v-if="open && ref0"
      class="fixed inset-0 z-[90] flex flex-col bg-bg-deep"
      role="dialog"
      aria-modal="true"
      aria-label="Lagekarte"
      data-testid="map-dialog"
    >
      <div class="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <strong class="mr-2 font-display text-[18px] uppercase">Lagekarte</strong>
        <template v-if="chips.length > 1">
          <EuButton
            v-for="c in chips"
            :key="String(c.phase)"
            size="s"
            :aria-pressed="phase === c.phase"
            @click="choose(c.phase)"
          >
            {{ c.label }}
          </EuButton>
        </template>
        <span class="ml-auto flex flex-wrap gap-2">
          <EuButton
            size="s"
            variant="ghost"
            :href="external"
            target="_blank"
            rel="noopener noreferrer"
          >
            In PLANOPS öffnen <EuGlyph name="external" />
          </EuButton>
          <EuButton
            size="s"
            data-testid="map-close"
            @click="open = false"
          >
            Schließen
          </EuButton>
        </span>
      </div>
      <div class="relative min-h-0 flex-1">
        <iframe
          v-if="consent"
          :key="embed"
          :src="embed"
          title="Lagekarte aus PLANOPS"
          class="block h-full w-full border-0"
          referrerpolicy="no-referrer"
          allow="fullscreen"
          data-testid="map-frame"
        />
        <div
          v-else
          class="flex h-full items-center justify-center p-6"
        >
          <div
            class="flex max-w-lg flex-col gap-3 rounded-md border border-line bg-surface-200 p-5 text-[14px]"
            data-testid="map-consent"
          >
            <p class="m-0">
              Die Live-Karte kommt von <strong>maps.plan-ops.fr</strong>. Beim Laden erfährt PLANOPS deine IP-Adresse und setzt eigene Cookies.
            </p>
            <EuCheckLabel v-model="remember">
              Für dieses Gerät merken
            </EuCheckLabel>
            <span class="flex flex-wrap gap-2">
              <EuButton
                size="s"
                variant="primary"
                data-testid="map-consent-ok"
                @click="load"
              >
                Karte laden
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                :href="external"
                target="_blank"
                rel="noopener noreferrer"
              >
                Stattdessen in PLANOPS öffnen <EuGlyph name="external" />
              </EuButton>
            </span>
          </div>
        </div>
      </div>
      <p
        v-if="consent"
        class="m-0 flex flex-wrap items-center gap-3 border-t border-line px-4 py-2 text-[12px] text-ink-muted"
      >
        <span>Bleibt die Karte leer? Manche Browser sperren eingebettete Seiten. Dann „In PLANOPS öffnen“.</span>
        <button
          type="button"
          class="cursor-pointer border-0 bg-transparent p-0 text-[12px] text-accent-text hover:underline"
          @click="forget"
        >
          Zustimmung zurücknehmen
        </button>
      </p>
    </div>
  </Teleport>
</template>
