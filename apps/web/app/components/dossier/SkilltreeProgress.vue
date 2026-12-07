<script setup lang="ts">
/*
 * Profil › Ausbildungen: Fortschritt aus dem Skilltree (LMS) je Projekt – Level und Punkte, darunter die Themen.
 * Wird erst im Browser geladen, damit ein langsamer Skilltree das Profil nicht aufhält. Ohne eingerichtete Anbindung
 * erscheint nichts; ohne Verknüpfung ein Hinweis (bei sich selbst mit Weg zum Konto).
 */
import { fmtWhen } from '~/utils/format'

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
const open = ref<string | null>(null)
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
        class="grid gap-4 px-5 py-4 md:grid-cols-2 xl:grid-cols-3"
      >
        <section
          v-for="p in st.projects"
          :key="p.projectId"
          class="flex flex-col gap-2 rounded-md border border-l-4 border-line bg-surface-100 px-4 py-3"
          :style="p.color ? { borderLeftColor: p.color } : undefined"
          :aria-label="`Skilltree ${p.name}`"
          data-testid="skilltree-project"
        >
          <div class="flex items-center gap-2 text-[14px] text-ink">
            <span
              v-if="p.color"
              class="size-2.5 rounded-full"
              :style="{ background: p.color }"
            />
            {{ p.name }}
          </div>
          <template v-if="p.error">
            <span class="text-[12px] text-warn-text">{{ p.error }}</span>
          </template>
          <template v-else>
            <div class="flex items-baseline gap-1.5">
              <span
                class="font-display text-[36px] leading-none font-bold text-ink"
                data-testid="skilltree-level"
              >{{ p.level }}</span>
              <span
                v-if="p.totalLevels"
                class="font-display text-[18px] font-semibold text-ink-dim"
              >/ {{ p.totalLevels }}</span>
              <span class="ml-auto font-mono text-[11px] tracking-[0.12em] text-ink-dim">LEVEL</span>
            </div>
            <EuProgress :percent="pct(p)" />
            <span class="font-mono text-[11px] text-ink-dim">{{ fmt(p.points) }} / {{ fmt(p.totalPoints) }} Punkte · {{ pct(p) }} %</span>
            <button
              v-if="p.subjects.length"
              type="button"
              class="self-start border-0 bg-transparent p-0 text-left text-[12px] text-ink-muted underline decoration-dotted underline-offset-4 cursor-pointer hover:text-ink"
              :aria-expanded="open === p.projectId"
              @click="open = open === p.projectId ? null : p.projectId"
            >
              {{ open === p.projectId ? 'Themen ausblenden' : `${p.subjects.length} Themen anzeigen` }}
            </button>
            <ul
              v-if="open === p.projectId"
              class="m-0 flex list-none flex-col gap-2 p-0"
            >
              <li
                v-for="sub in p.subjects"
                :key="sub.name"
                class="flex flex-col gap-1 text-[13px] text-ink-soft"
              >
                <span class="flex justify-between gap-2"><span>{{ sub.name }}</span><span class="font-mono text-[11px] text-ink-dim">{{ pct(sub) }} %</span></span>
                <EuProgress :percent="pct(sub)" />
              </li>
            </ul>
          </template>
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
        <span class="text-[12px] text-ink-dim">Gelernt und abgehakt wird im Skilltree; das Portal zeigt nur den Stand.</span>
        <EuButton
          size="s"
          to="/portal/skilltree"
        >
          Zum Skilltree →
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
        Konto verknüpfen →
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
