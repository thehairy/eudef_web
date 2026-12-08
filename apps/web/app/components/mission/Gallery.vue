<script setup lang="ts">
/*
 * Reiter „04 Bilder“ der Einsatzseite (Mockup G1, Plan 07.12.2026): Teilnehmer und Zeus laden Screenshots hoch
 * (im Browser verkleinert), markieren Kameraden, geben eine Stimme je Woche für das Bild der Woche, „Gefällt mir“ jederzeit, und melden
 * Regelverstöße. Moderatoren löschen mit Grund (Papierkorb) oder geben ausgeblendete Bilder frei.
 */
import { blobBase64, fmtBytes, shrinkImage } from '~/utils/gallery-image'
import { apiError, fmtWhen } from '~/utils/format'

const props = defineProps<{ missionId: number }>()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { data: g, refresh } = await useFetch(() => `/api/missions/${props.missionId}/gallery`, { key: `gallery-${props.missionId}` })

type Img = NonNullable<typeof g.value>['images'][number]
const fmtDay = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' })

/* ── Filter ─────────────────────────────────────────────────────────────── */
const FILTERS = [['all', 'Alle'], ['me', 'Mit mir'], ['own', 'Meine Uploads'], ['top', 'Meiste Stimmen']] as const
const filter = ref<(typeof FILTERS)[number][0]>('all')
const images = computed<Img[]>(() => g.value?.images ?? [])
const myId = computed(() => g.value?.viewerId ?? null)
const list = computed(() => {
  const all = images.value
  if (filter.value === 'me') return all.filter(i => i.tags.some(t => t.id === myId.value))
  if (filter.value === 'own') return all.filter(i => i.own)
  if (filter.value === 'top') return [...all].sort((a, b) => b.votes - a.votes || +new Date(a.createdAt) - +new Date(b.createdAt))
  return all
})

const voteInfo = computed(() => {
  if (!g.value?.voting) return 'Die Abstimmung ist ausgeschaltet.'
  return g.value.myVote ? `Deine Stimme in KW ${g.value.week.no} ist vergeben.` : `Du hast in KW ${g.value.week.no} noch 1 Stimme.`
})
const windowText = computed(() => {
  const w = g.value?.window
  if (!w) return ''
  if (!w.open) return w.reason
  return w.until ? `Hochladen bis ${fmtDay.format(new Date(w.until)).replace(',', '')}` : 'Hochladen bis 14 Tage nach dem AAR'
})

/* ── Hochladen ──────────────────────────────────────────────────────────── */
const upOpen = ref(false)
const up = reactive({ title: '', phase: '', tags: [] as number[] })
const picked = ref<{ name: string, info: string, large: Blob, thumb: Blob, width: number, height: number, preview: string } | null>(null)
const upBusy = ref(false)
const fileEl = ref<HTMLInputElement | null>(null)
const participantOptions = computed(() => (g.value?.participants ?? []).map(p => ({ value: p.id, label: p.name })))

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file || !g.value) return
  try {
    const r = await shrinkImage(file, { ...g.value.image, maxInputMb: g.value.maxInputMb })
    if (picked.value) URL.revokeObjectURL(picked.value.preview)
    picked.value = {
      name: file.name,
      info: `${r.original.width}×${r.original.height} · ${fmtBytes(r.original.bytes)} → ${r.large.width}×${r.large.height} ${r.large.blob.type === 'image/webp' ? 'WebP' : 'JPG'} · ${fmtBytes(r.large.blob.size)}`,
      large: r.large.blob,
      thumb: r.thumb.blob,
      width: r.large.width,
      height: r.large.height,
      preview: URL.createObjectURL(r.thumb.blob),
    }
  }
  catch (err) {
    toast.add({ title: err instanceof Error ? err.message : 'Das Bild ließ sich nicht lesen.', color: 'error' })
    if (fileEl.value) fileEl.value.value = ''
  }
}
function resetUpload() {
  if (picked.value) URL.revokeObjectURL(picked.value.preview)
  picked.value = null
  Object.assign(up, { title: '', phase: '', tags: [] })
  if (fileEl.value) fileEl.value.value = ''
}
async function upload() {
  if (!picked.value) return
  upBusy.value = true
  try {
    await $fetch(`/api/missions/${props.missionId}/gallery`, {
      method: 'POST',
      body: { ...up, width: picked.value.width, height: picked.value.height, large: await blobBase64(picked.value.large), thumb: await blobBase64(picked.value.thumb) },
    })
    toast.add({ title: 'Bild hochgeladen.', color: 'success' })
    resetUpload()
    upOpen.value = false
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    upBusy.value = false
  }
}

