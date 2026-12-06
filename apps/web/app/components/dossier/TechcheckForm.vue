<script setup lang="ts">
/*
 * Interne Notizen → Techcheck erfassen: die Punkte der bisherigen Discord-Notiz (Datum, Geburtsjahr, gefunden über,
 * Arma-Erfahrung, ACE/KAT/ACRE) plus Technik-Prüfpunkte, DLCs, frühere Einheiten, Ergebnis und Bemerkung.
 * Der Server baut daraus die Notiz; danach lässt sie sich für Discord kopieren.
 */
import {
  TECHCHECK_CHECKS, TECHCHECK_EXPERIENCE, TECHCHECK_MODS, TECHCHECK_RESULTS, type TechcheckCheckKey, type TechcheckExperience, type TechcheckModKey,
  type TechcheckResult,
} from '@eudef/domain'
import type { DossierData } from '~/types/dossier'
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number, name: string, setup: NonNullable<DossierData['techcheck']> }>()
const emit = defineEmits<{ saved: [], close: [] }>()
const toast = useToast()

const todayIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
const blank = () => ({
  day: todayIso(),
  birthYear: '',
  foundVia: '',
  experience: null as TechcheckExperience | null,
  armaHours: '',
  mods: Object.fromEntries(TECHCHECK_MODS.map(m => [m.key, null])) as Record<TechcheckModKey, boolean | null>,
  checks: Object.fromEntries(TECHCHECK_CHECKS.map(c => [c.key, null])) as Record<TechcheckCheckKey, boolean | null>,
  dlcs: [] as string[],
  previousUnits: '',
  remark: '',
  result: null as TechcheckResult | null,
  completeStep: props.setup.canOnboard && props.setup.stepOpen,
  takeRecruiter: false,
})
const f = reactive(blank())
const busy = ref(false)
const saved = ref<string | null>(null)
const age = computed(() => {
  const y = Number(f.birthYear)
  return f.birthYear && Number.isInteger(y) && y > 1900 ? Number(f.day.slice(0, 4)) - y : null
})
const num = (s: string) => (s.trim() ? Number(s.replace(',', '.')) : null)
function toggle<K extends string>(rec: Record<K, boolean | null>, key: K, v: boolean) {
  rec[key] = rec[key] === v ? null : v
}
function toggleDlc(n: string) {
  f.dlcs = f.dlcs.includes(n) ? f.dlcs.filter(x => x !== n) : [...f.dlcs, n]
}

