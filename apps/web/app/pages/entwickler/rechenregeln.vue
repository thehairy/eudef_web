<script setup lang="ts">
/*
 * Entwicklerportal › 10 Rechenregeln (nur Superuser): Stundenberechnung und Beförderungsvoraussetzungen gibt es in
 * Versionen. Eine neue Version kommt per Deploy und rechnet erst im Schatten mit; hier stehen alt und neu je Person
 * nebeneinander. Umschalten wirkt sofort für alle und lässt sich zurückdrehen, die alte Version rechnet dann als
 * Rückfall mit. Zählt die neue seit 14 Tagen, schlägt die Seite vor, die alte im Code auszubauen (docs/rechenregeln.md).
 */
import { deployWhen } from '@eudef/domain'
import { apiError, fmtWhen } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Rechenregeln · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error, refresh } = await useFetch('/api/dev/rules')
const toast = useToast()
const busy = ref(false)

type Rule = NonNullable<typeof data.value>['rules'][number]
const target = ref<{ rule: Rule, version: string } | null>(null)

async function confirmSwitch() {
  const t = target.value
  if (!t || busy.value) return
  busy.value = true
  try {
    await $fetch('/api/dev/rules', { method: 'POST', body: { key: t.rule.key, version: t.version } })
    toast.add({ title: `${t.rule.title}: Version ${t.version} zählt jetzt.`, color: 'success' })
    target.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

const now = new Date()
const when = (iso: string) => deployWhen(iso, now)
const MODE = {
  single: { chip: 'EINE VERSION', variant: 'muted' },
  shadow: { chip: 'SCHATTEN', variant: 'reserve' },
  switched: { chip: 'UMGESCHALTET', variant: 'ok' },
} as const
function versionChip(r: Rule, v: string): { text: string, variant: 'ok' | 'reserve' | 'muted' | 'dim' } {
  if (v === r.state.active) return { text: 'ZÄHLT', variant: 'ok' }
  if (v === r.state.compare) return r.state.mode === 'shadow' ? { text: 'SCHATTEN', variant: 'reserve' } : { text: 'RÜCKFALL', variant: 'muted' }
  return { text: 'IM CODE', variant: 'dim' }
}
const role = (r: Rule) => (r.state.mode === 'shadow' ? 'Schatten' : 'Rückfall')
const docs = computed(() => (data.value?.repoUrl ? `${data.value.repoUrl}/blob/main/docs/rechenregeln.md` : null))
const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
</script>

<template>
  <PortalPage title="Rechenregeln">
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
      <p class="m-0 max-w-[820px] text-[14px] text-ink-soft">
        Rechenregeln gibt es in Versionen. Eine neue Version kommt per Deploy und rechnet zuerst <b class="text-ink">im Schatten</b> mit, ohne zu zählen.
        Umschalten wirkt sofort für alle und lässt sich jederzeit zurückdrehen; Stunden und Beförderungsstand werden immer aus den Rohdaten berechnet,
        gespeicherte Daten ändern sich dabei nicht. Einmalige Folgen (Freigaben, LMS-Meldungen) zeigt der Dialog vor dem Umschalten.
        <a
          v-if="docs"
          :href="docs"
          target="_blank"
          rel="noopener"
          class="text-accent-text"
        >Anleitung <EuGlyph name="external" /></a>
      </p>

      <EuCard
        v-for="r in data.rules"
        :key="r.key"
        :data-rule="r.key"
        :data-mode="r.state.mode"
        :data-active="r.state.active"
        data-testid="rule-card"
      >
        <EuCardHead>
          <div class="flex flex-wrap items-center gap-2">
            <EuLabel>{{ r.title.toUpperCase() }}</EuLabel>
            <EuChip
              size="s"
              :variant="MODE[r.state.mode].variant"
              data-testid="rule-mode"
            >
              {{ MODE[r.state.mode].chip }}
            </EuChip>
          </div>
          <span
            class="text-[12px] text-ink-dim"
            data-testid="rule-since"
          >
            Version {{ r.state.active }} zählt{{ r.state.since ? ` seit ${when(r.state.since)}${r.state.byName ? ` · ${r.state.byName}` : ''}` : ' (Standard aus dem Code)' }}
          </span>
        </EuCardHead>
        <div class="flex flex-col gap-3 px-5 py-4">
          <p class="m-0 max-w-[820px] text-[13px] leading-[1.45] text-ink-muted">
            {{ r.description }}
          </p>
          <EuNotice
            v-if="r.state.missing"
            variant="warn"
            data-testid="rule-missing"
          >
            Gespeichert ist Version {{ r.state.missing }}, die es im Code nicht mehr gibt. Es zählt Version {{ r.state.active }} (Standard aus dem Code).
          </EuNotice>
          <EuNotice
            v-if="r.state.cleanup"
            variant="warn"
            title="Auflösen"
            data-testid="rule-cleanup"
          >
            Version {{ r.state.active }} zählt seit {{ data.cleanupDays }} Tagen ohne Zurückschalten. Version {{ r.state.compare }} kann im Code ausgebaut werden:
            Version entfernen und <code>stable</code> auf {{ r.state.active }} setzen (Anleitung, Abschnitt „Auflösen“).
          </EuNotice>
          <EuNotice
            v-if="r.state.mode === 'single'"
            variant="plain"
            data-testid="rule-single"
          >
            Nur eine Version im Code, es gibt nichts zu vergleichen. Sobald eine neue Version deployt ist, rechnet sie hier im Schatten mit.
          </EuNotice>

          <div class="flex flex-col">
            <div
              v-for="v in [...r.versions].reverse()"
              :key="v.version"
              class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 border-t border-line py-3 first:border-t-0 max-[800px]:grid-cols-[minmax(0,1fr)]"
              :data-version="v.version"
              data-testid="rule-version"
            >
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink">
                  Version {{ v.version }} · {{ v.title }}
                  <EuChip
                    size="s"
                    :variant="versionChip(r, v.version).variant"
                    data-testid="rule-version-chip"
                  >
                    {{ versionChip(r, v.version).text }}
                  </EuChip>
                </div>
                <div class="mt-0.5 text-[13px] leading-[1.45] text-ink-muted">
                  {{ v.description }}
                  <a
                    v-if="v.pr && data.repoUrl"
                    :href="`${data.repoUrl}/pull/${v.pr}`"
                    target="_blank"
                    rel="noopener"
                    class="text-ink-dim"
                  >PR #{{ v.pr }}</a>
                </div>
              </div>
              <EuButton
                v-if="v.version !== r.state.active"
                size="s"
                :variant="r.state.mode === 'shadow' && v.version === r.state.compare ? 'primary' : 'secondary'"
                :disabled="busy"
                data-testid="rule-switch"
                @click="target = { rule: r, version: v.version }"
              >
                {{ r.state.mode === 'shadow' && v.version === r.state.compare ? `Version ${v.version} zählen lassen` : `Zurück auf Version ${v.version}` }}
              </EuButton>
            </div>
          </div>
        </div>

        <template v-if="r.comparison">
          <EuStats
            class="mx-5 mb-4"
            min="150px"
            data-testid="rule-stats"
          >
            <EuStat
              label="Mitglieder"
              :value="r.comparison.members"
              sub="aktiv, gerechnet"
            />
            <EuStat
              label="Weichen ab"
              :value="r.comparison.changed"
              :sub="`V${r.comparison.b} gegen V${r.comparison.a}`"
            />
            <EuStat
              label="Beförderung"
              :value="r.comparison.consequences.promotion"
              sub="anderer Stand"
            />
            <EuStat
              label="Freigaben"
              :value="r.comparison.consequences.grants"
              :sub="`beim Umschalten auf V${r.comparison.b}`"
            />
            <EuStat
              label="LMS-Meldungen"
              :value="r.comparison.consequences.reports"
              :sub="`beim Umschalten auf V${r.comparison.b}`"
            />
          </EuStats>
          <DevRuleCompare
            :comparison="r.comparison"
            :role="role(r)"
          />
        </template>
      </EuCard>

      <EuCard data-testid="rule-history">
        <EuCardHead>
          <EuLabel>VERLAUF</EuLabel>
        </EuCardHead>
        <p
          v-if="!data.history.length"
          class="m-0 px-5 py-4 text-[13px] text-ink-muted"
        >
          Noch nie umgeschaltet.
        </p>
        <ul
          v-else
          class="m-0 flex list-none flex-col p-0"
        >
          <li
            v-for="(h, i) in data.history"
            :key="i"
            class="flex items-baseline gap-3 border-t border-line px-5 py-2 text-[13px] text-ink-soft first:border-t-0"
            data-testid="rule-history-entry"
          >
            <time
              class="w-[86px] shrink-0 font-mono text-[11px] text-ink-dim"
              :datetime="h.at"
              :title="fmtWhen(h.at)"
            >{{ when(h.at) }}</time>
            <span class="min-w-0"><b class="text-ink">{{ h.by }}</b>: {{ h.title }} Version {{ h.from }} <EuGlyph name="arrow-right" /> {{ h.to }}</span>
          </li>
        </ul>
      </EuCard>
      <p class="m-0 text-[12px] text-ink-dim">
        {{ pl(data.rules.length, 'Rechenregel', 'Rechenregeln') }} · Vergleich frisch gerechnet bei jedem Öffnen.
      </p>
    </div>

    <DevRuleSwitchDialog
      v-if="target"
      :title="target.rule.title"
      :from="target.rule.state.active"
      :to="target.version"
      :comparison="target.rule.comparison"
      :busy="busy"
      @close="target = null"
      @confirm="confirmSwitch"
    />
  </PortalPage>
</template>
