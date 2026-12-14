<script setup lang="ts">
/*
 * Arsenal › Spieler-Items: Items, die einzelne Spieler (per SteamID) zusätzlich bekommen. Später kommen sie aus dem Shop
 * (Herkunft „Shop“), hier lassen sie sich von Hand vergeben („Vergeben“), ändern und entziehen.
 * Beschränkung auf Waffenklassen: alle, nur bestimmte oder alle außer bestimmten (Waffenklasse der gewählten Rolle).
 * „Immer erlaubt“: auch in Missionen, die Spieler-Items abschalten (Missionsvariable im Script).
 */
import { ARSENAL_CLASSES } from '@eudef/domain'
import { apiError, fmtDay } from '~/utils/format'

defineProps<{ canEdit: boolean }>()
const toast = useToast()

type Scope = 'alle' | 'nur' | 'ausser'
interface Item {
  id: number
  steamId: string
  spieler: string | null
  member: { id: number, callsign: string } | null
  klassenname: string
  bezeichnung: string | null
  scope: Scope
  classes: string[]
  immerErlaubt: boolean
  gueltigBis: string | null
  expired: boolean
  herkunft: string
  createdBy: string | null
}

const search = ref('')
const term = ref('')
let debounce: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(debounce)
  debounce = setTimeout(() => (term.value = v.trim()), 250)
})
const showExpired = ref(false)
const query = computed(() => ({ q: term.value || undefined, abgelaufen: showExpired.value ? '1' : '0' }))
const { data, error, refresh } = await useFetch<{ rows: Item[], pools: string[], members: { id: number, callsign: string, steamId: string }[] }>('/api/admin/arsenal/players', { query, watch: [query] })

/** Waffenklassen zur Auswahl plus schon gespeicherte, die es nicht mehr gibt (zum Abwählen) */
const poolsWith = (kept: readonly string[]) => [...(data.value?.pools ?? []), ...kept.filter(c => !data.value?.pools.includes(c))]
const POOL_LABEL = Object.fromEntries(ARSENAL_CLASSES.map(c => [c.pool, c.pool === 'Keine' ? 'Keine (Allgemein)' : c.label]))
const scopeText = (r: Pick<Item, 'scope' | 'classes'>) => r.scope === 'alle' ? 'alle Waffenklassen' : `${r.scope === 'nur' ? 'nur' : 'außer'} ${r.classes.map(c => POOL_LABEL[c] ?? c).join(', ')}`

const busy = ref<string | null>(null)
async function call<T>(id: string, fn: () => Promise<T>, ok?: () => string) {
  busy.value = id
  try {
    const r = await fn()
    if (ok) toast.add({ title: ok(), color: 'success' })
    await refresh()
    return r
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    return null
  }
  finally {
    busy.value = null
  }
}

/* Vergeben */
const form = reactive({ memberId: null as number | null, byHand: false, steamId: '', klassenname: '', bezeichnung: '', scope: 'alle' as Scope, classes: [] as string[], immerErlaubt: false, gueltigBis: '' })
function togglePool(list: string[], pool: string, on: boolean) {
  const i = list.indexOf(pool)
  if (on && i < 0) list.push(pool)
  if (!on && i >= 0) list.splice(i, 1)
}
function grant() {
  const body = {
    ...(form.byHand ? { steamId: form.steamId.trim() } : { memberId: form.memberId ?? undefined }),
    klassenname: form.klassenname.trim(),
    bezeichnung: form.bezeichnung.trim() || null,
    scope: form.scope,
    classes: form.scope === 'alle' ? [] : form.classes,
    immerErlaubt: form.immerErlaubt,
    gueltigBis: form.gueltigBis || null,
  }
  return call('grant', () => $fetch('/api/admin/arsenal/players', { method: 'POST', body }), () => {
    Object.assign(form, { klassenname: '', bezeichnung: '' })
    return 'Spieler-Item vergeben.'
  })
}