async function submit() {
  busy.value = true
  try {
    const r = await $fetch(`/api/members/${props.memberId}/techcheck`, {
      method: 'POST',
      body: {
        day: f.day,
        birthYear: num(f.birthYear),
        foundVia: f.foundVia,
        experience: f.experience,
        armaHours: num(f.armaHours),
        mods: f.mods,
        checks: f.checks,
        dlcs: f.dlcs,
        previousUnits: f.previousUnits,
        remark: f.remark,
        result: f.result,
        completeStep: f.completeStep && f.result === 'passed',
        takeRecruiter: f.takeRecruiter && !!f.foundVia.trim(),
      },
    })
    saved.value = r.text
    toast.add({ title: ['Techcheck in den internen Notizen gespeichert.', r.stepDone ? 'Aufnahme-Punkt abgehakt.' : '', r.recruiterSet ? '„Geworben von“ gesetzt.' : ''].filter(Boolean).join(' '), color: 'success' })
    Object.assign(f, blank())
    emit('saved')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}

async function copy() {
  if (!saved.value) return
  try {
    await navigator.clipboard.writeText(saved.value)
    toast.add({ title: 'Für Discord kopiert.', color: 'success' })
  }
  catch {
    toast.add({ title: 'Kopieren hat nicht geklappt. Text bitte von Hand markieren.', color: 'error' })
  }
}
</script>

<template>
  <div
    class="flex flex-col gap-3.5 border-b border-line px-5 py-4"
    data-testid="techcheck-form"
  >
    <div
      v-if="saved"
      class="flex flex-col gap-2 rounded-md border border-[rgba(127,209,174,0.45)] bg-[rgba(127,209,174,0.08)] px-3.5 py-3"
      data-testid="techcheck-saved"
    >
      <span class="font-mono text-[10px] tracking-[0.1em] text-ok-text">GESPEICHERT · SO STEHT ES IN DER NOTIZ</span>
      <pre class="m-0 whitespace-pre-wrap font-sans text-[13px] text-ink-soft">{{ saved }}</pre>
      <div class="flex flex-wrap gap-2">
        <EuButton
          size="s"
          @click="copy"
        >
          Für Discord kopieren
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          @click="saved = null; emit('close')"
        >
          Fertig
        </EuButton>
      </div>
    </div>

    <template v-else>
      <span class="font-mono text-[10px] tracking-[0.1em] text-gold-text">TECHCHECK · {{ name.toUpperCase() }}</span>

      <div class="flex flex-wrap items-start gap-2.5">
        <EuField label="Datum">
          <EuInput
            v-model="f.day"
            type="date"
          />
        </EuField>
        <EuField
          label="Geburtsjahr"
          :hint="age !== null ? `ca. ${age} Jahre` : ' '"
        >
          <EuInput
            v-model="f.birthYear"
            inputmode="numeric"
            maxlength="4"
            placeholder="z. B. 2004"
            class="w-27.5"
          />
        </EuField>
        <EuField
          label="Gefunden über"
          hint="Person, Server, Website …"
          class="flex-[1_1_220px]"
        >
          <EuInput
            v-model="f.foundVia"
            maxlength="200"
          />
        </EuField>
      </div>

      <div class="flex flex-wrap items-end gap-2.5">
        <div
          role="group"
          aria-label="Arma-3-Erfahrung"
          class="flex flex-col gap-1.5 text-[13px] text-ink-muted"
        >
          Arma-3-Erfahrung
          <div class="flex flex-wrap gap-1.5">
            <EuButton
              v-for="x in TECHCHECK_EXPERIENCE"
              :key="x"
              size="s"
              :aria-pressed="f.experience === x"
              @click="f.experience = f.experience === x ? null : x"
            >
              {{ x }}
            </EuButton>
          </div>
        </div>
        <EuField label="Stunden (Steam)">
          <EuInput
            v-model="f.armaHours"
            inputmode="numeric"
            placeholder="optional"
            class="w-27.5"
          />
        </EuField>
      </div>

      <div class="grid gap-x-6 gap-y-2 [grid-template-columns:repeat(auto-fill,minmax(250px,1fr))]">
        <div class="flex flex-col gap-1.5">
          <span class="font-mono text-[10px] tracking-[0.1em] text-ink-muted">MOD-ERFAHRUNG</span>
          <div
            v-for="m in TECHCHECK_MODS"
            :key="m.key"
            role="group"
            :aria-label="m.label"
            class="flex items-center justify-between gap-2 text-[14px]"
          >
            <span>{{ m.label }}</span>
            <span class="flex gap-1.5">
              <EuButton
                size="s"
                :aria-pressed="f.mods[m.key] === true"
                @click="toggle(f.mods, m.key, true)"
              >ja</EuButton>
              <EuButton
                size="s"
                :aria-pressed="f.mods[m.key] === false"
                @click="toggle(f.mods, m.key, false)"
              >nein</EuButton>
            </span>
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <span class="font-mono text-[10px] tracking-[0.1em] text-ink-muted">TECHNIK GEPRÜFT</span>
          <div
            v-for="c in TECHCHECK_CHECKS"
            :key="c.key"
            role="group"
            :aria-label="c.label"
            class="flex items-center justify-between gap-2 text-[14px]"
          >
            <span>{{ c.label }}</span>
            <span class="flex gap-1.5">
              <EuButton
                size="s"
                :aria-pressed="f.checks[c.key] === true"
                @click="toggle(f.checks, c.key, true)"
              >ok</EuButton>
              <EuButton
                size="s"
                :aria-pressed="f.checks[c.key] === false"
                @click="toggle(f.checks, c.key, false)"
              >Problem</EuButton>
            </span>
          </div>
        </div>
      </div>

      <div
        v-if="setup.dlcs.length"
        class="flex flex-col gap-1.5"
      >
        <span class="font-mono text-[10px] tracking-[0.1em] text-ink-muted">CREATOR-DLCs VORHANDEN</span>
        <div
          role="group"
          aria-label="Vorhandene DLCs"
          class="flex flex-wrap gap-1.5"
        >
          <EuButton
            v-for="n in setup.dlcs"
            :key="n"
            size="s"
            :aria-pressed="f.dlcs.includes(n)"
            @click="toggleDlc(n)"
          >
            {{ n }}
          </EuButton>
        </div>
      </div>

      <EuField label="Frühere Einheiten / Clans">
        <EuInput
          v-model="f.previousUnits"
          maxlength="300"
          placeholder="optional"
        />
      </EuField>
      <EuField label="Bemerkung">
        <EuInput
          v-model="f.remark"
          as="textarea"
          rows="2"
          maxlength="2000"
          placeholder="z. B. Eindruck, Callsign-Wunsch, offene Punkte"
        />
      </EuField>

      <div
        role="group"
        aria-label="Ergebnis"
        class="flex flex-col gap-1.5 text-[13px] text-ink-muted"
      >
        Ergebnis
        <div class="flex flex-wrap gap-1.5">
          <EuButton
            v-for="r in TECHCHECK_RESULTS"
            :key="r.key"
            size="s"
            :aria-pressed="f.result === r.key"
            @click="f.result = f.result === r.key ? null : r.key"
          >
            {{ r.label }}
          </EuButton>
        </div>
      </div>

      <div
        v-if="setup.canOnboard && (setup.stepOpen || setup.recruiterEmpty)"
        class="flex flex-col gap-1.5"
      >
        <EuCheckLabel
          v-if="setup.stepOpen"
          v-model="f.completeStep"
          :disabled="f.result !== 'passed'"
        >
          Aufnahme-Punkt „Techcheck“ abhaken (bei „bestanden“)
        </EuCheckLabel>
        <EuCheckLabel
          v-if="setup.recruiterEmpty"
          v-model="f.takeRecruiter"
          :disabled="!f.foundVia.trim()"
        >
          „Gefunden über“ als „Geworben von“ in die Aufnahme übernehmen
        </EuCheckLabel>
      </div>

      <div class="flex flex-wrap gap-2">
        <EuButton
          variant="primary"
          :disabled="busy || !f.day"
          @click="submit"
        >
          Techcheck speichern
        </EuButton>
        <EuButton
          variant="ghost"
          @click="emit('close')"
        >
          Abbrechen
        </EuButton>
      </div>
    </template>
  </div>
</template>
