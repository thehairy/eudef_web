<script setup lang="ts">
/** Status einer Person (StatusChip im Design System): Ja/Aktiv, Später/Anwärter, Reserve, Nein/Urlaub, Offen/Inaktiv, Ausgeklammert (wie Reserve), Entlassen. Der Slot ersetzt den Text (z. B. „JA 4“). */
const props = withDefaults(defineProps<{ status: string, size?: 's' | 'm' }>(), { size: 'm' })

const VARIANT: Record<string, 'ok' | 'pending' | 'reserve' | 'muted' | 'dim' | 'danger'> = {
  Ja: 'ok', Aktiv: 'ok', Später: 'pending', Anwärter: 'pending', Reserve: 'reserve',
  Nein: 'muted', Urlaub: 'muted', Offen: 'dim', Inaktiv: 'dim', Ausgeklammert: 'reserve', Entlassen: 'danger',
}
const variant = computed(() => VARIANT[props.status] ?? 'dim')
</script>

<template>
  <EuChip
    data-testid="status"
    :variant="variant"
    :size="size"
  >
    <slot>{{ status.toUpperCase() }}</slot>
  </EuChip>
</template>
