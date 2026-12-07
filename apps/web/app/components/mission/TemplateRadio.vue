<script setup lang="ts">
/**
 * Funk einer Team-Vorlage: Longrange-Netze (Standard ein Führungsnetz für Hotel, Führung und Gruppenführer),
 * „Frequenzen vorschlagen“ und eine Zusammenfassung der Hinweise (Band, doppelte Frequenzen). Hinweise sperren nie.
 */
import type { StoredGroup } from '@eudef/db'
import { defaultDevice, type ListRadio, radioConflicts, radioPlan, type RadioDevice, type RadioSetting, suggestRadio } from '@eudef/domain'

const props = defineProps<{ devices: RadioDevice[] }>()
const groups = defineModel<StoredGroup[]>('groups', { required: true })
const list = defineModel<ListRadio>('list', { required: true })

const plan = computed(() => radioPlan(groups.value, list.value, props.devices))
const conflicts = computed(() => radioConflicts(plan.value))
const bands = computed(() => plan.value.filter(n => n.check.level === 'warn' || n.check.level === 'error'))
const empty = computed(() => !plan.value.some(n => n.value))

function addNet() {
  const used = new Set(list.value.nets.map(n => n.key))
  let key = 'lr'
  for (let i = 2; used.has(key); i++) key = `lr${i}`
  list.value.nets.push({ key, name: list.value.nets.length ? `Longrange ${list.value.nets.length + 1}` : 'Führungsnetz', call: list.value.nets.length ? '' : 'Hotel', radioId: defaultDevice(props.devices, 'lang')?.id ?? null, value: '' })
}
function removeNet(i: number) {
  const [n] = list.value.nets.splice(i, 1)
  for (const g of groups.value) if (g.radio && g.radio.lr === n?.key) g.radio.lr = list.value.nets[0]?.key ?? null
}
function setNet(i: number, v: RadioSetting | null | undefined) {
  const n = list.value.nets[i]!
  n.radioId = v?.radioId ?? null
  n.value = v?.value ?? ''
}
const asked = ref(false)
function suggest() {
  if (!empty.value && !asked.value) {
    asked.value = true
    return
  }
  asked.value = false
  const r = suggestRadio(groups.value, list.value, props.devices)
  groups.value = r.groups
  list.value = r.list
}
</script>

<template>
  <div
    class="flex flex-col gap-3 border-b border-line px-5 py-4"
    data-testid="template-radio"
  >
    <div class="flex flex-wrap items-center gap-2">
      <EuLabel>FUNK DIESER VORLAGE</EuLabel>
      <span
        class="font-mono text-[11px]"
        :class="conflicts.length || bands.length ? 'text-gold-text' : 'text-accent-text'"
        data-testid="radio-summary"
      >{{ empty ? 'noch keine Frequenzen' : conflicts.length || bands.length ? `${conflicts.length + bands.length} Hinweis(e)` : `✓ ${plan.length} Netze ohne Hinweis` }}</span>
      <EuButton
        size="s"
        class="ml-auto"
        :variant="asked ? 'warn' : 'secondary'"
        data-testid="radio-suggest"
        @click="suggest"
      >
        {{ asked ? 'Alle Werte überschreiben?' : 'Frequenzen vorschlagen' }}
      </EuButton>
      <EuButton
        v-if="asked"
        size="s"
        @click="asked = false"
      >
        Abbrechen
      </EuButton>
    </div>
    <p class="m-0 text-[12px] text-ink-muted">
      Longrange-Netze für Hotel, Führung und Gruppenführer; je Team ein Shortrange-Netz (Gruppenführung), je Trupp eines. Führer tragen zwei Geräte. Neue Missionen kopieren alles mit; Zeus und Teamführer passen es dort an. Abweichende Werte sind erlaubt.
    </p>
    <div
      v-for="(n, i) in list.nets"
      :key="n.key"
      class="flex flex-wrap items-center gap-2"
      data-testid="radio-lr-net"
    >
      <EuInput
        v-model="n.name"
        size="s"
        class="w-40"
        :aria-label="`Name Longrange-Netz ${i + 1}`"
      />
      <EuInput
        v-model="n.call"
        size="s"
        class="w-24"
        placeholder="Rufname"
        :aria-label="`Rufname Longrange-Netz ${i + 1}`"
      />
      <MissionRadioField
        :model-value="{ radioId: n.radioId, value: n.value }"
        :devices="devices"
        reach="lang"
        :label="n.name"
        @update:model-value="(v: RadioSetting | null | undefined) => setNet(i, v)"
      />
      <EuButton
        size="icon"
        variant="danger"
        :aria-label="`${n.name} entfernen`"
        @click="removeNet(i)"
      >
        ×
      </EuButton>
    </div>
    <div>
      <EuButton
        size="s"
        variant="ghost"
        data-testid="radio-add-lr"
        @click="addNet"
      >
        + Longrange-Netz
      </EuButton>
    </div>
    <EuNotice
      v-for="c in conflicts"
      :key="c"
      variant="warn"
      data-testid="radio-conflict"
    >
      ! {{ c }}
    </EuNotice>
  </div>
</template>
