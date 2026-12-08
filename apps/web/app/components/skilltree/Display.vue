<script lang="ts">
/* SkillsConfiguration des Clients ist global: nur einmal je geladener Seite einrichten */
let configured: Promise<unknown> | null = null
</script>

<script setup lang="ts">
/*
 * 05.2 Skilltree (Hauptansicht): die offizielle „Skills Display“ des LMS (skills-client-js) für das eigene, verknüpfte Konto.
 * Lernen, Quizze, Videos und Selbstmeldungen laufen darin direkt im LMS; das Token holt das Portal
 * (/api/account/skilltree/token), darum ist keine eigene Anmeldung im LMS nötig. Ein Reiter je Projekt.
 * Meldet die hinterlegte LMS-Adresse nach oben (Knopf „Skilltree öffnen“ der Seite).
 */
const emit = defineEmits<{ url: [string] }>()
const { data, pending } = useFetch('/api/account/skilltree/display', { lazy: true, server: false })
watch(() => data.value?.url, u => void (u && emit('url', u)), { immediate: true })
const st = computed(() => (data.value?.enabled ? data.value : null))
const projects = computed(() => st.value?.projects ?? [])
const active = ref('')
watch(projects, (ps) => {
  if (!ps.some(p => p.projectId === active.value)) active.value = ps[0]?.projectId ?? ''
}, { immediate: true })
const tabs = computed(() => projects.value.map(p => ({ key: p.projectId, label: p.name })))

/* Farben des Portals (ui-tokens) für die eingebettete Ansicht */
const THEME = {
  backgroundColor: '#161920',
  textPrimaryColor: '#e8eaed',
  textSecondaryColor: '#9aa3b2',
  pageTitleTextColor: '#e8eaed',
  tiles: { backgroundColor: '#12151b', borderColor: '#262b36' },
  progressIndicators: { beforeTodayColor: '#4a86c5', earnedTodayColor: '#8db8e8', completeColor: '#7fd1ae', incompleteColor: '#262b36' },
  disableSkillTreeBrand: true,
}

/*
 * Je Projekt eine eigene Einbettung, die beim Reiterwechsel stehen bleibt (kein Neuaufbau). Sichtbar wird sie erst,
 * wenn sie fertig aufgebaut ist: Der Client setzt die Höhe des Containers, sobald die Ansicht im iFrame rendert, und
 * passt sie an, bis alles geladen ist. Steht die Höhe 600 ms still, blenden wir ein; spätestens nach 10 s.
 */
interface Mounted { display: { destroy: () => void } | null, observer: ResizeObserver | null, timer: ReturnType<typeof setTimeout> | null, fallback: ReturnType<typeof setTimeout> | null }
const visited = ref<string[]>([])
const ready = ref<Record<string, boolean>>({})
const failed = ref<string | null>(null)
const mounted = new Map<string, Mounted>()
const SETTLE_MS = 600
const FALLBACK_MS = 10_000
const tokenUrl = (project: string) => `/api/account/skilltree/token?project=${encodeURIComponent(project)}`

watch(active, (id) => {
  if (id && !visited.value.includes(id)) visited.value.push(id)
}, { immediate: true })

function markReady(id: string) {
  const m = mounted.get(id)
  if (m?.timer) clearTimeout(m.timer)
  if (m?.fallback) clearTimeout(m.fallback)
  m?.observer?.disconnect()
  if (m) Object.assign(m, { observer: null, timer: null, fallback: null })
  ready.value = { ...ready.value, [id]: true }
}

