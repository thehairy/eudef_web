<script setup lang="ts">
/*
 * Entwicklerportal › 08 Als Mitglied ansehen (nur Superuser): Person suchen, sehen, was sie sieht (Rang, Rechte,
 * Adminpanel), und das Einsatzportal 30 Minuten lang mit ihren Rechten öffnen, nur lesend, um Meldungen wie
 * „bei mir fehlt der Knopf“ nachzustellen. Darunter das Protokoll „Zuletzt angesehen“ (alle Superuser).
 * Läuft eine Ansicht, ist das die einzige offene Seite des Entwicklerportals: Weiter ansehen oder beenden.
 */
import { VIEW_AS_END_TEXT, viewAsMinutesLeft, type ViewAsEndReason } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Als Mitglied ansehen · Entwicklerportal · EUDEF', robots: 'noindex' })

const route = useRoute()
const toast = useToast()
const { end } = useViewAs()
const { data, error } = await useFetch('/api/dev/view-as')
const active = computed(() => data.value?.active ?? null)
const expired = computed(() => route.query.abgelaufen === '1' && !active.value)

/* Personensuche: nur, wen man ansehen darf (der Server lässt andere Superuser und Entlassene weg); kurz entprellt */
/* ?q=<Rufname> füllt die Suche vor (z. B. aus 11 Im Portal › „Als … ansehen“) */
const q = ref(typeof route.query.q === 'string' ? route.query.q : '')
const query = ref(q.value.trim())
let debounce: ReturnType<typeof setTimeout> | undefined
watch(q, (v) => {
  clearTimeout(debounce)
  debounce = setTimeout(() => (query.value = v.trim()), 250)
})
const { data: found, status: searchStatus } = useFetch('/api/dev/view-as/members', {
  query: { q: query },
  server: false,
  immediate: !active.value,
  default: () => ({ members: [] }),
})
const members = computed(() => found.value.members)

/* Gewählte Person: „Was <Rufname> sieht“ */
const picked = ref<number | null>(null)
watch(members, (list) => {
  if (picked.value === null || !list.some(m => m.id === picked.value)) picked.value = list[0]?.id ?? null
})
const { data: preview, status: previewStatus, error: previewError } = useAsyncData(
  'dev-view-as-preview',
  () => (picked.value ? $fetch(`/api/dev/view-as/${picked.value}`) : Promise.resolve(null)),
  { server: false, watch: [picked] },
)

const starting = ref(false)
async function start() {
  if (!preview.value) return
  starting.value = true
  try {
    await $fetch('/api/dev/view-as/start', { method: 'POST', body: { memberId: preview.value.id } })
    // Ganz neu laden: kein Stand des Superusers bleibt im Browser, das Portal kommt mit den Rechten des Mitglieds
    window.location.assign('/portal')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    starting.value = false
  }
}

const ending = ref(false)
async function onEnd() {
  ending.value = true
  await end()
}

const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => (now.value = Date.now()), 15_000)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  clearTimeout(debounce)
})
const left = computed(() => (active.value ? viewAsMinutesLeft(active.value.until, new Date(now.value)) : 0))
const endText = (r: string | null) => (r ? VIEW_AS_END_TEXT[r as ViewAsEndReason] ?? r : '')
</script>