/* Bearbeiten */
const editing = ref<number | null>(null)
const draft = reactive({ scope: 'alle' as Scope, classes: [] as string[], immerErlaubt: false, gueltigBis: '', bezeichnung: '' })
function edit(r: Item) {
  editing.value = r.id
  Object.assign(draft, { scope: r.scope, classes: [...r.classes], immerErlaubt: r.immerErlaubt, gueltigBis: r.gueltigBis ? r.gueltigBis.slice(0, 10) : '', bezeichnung: r.bezeichnung ?? '' })
}
const save = (r: Item) => call(`row-${r.id}`, () => $fetch(`/api/admin/arsenal/players/${r.id}`, { method: 'PATCH', body: { scope: draft.scope, classes: draft.scope === 'alle' ? [] : draft.classes, immerErlaubt: draft.immerErlaubt, gueltigBis: draft.gueltigBis || null, bezeichnung: draft.bezeichnung.trim() || null } }), () => {
  editing.value = null
  return 'Gespeichert.'
})
const confirmRevoke = ref<number | null>(null)
const revoke = (r: Item) => call(`row-${r.id}`, () => $fetch(`/api/admin/arsenal/players/${r.id}`, { method: 'DELETE' }), () => {
  confirmRevoke.value = null
  return `${r.klassenname} entzogen.`
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <EuNotice
      v-if="error"
      variant="danger"
      title="Spieler-Items nicht lesbar"
      data-testid="arsenal-players-error"
    >
      {{ apiError(error).message }}
    </EuNotice>
    <template v-else-if="data">
      <EuCard
        v-if="canEdit"
        data-testid="arsenal-grant"
      >
        <EuCardHead>
          <EuLabel>SPIELER-ITEM VERGEBEN</EuLabel>
        </EuCardHead>
        <form
          class="flex flex-col gap-3 px-5 py-3.5"
          @submit.prevent="grant"
        >
          <div class="grid gap-3 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]">
            <EuField
              v-if="!form.byHand"
              label="Mitglied (mit Steam-Verknüpfung)"
            >
              <EuInput
                v-model="form.memberId"
                as="select"
                data-testid="arsenal-grant-member"
              >
                <option :value="null">
                  Bitte wählen …
                </option>
                <option
                  v-for="m in data.members"
                  :key="m.id"
                  :value="m.id"
                >
                  {{ m.callsign }}
                </option>
              </EuInput>
            </EuField>
            <EuField
              v-else
              label="SteamID64"
              hint="17 Ziffern"
            >
              <EuInput
                v-model="form.steamId"
                inputmode="numeric"
                maxlength="17"
                class="font-mono"
                data-testid="arsenal-grant-steam"
              />
            </EuField>
            <EuField label="Klassenname">
              <EuInput
                v-model="form.klassenname"
                maxlength="255"
                class="font-mono"
                required
                data-testid="arsenal-grant-name"
              />
            </EuField>
            <EuField label="Bezeichnung (optional)">
              <EuInput
                v-model="form.bezeichnung"
                maxlength="2000"
              />
            </EuField>
            <EuField
              label="Gültig bis (optional)"
              hint="leer = dauerhaft; danach löscht der nächtliche Abgleich die Zeile"
            >
              <EuInput
                v-model="form.gueltigBis"
                type="date"
                data-testid="arsenal-grant-until"
              />
            </EuField>
          </div>
          <EuCheckLabel v-model="form.byHand">
            SteamID von Hand eingeben (Spieler ohne Konto im Portal)
          </EuCheckLabel>
          <fieldset class="m-0 flex flex-col gap-2 border-0 p-0">
            <legend class="mb-1 text-[13px] text-ink-muted">
              Gilt für
            </legend>
            <div class="flex flex-wrap gap-4 text-[14px]">
              <label
                v-for="o in [{ v: 'alle', t: 'alle Waffenklassen' }, { v: 'nur', t: 'nur bestimmte' }, { v: 'ausser', t: 'alle außer' }]"
                :key="o.v"
                class="flex cursor-pointer items-center gap-2"
              >
                <input
                  v-model="form.scope"
                  type="radio"
                  name="arsenal-grant-scope"
                  :value="o.v"
                  class="size-4 [accent-color:var(--accent)]"
                  :data-testid="`arsenal-grant-scope-${o.v}`"
                >{{ o.t }}
              </label>
            </div>
            <div
              v-if="form.scope !== 'alle'"
              class="flex flex-wrap gap-x-4 gap-y-2"
            >
              <EuCheckLabel
                v-for="p in data.pools"
                :key="p"
                :model-value="form.classes.includes(p)"
                :data-testid="`arsenal-grant-pool-${p}`"
                @update:model-value="togglePool(form.classes, p, $event)"
              >
                {{ POOL_LABEL[p] ?? p }}
              </EuCheckLabel>
            </div>
          </fieldset>
          <EuCheckLabel
            v-model="form.immerErlaubt"
            data-testid="arsenal-grant-always"
          >
            Immer erlaubt, auch in Missionen, die Spieler-Items abschalten
          </EuCheckLabel>
          <div>
            <EuButton
              type="submit"
              variant="primary"
              :disabled="busy === 'grant' || !form.klassenname.trim() || (form.byHand ? !form.steamId.trim() : !form.memberId)"
              data-testid="arsenal-grant-submit"
            >
              Vergeben
            </EuButton>
          </div>
        </form>
      </EuCard>

      <div class="flex flex-wrap items-end gap-3">
        <EuField
          label="Suche"
          class="min-w-60 flex-1"
        >
          <EuInput
            v-model="search"
            type="search"
            placeholder="Mitglied, SteamID oder Klassenname"
            data-testid="arsenal-players-search"
          />
        </EuField>
        <EuCheckLabel
          v-model="showExpired"
          class="pb-2.5"
          data-testid="arsenal-players-expired"
        >
          Abgelaufene zeigen
        </EuCheckLabel>
        <span class="pb-2.5 text-[13px] text-ink-muted">{{ data.rows.length }} Einträge</span>
      </div>

      <EuCard>
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-[13px]">
            <thead>
              <tr class="text-left font-mono text-[10px] tracking-[0.12em] text-ink-muted uppercase">
                <th class="px-4 py-2.5 font-medium">
                  Spieler
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Klassenname
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Gilt für
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Gültig bis
                </th>
                <th class="px-3 py-2.5 font-medium">
                  Herkunft
                </th>
                <th
                  v-if="canEdit"
                  class="px-4 py-2.5"
                />
              </tr>
            </thead>
            <tbody>
              <tr v-if="!data.rows.length">
                <td
                  colspan="6"
                  class="border-t border-line px-4 py-4 text-ink-muted"
                >
                  Keine Spieler-Items.
                </td>
              </tr>
              <tr
                v-for="r in data.rows"
                :key="r.id"
                class="border-t border-line align-top"
                :class="[r.expired ? 'opacity-60' : '', busy === `row-${r.id}` ? 'opacity-60' : '']"
                data-testid="arsenal-player-row"
              >
                <td class="px-4 py-2">
                  <span class="font-semibold">{{ r.member?.callsign ?? r.spieler ?? 'unbekannt' }}</span>
                  <span class="block font-mono text-[11px] text-ink-dim">{{ r.steamId }}</span>
                </td>
                <td class="px-3 py-2">
                  <span class="font-mono break-all">{{ r.klassenname }}</span>
                  <span
                    v-if="r.bezeichnung"
                    class="block text-ink-muted"
                  >{{ r.bezeichnung }}</span>
                </td>
                <template v-if="editing === r.id">
                  <td
                    class="px-3 py-2"
                    colspan="3"
                  >
                    <div class="flex flex-col gap-2">
                      <div class="flex flex-wrap gap-3">
                        <label
                          v-for="o in [{ v: 'alle', t: 'alle' }, { v: 'nur', t: 'nur' }, { v: 'ausser', t: 'außer' }]"
                          :key="o.v"
                          class="flex cursor-pointer items-center gap-1.5"
                        >
                          <input
                            v-model="draft.scope"
                            type="radio"
                            :name="`arsenal-edit-scope-${r.id}`"
                            :value="o.v"
                            class="size-4 [accent-color:var(--accent)]"
                          >{{ o.t }}
                        </label>
                      </div>
                      <div
                        v-if="draft.scope !== 'alle'"
                        class="flex flex-wrap gap-x-3 gap-y-1.5"
                      >
                        <EuCheckLabel
                          v-for="p in poolsWith(draft.classes)"
                          :key="p"
                          :model-value="draft.classes.includes(p)"
                          @update:model-value="togglePool(draft.classes, p, $event)"
                        >
                          {{ POOL_LABEL[p] ?? p }}
                        </EuCheckLabel>
                      </div>
                      <div class="flex flex-wrap items-center gap-3">
                        <EuInput
                          v-model="draft.gueltigBis"
                          type="date"
                          size="s"
                          aria-label="Gültig bis"
                        />
                        <EuInput
                          v-model="draft.bezeichnung"
                          size="s"
                          maxlength="2000"
                          placeholder="Bezeichnung"
                          aria-label="Bezeichnung"
                        />
                        <EuCheckLabel v-model="draft.immerErlaubt">
                          Immer erlaubt
                        </EuCheckLabel>
                      </div>
                    </div>
                  </td>
                </template>
                <template v-else>
                  <td class="px-3 py-2">
                    {{ scopeText(r) }}
                    <EuChip
                      v-if="r.immerErlaubt"
                      variant="gold"
                      size="s"
                      class="ml-1"
                      title="Auch in Missionen, die Spieler-Items abschalten"
                    >
                      immer
                    </EuChip>
                  </td>
                  <td class="px-3 py-2 whitespace-nowrap">
                    {{ r.gueltigBis ? fmtDay(r.gueltigBis.slice(0, 10)) : 'dauerhaft' }}
                    <EuChip
                      v-if="r.expired"
                      variant="dim"
                      size="s"
                    >
                      abgelaufen
                    </EuChip>
                  </td>
                  <td class="px-3 py-2 text-ink-muted">
                    {{ r.herkunft || '–' }}
                    <span
                      v-if="r.createdBy"
                      class="block text-[12px]"
                    >{{ r.createdBy }}</span>
                  </td>
                </template>
                <td
                  v-if="canEdit"
                  class="px-4 py-1.5"
                >
                  <span
                    v-if="editing === r.id"
                    class="flex justify-end gap-1.5"
                  >
                    <EuButton
                      size="s"
                      variant="primary"
                      :disabled="busy === `row-${r.id}`"
                      data-testid="arsenal-player-save"
                      @click="save(r)"
                    >Speichern</EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="editing = null"
                    >Abbrechen</EuButton>
                  </span>
                  <span
                    v-else-if="confirmRevoke === r.id"
                    class="flex items-center justify-end gap-1.5 whitespace-nowrap"
                  >
                    <span class="text-[12px] text-ink-muted">Entziehen?</span>
                    <EuButton
                      size="s"
                      variant="danger"
                      data-testid="arsenal-player-revoke-yes"
                      @click="revoke(r)"
                    >Ja</EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      @click="confirmRevoke = null"
                    >Nein</EuButton>
                  </span>
                  <span
                    v-else
                    class="flex justify-end gap-1.5"
                  >
                    <EuButton
                      size="s"
                      data-testid="arsenal-player-edit"
                      @click="edit(r)"
                    >Bearbeiten</EuButton>
                    <EuButton
                      size="s"
                      variant="ghost"
                      data-testid="arsenal-player-revoke"
                      @click="confirmRevoke = r.id"
                    >Entziehen</EuButton>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </EuCard>
    </template>
  </div>
</template>
