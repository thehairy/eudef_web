<script lang="ts">
/* SkillsConfiguration des Clients ist global: nur einmal je geladener Seite einrichten */
let configured: Promise<unknown> | null = null
</script>

<script setup lang="ts">
/*
 * 05.2 › Lernansicht: die offizielle „Skills Display“ des LMS (skills-client-js) für das eigene, verknüpfte Konto.
 * Lernen, Quizze, Videos und Selbstmeldungen laufen darin direkt im LMS; das Token holt das Portal
 * (/api/account/skilltree/token), darum ist keine eigene Anmeldung im LMS nötig. Ein Reiter je Projekt.
 */
const { data, pending } = useFetch('/api/account/skilltree/display', { lazy: true, server: false })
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

const host = ref<HTMLElement | null>(null)
const failed = ref<string | null>(null)
let display: { destroy: () => void } | null = null
const tokenUrl = (project: string) => `/api/account/skilltree/token?project=${encodeURIComponent(project)}`

let seq = 0
async function mount() {
  const run = ++seq
  display?.destroy()
  display = null
  failed.value = null
  const url = st.value?.url
  const project = active.value
  if (!import.meta.client || !host.value || !url || !project) return
  try {
    const { SkillsConfiguration, SkillsDisplayJS } = await import('@skilltree/skills-client-js')
    // Ohne die globale Einrichtung gilt der Client als abgeschaltet. Sie gilt einmal je Seite; jede Lernansicht
    // bringt Projekt und Token-Adresse aber selbst mit, darum reicht das erste Projekt.
    configured ??= SkillsConfiguration.configure({ serviceUrl: url, projectId: project, authenticator: tokenUrl(project) }) ?? Promise.resolve()
    await configured
    // inzwischen anderes Projekt gewählt oder Seite verlassen
    if (run !== seq || !host.value) return
    host.value.replaceChildren()
    const d = new SkillsDisplayJS({
      options: {
        serviceUrl: url,
        projectId: project,
        authenticator: tokenUrl(project),
        // Die Lernansicht hat eigene Zurück-Knöpfe; den Verlauf des Portals lässt sie in Ruhe
        updateHistory: false,
        internalBackButton: true,
      },
      theme: THEME,
    })
    d.attachTo(host.value)
    display = d
  }
  catch (e) {
    console.error('[skilltree] Lernansicht', e)
    failed.value = 'Die Lernansicht ließ sich nicht laden.'
  }
}

watch([active, host, () => st.value?.url], () => {
  void mount()
})
onBeforeUnmount(() => {
  seq++
  display?.destroy()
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
        Konto verknüpfen →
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
      <div
        ref="host"
        class="min-h-[600px] w-full overflow-hidden rounded-md border border-line bg-surface-200"
        data-testid="skilltree-display-host"
      />
    </template>
  </div>
</template>
