<script setup lang="ts">
/**
 * BUG-26 „Freigaben begrenzen“: alle gespeicherten Freigaben einer Rolle auf höchstens eine Stufe setzen.
 * Vorschau kommt vom Server (op `cap` ohne apply), Ausführen mit apply. Aufbau wie im freigegebenen Mockup.
 */
import { apiError } from '~/utils/format'

type Cap = 'X' | '1' | '2' | '-'
type Code = Cap | 'N'
interface Preview {
  role: string
  cap: Cap
  baseUnlock: boolean
  lockedAll: boolean
  members: number
  withRow: number
  withoutRow: number
  unchanged: number
  /** Stufen der Mitglieder mit Eintrag vorher/nachher */
  before: Record<Code, number>
  after: Record<Code, number>
  changes: { callsign: string, from: Code, to: Code, source: string | null }[]
  stillAbove: { count: number, names: string[], rules: { text: string, count: number }[] }
  knockOn: { role: string, count: number }[]
  applied?: number
}

const props = defineProps<{ roles: { id: number, name: string }[], roleId: number | null }>()
const emit = defineEmits<{ close: [], done: [] }>()

const LV: Record<Code, string> = { 'X': 'Frei', '1': '1st UP', '2': '2nd UP', '-': 'Keine', 'N': 'Verboten' }
const LONG: Record<Code, string> = { 'X': 'Freigeschaltet', '1': 'Fest ab 1st UP', '2': 'Fest ab 2nd UP', '-': 'Keine Freigabe', 'N': 'Verboten' }
const ORDER: Code[] = ['X', '1', '2', '-', 'N']
const CAPS: Cap[] = ['X', '1', '2', '-']
const COLOR: Record<Code, string> = { 'X': '#7fd1ae', '1': '#f0c36a', '2': '#b8862e', '-': '#4a5262', 'N': '#f2a0a0' }
const TEXT: Record<Code, string> = { 'X': 'text-ok-text', '1': 'text-gold-text', '2': 'text-[#d9a84a]', '-': 'text-ink-muted', 'N': 'text-danger-text' }

const roleId = ref<number>(props.roleId ?? props.roles[0]?.id ?? 0)
const cap = ref<Cap>('2')
const overrideBans = ref(false)
const dropBase = ref(false)
const note = ref('')
const preview = ref<Preview | null>(null)
const loading = ref(false)
const busy = ref(false)
const failed = ref('')
const toast = useToast()

const body = (apply: boolean) => ({ op: 'cap', id: roleId.value, cap: cap.value, overrideBans: overrideBans.value, dropBase: dropBase.value, note: note.value, apply })
let seq = 0
async function load() {
  const n = ++seq
  loading.value = true
  failed.value = ''
  try {
    const res = await $fetch<Preview>('/api/admin/roles', { method: 'POST', body: body(false) })
    if (n === seq) preview.value = res
  }
  catch (e) {
    if (n === seq) failed.value = apiError(e).message
  }
  finally {
    if (n === seq) loading.value = false
  }
}
watch([roleId, cap, overrideBans, dropBase], load, { immediate: true })
watch(roleId, () => {
  dropBase.value = false
})

const before = computed(() => ORDER.map(c => preview.value?.before[c] ?? 0))
const after = computed(() => ORDER.map(c => preview.value?.after[c] ?? 0))
const total = computed(() => Math.max(1, before.value.reduce((a, b) => a + b, 0)))
const pairs = computed(() => {
  const m = new Map<string, { from: Code, to: Code, n: number, ne: number, base: boolean }>()
  for (const c of preview.value?.changes ?? []) {
    const k = `${c.source === 'base' ? 'B' : c.from}>${c.to}`
    const e = m.get(k) ?? { from: c.from, to: c.to, n: 0, ne: 0, base: c.source === 'base' }
    e.n++
    if (c.source === 'NE') e.ne++
    m.set(k, e)
  }
  return [...m.values()].sort((a, b) => Number(a.base) - Number(b.base) || ORDER.indexOf(a.from) - ORDER.indexOf(b.from))
})
const ruleSourced = computed(() => (preview.value?.changes ?? []).filter(c => c.source === 'rule').length)

