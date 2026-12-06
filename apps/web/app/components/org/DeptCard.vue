<script setup lang="ts">
/* Mockup: Abteilungskarte mit Baumlinien (aus PR #23) */
import type { OrgDeptView } from '~/composables/useOrgTree'

defineProps<{ d: OrgDeptView }>()
const twig = 'relative pl-4 before:absolute before:left-0 before:top-2.5 before:w-3 before:border-t before:border-line-strong after:absolute after:left-0 after:top-0 after:-bottom-3 after:border-l after:border-line-strong last:after:bottom-auto last:after:h-2.5'
</script>

<template>
  <article class="rounded-md border border-line bg-surface-100">
    <header class="flex items-center gap-3 border-b border-line px-4 py-3">
      <OrgSymbol :kind="d.oe ? 'inf' : 'adm'" />
      <div class="min-w-0 flex-1">
        <h3 class="m-0 text-[14.5px] font-semibold leading-tight">
          <span class="mr-1.5 font-mono text-[12px] tracking-[0.06em] text-ink-muted">{{ d.code }}</span>{{ d.name }}
        </h3>
        <p class="m-0 mt-0.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-ink-dim">
          {{ d.tally.filled }} besetzt<template v-if="d.tally.open">
            · <span class="text-[#80D8F8]">{{ d.tally.open }} vakant</span>
          </template>
        </p>
      </div>
    </header>
    <div class="flex flex-col gap-3 px-4 py-3.5">
      <OrgPost
        v-for="p in d.lead"
        :key="p.key"
        v-bind="p"
      />
      <ul
        v-if="d.loose.length || d.branches.length"
        class="m-0 flex list-none flex-col gap-3 p-0 pl-1"
      >
        <li
          v-for="p in d.loose"
          :key="p.key"
          :class="twig"
        >
          <OrgPost v-bind="p" />
        </li>
        <li
          v-for="b in d.branches"
          :key="b.key"
          :class="twig"
        >
          <span class="text-[13.5px] font-semibold leading-tight text-ink">{{ b.name }}</span>
          <ul class="m-0 mt-2.5 flex list-none flex-col gap-3 p-0 pl-1">
            <li
              v-for="p in b.posts"
              :key="p.key"
              :class="twig"
            >
              <OrgPost v-bind="p" />
            </li>
          </ul>
        </li>
      </ul>
    </div>
  </article>
</template>
