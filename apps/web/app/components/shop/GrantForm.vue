<script setup lang="ts">
import { GRANT_LIMITS, type ProductDraft, productTypeLabel, subscriptionTerms } from '@eudef/domain'
import { apiError } from '~/utils/format'

/*
 * WUN-65: Item vergeben (Adminpanel › Shop › Katalog, Recht „Käufe bestätigen und erstatten“, Schalter shop.grants).
 * Ein Produkt aus dem Katalog oder ein individuelles Item geht ohne Credits an eine oder mehrere Personen, z. B. als
 * Belohnung oder Gewinn. Es steht sofort aktiv in der Bibliothek („Vergeben von …“ mit Grund) und kommt beim nächsten
 * Abgleich ins Arsenal. Wer etwas Dauerhaftes schon besitzt, wird übersprungen; ein laufendes Abo wird verlängert.
 */
const props = defineProps<{
  products: { id: number, status: string, draft: ProductDraft }[]
  /** Vorauswahl („Vergeben“ am Produkt); null = Formular leer */
  productId?: number | null
  currency: string
}>()
const emit = defineEmits<{ done: [], cancel: [] }>()
const toast = useToast()
const weaponClasses = useWeaponClasses()
const { data: opts } = await useFetch('/api/admin/shop/grants', { key: 'shop-grant-options' })

const giftable = computed(() => props.products.filter(p => ['permanent', 'subscription', 'seasonal'].includes(p.draft.type))
  .sort((a, b) => a.draft.name.localeCompare(b.draft.name, 'de')))
const f = reactive({
  kind: 'product' as 'product' | 'custom',
  productId: props.productId ? String(props.productId) : '',
  periodDays: '',
  memberIds: [] as number[],
  reason: '',
  name: '',
  classNames: '',
  scope: 'alle' as 'alle' | 'nur' | 'ausser',
  scopeClasses: [] as string[],
  alwaysAllowed: false,
  days: '',
})
const product = computed(() => giftable.value.find(p => String(p.id) === f.productId) ?? null)
const terms = computed(() => (product.value ? subscriptionTerms(product.value.draft) : []))
watch(() => f.productId, () => {
  f.periodDays = ''
})

/* Personen: aus der Liste hinzufügen, als Chips entfernen */
const pick = ref('')
const nameOf = (id: number) => opts.value?.members.find(m => m.id === id)?.callsign ?? '?'
const free = computed(() => (opts.value?.members ?? []).filter(m => !f.memberIds.includes(m.id)))
watch(pick, (v) => {
  if (!v) return
  if (f.memberIds.length < GRANT_LIMITS.members) f.memberIds.push(Number(v))
  pick.value = ''
})
function togglePool(p: string) {
  const i = f.scopeClasses.indexOf(p)
  if (i >= 0) f.scopeClasses.splice(i, 1)
  else f.scopeClasses.push(p)
}
const classList = computed(() => f.classNames.split(/[\s,;]+/).map(c => c.trim()).filter(Boolean))
const ready = computed(() => f.memberIds.length > 0 && f.reason.trim().length >= GRANT_LIMITS.reasonMin
  && (f.kind === 'product' ? !!product.value : !!f.name.trim() && classList.value.length > 0))

