<script setup lang="ts">
/*
 * 05 Lexikon & Technik wie in der Demo: TeamSpeak, Gameserver und Modset als Kacheln, Modpack-Sync in 5 Schritten,
 * Guides, Bereiche mit Weitergaben, Zeitarten und die Rangordnung je Laufbahn mit Beförderungszeiten (LX-01 bis LX-05).
 */
import { apiError, chip } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Lexikon & Technik · EUDEF', robots: 'noindex' })

const config = useRuntimeConfig()
const toast = useToast()
const { data, error, refresh } = await useFetch('/api/lexicon')

const ts = computed(() => String(config.public.teamspeakAddress || ''))
/* Arma-3-Server aus Verbindungen › Gameserver (ohne Passwort; das steht auf der Missionsseite, sobald der Server offen ist) */
const { data: servers } = await useFetch('/api/gameservers', { default: () => [] })
const channel = computed(() => String(config.public.gameserverPasswordChannel || ''))

const copied = ref('')
let copyTimer: ReturnType<typeof setTimeout> | undefined
async function copy(key: string, text: string) {
  try {
    await navigator.clipboard.writeText(text)
  }
  catch {
    /* ohne Zwischenablage (http) bleibt nur die Anzeige */
  }
  copied.value = key
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = ''), 1600)
}
onBeforeUnmount(() => clearTimeout(copyTimer))

const STEPS = [
  'Modset-Preset unter Lexikon & Technik › Modset zusammenstellen und herunterladen.',
  'Arma-3-Launcher → Mods → Preset → Import, Datei auswählen.',
  'Fehlende Mods im Steam Workshop abonnieren, Download abwarten.',
  'Preset laden, Spiel starten, Server per Direktverbindung beitreten.',
  'Probleme? Neue Spieler buchen einen Techcheck-Termin in ihrem Profil, Mitglieder fragen einen Prüfer auf Discord.',
]

const TIME_KINDS = [
  ['Einsatzzeit', 'Aus Hauptevents, Manövern und gewerteten Offduties – automatisch nach dem AAR, im Bereich des Slots. Zählt für Beförderungen.'],
  ['Ausbildungszeit', 'Aus Ausbildungen (im Bereich der Ausbildung, auch für den Ausbilder) und optional aus Manövern (zusätzliche Stunden je Bereich). Zählt nicht für Beförderungen.'],
  ['Besondere', 'Sanktionen und manuelle Gutschriften oder Abzüge mit Grund – werden auf die Einsatz- bzw. Ausbildungszeit an- oder abgerechnet.'],
  ['Offduty', 'Gibt standardmäßig keine Zeit. Die Kompanieführung kann ein Offduty nachträglich werten – dann gibt es Einsatzzeit, und es zählt für den Mittelwert der Missionsdauer.'],
] as const

