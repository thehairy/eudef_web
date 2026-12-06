<script setup lang="ts">
/* Bereiche des Adminpanels (/portal/admin/missionen …) führen zur ersten erlaubten Seite darin; sonst „gibt es nicht“ */
import { ADMIN_GROUPS, adminHome, type PermissionKey } from '@eudef/domain'

definePageMeta({ layout: 'portal' })
const route = useRoute()
const { me } = useAuth()
const group = ADMIN_GROUPS.find(g => g.key === route.params.bereich)
const member = me.value && 'member' in me.value ? me.value.member : null
const home = group && member ? adminHome(member.permissions as PermissionKey[], member.isSuperuser, group.key) : null
if (home) await navigateTo(`/portal/admin/${home}`, { replace: true })
useSeoMeta({ title: `${group?.label ?? 'Adminpanel'} · EUDEF`, robots: 'noindex' })
</script>

<template>
  <PortalPage :title="group?.label ?? 'Nicht gefunden'">
    <p class="m-0 rounded-md border border-line bg-surface-200 p-5 text-[14px] text-ink-muted">
      <template v-if="group">
        Du hast keine Rechte für diesen Bereich des Adminpanels.
      </template>
      <template v-else>
        Diesen Bereich gibt es nicht.
      </template>
    </p>
  </PortalPage>
</template>
