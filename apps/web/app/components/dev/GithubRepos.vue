<script setup lang="ts">
/*
 * Entwicklerportal › 03 GitHub › Repositories: das Portal-Repo (fest aus NUXT_GITHUB_REPO, steuert den Deploy; nur
 * Thema und Farbe änderbar) und weitere Repos, z. B. Mods oder Server-Skripte, auch öffentliche Repos anderer Nutzer.
 * Je Repo: Thema mit Farbe, Quelle (gemergte PRs oder Commits auf dem Hauptzweig), Release-Zweig (live = dort
 * angekommen; leer = live beim Merge), Changelog-Eingang mit Standard-Bereich und Sichtbarkeit, Zugriff über das
 * Portal-Token oder ein eigenes (verschlüsselt gespeichert). „Prüfen“ fragt GitHub, ob Repo und Zweige erreichbar sind.
 */
import {
  CHANGELOG_AREAS, CHANGELOG_LIMITS, CHANGELOG_VISIBILITY, CHANGELOG_VISIBILITY_LABELS, GITHUB_THEME_COLORS,
  GITHUB_THEME_LABELS, type GithubThemeColor,
} from '@eudef/domain'
import { apiError } from '~/utils/format'
import { themeHex } from '~/utils/github-theme'

const emit = defineEmits<{ changed: [] }>()
const { data, error, refresh } = useFetch('/api/dev/github/repos')
type Repo = NonNullable<typeof data.value>['repos'][number]
const toast = useToast()

interface Form {
  id: number | null
  fixed: boolean
  repo: string
  theme: string
  color: GithubThemeColor
  source: 'pulls' | 'commits'
  branch: string
  releaseBranch: string
  inbox: boolean
  area: string
  visibility: 'all' | 'admin' | 'superuser'
  tokenMode: 'portal' | 'own'
  token: string
  hadToken: boolean
}
const EMPTY: Form = { id: null, fixed: false, repo: '', theme: '', color: 'tuerkis', source: 'pulls', branch: 'main', releaseBranch: '', inbox: true, area: '', visibility: 'all', tokenMode: 'portal', token: '', hadToken: false }
const form = reactive<Form>({ ...EMPTY })
const open = ref(false)
const check = ref<{ ok: boolean, text: string } | null>(null)
const confirmDelete = ref(false)

function edit(r: Repo | null) {
  check.value = null
  confirmDelete.value = false
  Object.assign(form, r
    ? { id: r.id, fixed: r.fixed, repo: r.repo, theme: r.theme, color: r.color, source: r.source, branch: r.branch, releaseBranch: r.releaseBranch, inbox: r.inbox, area: r.area, visibility: r.visibility, tokenMode: r.ownToken ? 'own' : 'portal', token: '', hadToken: r.ownToken }
    : EMPTY)
  open.value = true
}

const busy = ref(false)
async function post(body: Record<string, unknown>) {
  busy.value = true
  try {
    return await $fetch<{ id?: number, ok?: true, check?: { repo: string, private: boolean, defaultBranch: string, branchOk: boolean, releaseBranchOk: boolean | null } }>('/api/dev/github/repos', { method: 'POST', body })
  }
  finally {
    busy.value = false
  }
}

async function runCheck() {
  const f = form
  check.value = null
  try {
    const r = await post({ op: 'check', repo: f.repo, branch: f.branch.trim(), releaseBranch: f.releaseBranch.trim(), token: f.tokenMode === 'own' ? f.token : '', id: f.tokenMode === 'own' && f.id ? f.id : undefined })
    const c = r.check!
    const parts = [`${c.repo} gefunden (${c.private ? 'privat' : 'öffentlich'}, Standardzweig ${c.defaultBranch}).`]
    parts.push(c.branchOk ? `Zweig ${f.branch} ok.` : `Zweig ${f.branch} gibt es nicht.`)
    if (c.releaseBranchOk !== null) parts.push(c.releaseBranchOk ? `Release-Zweig ${f.releaseBranch} ok.` : `Release-Zweig ${f.releaseBranch} gibt es nicht.`)
    check.value = { ok: c.branchOk && c.releaseBranchOk !== false, text: parts.join(' ') }
    if (!f.theme.trim()) f.theme = c.repo.split('/')[1]?.slice(0, 40) ?? ''
  }
  catch (e) {
    check.value = { ok: false, text: apiError(e).message }
  }
}

