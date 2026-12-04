<script setup lang="ts">
/* „Adminpanel“ führt zum ersten erlaubten Unterpunkt (NV-04) */
import { adminHome, type PermissionKey } from '@eudef/domain'

definePageMeta({ layout: 'portal' })
const { me } = useAuth()
const member = me.value && 'member' in me.value ? me.value.member : null
const home = member ? adminHome(member.permissions as PermissionKey[], member.isSuperuser) : null
if (home) await navigateTo(`/portal/admin/${home}`, { replace: true })
</script>

<template>
  <PortalPage title="Adminpanel">
    <p
      class="eu-card c-muted t-14 m-0"
      style="padding: 20px"
    >
      Du hast keine Rechte für einen Bereich des Adminpanels.
    </p>
  </PortalPage>
</template>
