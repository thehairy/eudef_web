<script setup lang="ts">
/** Ausbildung (nur Art „Ausbildung“): Bereich, Ausbilder, Inhalte – wie in der Demo „2 · Ausbildung“ */
import type { DetailsModel } from './DetailsForm.vue'

const training = defineModel<NonNullable<DetailsModel['training']>>({ required: true })
defineProps<{
  lists: { members: { id: number, callsign: string }[], areas: { id: number, code: string, name: string }[] }
}>()
const contents = computed({
  get: () => training.value.contents.join('\n'),
  set: (v: string) => (training.value.contents = v.split('\n')),
})

/* Skilltree-Skills: nach dem AAR hakt der Ausbilder je Teilnehmer „bestanden“ ab, das Portal meldet sie ins LMS.
 * Ohne eingerichtete Anbindung (409) bleibt der Teil ausgeblendet. */
interface Catalog { projectId: string, name: string, areaId: number | null, skills: { id: string, name: string, subject: string }[], error: string | null }
const { data: catalog } = useLazyFetch<{ projects: Catalog[] }>('/api/skilltree/catalog', { server: false, key: 'skilltree-catalog-mission' })
const skills = computed(() => training.value.skills ?? [])
const pickProject = ref('')
const pickSkill = ref('')
const project = computed(() => catalog.value?.projects.find(p => p.projectId === pickProject.value) ?? null)
const subjects = computed(() => {
  const out = new Map<string, { id: string, name: string }[]>()
  for (const k of project.value?.skills ?? []) {
    if (skills.value.some(x => x.projectId === pickProject.value && x.skillId === k.id)) continue
    out.set(k.subject, [...(out.get(k.subject) ?? []), k])
  }
  return [...out.entries()].map(([subject, items]) => ({ subject, items }))
})
/* Vorschlag: Projekt des Ausbildungsbereichs, sonst das erste */
watch([catalog, () => training.value.areaId], () => {
  const list = catalog.value?.projects ?? []
  if (!list.some(p => p.projectId === pickProject.value)) pickProject.value = (list.find(p => p.areaId === training.value.areaId) ?? list[0])?.projectId ?? ''
}, { immediate: true })
const projectName = (id: string) => catalog.value?.projects.find(p => p.projectId === id)?.name ?? id
function addSkill() {
  const k = project.value?.skills.find(x => x.id === pickSkill.value)
  if (!k) return
  training.value.skills = [...skills.value, { projectId: pickProject.value, skillId: k.id, name: k.name }]
  pickSkill.value = ''
}
function removeSkill(i: number) {
  training.value.skills = skills.value.filter((_, n) => n !== i)
}
</script>

<template>
  <div class="grid grid-cols-2 gap-x-4 gap-y-4 max-md:grid-cols-1">
    <EuField
      label="Bereich der Ausbildung"
      required
    >
      <EuInput
        v-model.number="training.areaId"
        as="select"
      >
        <option
          v-for="a in lists.areas"
          :key="a.id"
          :value="a.id"
        >
          {{ a.name }}
        </option>
      </EuInput>
    </EuField>
    <EuField
      label="Ausbilder"
      optional
    >
      <EuInput
        v-model.number="training.trainerId"
        as="select"
      >
        <option :value="null">
          — wie Hauptzeus
        </option>
        <option
          v-for="m in lists.members"
          :key="m.id"
          :value="m.id"
        >
          {{ m.callsign }}
        </option>
      </EuInput>
    </EuField>
    <EuField
      label="Inhalte"
      optional
      class="col-span-2 max-md:col-span-1"
      hint="Eine Zeile pro Inhalt. Teilnehmer erhalten die Zeit als Ausbildungszeit in diesem Bereich, der Ausbilder das 0,5-Fache – keine Einsatzzeit."
    >
      <EuInput
        v-model="contents"
        as="textarea"
        rows="3"
        placeholder="z. B. Verwundetenversorgung nach CABC"
      />
    </EuField>
    <EuField
      v-if="catalog?.projects.length"
      label="Skilltree-Skills"
      optional
      class="col-span-2 max-md:col-span-1"
      hint="Nach dem AAR hakt der Ausbilder je Teilnehmer „bestanden“ ab; das Portal trägt den Skill dann mit dem Datum der Mission im Skilltree ein."
    >
      <div
        class="flex flex-col gap-2"
        data-testid="training-skills"
      >
        <div
          v-if="skills.length"
          class="flex flex-wrap gap-1.5"
        >
          <span
            v-for="(k, i) in skills"
            :key="`${k.projectId}/${k.skillId}`"
            class="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface-200 py-1 pl-2.5 pr-1 text-[13px] text-ink"
            data-testid="training-skill"
          >
            {{ k.name || k.skillId }}
            <span class="font-mono text-[11px] text-ink-muted">{{ projectName(k.projectId) }}</span>
            <EuButton
              size="s"
              class="h-6 px-1.5"
              :aria-label="`${k.name || k.skillId} entfernen`"
              @click="removeSkill(i)"
            >
              <EuGlyph name="x" />
            </EuButton>
          </span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <EuInput
            v-model="pickProject"
            as="select"
            size="s"
            class="w-56 max-w-full"
            aria-label="Skilltree-Projekt"
          >
            <option
              v-for="p in catalog.projects"
              :key="p.projectId"
              :value="p.projectId"
            >
              {{ p.name }}
            </option>
          </EuInput>
          <EuInput
            v-model="pickSkill"
            as="select"
            size="s"
            class="w-72 max-w-full"
            aria-label="Skill im Skilltree"
            data-testid="training-skill-pick"
          >
            <option
              value=""
              disabled
            >
              Skill wählen …
            </option>
            <optgroup
              v-for="sg in subjects"
              :key="sg.subject"
              :label="sg.subject"
            >
              <option
                v-for="k in sg.items"
                :key="k.id"
                :value="k.id"
              >
                {{ k.name }}
              </option>
            </optgroup>
          </EuInput>
          <EuButton
            size="s"
            :disabled="!pickSkill"
            data-testid="training-skill-add"
            @click="addSkill"
          >
            + Skill
          </EuButton>
          <span
            v-if="project?.error"
            class="text-[12px] text-warn-text"
          >{{ project.error }}</span>
        </div>
      </div>
    </EuField>
  </div>
</template>