/* ── Großansicht ───────────────────────────────────────────────────────── */
const openId = ref<number | null>(Number(route.query.bild) || null)
const cur = computed(() => images.value.find(i => i.id === openId.value) ?? null)
const curIdx = computed(() => list.value.findIndex(i => i.id === openId.value))
const dlg = ref<'' | 'report' | 'delete' | 'edit'>('')
const reason = ref('')
const note = ref('')
const edit = reactive({ title: '', phase: '', tags: [] as number[] })

function open(i: Img) {
  openId.value = i.id
  dlg.value = ''
}
function close() {
  openId.value = null
  dlg.value = ''
  if (route.query.bild) router.replace({ query: { ...route.query, bild: undefined } })
}
function step(d: number) {
  const n = list.value[curIdx.value + d]
  if (n) open(n)
}
function onKey(e: KeyboardEvent) {
  if (!cur.value) return
  if (e.key === 'Escape') close()
  else if (!dlg.value && e.key === 'ArrowRight') step(1)
  else if (!dlg.value && e.key === 'ArrowLeft') step(-1)
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))

function openDlg(k: 'report' | 'delete' | 'edit') {
  dlg.value = k
  note.value = ''
  reason.value = k === 'report' ? 'rules' : k === 'delete' ? 'rules' : ''
  if (k === 'edit' && cur.value) Object.assign(edit, { title: cur.value.title, phase: cur.value.phase, tags: cur.value.tags.map(t => t.id) })
}

const busy = ref(false)

/* Live-Aktualisierung: neue Bilder, Stimmen, Markierungen und Moderation anderer erscheinen ohne Neuladen; Pause beim
 * Hochladen, Speichern und solange ein Dialog (Melden, Löschen, Bearbeiten) offen ist */
useLiveRefresh(() => [`mission:${props.missionId}`], () => refresh(), {
  paused: () => busy.value || upBusy.value || !!dlg.value,
})
async function act(body: Record<string, unknown>, ok?: string, after?: () => void) {
  if (!cur.value) return
  busy.value = true
  try {
    await $fetch(`/api/gallery/${cur.value.id}`, { method: 'POST', body })
    if (ok) toast.add({ title: ok, color: 'success' })
    dlg.value = ''
    after?.()
    await refresh()
  }
  catch (e) {
    toast.add({ title: apiError(e).message, color: 'error' })
  }
  finally {
    busy.value = false
  }
}
const vote = () => cur.value && act({ action: 'vote', on: g.value?.myVote !== cur.value.id })
const like = () => cur.value && act({ action: 'like', on: !cur.value.liked })
const report = () => act({ action: 'report', reason: reason.value, note: note.value }, 'Danke, die Moderatoren sehen deine Meldung.')
const untagSelf = () => act({ action: 'untagSelf' }, 'Markierung entfernt.')
const untag = (memberId: number) => act({ action: 'untag', memberId }, 'Markierung entfernt.')
async function saveEdit() {
  if (!cur.value) return
  await act({ action: 'tags', memberIds: edit.tags })
  if (cur.value?.own) await act({ action: 'edit', title: edit.title, phase: edit.phase }, 'Gespeichert.')
}
const clearTitle = () => act({ action: 'edit', title: '', phase: cur.value?.phase ?? '' }, 'Titel entfernt.')
function deleteOwn() {
  if (!window.confirm('Dein Bild endgültig löschen?')) return
  act({ action: 'deleteOwn' }, 'Dein Bild ist gelöscht.', close)
}
const modDelete = () => act({ action: 'delete', reason: reason.value, note: note.value }, 'Gelöscht. Das Bild liegt 7 Tage im Papierkorb, der Uploader wurde benachrichtigt.', close)
const release = () => act({ action: 'release' }, 'Bild wieder freigegeben, Meldungen erledigt.')

