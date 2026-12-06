<script setup lang="ts">
/*
 * 07 Changelog wie in der Demo (CL-01): je Eintrag Datum, Titel, Tags und Punkte, neueste oben, der neueste mit „NEU“.
 * Wer „Changelog pflegen“ (changelog.edit) hat, legt Einträge an, ändern und löschen sie (Tags kommagetrennt, ein Punkt je Zeile).
 */
import { berlinDate, formatGermanDate } from '@eudef/domain'
import { apiError } from '~/utils/format'

definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Changelog · EUDEF', robots: 'noindex' })

const toast = useToast()
const { data, error, refresh } = await useFetch('/api/changelog')

interface Draft { id: number | null, date: string, title: string, tags: string, items: string }
const draft = ref<Draft | null>(null)
const busy = ref(false)

function startNew() {
  draft.value = { id: null, date: berlinDate(new Date()), title: '', tags: '', items: '' }
}
function startEdit(e: { id: number, date: string, title: string, tags: string[], items: string[] }) {
  draft.value = { id: e.id, date: e.date, title: e.title, tags: e.tags.join(', '), items: e.items.join('\n') }
}
async function send(body: Record<string, unknown>, ok: string) {
  busy.value = true
  try {
    await $fetch('/api/admin/changelog', { method: 'POST', body })
    toast.add({ title: ok, color: 'success' })
    draft.value = null
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
function save() {
  const d = draft.value
  if (!d) return
  const entry = {
    date: d.date,
    title: d.title,
    tags: d.tags.split(',').map(t => t.trim()).filter(Boolean),
    items: d.items.split('\n').map(t => t.trim()).filter(Boolean),
  }
  return d.id ? send({ op: 'update', id: d.id, entry }, 'Eintrag gespeichert.') : send({ op: 'add', entry }, 'Eintrag angelegt.')
}
const confirmDelete = ref<number | null>(null)
</script>

<template>
  <PortalPage title="Changelog">
    <p
      v-if="error"
      class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted"
    >
      {{ apiError(error).message }}
    </p>
    <div
      v-else-if="data"
      class="flex flex-col gap-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="m-0 text-[14px] text-ink-soft">
          Was sich im Portal geändert hat – die neuesten Änderungen stehen oben.
        </p>
        <EuButton
          v-if="data.canEdit && !draft"
          size="s"
          data-testid="changelog-new"
          @click="startNew"
        >
          + Eintrag
        </EuButton>
      </div>

      <EuCard
        v-if="draft"
        :label="draft.id ? 'EINTRAG BEARBEITEN' : 'NEUER EINTRAG'"
        class="border-accent"
      >
        <form
          class="flex flex-col gap-3 px-5 py-4"
          data-testid="changelog-form"
          @submit.prevent="save"
        >
          <div class="flex flex-wrap gap-3">
            <EuField
              label="Datum"
              class="flex-[0_1_180px]"
            >
              <EuInput
                v-model="draft.date"
                type="date"
                required
              />
            </EuField>
            <EuField
              label="Titel"
              class="flex-[2_1_320px]"
            >
              <EuInput
                v-model="draft.title"
                required
                maxlength="255"
              />
            </EuField>
            <EuField
              label="Tags (kommagetrennt)"
              class="flex-[1_1_220px]"
            >
              <EuInput
                v-model="draft.tags"
                placeholder="z. B. Portal, Modset"
              />
            </EuField>
          </div>
          <EuField
            label="Punkte (einer je Zeile)"
          >
            <EuInput
              v-model="draft.items"
              as="textarea"
              rows="5"
              required
            />
          </EuField>
          <div class="flex flex-wrap justify-end gap-2.5">
            <EuButton
              variant="ghost"
              @click="draft = null"
            >
              Abbrechen
            </EuButton>
            <EuButton
              variant="primary"
              type="submit"
              :disabled="busy"
            >
              {{ draft.id ? 'Speichern' : 'Eintrag anlegen' }}
            </EuButton>
          </div>
        </form>
      </EuCard>

      <p
        v-if="!data.entries.length"
        class="m-0 rounded-md border border-dashed border-line-strong p-5 text-[14px] text-ink-muted"
      >
        Noch keine Einträge.
      </p>
      <ol class="m-0 flex list-none flex-col gap-4 p-0">
        <li
          v-for="(c, i) in data.entries"
          :key="c.id"
          class="rounded-md border border-line bg-surface-200"
          data-testid="changelog-entry"
        >
          <div class="flex flex-wrap items-baseline gap-x-3.5 gap-y-2 border-b border-line px-5 py-3.5">
            <span class="font-mono text-[12px] text-accent-text">{{ formatGermanDate(c.date) }}</span>
            <h2 class="m-0 font-display text-[20px] leading-[1.2] font-bold uppercase">
              {{ c.title }}
            </h2>
            <span
              v-if="i === 0"
              class="rounded-xs bg-accent px-1.75 py-0.5 font-mono text-[10px] tracking-widest text-on-accent"
            >NEU</span>
            <span class="ml-auto flex flex-wrap items-center gap-1.5">
              <span
                v-for="t in c.tags"
                :key="t"
                class="rounded-sm border border-line-strong px-2 py-0.5 text-[12px] text-ink-soft"
              >{{ t }}</span>
              <template v-if="data.canEdit">
                <EuButton
                  v-if="data.canPostDiscord"
                  size="s"
                  variant="discord"
                  :disabled="busy"
                  :title="c.discordPostedAt ? `Auf Discord gepostet am ${new Date(c.discordPostedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}` : 'In den Changelog-Channel auf Discord posten'"
                  data-testid="changelog-discord"
                  @click="send({ op: 'discord', id: c.id }, 'Wird in der nächsten Minute auf Discord gepostet.')"
                >
                  {{ c.discordPostedAt ? 'Erneut auf Discord' : 'Auf Discord posten' }}
                </EuButton>
                <EuButton
                  size="s"
                  variant="ghost"
                  :aria-label="`${c.title} bearbeiten`"
                  @click="startEdit(c)"
                >
                  ✎
                </EuButton>
                <EuButton
                  v-if="confirmDelete !== c.id"
                  size="icon"
                  variant="danger"
                  :aria-label="`${c.title} löschen`"
                  @click="confirmDelete = c.id"
                >
                  ×
                </EuButton>
                <EuButton
                  v-else
                  size="s"
                  variant="danger"
                  :disabled="busy"
                  @click="send({ op: 'delete', id: c.id }, 'Eintrag gelöscht.'); confirmDelete = null"
                >
                  Wirklich löschen
                </EuButton>
              </template>
            </span>
          </div>
          <ul class="m-0 flex list-disc flex-col gap-1.75 pt-3.5 pr-5 pb-4 pl-9.5 text-[14px] leading-normal text-ink-soft">
            <li
              v-for="(x, xi) in c.items"
              :key="xi"
            >
              {{ x }}
            </li>
          </ul>
        </li>
      </ol>
    </div>
  </PortalPage>
</template>