async function save() {
  const f = form
  try {
    if (f.fixed) {
      await post({ op: 'portal', theme: f.theme, color: f.color })
    }
    else {
      const repo = {
        repo: f.repo, theme: f.theme, color: f.color, source: f.source, branch: f.branch.trim(), releaseBranch: f.releaseBranch.trim(),
        inbox: f.inbox, area: f.area.trim(), visibility: f.visibility,
        token: f.tokenMode === 'own' ? f.token.trim() : '',
        clearToken: f.tokenMode === 'portal' && f.hadToken,
      }
      if (f.tokenMode === 'own' && !f.hadToken && !repo.token) {
        toast.add({ title: 'Bitte das eigene Token eintragen oder „Portal-Token“ wählen.', color: 'error' })
        return
      }
      await post(f.id ? { op: 'update', id: f.id, repo } : { op: 'create', repo })
    }
    toast.add({ title: f.id || f.fixed ? 'Gespeichert.' : `${f.repo} eingetragen. Der erste Abgleich läuft im nächsten Takt.`, color: 'success' })
    open.value = false
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

async function remove() {
  const f = form
  if (!f.id) return
  try {
    await post({ op: 'delete', id: f.id })
    toast.add({ title: `${f.repo} entfernt.`, color: 'success' })
    open.value = false
    await refresh()
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
}

function liveText(r: Repo) {
  return r.releaseBranch ? `im Zweig ${r.releaseBranch}` : 'sofort (gemergt = live)'
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) open.value = false
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <p
    v-if="error && !data"
    class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
  >
    {{ apiError(error).message }}
  </p>
  <div
    v-else-if="data"
    class="flex flex-col gap-4"
  >
    <EuCard>
      <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-5 py-3">
        <span class="font-mono text-[11px] tracking-[0.08em] text-ink-muted uppercase">Repositories · {{ data.repos.length }}</span>
        <EuButton
          size="s"
          variant="primary"
          data-testid="repo-new"
          @click="edit(null)"
        >
          + Repository hinzufügen
        </EuButton>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[860px] border-collapse text-left text-[13px]">
          <thead>
            <tr class="font-mono text-[11px] tracking-[0.06em] text-ink-dim uppercase">
              <th class="px-5 py-2.5 font-normal">
                Thema
              </th>
              <th class="px-3 py-2.5 font-normal">
                Repository
              </th>
              <th class="px-3 py-2.5 font-normal">
                Quelle
              </th>
              <th class="px-3 py-2.5 font-normal">
                Live, wenn …
              </th>
              <th class="px-3 py-2.5 font-normal">
                Changelog-Eingang
              </th>
              <th class="px-3 py-2.5 font-normal">
                Zugriff
              </th>
              <th class="px-5 py-2.5" />
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in data.repos"
              :key="r.key"
              class="border-t border-line align-top"
              data-testid="repo-row"
            >
              <td class="px-5 py-3">
                <GithubThemeChip
                  :theme="r.theme"
                  :color="r.color"
                />
              </td>
              <td class="px-3 py-3">
                <a
                  :href="r.url"
                  target="_blank"
                  rel="noopener"
                  class="font-mono font-semibold text-ink no-underline hover:underline"
                >{{ r.repo }}</a>
                <br><span class="text-[12px] text-ink-dim">{{ r.fixed ? 'fest (NUXT_GITHUB_REPO) · steuert den Deploy' : 'weiteres Repo' }}</span>
              </td>
              <td class="px-3 py-3 text-ink-soft">
                {{ r.source === 'pulls' ? 'Gemergte PRs' : 'Commits auf dem Hauptzweig' }}
                <br><span class="text-[12px] text-ink-dim">Zweig {{ r.branch }}</span>
              </td>
              <td class="px-3 py-3 text-ink-soft">
                {{ liveText(r) }}
              </td>
              <td class="px-3 py-3 text-ink-soft">
                <template v-if="r.inbox">
                  an<br><span class="text-[12px] text-ink-dim">Bereich {{ r.area || 'aus PR' }} · {{ CHANGELOG_VISIBILITY_LABELS[r.visibility] }}</span>
                </template>
                <span
                  v-else
                  class="text-ink-dim"
                >aus</span>
              </td>
              <td class="px-3 py-3 text-ink-soft">
                {{ r.ownToken ? 'eigenes Token' : 'Portal-Token' }}
              </td>
              <td class="px-5 py-3 text-right">
                <EuButton
                  size="s"
                  data-testid="repo-edit"
                  @click="edit(r)"
                >
                  Bearbeiten
                </EuButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </EuCard>

    <div class="grid gap-4 min-[900px]:grid-cols-2">
      <EuCard class="flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft">
        <EuLabel>ABFRAGEN AN GITHUB</EuLabel>
        <p class="m-0">
          Jedes Repo wird höchstens alle 10 Minuten abgeglichen (gemergte und offene PRs bzw. Commits, Abgleich mit dem Release-Zweig). „Aktualisieren“ fragt alle Repos sofort, höchstens alle 30 Sekunden.
        </p>
        <p
          class="m-0"
          :class="data.hasToken ? '' : 'text-warn-text'"
        >
          {{ data.hasToken ? 'Portal-Token gesetzt: 5.000 Abfragen pro Stunde.' : 'Ohne NUXT_GITHUB_TOKEN sind es nur 60 Abfragen pro Stunde. Das reicht schon für das Portal-Repo allein kaum.' }}
        </p>
        <p class="m-0 text-ink-dim">
          Öffentliche Repos anderer Nutzer liest jedes Token. Ein eigenes Token braucht es nur für fremde private Repos (nur Lesen: Contents, Pull requests, Metadata).
        </p>
      </EuCard>
      <EuCard class="flex flex-col gap-2 px-5 py-4 text-[13px] text-ink-soft">
        <EuLabel>SO WIRKT DAS THEMA</EuLabel>
        <p class="m-0">
          • <b class="text-ink">Hier und in der Redaktion</b>: farbiger Chip an jeder Änderung, Filter je Repo.
        </p>
        <p class="m-0">
          • <b class="text-ink">Eingang</b>: neue Änderungen kommen mit Standard-Bereich und -Sichtbarkeit des Repos.
        </p>
        <p class="m-0">
          • <b class="text-ink">„Sobald live“</b> beim Veröffentlichen wartet, bis alle verknüpften Änderungen im Release-Zweig ihres Repos sind.
        </p>
        <p class="m-0">
          • <b class="text-ink">Mitglieder</b> sehen im Changelog nur den Bereich, keine Repos und keine Nummern.
        </p>
      </EuCard>
    </div>

    <div
      v-if="open"
      class="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-black/70 p-4"
      @click.self="open = false"
    >
      <div
        class="flex w-[min(620px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5"
        role="dialog"
        aria-modal="true"
        :aria-label="form.id || form.fixed ? 'Repository bearbeiten' : 'Repository hinzufügen'"
        data-testid="repo-dialog"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 font-display text-[22px] font-bold uppercase">
            {{ form.id || form.fixed ? 'Repository bearbeiten' : 'Repository hinzufügen' }}
          </h2>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            @click="open = false"
          >
            ×
          </EuButton>
        </div>

        <EuField
          label="Repository"
          :hint="form.fixed ? 'Kommt aus NUXT_GITHUB_REPO und steuert den Deploy. Repo, Quelle und Zweige sind hier fest.' : 'besitzer/name oder Link, z. B. https://github.com/besitzer/name'"
        >
          <div class="flex gap-2">
            <EuInput
              v-model="form.repo"
              class="flex-1"
              placeholder="besitzer/name"
              :disabled="form.fixed"
              data-testid="repo-name"
            />
            <EuButton
              v-if="!form.fixed"
              :disabled="busy || !form.repo.trim()"
              data-testid="repo-check"
              @click="runCheck"
            >
              Prüfen
            </EuButton>
          </div>
        </EuField>
        <p
          v-if="check"
          class="m-0 -mt-2 text-[13px]"
          :class="check.ok ? 'text-ok-text' : 'text-danger-text'"
          data-testid="repo-check-result"
        >
          {{ check.text }}
        </p>

        <div class="flex flex-wrap items-end gap-3.5">
          <EuField
            label="Thema"
            class="flex-[1_1_200px]"
          >
            <EuInput
              v-model="form.theme"
              placeholder="z. B. Mods"
              :maxlength="40"
              data-testid="repo-theme"
            />
          </EuField>
          <div
            class="flex flex-col gap-1.5 text-[13px] text-ink-muted"
            role="radiogroup"
            aria-label="Farbe"
          >
            Farbe
            <div class="flex gap-2">
              <label
                v-for="c in GITHUB_THEME_COLORS"
                :key="c"
                :title="GITHUB_THEME_LABELS[c]"
                class="cursor-pointer"
              >
                <input
                  v-model="form.color"
                  type="radio"
                  :value="c"
                  class="peer sr-only"
                  :aria-label="GITHUB_THEME_LABELS[c]"
                >
                <span
                  class="block size-6 rounded-full border-2 border-transparent shadow-[0_0_0_1px_var(--line-strong)] peer-checked:border-bg peer-focus-visible:outline-2 peer-focus-visible:outline-accent"
                  :style="{ background: themeHex(c), boxShadow: form.color === c ? `0 0 0 2px ${themeHex(c)}` : undefined }"
                />
              </label>
            </div>
          </div>
        </div>

        <fieldset
          class="m-0 flex flex-col gap-2 border-0 p-0"
          :disabled="form.fixed"
        >
          <legend class="mb-1.5 p-0 text-[13px] text-ink-muted">
            Was zählt als Änderung?
          </legend>
          <label class="flex cursor-pointer items-start gap-2.5 text-[14px]">
            <input
              v-model="form.source"
              type="radio"
              value="pulls"
              class="mt-1 [accent-color:var(--accent)]"
            >
            <span><b class="font-semibold">Gemergte Pull Requests</b><br><span class="text-[12px] text-ink-muted">Ein Eintrag je PR, wie beim Portal. Abschnitt „Für Mitglieder“ wird gelesen.</span></span>
          </label>
          <label class="flex cursor-pointer items-start gap-2.5 text-[14px]">
            <input
              v-model="form.source"
              type="radio"
              value="commits"
              class="mt-1 [accent-color:var(--accent)]"
              data-testid="repo-source-commits"
            >
            <span><b class="font-semibold">Commits auf dem Hauptzweig</b><br><span class="text-[12px] text-ink-muted">Für Repos, in die direkt gepusht wird. Ein Eintrag je Commit, Merge-Commits fallen weg.</span></span>
          </label>
          <div class="mt-1 flex flex-wrap gap-3.5">
            <EuField
              label="Hauptzweig"
              class="w-[200px]"
            >
              <EuInput
                v-model="form.branch"
                data-testid="repo-branch"
              />
            </EuField>
            <EuField
              label="Release-Zweig (optional)"
              hint="Live = im Release-Zweig angekommen. Leer = live, sobald gemergt."
              class="flex-[1_1_220px]"
            >
              <EuInput
                v-model="form.releaseBranch"
                placeholder="z. B. release oder live"
                data-testid="repo-release"
              />
            </EuField>
          </div>
        </fieldset>

        <fieldset
          v-if="!form.fixed"
          class="m-0 flex flex-col gap-2 border-0 p-0"
        >
          <legend class="mb-1.5 p-0 text-[13px] text-ink-muted">
            Changelog
          </legend>
          <label class="flex cursor-pointer items-center gap-2.5 text-[14px]">
            <input
              v-model="form.inbox"
              type="checkbox"
              class="m-0 size-5 cursor-pointer [accent-color:var(--accent)]"
              data-testid="repo-inbox"
            >
            Neue Änderungen landen im Eingang der Redaktion
          </label>
          <div class="flex flex-wrap gap-3.5 pl-7.5">
            <EuField
              label="Standard-Bereich"
              class="w-[200px]"
            >
              <EuInput
                v-model="form.area"
                list="repo-areas"
                placeholder="aus dem PR"
                :maxlength="CHANGELOG_LIMITS.area"
              />
            </EuField>
            <EuField
              label="Standard-Sichtbarkeit"
              class="w-[180px]"
            >
              <EuInput
                v-model="form.visibility"
                as="select"
              >
                <option
                  v-for="v in CHANGELOG_VISIBILITY"
                  :key="v"
                  :value="v"
                >
                  {{ CHANGELOG_VISIBILITY_LABELS[v] }}
                </option>
              </EuInput>
            </EuField>
          </div>
          <datalist id="repo-areas">
            <option
              v-for="a in CHANGELOG_AREAS"
              :key="a"
              :value="a"
            />
          </datalist>
        </fieldset>

        <fieldset
          v-if="!form.fixed"
          class="m-0 flex flex-col gap-2 border-0 p-0"
        >
          <legend class="mb-1.5 p-0 text-[13px] text-ink-muted">
            Zugriff
          </legend>
          <label class="flex cursor-pointer items-start gap-2.5 text-[14px]">
            <input
              v-model="form.tokenMode"
              type="radio"
              value="portal"
              class="mt-1 [accent-color:var(--accent)]"
            >
            <span><b class="font-semibold">Portal-Token (NUXT_GITHUB_TOKEN)</b><br><span class="text-[12px] text-ink-muted">Reicht für öffentliche Repos, auch von anderen Nutzern.</span></span>
          </label>
          <label class="flex cursor-pointer items-start gap-2.5 text-[14px]">
            <input
              v-model="form.tokenMode"
              type="radio"
              value="own"
              class="mt-1 [accent-color:var(--accent)]"
              :disabled="!data.canStoreToken"
            >
            <span><b class="font-semibold">Eigenes Token</b><br><span class="text-[12px] text-ink-muted">{{ data.canStoreToken ? 'Für fremde private Repos. Wird verschlüsselt gespeichert (NUXT_SECRET_KEY).' : 'Geht erst mit NUXT_SECRET_KEY.' }}</span></span>
          </label>
          <EuInput
            v-if="form.tokenMode === 'own'"
            v-model="form.token"
            type="password"
            autocomplete="off"
            class="ml-7.5 max-w-[320px]"
            :placeholder="form.hadToken ? '•••••••• (gespeichert, leer lassen = behalten)' : 'github_pat_…'"
          />
        </fieldset>

        <div class="flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
          <template v-if="form.id">
            <EuButton
              v-if="!confirmDelete"
              variant="danger"
              class="mr-auto"
              data-testid="repo-delete"
              @click="confirmDelete = true"
            >
              Entfernen
            </EuButton>
            <span
              v-else
              class="mr-auto flex flex-wrap items-center gap-2 text-[13px] text-ink-muted"
            >
              Verweise in Ausgaben bleiben, zeigen aber nichts mehr.
              <EuButton
                variant="danger"
                size="s"
                :disabled="busy"
                data-testid="repo-delete-confirm"
                @click="remove"
              >
                Wirklich entfernen
              </EuButton>
            </span>
          </template>
          <EuButton @click="open = false">
            Abbrechen
          </EuButton>
          <EuButton
            variant="primary"
            :disabled="busy || !form.theme.trim() || (!form.fixed && !form.repo.trim())"
            data-testid="repo-save"
            @click="save"
          >
            Speichern
          </EuButton>
        </div>
      </div>
    </div>
  </div>
</template>
