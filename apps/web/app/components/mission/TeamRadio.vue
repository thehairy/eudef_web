<script setup lang="ts">
/**
 * Funk eines Teams in der Team-Vorlage: eigenes Shortrange-Netz (Gruppenführung bzw. Führung), Longrange-Netz der
 * Führer (Gerät 2), „Meldet an“ und je Trupp ein Shortrange-Netz. Zeus hat kein eigenes Netz und hört Longrange.
 */
import type { StoredGroup } from '@eudef/db'
import { addLongrangeNet, groupShortName, isZeusGroup, type ListRadio, type RadioDevice, type RadioSetting, reportsToOf, ZEUS_CALL } from '@eudef/domain'

const props = defineProps<{ groups: StoredGroup[], index: number, list: ListRadio, devices: RadioDevice[] }>()
const g = computed(() => props.groups[props.index]!)
const zeus = computed(() => isZeusGroup(g.value))
const short = computed(() => groupShortName(g.value.name))
const auto = computed(() => reportsToOf(props.groups.map(x => (x === g.value ? { ...x, radio: { ...(x.radio ?? { sr: null, lr: null }), reportsTo: '' } } : x)), g.value)?.label ?? ZEUS_CALL)

function radio() {
  g.value.radio ??= { sr: null, lr: props.list.nets[0]?.key ?? null, reportsTo: '' }
  return g.value.radio
}
const sr = computed({ get: () => g.value.radio?.sr ?? null, set: (v: RadioSetting | null) => (radio().sr = v) })
/* Netz direkt aus der Auswahl anlegen: sonst bleibt die Liste ohne Hinweis leer, solange die Vorlage kein Netz hat */
const NEW_NET = '__new'
function setLr(v: string) {
  if (v === NEW_NET) {
    const net = addLongrangeNet(props.list, props.devices)
    radio().lr = net?.key ?? radio().lr
    return
  }
  radio().lr = v || null
}
function setSquad(qi: number, v: RadioSetting | null | undefined) {
  g.value.squads[qi]!.radio = v ?? null
}
</script>

<template>
  <div
    class="mt-2 flex flex-col gap-2 rounded-sm border border-dashed border-line-strong bg-bg px-3 py-2.5"
    data-testid="team-radio"
  >
    <div
      v-if="zeus"
      class="text-[12px] text-ink-muted"
    >
      Funk: Rufname <strong class="text-ink">{{ ZEUS_CALL }}</strong>, hört alle Longrange-Netze. Kein eigenes Shortrange-Netz.
    </div>
    <template v-else>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span class="w-36 text-[12px] text-ink-muted">{{ g.kind === 'fuehrung' ? 'Führung' : g.squads.length ? 'Gruppenführung' : 'Team' }} · Gerät 1</span>
        <MissionRadioField
          v-model="sr"
          :devices="devices"
          :label="`${short} Team`"
        />
      </div>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span class="w-36 text-[12px] text-ink-muted">Gerät 2 · Führer im</span>
        <EuInput
          as="select"
          size="s"
          class="w-48"
          :model-value="g.radio?.lr ?? ''"
          :aria-label="`Longrange ${short}`"
          @update:model-value="(v: unknown) => setLr(v as string)"
        >
          <option value="">
            – kein Longrange –
          </option>
          <option
            v-for="n in list.nets"
            :key="n.key"
            :value="n.key"
          >
            {{ n.name }}
          </option>
          <option
            v-if="list.nets.length < 8"
            :value="NEW_NET"
          >
            + Neues Longrange-Netz
          </option>
        </EuInput>
        <span class="text-[12px] text-ink-muted">Meldet an</span>
        <EuInput
          as="select"
          size="s"
          class="w-48"
          :model-value="g.radio?.reportsTo ?? ''"
          :aria-label="`Meldet an ${short}`"
          @update:model-value="(v: unknown) => (radio().reportsTo = (v as string) || '')"
        >
          <option value="">
            Automatisch ({{ auto }})
          </option>
          <option
            v-for="o in groups.filter(x => x !== g && x.mode !== 'off')"
            :key="o.key"
            :value="o.key"
          >
            {{ isZeusGroup(o) ? ZEUS_CALL : groupShortName(o.name) }}
          </option>
        </EuInput>
      </div>
      <div
        v-for="(q, qi) in g.squads"
        :key="q.key"
        class="flex flex-wrap items-center gap-x-3 gap-y-1.5"
      >
        <span class="w-36 text-[12px] text-ink-muted">Trupp · {{ q.name }}</span>
        <MissionRadioField
          :model-value="q.radio ?? null"
          :devices="devices"
          :label="`${short} ${q.name}`"
          @update:model-value="(v: RadioSetting | null | undefined) => setSquad(qi, v)"
        />
      </div>
    </template>
  </div>
</template>
