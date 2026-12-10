<script setup lang="ts">
/*
 * Konto: Steam-Konto verknüpfen (Punkteshop, Paket 1). „Mit Steam verknüpfen“ führt zur Steam-Anmeldung (OpenID),
 * das Portal speichert danach nur die SteamID64. Über sie kommt der Rang ins Arsenal (Rang_Zahl in der Arma-DB);
 * ohne Steam gilt im Spiel Stufe 0 und im Shop geht kein Kauf. Ergebnis der Rückkehr steht als ?steam=… in der Adresse.
 * Nur sichtbar, solange der Feature-Schalter shop.arsenal für die Person an ist (konto.vue).
 */
import { apiError, fmtWhen } from '~/utils/format'

const toast = useToast()
const route = useRoute()
const router = useRouter()
const { data, refresh } = await useFetch('/api/account/steam', { key: 'account-steam' })
const busy = ref(false)
const confirmUnlink = ref(false)

const RESULTS: Record<string, { title: string, color: 'success' | 'error' | 'warning' }> = {
  verknuepft: { title: 'Steam-Konto verknüpft. Dein Rang kommt innerhalb einer Minute ins Arsenal.', color: 'success' },
  unveraendert: { title: 'Dieses Steam-Konto war schon verknüpft.', color: 'success' },
  abgebrochen: { title: 'Steam-Anmeldung abgebrochen. Es wurde nichts geändert.', color: 'warning' },
  vergeben: { title: 'Dieses Steam-Konto ist schon mit einem anderen Mitglied verknüpft. Melde dich bei der Verwaltung, falls das nicht stimmt.', color: 'error' },
  fehler: { title: 'Steam hat die Anmeldung nicht bestätigt. Versuch es noch einmal.', color: 'error' },
  aus: { title: 'Die Steam-Verknüpfung ist gerade ausgeschaltet.', color: 'warning' },
}

onMounted(() => {
  const r = typeof route.query.steam === 'string' ? RESULTS[route.query.steam] : undefined
  if (!r) return
  toast.add({ title: r.title, color: r.color })
  const { steam: _steam, ...rest } = route.query
  void router.replace({ query: rest })
})

async function unlink() {
  busy.value = true
  try {
    await $fetch('/api/account/steam', { method: 'DELETE' })
    toast.add({ title: 'Verknüpfung gelöst. Im Arsenal giltst du jetzt als Stufe 0.', color: 'success' })
    confirmUnlink.value = false
    await refresh()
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
  <EuCard
    v-if="data"
    aria-label="Steam-Verknüpfung"
    data-testid="steam-link"
  >
    <EuCardHead>
      <span class="flex flex-wrap items-center gap-2"><EuLabel>STEAM-VERKNÜPFUNG</EuLabel><FeatureBeta flag="shop.arsenal" /></span>
      <EuChip
        :variant="data.link ? 'ok' : 'pending'"
        size="s"
        data-testid="steam-link-state"
      >
        {{ data.link ? 'verknüpft' : 'nicht verknüpft' }}
      </EuChip>
    </EuCardHead>
    <div class="flex flex-col gap-2 px-5 py-3.5 text-[14px]">
      <template v-if="data.link">
        <div>
          <span class="text-ink-muted">SteamID64:&nbsp;</span><a
            :href="data.link.profileUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="font-mono text-[13px]"
            data-testid="steam-link-id"
          >{{ data.link.steamId }}</a>
        </div>
        <div><span class="text-ink-muted">Verknüpft seit:&nbsp;</span>{{ fmtWhen(data.link.since) }}</div>
        <p class="m-0 text-[12px] text-ink-muted">
          Über diese SteamID kennt das Arsenal deinen Rang. Neues Steam-Konto? Einfach neu verknüpfen: Rang und
          Spieler-Items ziehen dann auf die neue SteamID um.
        </p>
        <div
          v-if="!confirmUnlink"
          class="flex flex-wrap gap-2"
        >
          <EuButton
            size="s"
            href="/auth/steam"
            data-testid="steam-relink"
          >
            Anderes Steam-Konto verknüpfen
          </EuButton>
          <EuButton
            size="s"
            variant="danger"
            data-testid="steam-unlink"
            @click="confirmUnlink = true"
          >
            Verknüpfung lösen
          </EuButton>
        </div>
        <EuNotice
          v-else
          variant="warn"
          as="div"
          data-testid="steam-unlink-confirm"
        >
          <p class="m-0">
            Ohne Verknüpfung giltst du im Arsenal als Stufe 0 und kannst im Shop nichts kaufen. Spieler-Items bleiben an
            dieser SteamID.
          </p>
          <span class="mt-2 flex flex-wrap gap-2">
            <EuButton
              size="s"
              variant="danger"
              :disabled="busy"
              data-testid="steam-unlink-yes"
              @click="unlink"
            >Ja, lösen</EuButton>
            <EuButton
              size="s"
              variant="ghost"
              @click="confirmUnlink = false"
            >Abbrechen</EuButton>
          </span>
        </EuNotice>
      </template>
      <template v-else>
        <p class="m-0 text-[13px] text-ink-soft">
          Verknüpfe dein Steam-Konto, damit das Arsenal im Spiel deinen Rang kennt. Ohne Steam gilt dort Stufe 0, und im
          Shop kannst du nichts kaufen.
        </p>
        <p class="m-0 text-[12px] text-ink-muted">
          Die Anmeldung läuft direkt bei Steam. Gespeichert wird nur deine SteamID64, kein Passwort und keine Daten aus
          deinem Profil.
        </p>
        <div>
          <EuButton
            size="s"
            variant="primary"
            href="/auth/steam"
            data-testid="steam-connect"
          >
            Mit Steam verknüpfen
          </EuButton>
        </div>
      </template>
    </div>
  </EuCard>
</template>