const voteText = computed(() => {
  const c = cur.value
  if (!c || !g.value) return ''
  if (!g.value.voting) return 'Die Abstimmung ist ausgeschaltet.'
  if (c.own) return 'Eigene Bilder kannst du nicht wählen.'
  if (g.value.myVote === c.id) return 'Deine Stimme diese Woche geht an dieses Bild. Umsetzen bis Sonntag 23:59.'
  if (!c.votable) return c.status !== 'visible' ? 'Ausgeblendete Bilder sind nicht wählbar.' : 'Wählbar sind Bilder aus dieser und der letzten Woche.'
  return g.value.myVote ? 'Deine Stimme liegt bei einem anderen Bild. Ein Klick setzt sie um.' : 'Du hast diese Woche noch eine Stimme.'
})
const likesText = (i: Img) => (i.likes ? `♥ ${i.likes}` : '')
const meta = (i: Img) => [i.uploader ? `von ${i.uploader.name}` : 'anonym', `${i.votes} ${i.votes === 1 ? 'Stimme' : 'Stimmen'}`, likesText(i), i.tags.length ? `${i.tags.length} markiert` : ''].filter(Boolean).join(' · ')
</script>

<template>
  <EuCard
    v-if="g"
    data-testid="gallery"
  >
    <template #head>
      <span class="flex flex-wrap items-center gap-2">
        <EuLabel>BILDER VOM EINSATZ · {{ images.length }}</EuLabel>
        <FeatureBeta flag="missions.gallery" />
      </span>
    </template>
    <template #aside>
      <span
        class="text-[13px] text-ink-muted"
        data-testid="gallery-window"
      >{{ windowText }}<template v-if="g.participant"> · {{ g.quota.used }} von {{ g.quota.max }} eigenen</template></span>
    </template>

    <div class="flex flex-wrap items-center gap-2.5 border-b border-line px-5 py-3.5">
      <div
        role="group"
        aria-label="Filter"
        class="flex flex-wrap gap-1.5"
      >
        <EuButton
          v-for="[k, l] in FILTERS"
          :key="k"
          size="s"
          :aria-pressed="filter === k"
          :data-testid="`gallery-filter-${k}`"
          @click="filter = k"
        >
          {{ l }}
        </EuButton>
      </div>
      <span class="text-[13px] text-ink-muted">{{ voteInfo }}</span>
      <EuButton
        v-if="g.canUpload"
        size="s"
        variant="primary"
        class="ml-auto"
        data-testid="gallery-upload-toggle"
        @click="upOpen = !upOpen"
      >
        {{ upOpen ? 'Hochladen schließen' : 'Bilder hochladen' }}
      </EuButton>
    </div>

    <!-- Hochladen -->
    <div
      v-if="upOpen && g.canUpload"
      class="flex flex-wrap gap-4 border-b border-line px-5 py-4"
      data-testid="gallery-upload"
    >
      <label class="flex min-h-40 flex-[1_1_260px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line-strong bg-surface-100 p-4 text-center">
        <img
          v-if="picked"
          :src="picked.preview"
          alt="Vorschau"
          class="max-h-40 max-w-full rounded-sm"
        >
        <strong class="text-[14px] text-ink">{{ picked ? picked.name : 'Bild auswählen' }}</strong>
        <span
          v-if="picked"
          class="font-mono text-[12px] text-ink-muted"
          data-testid="gallery-upload-info"
        >{{ picked.info }}</span>
        <span class="text-[12px] text-ink-dim">PNG, JPG oder WebP bis {{ g.maxInputMb }} MB. Wird im Browser verkleinert, Ortsdaten und EXIF fallen weg.</span>
        <input
          ref="fileEl"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          class="sr-only"
          aria-label="Bild auswählen"
          data-testid="gallery-file"
          @change="onFile"
        >
      </label>
      <div class="flex flex-[2_1_380px] flex-col gap-2.5">
        <EuField label="Titel (optional)">
          <EuInput
            v-model="up.title"
            maxlength="128"
            placeholder="z. B. Alpha an der Brücke"
            data-testid="gallery-title"
          />
        </EuField>
        <EuField
          v-if="g.phases.length"
          label="Phase (optional)"
        >
          <select
            v-model="up.phase"
            class="min-h-11 rounded-sm border border-line-control bg-bg px-3 text-[14px] text-ink"
            aria-label="Phase"
          >
            <option value="">
              ohne Phase
            </option>
            <option
              v-for="p in g.phases"
              :key="p"
              :value="p"
            >
              {{ p }}
            </option>
          </select>
        </EuField>
        <EuChipSelect
          v-model="up.tags"
          label="Wer ist drauf? (nur Teilnehmer)"
          :options="participantOptions"
          add="Person markieren"
          empty="niemand markiert"
          testid="gallery-tags"
        />
        <div class="flex gap-2">
          <EuButton
            size="s"
            variant="primary"
            :disabled="!picked || upBusy"
            data-testid="gallery-upload-send"
            @click="upload"
          >
            {{ upBusy ? 'Lädt hoch …' : 'Hochladen' }}
          </EuButton>
          <EuButton
            size="s"
            variant="ghost"
            @click="resetUpload(); upOpen = false"
          >
            Abbrechen
          </EuButton>
        </div>
      </div>
    </div>

    <!-- Bilder -->
    <div
      v-if="list.length"
      class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3.5 px-5 py-4"
    >
      <button
        v-for="i in list"
        :key="i.id"
        type="button"
        class="flex cursor-pointer flex-col overflow-hidden rounded-sm border border-line bg-surface-100 p-0 text-left text-ink hover:border-line-strong"
        :aria-label="`Bild öffnen: ${i.title || 'Ohne Titel'}`"
        data-testid="gallery-tile"
        :data-status="i.status"
        @click="open(i)"
      >
        <span class="relative block aspect-video w-full bg-surface-300">
          <img
            :src="i.thumb"
            alt=""
            class="block h-full w-full object-cover"
            :class="i.status === 'hidden' ? 'brightness-50 grayscale' : ''"
            loading="lazy"
          >
          <EuChip
            v-if="i.weeksWon.length"
            size="s"
            variant="gold"
            class="absolute left-2 top-2"
          >BILD DER WOCHE · KW {{ i.weeksWon.join(', ') }}</EuChip>
          <EuChip
            v-if="i.status === 'hidden'"
            size="s"
            variant="danger"
            class="absolute left-2 top-2"
            data-testid="gallery-hidden"
          >AUSGEBLENDET{{ i.reports !== null ? ` · ${i.reports} MELDUNGEN` : '' }}</EuChip>
        </span>
        <span class="flex flex-col gap-0.5 px-3 py-2.5">
          <strong class="truncate text-[14px]">{{ i.title || 'Ohne Titel' }}</strong>
          <span class="text-[12px] text-ink-muted">{{ meta(i) }}</span>
        </span>
      </button>
    </div>
    <p
      v-else
      class="m-0 px-5 py-6 text-[14px] text-ink-muted"
      data-testid="gallery-empty"
    >
      {{ images.length ? 'Keine Bilder in diesem Filter.' : g.canUpload ? 'Noch keine Bilder. Lad das erste hoch!' : 'Noch keine Bilder.' }}
    </p>
    <p class="m-0 px-5 pb-4 text-[12px] text-ink-dim">
      {{ g.isModerator
        ? 'Als Moderator siehst du auch ausgeblendete Bilder (grau). Gelöschte findest du im Adminpanel unter Portal & Rechte → Galerie.'
        : `Ab ${g.hideAt} Meldungen ist ein Bild ausgeblendet, bis die Moderation entscheidet.` }}
    </p>

    <!-- Großansicht -->
    <Teleport to="body">
      <div
        v-if="cur"
        class="fixed inset-0 z-50 flex flex-wrap content-start items-start gap-5 overflow-y-auto bg-bg-deep px-4 py-5 sm:px-7"
        role="dialog"
        aria-modal="true"
        :aria-label="`Bild: ${cur.title || 'Ohne Titel'}`"
        data-testid="gallery-lightbox"
      >
        <div class="flex min-w-0 flex-[3_1_560px] flex-col gap-2.5">
          <img
            :src="cur.large"
            :alt="cur.title || 'Bild ohne Titel'"
            :width="cur.width"
            :height="cur.height"
            class="block max-h-[78vh] w-full rounded-sm object-contain"
            data-testid="gallery-large"
          >
          <div class="flex justify-between">
            <EuButton
              size="s"
              :disabled="curIdx <= 0"
              @click="step(-1)"
            >
              <EuGlyph name="arrow-left" /> Vorheriges
            </EuButton>
            <EuButton
              size="s"
              :disabled="curIdx < 0 || curIdx >= list.length - 1"
              @click="step(1)"
            >
              Nächstes <EuGlyph name="arrow-right" />
            </EuButton>
          </div>
        </div>

        <div class="flex max-w-[420px] flex-[1_1_320px] flex-col gap-3.5">
          <div class="flex items-start justify-between gap-2.5">
            <div>
              <h2 class="m-0 font-display text-[24px] font-bold uppercase leading-tight">
                {{ cur.title || 'Ohne Titel' }}
              </h2>
              <p class="m-0 mt-1 text-[13px] text-ink-muted">
                {{ [cur.uploader ? `von ${cur.uploader.name}` : 'anonym', cur.phase, fmtWhen(cur.createdAt), `${cur.votes} ${cur.votes === 1 ? 'Stimme' : 'Stimmen'}`, likesText(cur)].filter(Boolean).join(' · ') }}
              </p>
            </div>
            <EuButton
              size="s"
              data-testid="gallery-close"
              @click="close"
            >
              Schließen
            </EuButton>
          </div>

          <EuNotice
            v-if="cur.status === 'hidden'"
            variant="warn"
          >
            Ausgeblendet nach Meldungen. {{ g.isModerator ? 'Gib es frei oder lösche es.' : 'Die Moderation entscheidet.' }}
          </EuNotice>

          <div class="flex flex-col gap-1.5">
            <EuLabel>MARKIERT</EuLabel>
            <div
              class="flex flex-wrap gap-1.5"
              data-testid="gallery-tag-list"
            >
              <span
                v-for="t in cur.tags"
                :key="t.id"
                class="inline-flex items-center gap-1.5 rounded-sm border border-line-strong px-2 py-1 text-[13px]"
              >
                {{ t.name }}
                <button
                  v-if="t.id === myId || g.isModerator"
                  type="button"
                  class="min-h-6 cursor-pointer border-0 bg-transparent px-1 text-ink-muted hover:text-ink"
                  :aria-label="t.id === myId ? 'Mich entfernen' : `${t.name} entfernen`"
                  :data-testid="t.id === myId ? 'gallery-untag-self' : 'gallery-untag'"
                  @click="t.id === myId ? untagSelf() : untag(t.id)"
                ><EuGlyph name="x" /></button>
              </span>
              <span
                v-if="!cur.tags.length"
                class="text-[13px] text-ink-muted"
              >niemand markiert</span>
            </div>
          </div>

          <div
            class="flex flex-col gap-2 rounded-md border border-line-strong bg-surface-100 p-4"
            data-testid="gallery-vote-box"
          >
            <EuLabel>BILD DER WOCHE · KW {{ g.week.no }}</EuLabel>
            <span class="text-[14px]">{{ voteText }}</span>
            <EuButton
              v-if="g.voting && !cur.own"
              size="s"
              :aria-pressed="g.myVote === cur.id"
              :disabled="busy || (!cur.votable && g.myVote !== cur.id)"
              data-testid="gallery-vote"
              @click="vote"
            >
              {{ g.myVote === cur.id ? 'Stimme zurücknehmen' : 'Meine Stimme geben' }}
            </EuButton>
          </div>

          <div class="flex flex-wrap gap-2">
            <EuButton
              v-if="cur.likable || cur.liked"
              size="s"
              :variant="cur.liked ? 'primary' : undefined"
              :aria-pressed="cur.liked"
              :disabled="busy"
              data-testid="gallery-like"
              @click="like"
            >
              <EuGlyph
                name="heart"
                class="mr-1"
                :class="cur.liked ? 'text-danger-text' : ''"
              />Gefällt mir{{ cur.likes ? ` · ${cur.likes}` : '' }}
            </EuButton>
            <EuButton
              v-if="!cur.own && !cur.reported"
              size="s"
              data-testid="gallery-report-open"
              @click="openDlg('report')"
            >
              Melden
            </EuButton>
            <span
              v-else-if="cur.reported"
              class="self-center text-[13px] text-ink-muted"
            >Von dir gemeldet</span>
            <EuButton
              v-if="cur.own || g.isModerator"
              size="s"
              data-testid="gallery-edit-open"
              @click="openDlg('edit')"
            >
              {{ cur.own ? 'Bearbeiten' : 'Markierungen' }}
            </EuButton>
            <EuButton
              v-if="cur.own"
              size="s"
              variant="danger"
              data-testid="gallery-delete-own"
              @click="deleteOwn"
            >
              Mein Bild löschen
            </EuButton>
            <EuButton
              v-if="g.isModerator && !cur.own"
              size="s"
              variant="danger"
              data-testid="gallery-mod-delete-open"
              @click="openDlg('delete')"
            >
              Löschen (Moderation)
            </EuButton>
            <EuButton
              v-if="g.isModerator && cur.status === 'hidden'"
              size="s"
              data-testid="gallery-release"
              @click="release"
            >
              Freigeben
            </EuButton>
            <EuButton
              v-if="g.isModerator && !cur.own && cur.title"
              size="s"
              variant="ghost"
              data-testid="gallery-clear-title"
              @click="clearTitle"
            >
              Titel entfernen
            </EuButton>
          </div>

          <!-- Melden -->
          <form
            v-if="dlg === 'report'"
            class="flex flex-col gap-2.5 rounded-md border border-line-strong bg-surface-100 p-4"
            aria-label="Bild melden"
            data-testid="gallery-report"
            @submit.prevent="report"
          >
            <strong>Bild melden</strong>
            <label
              v-for="r in g.reportReasons"
              :key="r.key"
              class="flex min-h-8 items-center gap-2.5 text-[14px]"
            >
              <input
                v-model="reason"
                type="radio"
                name="gallery-report"
                :value="r.key"
              > {{ r.label }}
            </label>
            <EuInput
              v-model="note"
              maxlength="256"
              placeholder="Ergänzung (optional)"
              aria-label="Ergänzung zur Meldung"
            />
            <p class="m-0 text-[12px] text-ink-dim">
              Moderatoren sehen deine Meldung mit Namen, der Uploader nicht. Ab {{ g.hideAt }} Meldungen wird das Bild ausgeblendet.
            </p>
            <div class="flex gap-2">
              <EuButton
                type="submit"
                size="s"
                variant="primary"
                :disabled="busy"
                data-testid="gallery-report-send"
              >
                Melden
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="dlg = ''"
              >
                Abbrechen
              </EuButton>
            </div>
          </form>

          <!-- Löschen (Moderation) -->
          <form
            v-if="dlg === 'delete'"
            class="flex flex-col gap-2.5 rounded-md border border-danger bg-surface-100 p-4"
            aria-label="Bild löschen"
            data-testid="gallery-mod-delete"
            @submit.prevent="modDelete"
          >
            <strong>Bild löschen (Moderation)</strong>
            <label
              v-for="r in g.deleteReasons"
              :key="r.key"
              class="flex min-h-8 items-center gap-2.5 text-[14px]"
            >
              <input
                v-model="reason"
                type="radio"
                name="gallery-delete"
                :value="r.key"
              > {{ r.label }}
            </label>
            <EuInput
              v-model="note"
              maxlength="256"
              placeholder="Ergänzung für den Uploader (optional)"
              aria-label="Ergänzung für den Uploader"
            />
            <p class="m-0 text-[12px] text-ink-dim">
              Das Bild ist sofort für alle weg und liegt im Papierkorb. Der Uploader bekommt eine Nachricht mit Grund, ohne deinen Namen.
            </p>
            <div class="flex gap-2">
              <EuButton
                type="submit"
                size="s"
                variant="danger"
                class="border-danger bg-danger text-white"
                :disabled="busy"
                data-testid="gallery-mod-delete-send"
              >
                Löschen
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="dlg = ''"
              >
                Abbrechen
              </EuButton>
            </div>
          </form>

          <!-- Bearbeiten: Titel/Phase (Uploader), Markierungen (Uploader, Moderation) -->
          <form
            v-if="dlg === 'edit'"
            class="flex flex-col gap-2.5 rounded-md border border-line-strong bg-surface-100 p-4"
            aria-label="Bild bearbeiten"
            data-testid="gallery-edit"
            @submit.prevent="saveEdit"
          >
            <template v-if="cur.own">
              <EuField label="Titel">
                <EuInput
                  v-model="edit.title"
                  maxlength="128"
                />
              </EuField>
              <EuField
                v-if="g.phases.length"
                label="Phase"
              >
                <select
                  v-model="edit.phase"
                  class="min-h-11 rounded-sm border border-line-control bg-bg px-3 text-[14px] text-ink"
                  aria-label="Phase"
                >
                  <option value="">
                    ohne Phase
                  </option>
                  <option
                    v-for="p in g.phases"
                    :key="p"
                    :value="p"
                  >
                    {{ p }}
                  </option>
                </select>
              </EuField>
            </template>
            <EuChipSelect
              v-model="edit.tags"
              label="Wer ist drauf? (nur Teilnehmer)"
              :options="participantOptions"
              add="Person markieren"
              empty="niemand markiert"
              testid="gallery-edit-tags"
            />
            <div class="flex gap-2">
              <EuButton
                type="submit"
                size="s"
                variant="primary"
                :disabled="busy"
                data-testid="gallery-edit-save"
              >
                Speichern
              </EuButton>
              <EuButton
                size="s"
                variant="ghost"
                @click="dlg = ''"
              >
                Abbrechen
              </EuButton>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
  </EuCard>
</template>