async function mount(id: string, el: HTMLElement) {
  const url = st.value?.url
  if (!import.meta.client || !url || mounted.has(id)) return
  const m: Mounted = { display: null, observer: null, timer: null, fallback: null }
  mounted.set(id, m)
  try {
    const { SkillsConfiguration, SkillsDisplayJS } = await import('@skilltree/skills-client-js')
    // Ohne die globale Einrichtung gilt der Client als abgeschaltet. Sie gilt einmal je Seite; jede Lernansicht
    // bringt Projekt und Token-Adresse aber selbst mit, darum reicht das erste Projekt.
    configured ??= SkillsConfiguration.configure({ serviceUrl: url, projectId: id, authenticator: tokenUrl(id) }) ?? Promise.resolve()
    await configured
    if (mounted.get(id) !== m) return
    // Höhe beobachten: jede Änderung schiebt das Einblenden hinaus, bis sie zur Ruhe kommt
    m.observer = new ResizeObserver(() => {
      if (el.offsetHeight < 50) return
      if (m.timer) clearTimeout(m.timer)
      m.timer = setTimeout(() => markReady(id), SETTLE_MS)
    })
    m.observer.observe(el)
    m.fallback = setTimeout(() => markReady(id), FALLBACK_MS)
    const d = new SkillsDisplayJS({
      options: {
        serviceUrl: url,
        projectId: id,
        authenticator: tokenUrl(id),
        // Die Lernansicht hat eigene Zurück-Knöpfe; den Verlauf des Portals lässt sie in Ruhe
        updateHistory: false,
        internalBackButton: true,
      },
      theme: THEME,
    })
    d.attachTo(el)
    m.display = d
  }
  catch (e) {
    console.error('[skilltree] Lernansicht', e)
    failed.value = 'Die Lernansicht ließ sich nicht laden.'
    markReady(id)
  }
}

/** Funktions-Ref je Projekt: einbetten, sobald der Container im DOM ist */
function hostRef(id: string) {
  return (el: unknown) => {
    if (el instanceof HTMLElement) void mount(id, el)
  }
}

onBeforeUnmount(() => {
  for (const [id, m] of mounted) {
    m.display?.destroy()
    m.observer?.disconnect()
    if (m.timer) clearTimeout(m.timer)
    if (m.fallback) clearTimeout(m.fallback)
    mounted.delete(id)
  }
})
</script>

<template>
  <div
    class="flex flex-col gap-4"
    data-testid="skilltree-display"
  >
    <p
      v-if="pending && !data"
      class="m-0 text-[14px] text-ink-muted"
    >
      Lernansicht wird geladen …
    </p>
    <EuNotice
      v-else-if="!st"
      variant="info"
    >
      Die Skilltree-Anbindung ist im Portal noch nicht eingerichtet.
    </EuNotice>
    <div
      v-else-if="st.state !== 'linked'"
      class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface-200 px-5 py-4"
      data-testid="skilltree-display-unlinked"
    >
      <p class="m-0 text-[14px] text-ink-soft">
        <template v-if="st.state === 'pending'">
          Deine Verknüpfung mit dem Skilltree wartet noch auf die Bestätigung durch einen Ausbilder.
        </template>
        <template v-else>
          Verknüpfe dein Skilltree-Konto, dann lernst du hier direkt im Portal – ohne eigene Anmeldung im Skilltree.
        </template>
      </p>
      <EuButton
        v-if="st.state === 'none'"
        size="s"
        variant="primary"
        to="/portal/konto"
      >
        Konto verknüpfen <EuGlyph name="arrow-right" />
      </EuButton>
    </div>
    <template v-else>
      <EuTabs
        v-if="tabs.length > 1"
        v-model="active"
        :items="tabs"
        label="Skilltree-Projekte"
        testid-prefix="skilltree-display-tab-"
      />
      <EuNotice
        v-if="failed"
        variant="warn"
      >
        {{ failed }}
      </EuNotice>
      <div class="relative min-h-[600px] w-full overflow-hidden rounded-md border border-line bg-surface-200">
        <div
          v-for="id in visited"
          v-show="id === active"
          :key="id"
          :ref="hostRef(id)"
          class="w-full transition-opacity duration-300"
          :class="ready[id] ? 'opacity-100' : 'opacity-0'"
          data-testid="skilltree-display-host"
          :data-project="id"
          :data-ready="ready[id] ? 'true' : 'false'"
        />
        <div
          v-if="!ready[active]"
          class="absolute inset-0 flex flex-col gap-4 p-6"
          aria-live="polite"
          data-testid="skilltree-display-loading"
        >
          <span class="text-[13px] text-ink-muted">Lernansicht wird geladen …</span>
          <div class="grid animate-pulse grid-cols-3 gap-4">
            <div class="h-40 rounded-md bg-surface-100" />
            <div class="h-40 rounded-md bg-surface-100" />
            <div class="h-40 rounded-md bg-surface-100" />
          </div>
          <div class="h-14 animate-pulse rounded-md bg-surface-100" />
          <div class="h-48 animate-pulse rounded-md bg-surface-100" />
        </div>
      </div>
    </template>
  </div>
</template>