<template>
  <PortalPage title="Als Mitglied ansehen">
    <p
      v-if="error && !data"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <p class="m-0 max-w-[760px] text-[14px] text-ink-soft">
        Öffnet das <b class="text-ink">Einsatzportal mit den Rechten einer Person</b>: dieselben Menüs, Knöpfe, Slotfreigaben und Seiten.
        Nur lesend, damit man Meldungen wie „bei mir fehlt der Knopf“ nachstellen kann.
      </p>

      <EuNotice
        v-if="expired"
        variant="warn"
        data-testid="view-as-expired"
      >
        Die Ansicht ist nach {{ data.minutes }} Minuten abgelaufen. Du bist wieder du selbst.
      </EuNotice>

      <!-- Laufende Ansicht: nur weiter ansehen oder beenden -->
      <EuCard
        v-if="active"
        class="border-warn"
        data-testid="view-as-active"
      >
        <template #head>
          <EuLabel class="text-warn-text">
            ANSICHT LÄUFT
          </EuLabel>
        </template>
        <template #aside>
          <span class="font-mono text-[11px] text-ink-muted">noch {{ left }} min</span>
        </template>
        <div class="flex flex-col gap-3 px-5 py-4 text-[14px] text-ink-soft">
          <p class="m-0">
            Du siehst das Portal gerade als <b class="text-ink">{{ active.callsign }}</b>, seit {{ fmtWhen(active.startedAt) }}.
            Das Entwicklerportal ist so lange zu; nach dem Beenden bist du wieder du selbst.
          </p>
          <div class="flex flex-wrap gap-2">
            <EuButton
              to="/portal"
              variant="secondary"
            >
              Weiter ansehen
            </EuButton>
            <EuButton
              variant="warn"
              :disabled="ending"
              data-testid="view-as-end-page"
              @click="onEnd"
            >
              Ansicht beenden
            </EuButton>
          </div>
        </div>
      </EuCard>

      <div
        v-else
        class="grid items-start gap-4 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
      >
        <EuCard label="PERSON WÄHLEN">
          <div class="px-5 pt-4 pb-3">
            <EuInput
              v-model="q"
              type="search"
              placeholder="Rufname suchen"
              aria-label="Rufname suchen"
              class="w-full"
              data-testid="view-as-search"
            />
          </div>
          <p
            v-if="searchStatus !== 'pending' && !members.length"
            class="m-0 border-t border-line px-5 py-4 text-[14px] text-ink-muted"
          >
            Niemand gefunden.
          </p>
          <ul
            v-else
            class="m-0 flex list-none flex-col p-0"
          >
            <li
              v-for="m in members"
              :key="m.id"
            >
              <button
                type="button"
                class="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 border-0 border-t border-line bg-transparent px-5 py-2.5 text-left font-sans text-inherit hover:bg-surface-300 aria-pressed:bg-accent-soft aria-pressed:shadow-[inset_3px_0_0_var(--accent)]"
                :aria-pressed="picked === m.id"
                data-testid="view-as-person"
                @click="picked = m.id"
              >
                <b class="truncate text-[14px] font-semibold text-ink">{{ m.callsign }}</b>
                <span class="text-right text-[12px] text-ink-dim">{{ m.orgUnit ?? 'Ohne Zuordnung' }}</span>
                <span class="col-span-2 text-[12px] text-ink-dim">{{ m.rank ?? 'ohne Rang' }}</span>
              </button>
            </li>
          </ul>
          <p class="m-0 border-t border-line px-5 py-3 text-[12px] text-ink-dim">
            Andere Superuser und Entlassene stehen nicht in der Liste.
          </p>
        </EuCard>

        <div class="flex flex-col gap-4">
          <EuCard
            :label="preview ? `WAS ${preview.callsign.toUpperCase()} SIEHT` : 'WAS DIE PERSON SIEHT'"
            data-testid="view-as-preview"
          >
            <div class="flex flex-col gap-4 px-5 py-4">
              <p
                v-if="!picked"
                class="m-0 text-[14px] text-ink-muted"
              >
                Links eine Person wählen.
              </p>
              <p
                v-else-if="previewError"
                class="m-0 text-[14px] text-danger-text"
              >
                {{ apiError(previewError).message }}
              </p>
              <template v-else-if="preview">
                <dl class="m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2 text-[14px]">
                  <dt class="text-ink-muted">
                    Rang
                  </dt>
                  <dd class="m-0 text-ink">
                    {{ [preview.rank, preview.career].filter(Boolean).join(' · ') || '–' }}
                  </dd>
                  <dt class="text-ink-muted">
                    Einheit
                  </dt>
                  <dd class="m-0 text-ink">
                    {{ [preview.orgUnit ?? 'Ohne Zuordnung', ...preview.posts].join(' · ') }}
                  </dd>
                  <dt class="text-ink-muted">
                    Rechte
                  </dt>
                  <dd
                    class="m-0 text-ink"
                    data-testid="view-as-rights"
                  >
                    {{ preview.permissions.length ? preview.permissions.join(', ') : 'keine Sonderrechte' }}
                  </dd>
                  <dt class="text-ink-muted">
                    Adminpanel
                  </dt>
                  <dd class="m-0 text-ink">
                    {{ preview.adminGroups.length ? `nur ${preview.adminGroups.join(', ')}` : 'nicht sichtbar' }}
                  </dd>
                </dl>
                <div>
                  <EuButton
                    variant="primary"
                    :disabled="starting"
                    data-testid="view-as-start"
                    @click="start"
                  >
                    Portal als {{ preview.callsign }} öffnen
                  </EuButton>
                </div>
              </template>
              <p
                v-else-if="previewStatus === 'pending'"
                class="m-0 text-[14px] text-ink-muted"
              >
                Lädt …
              </p>
            </div>
          </EuCard>

          <EuCard label="REGELN">
            <ul class="m-0 flex flex-col gap-1.5 py-4 pr-5 pl-9 text-[13px] text-ink-soft">
              <li><b class="text-ink">Nur lesen:</b> Der Server lehnt in der Ansicht jede Änderung ab (Anmelden, Speichern, Hochladen, Abhaken).</li>
              <li>Nichts wird als gelesen markiert, kein Online-Status und kein „zuletzt aktiv“, weder für die Person noch für dich.</li>
              <li>Endet nach <b class="text-ink">{{ data.minutes }} Minuten</b> oder mit „Beenden“. Bis dahin ist das Entwicklerportal zu.</li>
              <li>Die Person erfährt nichts davon. Jede Ansicht steht im Protokoll: wer, wen, wann, wie lange.</li>
            </ul>
          </EuCard>
        </div>
      </div>

      <EuCard label="ZULETZT ANGESEHEN">
        <p
          v-if="!data.recent.length"
          class="m-0 px-5 py-4 text-[14px] text-ink-muted"
        >
          Noch keine Ansicht.
        </p>
        <div
          v-else
          class="overflow-x-auto"
        >
          <table class="w-full border-collapse text-[13px]">
            <tbody>
              <tr
                v-for="r in data.recent"
                :key="r.id"
                class="border-t border-line first:border-t-0"
                data-testid="view-as-log"
              >
                <td class="px-5 py-2.5 whitespace-nowrap text-ink-muted">
                  {{ fmtWhen(r.startedAt) }}
                </td>
                <td class="px-3 py-2.5">
                  <b class="font-semibold text-ink">{{ r.callsign }}</b>
                </td>
                <td class="px-3 py-2.5 text-ink-muted">
                  {{ r.viewer }} · {{ r.minutes }} min
                </td>
                <td class="px-5 py-2.5 text-right">
                  <EuChip
                    v-if="r.running"
                    variant="pending"
                    size="s"
                  >
                    Läuft
                  </EuChip>
                  <span
                    v-else
                    class="text-[12px] text-ink-dim"
                  >{{ endText(r.endReason) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </div>
  </PortalPage>
</template>
