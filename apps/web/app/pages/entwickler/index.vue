<script setup lang="ts">
/*
 * Entwicklerportal › 01 Übersicht (nur Superuser): getrennt vom Einsatzportal. Kacheln je Bereich und was gerade
 * Aufmerksamkeit braucht. Weitere Bereiche (Deploy, Jobs, Fehlerprotokoll, Datenbank, Feature-Schalter,
 * Als Mitglied ansehen) kommen mit ihren Seiten dazu.
 */
import { apiError, fmtSlotTime } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Übersicht · Entwicklerportal · EUDEF', robots: 'noindex' })

const { data, error } = await useFetch('/api/dev/overview')

interface Todo { state: 'ok' | 'warn' | 'err', to: string, title: string, text: string }
const todos = computed<Todo[]>(() => {
  const g = data.value?.github
  if (!g) return []
  const out: Todo[] = []
  for (const e of g.errors) out.push({ state: 'err', to: '/entwickler/github', title: `GitHub: ${e.theme} lässt sich nicht abfragen`, text: e.error })
  if (g.notInChangelog) out.push({ state: 'warn', to: '/portal/changelog/redaktion?tab=eingang', title: `${g.notInChangelog} ${g.notInChangelog === 1 ? 'Änderung' : 'Änderungen'} nicht im Changelog`, text: 'Im Eingang der Redaktion übernehmen oder als intern markieren.' })
  return out
})
const DOT = { ok: 'bg-ok-text', warn: 'bg-warn', err: 'bg-danger-text' } as const
</script>

<template>
  <PortalPage title="Übersicht">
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
        Getrennt vom Einsatzportal, nur für Superuser. Hier steht alles, was das <b class="text-ink">Live-Portal</b> betrifft: was läuft, was wartet, was kaputt ist.
      </p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
        <DevTile
          to="/entwickler/github"
          label="GitHub"
          :value="`${data.github.repos} ${data.github.repos === 1 ? 'Repo' : 'Repos'}`"
          :state="data.github.errors.length ? 'err' : data.github.pending.length ? 'warn' : 'ok'"
          :sub="[
            `${data.github.notInChangelog} nicht im Changelog`,
            ...data.github.pending.map(p => `${p.theme}: ${p.count} nicht live`),
          ].join(' · ')"
        />
      </div>
      <div class="grid gap-4 min-[1100px]:grid-cols-2">
        <EuCard>
          <div class="flex items-center justify-between border-b border-line px-5 py-3">
            <EuLabel>BRAUCHT AUFMERKSAMKEIT</EuLabel>
            <span class="text-[12px] text-ink-dim">{{ todos.length }} offen</span>
          </div>
          <p
            v-if="!todos.length"
            class="m-0 px-5 py-4 text-[14px] text-ink-muted"
          >
            Nichts offen.
          </p>
          <NuxtLink
            v-for="(t, i) in todos"
            :key="i"
            :to="t.to"
            class="flex items-start gap-3 border-t border-line px-5 py-3 text-inherit no-underline first-of-type:border-t-0 hover:bg-surface-300"
            data-testid="dev-todo"
          >
            <span
              class="mt-1.5 size-2.5 shrink-0 rounded-full"
              :class="DOT[t.state]"
            />
            <span class="flex min-w-0 flex-1 flex-col text-[13px] text-ink-muted"><b class="text-[14px] font-semibold text-ink">{{ t.title }}</b>{{ t.text }}</span>
            <span class="font-mono text-[11px] tracking-[0.08em] text-accent-text">ÖFFNEN →</span>
          </NuxtLink>
        </EuCard>
        <EuCard class="flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft">
          <EuLabel>STAND</EuLabel>
          <p class="m-0">
            GitHub zuletzt abgefragt: {{ data.github.fetchedAt ? fmtSlotTime(data.github.fetchedAt) : '–' }} (höchstens alle 10 Minuten je Repo).
          </p>
        </EuCard>
      </div>
    </div>
  </PortalPage>
</template>
