<script setup lang="ts">
/* 11 Im Portal: Hinweise je Person (Superuser, du, Als Mitglied ansehen, tippt, alter Stand, Fehler, Tabs) */
import type { PresencePerson } from '../../../server/lib/presence-live'

defineProps<{ p: Pick<PresencePerson, 'id' | 'superuser' | 'viewAs' | 'typing' | 'state' | 'old' | 'nudged' | 'errors' | 'tabs'>, me: number }>()
</script>

<template>
  <div class="flex flex-wrap gap-1">
    <EuChip
      v-if="p.superuser"
      size="s"
      variant="pending"
      title="Superuser"
    >
      SU
    </EuChip>
    <EuChip
      v-if="p.id === me"
      size="s"
    >
      Du
    </EuChip>
    <EuChip
      v-if="p.viewAs"
      size="s"
      variant="reserve"
      title="11 Als Mitglied ansehen läuft"
    >
      Als {{ p.viewAs }}
    </EuChip>
    <EuChip
      v-if="p.typing && p.state !== 'offline'"
      size="s"
      variant="ok"
      title="Fokus in einem Eingabefeld, kürzlich getippt"
      data-testid="presence-typing"
    >
      <EuGlyph name="pencil" /> Tippt
    </EuChip>
    <EuChip
      v-if="p.old && p.state !== 'offline'"
      size="s"
      variant="reserve"
      title="Lädt das Portal noch mit dem alten Stand"
      data-testid="presence-old-chip"
    >
      Alter Stand{{ p.nudged ? ' · aufgefordert' : '' }}
    </EuChip>
    <EuChip
      v-if="p.errors"
      size="s"
      variant="danger"
      title="Abstürze, die ein Tab dieser Person gemeldet hat"
    >
      {{ p.errors }} Fehler
    </EuChip>
    <EuChip
      v-if="p.tabs > 1"
      size="s"
      title="Offene Portal-Tabs"
    >
      {{ p.tabs }} Tabs
    </EuChip>
  </div>
</template>
