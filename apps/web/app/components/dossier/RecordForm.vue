<script setup lang="ts">
/*
 * Verwaltung → Sanktion · Entlassung · Sonstiges (DO-20, DO-27, MG-10): Akteneintrag; eine Sanktion optional mit
 * kombinierbarer Wirkung (Wartezeit beim Slotten, Rollensperre, Herabstufung), die sofort gilt und nicht als Fehlen zählt.
 */
import type { DossierData } from '~/types/dossier'
import { apiError } from '~/utils/format'

const props = defineProps<{ memberId: number, form: NonNullable<DossierData['recordForm']>, roles: { id: number, name: string }[] }>()
const emit = defineEmits<{ changed: [] }>()
const toast = useToast()

type Kind = 'SANKTION' | 'ENTLASSUNG' | 'SONSTIGES'
const kinds = computed(() => ([['SANKTION', 'Sanktion'], ['ENTLASSUNG', 'Entlassung'], ['SONSTIGES', 'Sonstiges']] as [Kind, string][])
  .filter(([k]) => props.form.records || k === 'SANKTION'))
const todayIso = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' })
const blank = () => ({
  kind: 'SANKTION' as Kind,
  date: todayIso(),
  measure: '',
  text: '',
  sw: false, swH: '2', swD: '30',
  sb: false, sbR: [] as number[], sbD: '30',
  sd: false, sdR: [] as number[], sdD: '30', sdMode: 'step' as 'step' | 'revoke',
})
const f = reactive(blank())
const busy = ref(false)
const roleName = (id: number) => props.roles.find(r => r.id === id)?.name ?? String(id)
const free = (sel: number[]) => props.roles.filter(r => !sel.includes(r.id))
const num = (s: string) => Number(String(s).replace(',', '.'))
const hint = computed(() => f.kind === 'SANKTION'
  ? 'Sanktionen sehen nur die Verwaltung und das Mitglied selbst.'
  : f.kind === 'ENTLASSUNG'
    ? 'Das Mitglied wird als entlassen markiert, aus allen kommenden Missionen ausgetragen und kann sich nicht mehr anmelden. Die Akte bleibt erhalten; eine Wiederaufnahme ist im Dossier möglich.'
    : 'z. B. Namensänderung, Zeus-Whitelist, Freigabe Zeusslot.')

