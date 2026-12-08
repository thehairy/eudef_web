<script setup lang="ts">
/*
 * Profil › Ausbildungen: Fortschritt aus dem Skilltree (LMS) je Projekt – kompakt Level, Punkte, Abzeichen, offene
 * Genehmigungen und Rang; aufgeklappt die Themen mit
 * erreichten Skills, Abzeichen, zuletzt abgeschlossene Skills und Selbstmeldungen, die auf Genehmigung warten.
 * Wird erst im Browser geladen, damit ein langsamer Skilltree das Profil nicht aufhält. Ohne eingerichtete Anbindung
 * erscheint nichts; ohne Verknüpfung ein Hinweis (bei sich selbst mit Weg zum Konto).
 */
import { fmtDay, fmtWhen } from '~/utils/format'

const props = defineProps<{ memberId: number }>()
const { data, pending } = useFetch(() => `/api/members/${props.memberId}/skilltree`, { lazy: true, server: false, key: `skilltree-${props.memberId}` })
const st = computed(() => (data.value && data.value.enabled ? data.value : null))
/* Unbekannte Logins meldet der Skilltree nicht als Fehler, sondern mit 0 Punkten überall */
const allZero = computed(() => {
  const ps = st.value?.state === 'linked' && !st.value.error ? st.value.projects.filter(p => !p.error) : []
  return ps.length > 0 && ps.every(p => p.points === 0)
})
const fmt = (n: number) => n.toLocaleString('de-DE')
const pct = (p: { points: number, totalPoints: number }) => (p.totalPoints ? Math.round(p.points / p.totalPoints * 100) : 0)
const showAllBadges = ref<Record<string, boolean>>({})
/* Je Projekt eine kompakte Zeile; Details per Klick (Standard zu) */
const open = ref(new Set<string>())
function toggle(id: string) {
  const next = new Set(open.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  open.value = next
}
const BADGES_SHOWN = 6
</script>

<template>
  <EuCard
    v-if="st"
    aria-label="Skilltree"
    data-testid="skilltree-progress"
  >
    <EuCardHead>
      <EuLabel
        as="h3"
        class="m-0"
      >
        SKILLTREE · AUSBILDUNGSSTAND
      </EuLabel>
      <span
        v-if="st.state === 'linked'"
        class="text-[12px] text-ink-muted"
      >
        <template v-if="st.username">Konto <b class="font-semibold text-ink">{{ st.username }}</b> · </template>
        <template v-if="st.fetchedAt">Stand {{ fmtWhen(st.fetchedAt) }}</template>
      </span>
    </EuCardHead>

    <div
      v-if="st.state === 'linked'"
      class="flex flex-col"
    >
      <EuNotice
        v-if="st.error"
        variant="warn"
        class="mx-5 mt-4"
      >
        {{ st.error }}
      </EuNotice>
      <div
        v-else
        class="flex flex-col gap-4 px-5 py-4 md:grid md:grid-cols-[fit-content(16rem)_auto_minmax(10rem,1fr)_auto_auto_auto] md:gap-x-4"
      >
        <section
          v-for="p in st.projects"
          :key="p.projectId"
          class="flex flex-col gap-3 rounded-md border border-l-4 border-line bg-surface-100 px-4 py-3 md:col-span-full md:grid md:grid-cols-subgrid md:gap-x-4"
          :style="p.color ? { borderLeftColor: p.color } : undefined"
          :aria-label="`Skilltree ${p.name}`"
          data-testid="skilltree-project"
        >
          <!-- Kompakte Zeile, per Klick aufklappbar (Wunsch 07.12.2026) -->
          <button
            type="button"
            class="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-0 bg-transparent p-0 text-left md:col-span-full md:grid-cols-subgrid"
            :aria-expanded="open.has(p.projectId)"
            :aria-controls="`skilltree-body-${p.projectId}`"
            data-testid="skilltree-project-toggle"
            @click="toggle(p.projectId)"
          >
            <span class="flex min-w-0 items-center gap-2 text-[14px] text-ink">
              <span
                class="w-3 font-mono text-[11px] text-ink-dim"
                aria-hidden="true"
              ><EuGlyph :name="open.has(p.projectId) ? 'chevron-down' : 'chevron-right'" /></span>
              <span
                v-if="p.color"
                class="size-2.5 rounded-full"
                :style="{ background: p.color }"
              />
              <span class="truncate">{{ p.name }}</span>
            </span>
            <template v-if="!p.error">
              <span class="flex items-baseline gap-1 tabular-nums">
                <span class="font-mono text-[11px] tracking-[0.12em] text-ink-dim">LEVEL</span>
                <span
                  class="font-display text-[20px] leading-none font-bold text-ink"
                  data-testid="skilltree-level"
                >{{ p.level }}</span>
                <span
                  v-if="p.totalLevels"
                  class="font-display text-[13px] font-semibold text-ink-dim"
                >/ {{ p.totalLevels }}</span>
              </span>
              <span class="col-span-2 flex min-w-0 flex-col gap-1 md:col-span-1">
                <EuProgress :percent="pct(p)" />
                <span class="font-mono text-[11px] text-ink-dim">{{ fmt(p.points) }} / {{ fmt(p.totalPoints) }} Punkte · {{ pct(p) }} %</span>
              </span>
              <!-- md+: gemeinsames Raster (subgrid) → Level, Balken und Chips stehen in allen Projekten bündig -->
              <span class="col-span-2 flex flex-wrap gap-1.5 empty:hidden md:contents">
                <span class="flex empty:hidden md:justify-end md:empty:flex">
                  <EuChip
                    v-if="p.badges?.length"
                    size="s"
                    :variant="p.badges.some(b => b.achieved) ? 'ok' : 'dim'"
                    :title="`${p.badges.filter(b => b.achieved).length} von ${p.badges.length} Abzeichen erreicht`"
                  >
                    {{ p.badges.filter(b => b.achieved).length }}/{{ p.badges.length }} Abzeichen
                  </EuChip>
                </span>
                <span class="flex empty:hidden md:justify-end md:empty:flex">
                  <EuChip
                    v-if="p.pending?.length"
                    size="s"
                    variant="pending"
                    data-testid="skilltree-pending-count"
                  >
                    {{ p.pending.length }} offen
                  </EuChip>
                </span>
                <span class="flex empty:hidden md:justify-end md:empty:flex">
                  <EuChip
                    v-if="p.rank"
                    size="s"
                    data-testid="skilltree-rank"
                  >
                    Platz {{ p.rank.position }} / {{ p.rank.of }}
                  </EuChip>
                </span>
              </span>
            </template>
          </button>
          <span
            v-if="p.error"
            class="text-[12px] text-warn-text md:col-span-full"
          >{{ p.error }}</span>
          <div
            v-else-if="open.has(p.projectId)"
            :id="`skilltree-body-${p.projectId}`"
            class="grid gap-x-6 gap-y-4 border-t border-line pt-3 md:col-span-full md:grid-cols-2"
            data-testid="skilltree-project-body"
          >
            <!-- Themen -->
            <div
              v-if="p.subjects.length"
              class="flex flex-col gap-2"
            >
              <EuLabel>THEMEN</EuLabel>
              <ul
                class="m-0 flex list-none flex-col gap-2 p-0"
                data-testid="skilltree-subjects"
              >
                <li
                  v-for="sub in p.subjects"
                  :key="sub.name"
                  class="flex flex-col gap-1 text-[13px] text-ink-soft"
                >
                  <span class="flex justify-between gap-2">
                    <span>{{ sub.name }}</span>
                    <span class="font-mono text-[11px] text-ink-dim">
                      <template v-if="sub.totalSkills">{{ sub.skillsAchieved }} / {{ sub.totalSkills }} Skills · </template>{{ pct(sub) }} %
                    </span>
                  </span>
                  <EuProgress :percent="pct(sub)" />
                </li>
              </ul>
            </div>

            <!-- Abzeichen, zuletzt erreicht, wartet auf Genehmigung -->
            <div
              v-if="p.badges?.length || p.recent?.length || p.pending?.length"
              class="flex flex-col gap-3"
            >
              <div
                v-if="p.badges?.length"
                class="flex flex-col gap-1.5"
                data-testid="skilltree-badges"
              >
                <EuLabel>ABZEICHEN · {{ p.badges.filter(b => b.achieved).length }} / {{ p.badges.length }}</EuLabel>
                <div class="flex flex-wrap gap-1.5">
                  <EuChip
                    v-for="b in (showAllBadges[p.projectId] ? p.badges : p.badges.slice(0, BADGES_SHOWN))"
                    :key="b.id"
                    size="s"
                    :variant="b.achieved ? 'ok' : 'dim'"
                    :title="b.achieved ? `Erreicht am ${fmtDay(b.achievedOn)}` : `${b.skillsAchieved} von ${b.totalSkills} Skills`"
                    :data-achieved="b.achieved"
                  >
                    {{ b.name }}<template v-if="!b.achieved && b.totalSkills">
                      · {{ b.skillsAchieved }}/{{ b.totalSkills }}
                    </template>
                  </EuChip>
                  <button
                    v-if="p.badges.length > BADGES_SHOWN"
                    type="button"
                    class="border-0 bg-transparent p-0 text-[12px] text-ink-muted underline decoration-dotted underline-offset-4 cursor-pointer hover:text-ink"
                    @click="showAllBadges[p.projectId] = !showAllBadges[p.projectId]"
                  >
                    {{ showAllBadges[p.projectId] ? 'weniger' : `alle ${p.badges.length}` }}
                  </button>
                </div>
              </div>
              <div
                v-if="p.recent?.length"
                class="flex flex-col gap-1.5"
                data-testid="skilltree-recent"
              >
                <EuLabel>ZULETZT ABGESCHLOSSEN</EuLabel>
                <ul class="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
                  <li
                    v-for="r in p.recent"
                    :key="`${r.subject}-${r.name}`"
                    class="flex justify-between gap-3"
                  >
                    <span class="text-ink-soft">{{ r.name }} <span class="text-ink-dim">· {{ r.subject }}</span></span>
                    <span class="shrink-0 font-mono text-[11px] text-ink-dim">{{ fmtDay(r.achievedOn) }}</span>
                  </li>
                </ul>
              </div>
              <div
                v-if="p.pending?.length"
                class="flex flex-col gap-1.5"
                data-testid="skilltree-pending"
              >
                <EuLabel>WARTET AUF GENEHMIGUNG</EuLabel>
                <ul class="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
                  <li
                    v-for="r in p.pending"
                    :key="`${r.subject}-${r.name}`"
                    class="flex justify-between gap-3"
                  >
                    <span class="text-ink-soft">{{ r.name }} <span class="text-ink-dim">· {{ r.subject }}</span></span>
                    <EuChip
                      size="s"
                      variant="pending"
                    >
                      offen
                    </EuChip>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      </div>
      <EuNotice
        v-if="allZero && (st.isSelf || st.username)"
        variant="info"
        class="mx-5 mb-4"
        data-testid="skilltree-zero-hint"
      >
        Überall 0 Punkte? Der Skilltree meldet einen unbekannten Login nicht als Fehler. Verknüpft sein muss die
        <b>E-Mail-Adresse</b>, mit der man sich im Skilltree anmeldet<template v-if="st.isSelf">
          – stimmt sie nicht, unter Konto die Verknüpfung lösen und mit der E-Mail-Adresse neu anfragen
        </template>.
      </EuNotice>
      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
        <span class="text-[12px] text-ink-dim">Gelernt wird in der Lernansicht unter 05.2 Skilltree; hier steht nur der Stand.</span>
        <EuButton
          size="s"
          to="/portal/skilltree"
        >
          Zur Lernansicht <EuGlyph name="arrow-right" />
        </EuButton>
      </div>
    </div>

    <div
      v-else
      class="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
    >
      <p class="m-0 text-[14px] text-ink-soft">
        <template v-if="st.state === 'pending'">
          Verknüpfung mit dem Skilltree angefragt<template v-if="st.username">
            ({{ st.username }})
          </template> – ein Ausbilder bestätigt sie.
        </template>
        <template v-else-if="st.isSelf">
          Dein Konto ist noch nicht mit dem Skilltree verknüpft. Danach siehst du hier Level und Fortschritt je Ausbildung.
        </template>
        <template v-else>
          Noch nicht mit dem Skilltree verknüpft.
        </template>
      </p>
      <EuButton
        v-if="st.isSelf && st.state === 'none'"
        size="s"
        to="/portal/konto"
        data-testid="skilltree-goto-konto"
      >
        Konto verknüpfen <EuGlyph name="arrow-right" />
      </EuButton>
    </div>
  </EuCard>
  <p
    v-else-if="pending"
    class="sr-only"
  >
    Skilltree wird geladen …
  </p>
</template>