/* Guides pflegen (Recht „Modset & optionale Mods bearbeiten“, Bereich Technik) */
type GuideRow = { code: string, title: string, url: string }
const guideDraft = ref<GuideRow[] | null>(null)
const busy = ref(false)
function editGuides() {
  guideDraft.value = (data.value?.guides ?? []).map(g => ({ ...g }))
}
async function saveGuides() {
  if (!guideDraft.value) return
  busy.value = true
  try {
    await $fetch('/api/admin/modset/guides', { method: 'PUT', body: { guides: guideDraft.value.filter(g => g.title.trim()) } })
    toast.add({ title: 'Guides gespeichert.', color: 'success' })
    guideDraft.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const removeGuide = (i: number) => guideDraft.value?.splice(i, 1)
const addGuide = () => guideDraft.value?.push({ code: '', title: '', url: '' })
const isExternal = (url: string) => url.startsWith('https://')
</script>

<template>
  <PortalPage title="Lexikon & Technik">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-5"
    >
      <div class="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        <EuCard
          as="div"
          class="flex flex-col gap-2.5 px-5 py-4.5"
          data-testid="lex-teamspeak"
        >
          <EuLabel>TEAMSPEAK</EuLabel>
          <StatusTileLine service="teamspeak" />
          <code class="font-mono text-[18px]">{{ ts || '–' }}</code>
          <span class="text-[13px] text-ink-muted">Kennenlernen &amp; Techcheck nach Termin – Anwärter buchen ihn in ihrem Profil</span>
          <EuButton
            v-if="ts"
            size="s"
            class="min-h-10 self-start px-3.5 text-[13px]"
            @click="copy('ts', ts)"
          >
            <template v-if="copied === 'ts'">
              Kopiert <EuGlyph name="check" />
            </template>
            <template v-else>
              Adresse kopieren
            </template>
          </EuButton>
        </EuCard>
        <EuCard
          v-for="g in servers.length ? servers : [null]"
          :key="g?.id ?? 0"
          as="div"
          class="flex flex-col gap-2.5 px-5 py-4.5"
          data-testid="lex-server"
        >
          <EuLabel>GAMESERVER{{ g && servers.length > 1 ? ` · ${g.name.toUpperCase()}` : '' }}</EuLabel>
          <StatusTileLine
            v-if="g"
            :service="`gs:${g.id}`"
          />
          <code class="font-mono text-[18px]">{{ g ? `${g.host}:${g.gamePort}` : '–' }}</code>
          <span class="text-[13px] text-ink-muted">{{ g?.note ? `${g.note} · ` : '' }}Passwort auf der Missionsseite, sobald der Server offen ist{{ channel ? `, sonst im Discord-Kanal ${channel}` : '' }}</span>
          <EuButton
            v-if="g"
            size="s"
            class="min-h-10 self-start px-3.5 text-[13px]"
            @click="copy(`srv-${g.id}`, `${g.host}:${g.gamePort}`)"
          >
            <template v-if="copied === `srv-${g.id}`">
              Kopiert <EuGlyph name="check" />
            </template>
            <template v-else>
              IP kopieren
            </template>
          </EuButton>
        </EuCard>
        <EuCard
          as="div"
          class="flex flex-col gap-2.5 px-5 py-4.5"
        >
          <EuLabel>MODSET</EuLabel>
          <span class="font-display text-[22px] font-bold">EUDEF Hauptevent-Preset</span>
          <span class="text-[13px] text-ink-muted">ACE · ACRE · RHS · NIArms · Simplex · EUFOR Mod · EUDEF-Mods</span>
          <EuButton
            variant="primary"
            size="s"
            to="/portal/modset"
            class="min-h-10 self-start px-3.5 text-[13px]"
          >
            Zum Modset
          </EuButton>
        </EuCard>
      </div>

      <div class="flex flex-wrap items-start gap-5">
        <EuCard
          label="MODPACK-SYNC IN 5 SCHRITTEN"
          class="min-w-0 flex-[1_1_380px]"
        >
          <ol class="m-0 flex list-none flex-col px-5 pt-2 pb-4">
            <li
              v-for="(s, i) in STEPS"
              :key="i"
              class="flex gap-3.5 border-b border-line py-2.5 last:border-b-0"
            >
              <span class="font-mono text-accent-text">{{ String(i + 1).padStart(2, '0') }}</span><span>{{ s }}</span>
            </li>
          </ol>
        </EuCard>

        <EuCard
          class="min-w-0 flex-[1_1_380px]"
          data-testid="lex-guides"
        >
          <template #head>
            <EuLabel>GUIDES</EuLabel>
          </template>
          <template #aside>
            <EuButton
              v-if="data.canEditGuides && !guideDraft"
              size="s"
              @click="editGuides"
            >
              Guides bearbeiten
            </EuButton>
          </template>
          <ul
            v-if="!guideDraft"
            class="m-0 list-none p-0"
          >
            <li
              v-for="g in data.guides"
              :key="g.code + g.title"
              class="border-b border-line last:border-b-0"
            >
              <a
                v-if="g.url"
                :href="g.url"
                :target="isExternal(g.url) ? '_blank' : undefined"
                :rel="isExternal(g.url) ? 'noopener noreferrer' : undefined"
                class="flex justify-between gap-3 px-5 py-3.5 no-underline"
              >
                <span><span class="mr-2.5 font-mono text-[11px] text-accent-text">{{ g.code }}</span>{{ g.title }}</span>
                <EuGlyph :name="isExternal(g.url) ? 'external' : 'arrow-right'" />
              </a>
              <span
                v-else
                class="flex justify-between gap-3 px-5 py-3.5 text-ink-soft"
              >
                <span><span class="mr-2.5 font-mono text-[11px] text-accent-text">{{ g.code }}</span>{{ g.title }}</span>
                <span class="font-mono text-[11px] text-ink-dim">FOLGT</span>
              </span>
            </li>
          </ul>
          <form
            v-else
            class="flex flex-col gap-2.5 p-4"
            @submit.prevent="saveGuides"
          >
            <div
              v-for="(g, i) in guideDraft"
              :key="i"
              class="flex flex-wrap items-center gap-2"
            >
              <EuInput
                v-model="g.code"
                size="s"
                class="w-20 font-mono"
                aria-label="Kürzel"
                placeholder="ACE"
                maxlength="8"
              />
              <EuInput
                v-model="g.title"
                size="s"
                class="min-w-40 flex-[2_1_200px]"
                aria-label="Titel"
                placeholder="Titel"
              />
              <EuInput
                v-model="g.url"
                size="s"
                class="min-w-40 flex-[2_1_200px] font-mono"
                aria-label="Adresse"
                placeholder="https-Adresse oder leer"
              />
              <EuButton
                size="icon"
                variant="danger"
                :aria-label="`${g.title || 'Guide'} entfernen`"
                @click="removeGuide(i)"
              >
                ×
              </EuButton>
            </div>
            <p class="m-0 text-[12px] text-ink-muted">
              Ohne Adresse steht der Guide als „folgt“ in der Liste. <span class="font-mono">#rangordnung</span> springt zur Rangordnung auf dieser Seite.
            </p>
            <div class="flex flex-wrap gap-2.5">
              <EuButton
                size="s"
                @click="addGuide"
              >
                + Guide
              </EuButton>
              <span class="flex-1" />
              <EuButton
                size="s"
                variant="ghost"
                @click="guideDraft = null"
              >
                Abbrechen
              </EuButton>
              <EuButton
                size="s"
                variant="primary"
                type="submit"
                :disabled="busy"
              >
                Guides speichern
              </EuButton>
            </div>
          </form>
        </EuCard>
      </div>

      <EuCard
        label="BEREICHE · STUNDENKONTEN"
        aria-label="Bereiche und Stundenkonten"
        data-testid="lex-areas"
      >
        <p class="m-0 px-5 pt-3.5 text-[14px] text-ink-soft">
          Jede Rolle bucht ihre Einsatzzeit auf einen Bereich. Manche Bereiche geben die Zeit mit Faktor an weitere Bereiche weiter.
          Welche Slots du besetzen darfst, regeln die <strong>Slotfreigaben</strong> in deinem Profil (freigegeben, ab 1st UP, ab 2nd UP), nicht die Stunden.
        </p>
        <dl class="m-0 grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-6 gap-y-3 px-5 pt-3.5 pb-4.5 text-[14px]">
          <div
            v-for="a in data.areas"
            :key="a.code"
            class="flex gap-2.5"
          >
            <dt class="min-w-13 pt-0.5 font-mono text-[12px] text-accent-text">
              {{ a.code }}
            </dt>
            <dd class="m-0 flex flex-col gap-0.5">
              <span class="text-ink">{{ a.name }}</span><span class="text-[12px] text-ink-muted">{{ a.rules }}</span>
            </dd>
          </div>
        </dl>
      </EuCard>

      <EuCard
        label="ZEITARTEN"
        aria-label="Zeitarten"
      >
        <dl class="m-0 grid grid-cols-[minmax(140px,auto)_minmax(0,1fr)] gap-x-4 gap-y-2.5 px-5 py-3.5 text-[14px]">
          <template
            v-for="[k, v] in TIME_KINDS"
            :key="k"
          >
            <dt class="font-semibold">
              {{ k }}
            </dt>
            <dd class="m-0 text-ink-soft">
              {{ v }}
            </dd>
          </template>
        </dl>
      </EuCard>

      <EuCard
        id="rangordnung"
        label="RANGORDNUNG · LAUFBAHNEN"
        aria-label="Rangordnung"
        class="scroll-mt-4"
        data-testid="lex-ranks"
      >
        <div class="flex flex-wrap items-center gap-2 px-5 pt-3.5">
          <template
            v-for="(g, i) in data.rankGroups"
            :key="g.name"
          >
            <span
              v-if="i > 0"
              aria-hidden="true"
              class="text-line-control"
            >‹</span>
            <span
              class="rounded-sm px-2.5 py-0.75 text-[13px] font-semibold"
              :style="chip(g.color)"
            >{{ g.name }}</span>
          </template>
          <span class="text-[12px] text-ink-dim">Jede Ranggruppe steht über der links davon.</span>
        </div>
        <p class="m-0 px-5 pt-3 text-[14px] text-ink-soft">
          Beförderungszeiten: <strong class="text-ink">Regulär</strong> = benötigte {{ data.labels.ki.name }} (+{{ data.labels.ki.code }}) ÷ Ø Missionsdauer × 7 Tage,
          <strong class="text-ink">Mindestens</strong> = Regulär × Faktor. Ø Missionsdauer aktuell
          <strong
            class="text-ink"
            data-testid="lex-avg"
          >{{ data.stats.avgText }}</strong> ({{ data.stats.basis }}).
        </p>
        <div class="grid grid-cols-[repeat(auto-fill,minmax(min(100%,420px),1fr))] gap-4 px-5 py-4">
          <div
            v-for="t in data.tracks"
            :key="t.name"
            class="min-w-0 rounded-md border border-line bg-bg"
          >
            <div class="flex items-baseline justify-between gap-2 border-b border-line px-3.5 py-2.5">
              <span class="font-display text-[17px] font-bold uppercase">{{ t.name }}</span><span class="text-[12px] text-ink-dim">{{ t.career }}</span>
            </div>
            <table class="w-full border-collapse text-[12px]">
              <thead>
                <tr class="text-right font-mono text-[10px] text-ink-dim">
                  <th
                    scope="col"
                    class="px-3.5 py-1.5 text-left font-medium"
                  >
                    RANG
                  </th>
                  <th
                    scope="col"
                    class="p-1.5 font-medium"
                  >
                    +{{ data.labels.ki.code }}
                  </th>
                  <th
                    scope="col"
                    class="p-1.5 font-medium"
                  >
                    Σ{{ data.labels.ki.code }}
                  </th>
                  <th
                    scope="col"
                    class="p-1.5 font-medium"
                  >
                    {{ data.labels.lead.code.toUpperCase() }}
                  </th>
                  <th
                    scope="col"
                    class="py-1.5 pr-3.5 pl-1.5 font-medium"
                  >
                    TAGE MIN/REG
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in t.rows"
                  :key="r.id"
                  class="border-t border-line text-right align-top font-mono"
                >
                  <td
                    class="py-1.75 pr-1.5 pl-3.5 text-left font-sans"
                    :style="{ boxShadow: `inset 3px 0 0 ${r.groupColor}` }"
                  >
                    <span class="inline-flex items-center gap-2">
                      <img
                        v-if="r.insignia"
                        :src="r.insignia"
                        alt=""
                        width="42"
                        height="18"
                        class="h-4.5 w-10.5 flex-none object-contain"
                      >
                      <span><span class="font-semibold">{{ r.name }}</span> <span
                        v-if="r.appointment"
                        class="text-ink-dim"
                      >*</span> <span class="text-[11px] text-ink-muted">{{ r.abbr }}</span></span>
                    </span>
                    <span
                      v-if="r.sub"
                      class="mt-0.5 block text-[11px] text-ink-muted"
                    >{{ r.sub }}</span>
                  </td>
                  <td class="px-1.5 py-1.75">
                    {{ r.ki }}
                  </td>
                  <td class="px-1.5 py-1.75">
                    {{ r.kiTotal }}
                  </td>
                  <td class="px-1.5 py-1.75">
                    {{ r.lead }}
                  </td>
                  <td class="py-1.75 pr-3.5 pl-1.5 whitespace-nowrap">
                    {{ r.days }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p class="m-0 px-5 pb-4 text-[12px] text-ink-dim">
          * Ernennung (Anwärter / nur nach Vergabe) – Voraussetzungen sind Mindestanforderungen, die Kompanieführung entscheidet.
          „/“ = wird unabhängig von Mindest- und Regulärzeit vergeben. Farbstreifen = Ranggruppe.
        </p>
      </EuCard>
    </div>
  </PortalPage>
</template>
