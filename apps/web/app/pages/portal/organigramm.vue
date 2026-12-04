<script setup lang="ts">
/*
 * 03.1 Organigramm im NATO-Format (MG-12 bis MG-14): füllt sich aus den Dienstposten.
 * Führung oben, darunter Stab B1–B3 und „Züge / OEs“; Klick auf eine OE öffnet 03.2.
 */
definePageMeta({ layout: 'portal' })
useSeoMeta({ title: 'Organigramm · EUDEF', robots: 'noindex' })

const { data } = await useFetch('/api/org/chart')
const command = computed(() => data.value?.filter(d => d.kind === 'command') ?? [])
const departments = computed(() => data.value?.filter(d => d.kind !== 'command') ?? [])
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      no="03.1 · ORGANIGRAMM"
      title="Organigramm"
      lead="Füllt sich automatisch aus den Dienstposten der Mitglieder. Gestrichelte Posten sind vakant."
    />

    <section
      v-for="c in command"
      :key="c.id"
      class="eu-card flex flex-col items-center gap-4 p-6"
      data-testid="org-command"
    >
      <NatoFrame
        :echelon="c.echelon"
        :label="c.name"
      />
      <div class="flex flex-wrap justify-center gap-3">
        <OrgSlot
          v-for="s in c.lead"
          :key="s.postId"
          :item="s"
        />
      </div>
    </section>

    <div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-6">
      <section
        v-for="d in departments"
        :key="d.id"
        class="eu-card flex flex-col gap-4 p-5"
        data-testid="org-department"
      >
        <div class="flex items-center gap-3">
          <NatoFrame :echelon="d.echelon" />
          <div>
            <p class="type-label text-ink-dim">
              {{ d.code }}<span v-if="d.staffCode && d.staffCode !== d.code"> · {{ d.staffCode }}</span>
            </p>
            <h2 class="type-heading-s uppercase">
              {{ d.name }}
            </h2>
          </div>
        </div>
        <div
          v-if="d.lead.length"
          class="flex flex-wrap gap-2"
        >
          <OrgSlot
            v-for="s in d.lead"
            :key="s.postId"
            :item="s"
          />
        </div>
        <div
          v-for="sec in d.sections"
          :key="sec.id"
          class="flex flex-col gap-2 border-t border-line pt-3"
        >
          <p
            v-if="sec.name"
            class="type-body-s text-ink-muted"
          >
            {{ sec.name }}
          </p>
          <div class="flex flex-wrap gap-2">
            <OrgSlot
              v-for="s in sec.slots"
              :key="s.postId"
              :item="s"
            />
          </div>
        </div>
        <div
          v-if="d.kind === 'oe'"
          class="flex flex-col gap-2"
        >
          <NuxtLink
            v-for="u in d.units"
            :key="u.id"
            :to="{ path: '/portal/oes', query: { oe: u.id } }"
            class="flex items-center gap-3 rounded-md border px-3 py-2 hover:bg-surface-300"
            :class="u.vacant ? 'border-dashed border-line-strong' : 'border-line'"
            data-testid="org-unit"
          >
            <NatoFrame :color="u.color" />
            <span class="flex flex-col">
              <span class="font-semibold">{{ u.short }}</span>
              <span class="type-caption text-ink-muted">
                {{ u.lead.length ? u.lead.map(l => l.callsign).join(', ') : 'Leitung vakant' }} · {{ u.strength }} Mitglieder
              </span>
            </span>
          </NuxtLink>
        </div>
      </section>
    </div>
  </div>
</template>