async function apply() {
  busy.value = true
  try {
    const res = await $fetch<Preview>('/api/admin/roles', { method: 'POST', body: body(true) })
    toast.add({ title: `${res.applied ?? 0} Freigaben für „${res.role}“ auf ${LV[res.cap]} gesetzt.`, color: 'success' })
    emit('done')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
    await load()
  }
  finally {
    busy.value = false
  }
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !busy.value) emit('close')
}
onMounted(() => addEventListener('keydown', onKey))
onBeforeUnmount(() => removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[60] grid items-start justify-items-center overflow-y-auto bg-black/70 px-4 py-10"
      @click.self="!busy && emit('close')"
    >
      <div
        class="flex w-[min(760px,100%)] flex-col gap-4 rounded-lg border border-line-control bg-surface-100 p-5.5 text-[14px] text-ink"
        role="dialog"
        aria-modal="true"
        aria-label="Freigaben begrenzen"
        data-testid="unlock-cap-dialog"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="m-0 font-display text-[22px] font-bold uppercase">
            Freigaben begrenzen
          </h2>
          <EuButton
            size="icon"
            variant="ghost"
            aria-label="Schließen"
            :disabled="busy"
            @click="emit('close')"
          >
            ×
          </EuButton>
        </div>
        <p class="m-0 text-ink-soft">
          Setzt alle Freigaben einer Rolle, die <b class="text-ink">über</b> der gewählten Stufe liegen, auf diese Stufe. Wer
          gleich oder darunter liegt, bleibt, wie er ist. Reihenfolge: Frei › 1st UP › 2nd UP › Keine.
        </p>

        <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <EuField label="Rolle">
            <EuInput
              v-model.number="roleId"
              as="select"
              data-testid="unlock-cap-role"
            >
              <option
                v-for="r in roles"
                :key="r.id"
                :value="r.id"
              >
                {{ r.name }}
              </option>
            </EuInput>
          </EuField>
          <div class="flex flex-col gap-1.5 text-[13px]">
            <span class="text-ink-soft">Höchstens</span>
            <div
              class="flex overflow-hidden rounded-md border border-line-control"
              role="group"
              aria-label="Höchststufe"
            >
              <button
                v-for="(c, i) in CAPS"
                :key="c"
                type="button"
                class="min-h-10 flex-1 cursor-pointer border-0 border-line-control bg-transparent text-[13px] font-semibold text-ink-soft aria-pressed:bg-accent-soft aria-pressed:text-accent-text"
                :class="i ? 'border-l' : ''"
                :aria-pressed="cap === c"
                :data-testid="`unlock-cap-${c}`"
                @click="cap = c"
              >
                {{ LV[c] }}
              </button>
            </div>
          </div>
        </div>

        <EuCheckLabel
          v-model="overrideBans"
          class="!items-start"
          data-testid="unlock-cap-bans"
        >
          <span><b class="font-semibold text-ink">Verbote überschreiben</b> – auch Verbotene auf {{ LV[cap] }} setzen (inkl. „nicht existent“ aus dem Skilltree-Import)</span>
        </EuCheckLabel>

        <p
          v-if="failed"
          class="m-0 text-danger-text"
        >
          {{ failed }}
        </p>
        <div
          v-if="preview"
          class="rounded-md border border-line bg-surface-200 p-3.5 transition-opacity"
          :class="loading ? 'opacity-60' : ''"
          data-testid="unlock-cap-preview"
        >
          <h3 class="m-0 mb-2.5 font-mono text-[10px] font-medium tracking-[0.12em] text-ink-muted uppercase">
            Vorschau · {{ preview.role }} · {{ preview.withRow }} Mitglieder mit Eintrag
          </h3>
          <div class="grid grid-cols-[70px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5 text-[12px] text-ink-muted">
            <span>Vorher</span>
            <div class="flex h-5.5 overflow-hidden rounded-sm bg-surface-300">
              <i
                v-for="(v, i) in before"
                :key="i"
                class="block h-full transition-[width] duration-300"
                :style="{ width: `${v / total * 100}%`, background: COLOR[ORDER[i]!] }"
                :title="`${LONG[ORDER[i]!]}: ${v}`"
              />
            </div>
            <span>Nachher</span>
            <div class="flex h-5.5 overflow-hidden rounded-sm bg-surface-300">
              <i
                v-for="(v, i) in after"
                :key="i"
                class="block h-full transition-[width] duration-300"
                :style="{ width: `${v / total * 100}%`, background: COLOR[ORDER[i]!] }"
                :title="`${LONG[ORDER[i]!]}: ${v}`"
              />
            </div>
          </div>
          <div class="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[12px] text-ink-soft">
            <span
              v-for="(c, i) in ORDER"
              :key="c"
              class="inline-flex items-center"
            >
              <i
                class="mr-1.5 inline-block size-2.25 rounded-[2px]"
                :style="{ background: COLOR[c] }"
              />{{ LV[c] }} {{ before[i] }}<template v-if="before[i] !== after[i]">&nbsp;→&nbsp;<b class="text-ink">{{ after[i] }}</b></template>
            </span>
          </div>
          <table class="mt-3 w-full border-collapse text-[13px]">
            <tbody>
              <tr
                v-for="p in pairs"
                :key="`${p.base}${p.from}${p.to}`"
                data-testid="unlock-cap-pair"
              >
                <td class="border-t border-line py-1.5">
                  <span
                    v-if="p.base"
                    class="font-mono text-[12px] font-medium text-ok-text"
                  >Grundfreigabe</span>
                  <span
                    v-else
                    class="font-mono text-[12px] font-medium"
                    :class="TEXT[p.from]"
                  >{{ LV[p.from] }}</span>
                  → <span
                    class="font-mono text-[12px] font-medium"
                    :class="TEXT[p.to]"
                  >{{ LV[p.to] }}</span>
                  <span
                    v-if="p.ne"
                    class="text-[12px] text-ink-dim"
                  > · davon {{ p.ne }} „nicht existent“</span>
                </td>
                <td class="border-t border-line py-1.5 text-right font-mono">
                  {{ p.n }}
                </td>
              </tr>
              <tr class="text-ink-dim">
                <td class="border-t border-line py-1.5">
                  Unverändert (gleich oder darunter<template v-if="!overrideBans">
                    , Verbote
                  </template>)
                </td>
                <td class="border-t border-line py-1.5 text-right font-mono">
                  {{ preview.unchanged }}
                </td>
              </tr>
              <tr
                v-if="!(dropBase && preview.baseUnlock)"
                class="text-ink-dim"
              >
                <td class="border-t border-line py-1.5">
                  Ohne Eintrag (nicht betroffen)
                </td>
                <td class="border-t border-line py-1.5 text-right font-mono">
                  {{ preview.withoutRow }}
                </td>
              </tr>
            </tbody>
          </table>
          <details
            v-if="preview.changes.length"
            class="mt-2.5"
          >
            <summary class="cursor-pointer text-[13px] font-semibold text-accent-text">
              {{ preview.changes.length }} Betroffene anzeigen
            </summary>
            <div class="mt-2 max-h-60 overflow-auto">
              <table class="w-full border-collapse text-[13px]">
                <tbody>
                  <tr
                    v-for="c in preview.changes"
                    :key="c.callsign"
                  >
                    <td class="border-t border-line px-1.5 py-1.25">
                      {{ c.callsign }}
                    </td>
                    <td class="border-t border-line px-1.5 py-1.25 font-mono text-[11px] text-ink-dim">
                      {{ c.source === 'NE' ? 'NE' : c.source === 'rule' ? 'Ausbildung' : c.source === 'base' ? 'Grundfreigabe' : '' }}
                    </td>
                    <td class="border-t border-line px-1.5 py-1.25">
                      <span
                        class="font-mono text-[12px] font-medium"
                        :class="TEXT[c.from]"
                      >{{ LV[c.from] }}</span> → <span
                        class="font-mono text-[12px] font-medium"
                        :class="TEXT[c.to]"
                      >{{ LV[c.to] }}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <template v-if="preview">
          <div
            v-if="preview.stillAbove.count"
            class="rounded-md border border-[#b4a5f866] bg-[rgba(180,165,248,0.08)] px-3 py-2.5 text-[13px] text-ink-soft"
            data-testid="unlock-cap-still-above"
          >
            <b class="text-ink">{{ preview.stillAbove.count }} bleiben über der Grenze:</b> Für sie greift eine bedingte Freigabe
            <template
              v-for="(r, i) in preview.stillAbove.rules"
              :key="i"
            >
              <span class="font-mono text-[12px] text-rule-text">{{ r.text }}</span><template v-if="preview.stillAbove.rules.length > 1">
                ({{ r.count }})
              </template><template v-if="i < preview.stillAbove.rules.length - 1">
                ,
              </template>
            </template>.
            Die Massenaktion ändert nur gespeicherte Freigaben, keine Regeln.
            <NuxtLink
              to="/portal/admin/rollen?tab=regeln"
              class="font-semibold text-accent-text no-underline"
            >Regeln unter „Bedingte Freigaben“ ansehen</NuxtLink>
          </div>
          <div
            v-if="preview.knockOn.length"
            class="rounded-md border border-[#b4a5f866] bg-[rgba(180,165,248,0.08)] px-3 py-2.5 text-[13px] text-ink-soft"
            data-testid="unlock-cap-knock-on"
          >
            <b class="text-ink">Folgen für andere Rollen:</b>{{ ' ' }}
            <template
              v-for="(k, i) in preview.knockOn"
              :key="k.role"
            >
              {{ k.count }} verlieren dadurch eine bedingte Freigabe für <span class="font-mono text-[12px] text-rule-text">{{ k.role }}</span><template v-if="i < preview.knockOn.length - 1">
                ;
              </template>
            </template>.
          </div>
          <div
            v-if="preview.baseUnlock && cap !== 'X'"
            class="rounded-md border border-[#d9770666] bg-warn-soft px-3 py-2.5 text-[13px] text-ink-soft"
            data-testid="unlock-cap-base"
          >
            <b class="text-ink">Grundfreigabe aktiv:</b> {{ preview.withoutRow }} Mitglieder ohne eigenen Eintrag dürfen die Rolle trotzdem frei spielen.
            <EuCheckLabel
              v-model="dropBase"
              class="mt-2 !items-start"
              data-testid="unlock-cap-drop-base"
            >
              <span>Grundfreigabe abschalten<template v-if="cap !== '-'"> und diesen {{ preview.withoutRow }} die Stufe <b class="text-ink">{{ LONG[cap] }}</b> eintragen</template></span>
            </EuCheckLabel>
          </div>
          <div
            v-if="preview.lockedAll && overrideBans && cap !== '-'"
            class="rounded-md border border-[#d9770666] bg-warn-soft px-3 py-2.5 text-[13px] text-ink-soft"
          >
            <b class="text-ink">Rolle ist für alle gesperrt.</b> Wer ein Einzelverbot hat und auf {{ LV[cap] }} gesetzt wird, wird damit zur
            <b class="text-ink">Ausnahme</b> und darf die Rolle spielen.
          </div>
          <div
            v-if="cap === '-'"
            class="rounded-md border border-line-strong bg-surface-200 px-3 py-2.5 text-[13px] text-ink-soft"
          >
            „Keine“ löscht den Eintrag: Die Rolle ist dann nur noch über den Zeus slotbar.<template v-if="preview.baseUnlock && !dropBase">
              Bei Grundfreigabe geht das nur zusammen mit „Grundfreigabe abschalten“.
            </template>
          </div>
          <div
            v-if="ruleSourced"
            class="rounded-md border border-line-strong bg-surface-200 px-3 py-2.5 text-[13px] text-ink-soft"
          >
            {{ ruleSourced }} der geänderten Freigaben stammen aus dem Ausbildungscenter (einmalige Vergabe). Sie werden
            <b class="text-ink">nicht neu vergeben</b>, weil die Vergabe vermerkt ist.
          </div>
        </template>

        <EuField label="Begründung (optional, kommt in die Akten-Einträge der Betroffenen)">
          <EuInput
            v-model="note"
            as="textarea"
            rows="2"
            maxlength="500"
            data-testid="unlock-cap-note"
          />
        </EuField>

        <div class="flex flex-wrap justify-end gap-2.5">
          <EuButton
            :disabled="busy"
            @click="emit('close')"
          >
            Abbrechen
          </EuButton>
          <EuButton
            variant="warn"
            class="border-warn! bg-warn! text-[#160d00]!"
            :disabled="busy || loading || !preview || !(preview.changes.length || (dropBase && preview.baseUnlock)) || (cap === '-' && preview.baseUnlock && !dropBase)"
            data-testid="unlock-cap-apply"
            @click="apply"
          >
            {{ preview?.changes.length ? `${preview.changes.length} Freigaben herabsetzen` : dropBase && preview?.baseUnlock ? 'Grundfreigabe abschalten' : 'Nichts zu ändern' }}
          </EuButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>