const busy = ref(false)
async function submit() {
  busy.value = true
  try {
    const item = f.kind === 'product'
      ? { kind: 'product' as const, productId: Number(f.productId), periodDays: f.periodDays ? Number(f.periodDays) : null }
      : {
          kind: 'custom' as const, name: f.name.trim(), classNames: classList.value, scope: f.scope, scopeClasses: f.scope === 'alle' ? [] : f.scopeClasses,
          alwaysAllowed: f.alwaysAllowed, days: f.days.trim() ? Math.trunc(Number(f.days)) || 0 : null,
        }
    const r = await $fetch('/api/admin/shop/grants', { method: 'POST', body: { memberIds: f.memberIds, reason: f.reason.trim(), item } })
    const parts = [r.granted ? `${r.granted}× vergeben` : '', r.extended ? `${r.extended} Abo(s) verlängert` : ''].filter(Boolean)
    toast.add({
      title: parts.length ? `${parts.join(', ')}.` : 'Nichts vergeben.',
      description: r.skipped.length ? `Übersprungen: ${r.skipped.map(x => `${x.callsign} (${x.reason})`).join(', ')}` : undefined,
      color: parts.length ? 'success' : 'warning',
    })
    if (parts.length) emit('done')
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
  <EuCard data-testid="grant-form">
    <EuCardHead>
      <EuLabel>ITEM VERGEBEN</EuLabel>
      <FeatureBeta flag="shop.grants" />
      <span class="text-[12px] text-ink-dim">ohne Credits, z. B. Belohnung oder Gewinn</span>
    </EuCardHead>
    <form
      class="flex flex-col gap-4 px-5 py-4"
      @submit.prevent="submit"
    >
      <div
        class="inline-flex self-start overflow-hidden rounded-sm border border-line-control"
        role="group"
        aria-label="Was vergeben"
      >
        <EuButton
          v-for="k in [{ key: 'product', label: 'Produkt aus dem Katalog' }, { key: 'custom', label: 'Individuelles Item' }] as const"
          :key="k.key"
          size="s"
          :variant="f.kind === k.key ? 'primary' : 'ghost'"
          class="rounded-none"
          :data-testid="`grant-kind-${k.key}`"
          @click="f.kind = k.key"
        >
          {{ k.label }}
        </EuButton>
      </div>

      <div
        v-if="f.kind === 'product'"
        class="flex flex-wrap items-end gap-3"
      >
        <EuField
          label="Produkt"
          required
          class="min-w-64 flex-1"
        >
          <EuInput
            v-model="f.productId"
            as="select"
            data-testid="grant-product"
          >
            <option
              value=""
              disabled
            >
              Produkt wählen
            </option>
            <option
              v-for="p in giftable"
              :key="p.id"
              :value="String(p.id)"
            >
              {{ p.draft.name }} · {{ productTypeLabel(p.draft.type) }}{{ p.status === 'active' ? '' : ' (deaktiviert)' }}
            </option>
          </EuInput>
        </EuField>
        <EuField
          v-if="terms.length > 1"
          label="Laufzeit"
          class="w-48"
        >
          <EuInput
            v-model="f.periodDays"
            as="select"
            data-testid="grant-term"
          >
            <option
              v-for="t in terms"
              :key="t.days"
              :value="t.main ? '' : String(t.days)"
            >
              {{ t.days }} Tage
            </option>
          </EuInput>
        </EuField>
      </div>

      <template v-else>
        <div class="flex flex-wrap items-end gap-3">
          <EuField
            label="Name"
            required
            class="min-w-64 flex-1"
          >
            <EuInput
              v-model="f.name"
              maxlength="128"
              placeholder="z. B. Siegerwaffe Winterturnier"
              data-testid="grant-name"
            />
          </EuField>
          <EuField
            label="Laufzeit in Tagen"
            optional
            hint="leer = dauerhaft"
            class="w-44"
          >
            <EuInput
              v-model="f.days"
              inputmode="numeric"
              data-testid="grant-days"
            />
          </EuField>
        </div>
        <EuField
          label="Klassennamen"
          required
          hint="mehrere mit Komma oder Leerzeichen trennen"
        >
          <EuInput
            v-model="f.classNames"
            class="font-mono"
            data-testid="grant-classes"
          />
        </EuField>
        <div class="flex flex-wrap items-center gap-3">
          <EuField
            label="Waffenklassen"
            class="w-56"
          >
            <EuInput
              v-model="f.scope"
              as="select"
            >
              <option value="alle">
                Alle
              </option>
              <option value="nur">
                Nur bestimmte
              </option>
              <option value="ausser">
                Alle außer bestimmten
              </option>
            </EuInput>
          </EuField>
          <div
            v-if="f.scope !== 'alle'"
            class="flex flex-wrap gap-1.5 pt-5"
          >
            <EuButton
              v-for="p in weaponClasses.withSelected(f.scopeClasses)"
              :key="p"
              size="s"
              :variant="!weaponClasses.known(p) ? 'danger' : f.scopeClasses.includes(p) ? 'primary' : 'ghost'"
              @click="togglePool(p)"
            >
              {{ p }}
            </EuButton>
          </div>
          <EuCheckLabel
            v-model="f.alwaysAllowed"
            class="pt-5"
          >
            immer erlaubt (auch in Missionen ohne Spieler-Items)
          </EuCheckLabel>
        </div>
      </template>

      <div class="flex flex-col gap-2">
        <EuField
          label="An"
          required
          :hint="`${f.memberIds.length} gewählt, höchstens ${GRANT_LIMITS.members}`"
          class="max-w-96"
        >
          <EuInput
            v-model="pick"
            as="select"
            data-testid="grant-member"
          >
            <option value="">
              Person hinzufügen …
            </option>
            <option
              v-for="m in free"
              :key="m.id"
              :value="String(m.id)"
            >
              {{ m.callsign }}
            </option>
          </EuInput>
        </EuField>
        <div
          v-if="f.memberIds.length"
          class="flex flex-wrap gap-1.5"
        >
          <EuButton
            v-for="id in f.memberIds"
            :key="id"
            size="s"
            variant="ghost"
            :aria-label="`${nameOf(id)} entfernen`"
            data-testid="grant-chosen"
            @click="f.memberIds = f.memberIds.filter(x => x !== id)"
          >
            {{ nameOf(id) }} <EuGlyph name="x" />
          </EuButton>
        </div>
      </div>

      <EuField
        label="Grund"
        required
        :hint="`sieht die Person in der Bibliothek · ${f.reason.length} / ${GRANT_LIMITS.reason}`"
      >
        <EuInput
          v-model="f.reason"
          :maxlength="GRANT_LIMITS.reason"
          placeholder="z. B. Gewinn Missions-Bingo Dezember"
          data-testid="grant-reason"
        />
      </EuField>

      <p class="m-0 text-[12px] leading-normal text-ink-muted">
        Es fließen keine {{ currency }}. Das Item ist sofort aktiv und kommt beim nächsten Abgleich ins Arsenal (mit
        verknüpftem Steam-Konto). Kaufgrenzen, Bestand, Saison und Bestätigung gelten nicht; wer ein dauerhaftes Item
        schon besitzt, wird übersprungen, ein laufendes Abo wird um die Laufzeit verlängert. Vergebenes lässt sich nicht
        zurückgeben; entfernen geht wie bei Käufen unter Shop › Käufe.
      </p>
      <div class="flex gap-2">
        <EuButton
          type="submit"
          variant="primary"
          size="s"
          :disabled="busy || !ready"
          data-testid="grant-submit"
        >
          Vergeben
        </EuButton>
        <EuButton
          size="s"
          variant="ghost"
          @click="emit('cancel')"
        >
          Abbrechen
        </EuButton>
      </div>
    </form>
  </EuCard>
</template>