async function submit() {
  const effects = f.kind === 'SANKTION' && props.form.effects && (f.sw || f.sb || f.sd)
    ? {
        wait: f.sw ? { hours: num(f.swH), days: Math.round(num(f.swD)) } : null,
        block: f.sb ? { roleIds: f.sbR, days: Math.round(num(f.sbD)) } : null,
        down: f.sd ? { roleIds: f.sdR, days: Math.round(num(f.sdD)), mode: f.sdMode } : null,
      }
    : null
  busy.value = true
  try {
    const r = await $fetch(`/api/members/${props.memberId}/records`, { method: 'POST', body: { kind: f.kind, date: f.date, text: f.text, measure: f.measure, effects } })
    toast.add({ title: r?.text ?? 'In der Dienstakte eingetragen.', color: 'success' })
    Object.assign(f, blank())
    emit('changed')
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <EuCard
    label="SANKTION · ENTLASSUNG · SONSTIGES"
    class="min-w-0 flex-[1_1_380px]"
    data-testid="record-form"
  >
    <div class="flex flex-col gap-3 px-4.5 py-4">
      <div
        role="group"
        aria-label="Art des Eintrags"
        class="flex flex-wrap gap-1.5"
      >
        <EuButton
          v-for="[k, l] in kinds"
          :key="k"
          size="s"
          :aria-pressed="f.kind === k"
          @click="f.kind = k"
        >
          {{ l }}
        </EuButton>
      </div>
      <div class="flex flex-wrap items-end gap-2.5">
        <EuField label="Datum">
          <EuInput
            v-model="f.date"
            type="date"
          />
        </EuField>
        <EuField
          v-if="f.kind === 'SANKTION'"
          label="Maßnahme"
          class="flex-[1_1_200px]"
        >
          <EuInput
            v-model="f.measure"
            placeholder="z. B. Verwarnung, Gruppenführersperre"
          />
        </EuField>
      </div>
      <div
        v-if="f.kind === 'SANKTION' && form.effects"
        class="flex flex-col gap-2.5 rounded-md border border-dashed border-line-strong p-3"
        data-testid="record-effects"
      >
        <span class="font-mono text-[10px] tracking-[0.1em] text-ink-muted">WIRKUNG (OPTIONAL, KOMBINIERBAR) – OHNE AUSWAHL NUR AKTENEINTRAG</span>
        <EuCheckLabel
          v-model="f.sw"
          class="text-[14px] text-ink"
        >
          Wartezeit beim Slotten
        </EuCheckLabel>
        <div
          v-if="f.sw"
          class="flex flex-wrap gap-2.5 pl-7"
        >
          <EuField label="Stunden nach Öffnung">
            <EuInput
              v-model="f.swH"
              inputmode="decimal"
              class="w-27.5"
            />
          </EuField>
          <EuField label="für Tage">
            <EuInput
              v-model="f.swD"
              inputmode="numeric"
              class="w-22.5"
            />
          </EuField>
        </div>
        <EuCheckLabel
          v-model="f.sb"
          class="text-[14px] text-ink"
        >
          Rollensperre
        </EuCheckLabel>
        <div
          v-if="f.sb"
          class="flex flex-col gap-2 pl-7"
        >
          <div class="flex flex-wrap items-center gap-1.5">
            <EuChip
              v-for="id in f.sbR"
              :key="id"
            >
              {{ roleName(id) }}
              <button
                type="button"
                class="min-h-6 min-w-6 cursor-pointer border-0 bg-transparent text-danger-text"
                :aria-label="`${roleName(id)} entfernen`"
                @click="f.sbR = f.sbR.filter(x => x !== id)"
              >
                ×
              </button>
            </EuChip>
            <EuInput
              as="select"
              size="s"
              aria-label="Rolle hinzufügen"
              :value="''"
              @change="(e: Event) => { const v = Number((e.target as HTMLSelectElement).value); if (v) f.sbR.push(v); (e.target as HTMLSelectElement).value = '' }"
            >
              <option value="">
                + Rolle …
              </option>
              <option
                v-for="r in free(f.sbR)"
                :key="r.id"
                :value="r.id"
              >
                {{ r.name }}
              </option>
            </EuInput>
          </div>
          <EuField label="für Tage">
            <EuInput
              v-model="f.sbD"
              inputmode="numeric"
              class="w-22.5"
            />
          </EuField>
        </div>
        <EuCheckLabel
          v-model="f.sd"
          class="text-[14px] text-ink"
        >
          Herabstufung der Slotfreigabe
        </EuCheckLabel>
        <div
          v-if="f.sd"
          class="flex flex-col gap-2 pl-7"
        >
          <div class="flex flex-wrap items-center gap-1.5">
            <EuChip
              v-for="id in f.sdR"
              :key="id"
            >
              {{ roleName(id) }}
              <button
                type="button"
                class="min-h-6 min-w-6 cursor-pointer border-0 bg-transparent text-danger-text"
                :aria-label="`${roleName(id)} entfernen`"
                @click="f.sdR = f.sdR.filter(x => x !== id)"
              >
                ×
              </button>
            </EuChip>
            <EuInput
              as="select"
              size="s"
              aria-label="Rolle hinzufügen"
              :value="''"
              @change="(e: Event) => { const v = Number((e.target as HTMLSelectElement).value); if (v) f.sdR.push(v); (e.target as HTMLSelectElement).value = '' }"
            >
              <option value="">
                + Rolle …
              </option>
              <option
                v-for="r in free(f.sdR)"
                :key="r.id"
                :value="r.id"
              >
                {{ r.name }}
              </option>
            </EuInput>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <EuField label="Wie weit">
              <EuInput
                v-model="f.sdMode"
                as="select"
              >
                <option value="step">
                  Eine Stufe herab
                </option>
                <option value="revoke">
                  Freigabe ganz entziehen
                </option>
              </EuInput>
            </EuField>
            <EuField label="für Tage">
              <EuInput
                v-model="f.sdD"
                inputmode="numeric"
                class="w-22.5"
              />
            </EuField>
          </div>
        </div>
        <span class="text-[12px] text-ink-dim">Die Sanktion gilt ab sofort. Sie zählt nicht als unentschuldigtes Fehlen.</span>
      </div>
      <EuField label="Text">
        <EuInput
          v-model="f.text"
          as="textarea"
          rows="3"
          data-testid="record-text"
        />
      </EuField>
      <p class="m-0 text-[12px] text-ink-muted">
        {{ hint }}
      </p>
      <div>
        <EuButton
          variant="primary"
          :disabled="busy"
          data-testid="record-submit"
          @click="submit"
        >
          In Dienstakte eintragen
        </EuButton>
      </div>
    </div>
  </EuCard>
</template>
