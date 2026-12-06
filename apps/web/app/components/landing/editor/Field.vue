<script setup lang="ts">
/*
 * Ein Eingabefeld des Landingpage-Editors (06.10) nach seiner Art: Text mit Zeichenzähler, mehrzeilig,
 * Anzahl, Auswahl, Zeitpunkt zum Missionsbeginn, Link, Symbol oder Bild (Hochladen als PNG/JPG/WebP bis 3 MB, gespeichert wird nur die Bild-ID).
 */
import { LANDING_ICONS, parseLandingOffset, safeLandingHref, type LandingFieldSpec } from '@eudef/domain'
import { apiError } from '~/utils/format'
import { landingImageUrl } from '~/utils/landing'

const props = defineProps<{ spec: LandingFieldSpec, testid?: string }>()
const model = defineModel<string>({ required: true })
const toast = useToast()

const kind = computed(() => props.spec.kind ?? 'text')
const tooLong = computed(() => props.spec.max > 0 && model.value.length >= props.spec.max)
const badUrl = computed(() => kind.value === 'url' && !!model.value.trim() && !safeLandingHref(model.value))
const badOffset = computed(() => kind.value === 'offset' && !!model.value.trim() && !parseLandingOffset(model.value))

const file = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
async function upload(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  if (f.size > 3 * 1024 * 1024) {
    toast.add({ title: 'Das Bild ist größer als 3 MB.', color: 'error' })
    return
  }
  uploading.value = true
  try {
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''))
      r.onerror = () => reject(r.error)
      r.readAsDataURL(f)
    })
    const res = await $fetch<{ id: number }>('/api/admin/landing/images', { method: 'POST', body: { data } })
    model.value = String(res.id)
  }
  catch (err) {
    toast.add({ title: apiError(err).message, color: 'error' })
  }
  finally {
    uploading.value = false
    if (file.value) file.value.value = ''
  }
}
</script>

<template>
  <EuField
    size="s"
    :hint="spec.hint"
  >
    <template #label>
      <span class="flex items-baseline justify-between gap-2">
        <span>{{ spec.label }}<span
          v-if="spec.required"
          class="text-danger-text"
          aria-hidden="true"
        > *</span></span>
        <span
          v-if="spec.max > 0 && kind !== 'count' && kind !== 'offset'"
          class="font-mono text-[11px]"
          :class="tooLong ? 'text-warn-text' : 'text-ink-dim'"
        >{{ model.length }}/{{ spec.max }}</span>
      </span>
    </template>

    <div
      v-if="kind === 'img'"
      class="flex flex-wrap items-center gap-3"
    >
      <img
        v-if="model"
        :src="landingImageUrl(model)"
        alt=""
        class="h-16 w-24 rounded-sm border border-line object-cover"
      >
      <span
        v-else
        class="grid h-16 w-24 place-items-center rounded-sm border border-dashed border-line-strong text-[11px] text-ink-dim"
      >kein Bild</span>
      <input
        ref="file"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="sr-only"
        :data-testid="testid ? `${testid}-file` : undefined"
        @change="upload"
      >
      <EuButton
        size="s"
        :disabled="uploading"
        @click="file?.click()"
      >
        {{ uploading ? 'Lädt hoch …' : model ? 'Ersetzen' : 'Bild hochladen' }}
      </EuButton>
      <EuButton
        v-if="model"
        size="s"
        variant="ghost"
        @click="model = ''"
      >
        Entfernen
      </EuButton>
    </div>
    <EuInput
      v-else-if="kind === 'icon'"
      v-model="model"
      as="select"
      size="s"
      :data-testid="testid"
    >
      <option value="">
        – ohne –
      </option>
      <option
        v-for="i in LANDING_ICONS"
        :key="i.key"
        :value="i.key"
      >
        {{ i.label }}
      </option>
    </EuInput>
    <EuInput
      v-else-if="kind === 'choice'"
      v-model="model"
      as="select"
      size="s"
      :data-testid="testid"
    >
      <option
        v-for="o in spec.options ?? []"
        :key="o.key"
        :value="o.key"
      >
        {{ o.label }}
      </option>
    </EuInput>
    <EuInput
      v-else-if="kind === 'offset'"
      v-model="model"
      size="s"
      :maxlength="spec.max"
      class="w-32"
      :aria-invalid="badOffset || undefined"
      :data-testid="testid"
    />
    <EuInput
      v-else-if="kind === 'count'"
      v-model="model"
      size="s"
      type="number"
      min="1"
      :max="spec.max"
      class="w-24"
      :data-testid="testid"
    />
    <EuInput
      v-else-if="kind === 'multi'"
      v-model="model"
      as="textarea"
      :rows="spec.max > 400 ? 6 : 3"
      :maxlength="spec.max"
      :data-testid="testid"
    />
    <EuInput
      v-else
      v-model="model"
      size="s"
      :maxlength="spec.max"
      :inputmode="kind === 'url' ? 'url' : undefined"
      :aria-invalid="badUrl || undefined"
      :data-testid="testid"
    />
    <span
      v-if="badUrl"
      class="text-[12px] text-danger-text"
    >Nur https://…, /pfad oder #sprungmarke.</span>
    <span
      v-if="badOffset"
      class="text-[12px] text-danger-text"
    >Zum Beispiel -30, 0, +15, Ende oder Ende+10.</span>
  </EuField>
</template>
