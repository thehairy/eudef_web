<script setup lang="ts">
/*
 * Seitenkopf und Inhaltsbereich wie in der Demo: „EUDEF / PFAD“, Titel in Rajdhani, rechts der Countdown
 * zum nächsten veröffentlichten Einsatz („–“, solange keiner ansteht) und die Glocke des Benachrichtigungscenters
 * (nur für Freigeschaltete).
 */
const props = defineProps<{ title: string, crumb?: string, maxWidth?: number, noCountdown?: boolean }>()
const width = computed(() => `${props.maxWidth ?? 2560}px`)
const { short } = useNextMission()
const crumb = computed(() => (props.crumb ?? props.title).toUpperCase())
const { me } = useAuth()
const isMember = computed(() => me.value?.state === 'member')
</script>

<template>
  <div class="border-b border-line">
    <div
      class="flex flex-wrap items-center gap-3 py-4.5 px-8 box-border my-0 mx-auto justify-between"

      :style="{ maxWidth: width, margin: maxWidth ? '0' : '0 auto' }"
    >
      <div>
        <EuLabel
          as="p"
          class="m-0"
        >
          EUDEF / {{ crumb }}
        </EuLabel>
        <h1
          class="font-display font-bold uppercase mx-0 mt-0.5 mb-0 text-[32px] leading-[1.1]"
        >
          {{ title }}
        </h1>
      </div>
      <div
        v-if="!noCountdown || isMember"
        class="flex items-center gap-5"
      >
        <div
          v-if="!noCountdown"
          class="font-mono text-ink-muted text-[12px] flex items-center gap-2.5"
        >
          <span>Nächster Einsatz in</span>
          <span
            class="text-accent-text font-medium"

            data-testid="countdown"
          >{{ short }}</span>
        </div>
        <NotificationBell v-if="isMember" />
      </div>
    </div>
  </div>
  <div
    class="px-8 pt-7 pb-16 box-border w-full"

    :style="{ maxWidth: width, margin: maxWidth ? '0' : '0 auto' }"
  >
    <slot />
  </div>
</template>
