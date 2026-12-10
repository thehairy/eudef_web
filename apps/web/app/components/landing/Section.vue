<script setup lang="ts">
/*
 * Ein Baustein der Landingpage außer dem Kopfbereich (06.10). Kopf (Kennzeile + Überschrift) und Hintergrund
 * sind für alle gleich; der Inhalt hängt von Art und Layout-Variante ab. Alles nur mit Design-System-Tokens.
 */
import { formatEuro, type LandingBlock, safeLandingHref } from '@eudef/domain'
import { landingImageUrl, paragraphs, type LandingSources } from '~/utils/landing'

const props = defineProps<{ block: LandingBlock, src: LandingSources }>()
const config = useRuntimeConfig()
const b = computed(() => props.block)
const f = computed(() => props.block.f)
const v = computed(() => props.block.variant)
const href = (s: string | undefined) => safeLandingHref(s ?? '')
const external = (s: string | null) => !!s && /^https:/.test(s)

/* Kleine Banner (Hinweis, Aufruf) stehen enger an ihren Nachbarn */
const slim = computed(() => b.value.type === 'notice' || b.value.type === 'cta')
const hasHead = computed(() => !slim.value && !!(f.value.title || f.value.eyebrow))

const ctaHref = computed(() => {
  if (v.value === 'portal') return '/portal'
  if (v.value === 'termin') return '/login'
  return config.public.discordInvite || ''
})
const ctaLabel = computed(() => f.value.button || (v.value === 'portal' ? 'Zum Portal' : v.value === 'termin' ? 'Termin buchen' : 'Discord beitreten'))
const quotes = computed(() => (v.value === 'gross' ? b.value.items.slice(0, 1) : b.value.items))
</script>

<template>
  <section
    :id="b.id"
    class="scroll-mt-20"
    :class="b.bg === 'alt' ? 'mt-24 border-y border-line bg-surface-100 py-20' : slim ? 'pt-12' : 'pt-28'"
    :data-testid="`landing-block-${b.type}`"
  >
    <div class="max-w-[1440px] my-0 mx-auto px-8 box-border">
      <div v-if="hasHead && b.type !== 'modset' && !(b.type === 'video' && v === 'text')">
        <p
          v-if="f.eyebrow"
          class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text"
        >
          {{ f.eyebrow }}
        </p>
        <h2
          v-if="f.title"
          class="font-display font-bold uppercase mx-0 mt-0 mb-8 text-[44px] leading-[1] whitespace-pre-line"
        >
          {{ f.title }}
        </h2>
      </div>

      <!-- Info-Leiste als eigener Abschnitt -->
      <dl
        v-if="b.type === 'facts'"
        class="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4"
      >
        <EuCard
          v-for="(it, i) in b.items"
          :key="i"
          as="div"
          class="px-5.5 py-4.5"
        >
          <EuLabel
            as="dt"
            class="uppercase"
          >
            {{ it.label }}
          </EuLabel>
          <dd class="font-semibold mx-0 mt-1.5 mb-0">
            {{ it.value }}
          </dd>
        </EuCard>
      </dl>

      <!-- Karten -->
      <div
        v-else-if="b.type === 'cards'"
        :class="v === 'raster'
          ? 'grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-px bg-line border border-line rounded-md overflow-hidden'
          : v === 'zwei' ? 'grid grid-cols-[repeat(auto-fit,minmax(420px,1fr))] gap-5' : 'flex flex-col gap-4'"
      >
        <div
          v-for="(it, i) in b.items"
          :key="i"
          class="flex bg-surface-200 gap-3.5"
          :class="v === 'raster' ? 'flex-col py-8 px-7' : v === 'zwei' ? 'flex-col rounded-md border border-line py-7 px-7' : 'flex-row items-start rounded-md border border-line px-6 py-5'"
        >
          <div
            class="flex items-center justify-between"
            :class="v === 'liste' ? 'shrink-0 pt-1' : ''"
          >
            <LandingIcon
              v-if="it.icon"
              :name="it.icon"
            />
            <span
              v-if="v !== 'liste'"
              class="font-mono text-ink-dim text-[12px]"
            >{{ String(i + 1).padStart(2, '0') }}</span>
          </div>
          <div class="flex flex-col gap-3.5 min-w-0">
            <h3 class="font-display font-bold uppercase m-0 text-[24px]">
              {{ it.title }}
            </h3>
            <p
              v-if="it.text"
              class="text-ink-muted text-[15px] m-0 whitespace-pre-line"
            >
              {{ it.text }}
            </p>
            <a
              v-if="href(it.href)"
              class="self-start text-[14px] font-semibold no-underline py-1.5 px-0 text-accent-text"
              :href="href(it.href)!"
              v-bind="external(href(it.href)) ? { target: '_blank', rel: 'noopener noreferrer' } : {}"
            ><template v-if="it.linkLabel">{{ it.linkLabel }}</template><template v-else>Mehr <EuGlyph name="arrow-right" /></template></a>
          </div>
        </div>
      </div>

      <!-- Text & Bild -->
      <div
        v-else-if="b.type === 'textimg'"
        class="grid items-center gap-10"
        :class="v === 'ohne' ? 'max-w-[820px]' : 'grid-cols-[repeat(auto-fit,minmax(340px,1fr))]'"
      >
        <img
          v-if="v !== 'ohne' && f.img"
          class="block aspect-[4/3] w-full rounded-md border border-line object-cover"
          :class="v === 'rechts' ? 'order-2' : ''"
          :src="landingImageUrl(f.img)"
          :alt="f.alt"
          loading="lazy"
        >
        <div class="flex flex-col gap-4">
          <p
            v-for="(p, i) in paragraphs(f.text)"
            :key="i"
            class="m-0 text-[17px] text-ink-muted whitespace-pre-line"
          >
            {{ p }}
          </p>
        </div>
      </div>

      <!-- Kennzahlen -->
      <div
        v-else-if="b.type === 'stats'"
        class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))]"
        :class="v === 'kacheln' ? 'gap-4' : 'gap-8'"
      >
        <div
          v-for="(it, i) in b.items"
          :key="i"
          class="flex flex-col gap-1"
          :class="v === 'kacheln' ? 'rounded-md border border-line bg-surface-200 px-6 py-5' : ''"
        >
          <span class="font-display text-[56px] font-bold leading-none">{{ it.value }}</span>
          <span class="text-[14px] text-ink-muted">{{ it.label }}</span>
        </div>
      </div>

      <!-- Ablauf -->
      <ol
        v-else-if="b.type === 'steps'"
        class="m-0 list-none p-0"
        :class="v === 'reihe' ? 'grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-6' : 'flex max-w-[820px] flex-col gap-6'"
      >
        <li
          v-for="(it, i) in b.items"
          :key="i"
          class="flex gap-4"
          :class="v === 'reihe' ? 'flex-col' : 'flex-row items-start'"
        >
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-accent font-mono text-[15px] text-accent-text">{{ i + 1 }}</span>
          <span class="flex flex-col gap-1.5">
            <span class="font-display text-[22px] font-bold uppercase leading-[1.1]">{{ it.title }}</span>
            <span
              v-if="it.text"
              class="text-[15px] text-ink-muted whitespace-pre-line"
            >{{ it.text }}</span>
          </span>
        </li>
      </ol>

      <!-- Häufige Fragen -->
      <div
        v-else-if="b.type === 'faq'"
        class="grid gap-3"
        :class="v === 'zwei' ? 'grid-cols-[repeat(auto-fit,minmax(420px,1fr))] items-start' : 'max-w-[900px]'"
      >
        <details
          v-for="(it, i) in b.items"
          :key="i"
          class="group rounded-md border border-line bg-surface-200"
        >
          <summary class="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 font-semibold">
            {{ it.q }}
            <span
              class="font-mono text-ink-dim transition-transform group-open:rotate-45"
              aria-hidden="true"
            >+</span>
          </summary>
          <p class="m-0 border-t border-line px-5 py-4 text-[15px] text-ink-muted whitespace-pre-line">
            {{ it.a }}
          </p>
        </details>
      </div>

      <!-- Stimmen -->
      <div
        v-else-if="b.type === 'quotes'"
        class="grid gap-5"
        :class="v === 'gross' ? 'max-w-[900px]' : 'grid-cols-[repeat(auto-fit,minmax(300px,1fr))]'"
      >
        <figure
          v-for="(it, i) in quotes"
          :key="i"
          class="m-0 flex flex-col gap-4 rounded-md border border-line bg-surface-200 px-7 py-6"
        >
          <blockquote
            class="m-0 whitespace-pre-line text-ink"
            :class="v === 'gross' ? 'font-display text-[30px] font-semibold leading-[1.2]' : 'text-[17px]'"
          >
            „{{ it.quote }}“
          </blockquote>
          <figcaption class="font-mono text-[13px] text-accent-text">
            {{ it.name }}<span
              v-if="it.role"
              class="text-ink-dim"
            > · {{ it.role }}</span>
          </figcaption>
        </figure>
      </div>

      <!-- Galerie -->
      <LandingSlideshow
        v-else-if="b.type === 'gallery' && v === 'diashow'"
        :items="b.items"
        :interval="f.interval ?? '6'"
        :format="f.format ?? 'breit'"
        :title="f.title ?? ''"
      />
      <div
        v-else-if="b.type === 'gallery'"
        :class="v === 'raster' ? 'grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4' : 'flex snap-x gap-4 overflow-x-auto pb-2'"
      >
        <img
          v-for="(it, i) in b.items.filter(x => x.img)"
          :key="i"
          class="block aspect-[16/10] rounded-md border border-line object-cover"
          :class="v === 'raster' ? 'w-full' : 'w-[min(420px,80vw)] shrink-0 snap-start'"
          :src="landingImageUrl(it.img)"
          :alt="it.alt"
          loading="lazy"
        >
      </div>

      <!-- Video -->
      <div
        v-else-if="b.type === 'video'"
        :class="v === 'text' ? 'grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] items-center gap-10' : 'max-w-[1100px]'"
      >
        <div
          v-if="v === 'text'"
          class="flex flex-col"
        >
          <p
            v-if="f.eyebrow"
            class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text"
          >
            {{ f.eyebrow }}
          </p>
          <h2
            v-if="f.title"
            class="font-display font-bold uppercase mx-0 mt-0 mb-5 text-[44px] leading-[1]"
          >
            {{ f.title }}
          </h2>
          <p
            v-for="(p, i) in paragraphs(f.text)"
            :key="i"
            class="m-0 mb-3 text-ink-muted whitespace-pre-line"
          >
            {{ p }}
          </p>
        </div>
        <LandingVideo
          :url="f.url ?? ''"
          :title="f.title ?? ''"
        />
      </div>

      <!-- Hinweis -->
      <EuNotice
        v-else-if="b.type === 'notice'"
        :variant="v === 'wichtig' ? 'warn' : 'info'"
        as="div"
        class="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 text-[15px]"
      >
        <span class="whitespace-pre-line">{{ f.text }}</span>
        <a
          v-if="href(f.href)"
          class="font-semibold"
          :href="href(f.href)!"
          v-bind="external(href(f.href)) ? { target: '_blank', rel: 'noopener noreferrer' } : {}"
        >{{ f.linkLabel || 'Mehr' }} <EuGlyph name="arrow-right" /></a>
      </EuNotice>

      <!-- Aufruf -->
      <div
        v-else-if="b.type === 'cta'"
        class="flex flex-wrap items-center justify-between gap-6 rounded-md border border-accent bg-accent-soft px-8 py-7"
      >
        <div class="flex min-w-0 flex-col gap-2">
          <p class="m-0 font-display text-[32px] font-bold uppercase leading-[1.05]">
            {{ f.title }}
          </p>
          <p
            v-if="f.text"
            class="m-0 text-ink-soft whitespace-pre-line"
          >
            {{ f.text }}
          </p>
        </div>
        <EuButton
          v-if="ctaHref"
          size="l"
          variant="primary"
          v-bind="v === 'discord' ? { href: ctaHref, target: '_blank', rel: 'noopener noreferrer' } : { to: ctaHref }"
        >
          {{ ctaLabel }}
        </EuButton>
      </div>

      <!-- Partner -->
      <div
        v-else-if="b.type === 'partners'"
        :class="v === 'chips' ? 'flex flex-wrap gap-3' : 'grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4'"
      >
        <template
          v-for="(it, i) in b.items"
          :key="i"
        >
          <component
            :is="href(it.href) ? 'a' : 'span'"
            v-if="v === 'chips'"
            class="inline-flex min-h-11 items-center rounded-sm border border-line-strong bg-bg px-4 font-mono text-[15px] text-ink no-underline"
            v-bind="href(it.href) ? { href: href(it.href), ...(external(href(it.href)) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) } : {}"
          >
            {{ it.name }}
          </component>
          <div
            v-else
            class="flex flex-col gap-2 rounded-md border border-line bg-surface-200 px-6 py-5"
          >
            <span class="font-display text-[22px] font-bold uppercase leading-[1.1]">{{ it.name }}</span>
            <span
              v-if="it.text"
              class="text-[14px] text-ink-muted whitespace-pre-line"
            >{{ it.text }}</span>
            <a
              v-if="href(it.href)"
              class="self-start font-mono text-[12px] tracking-[0.06em] text-accent-text no-underline"
              :href="href(it.href)!"
              v-bind="external(href(it.href)) ? { target: '_blank', rel: 'noopener noreferrer' } : {}"
            >BESUCHEN <EuGlyph name="external" /></a>
          </div>
        </template>
      </div>

      <!-- Nächste Einsätze -->
      <LandingMissions
        v-else-if="b.type === 'missions'"
        :block="b"
        :missions="src.missions"
      />

      <!-- Technik & Mods -->
      <div
        v-else-if="b.type === 'modset'"
        class="flex flex-wrap gap-12"
      >
        <div class="flex-[1_1_380px] min-w-0">
          <p
            v-if="f.eyebrow"
            class="mx-0 mt-0 mb-2 font-mono text-[12px] tracking-[0.14em] text-accent-text"
          >
            {{ f.eyebrow }}
          </p>
          <h2 class="font-display font-bold uppercase mx-0 mt-0 mb-5 text-[44px] leading-[1] whitespace-pre-line">
            {{ f.title }}
          </h2>
          <p
            v-if="f.text"
            class="text-ink-muted m-0 max-w-[520px] whitespace-pre-line"
          >
            {{ f.text }}
          </p>
          <ul
            v-if="b.items.length"
            class="flex flex-col list-none mx-0 mt-7 mb-0 p-0 gap-px bg-line border border-line rounded-md overflow-hidden"
          >
            <li
              v-for="(t, i) in b.items"
              :key="i"
              class="flex items-center gap-3.5 py-4 px-4.5 bg-surface-200"
            >
              <span class="font-mono text-[12px] text-accent-text">{{ t.code }}</span><span>{{ t.text }}</span>
            </li>
          </ul>
        </div>
        <LandingMods
          v-if="v === 'mods'"
          :featured="src.featured"
        />
      </div>

      <!-- Unsere Struktur -->
      <div
        v-else-if="b.type === 'org'"
        class="flex flex-col gap-6"
      >
        <p
          v-if="f.text"
          class="m-0 max-w-[720px] text-ink-muted whitespace-pre-line"
        >
          {{ f.text }}
        </p>
        <div :class="v === 'karten' ? 'grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4' : 'grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-px overflow-hidden rounded-md border border-line bg-line'">
          <div
            v-for="u in src.live.org"
            :key="u.name"
            class="flex flex-col gap-1.5 bg-surface-200 px-5 py-4.5"
            :class="v === 'karten' ? 'rounded-md border border-line border-t-4' : ''"
            :style="v === 'karten' ? { borderTopColor: u.color } : undefined"
          >
            <span class="font-display text-[22px] font-bold uppercase leading-[1.1]">{{ u.name }}</span>
            <span class="text-[14px] text-ink-muted">{{ u.strength }} {{ u.strength === 1 ? 'Mitglied' : 'Mitglieder' }}, davon {{ u.active }} aktiv</span>
          </div>
        </div>
      </div>

      <!-- Bild der Woche (Einsatz-Galerie) -->
      <figure
        v-else-if="b.type === 'weekly' && src.live.weekly"
        class="m-0 flex flex-col overflow-hidden rounded-md border border-line bg-surface-200"
      >
        <img
          :src="src.live.weekly.image"
          :alt="src.live.weekly.title || 'Bild der Woche'"
          class="block max-h-[70vh] w-full object-cover"
          loading="lazy"
        >
        <figcaption class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-6 py-4">
          <span class="font-mono text-[12px] uppercase tracking-wider text-gold-text">Bild der Woche · KW {{ src.live.weekly.weekNo }}</span>
          <strong class="text-[16px]">{{ src.live.weekly.title || src.live.weekly.mission }}</strong>
          <span class="text-[14px] text-ink-muted">{{ src.live.weekly.title ? src.live.weekly.mission : '' }}{{ src.live.weekly.by ? ` · von ${src.live.weekly.by}` : '' }}</span>
        </figcaption>
      </figure>

      <!-- Gerade online -->
      <div
        v-else-if="b.type === 'online' && src.live.online"
        class="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4"
      >
        <div class="flex flex-col gap-1 rounded-md border border-line bg-surface-200 px-6 py-5">
          <span class="font-display text-[56px] font-bold leading-none">{{ src.live.online.teamspeak }}</span>
          <span class="text-[14px] text-ink-muted">gerade auf dem TeamSpeak</span>
        </div>
        <div
          v-if="src.live.online.ingame !== null"
          class="flex flex-col gap-1 rounded-md border border-line bg-surface-200 px-6 py-5"
        >
          <span class="font-display text-[56px] font-bold leading-none">{{ src.live.online.ingame }}</span>
          <span class="text-[14px] text-ink-muted">gerade im Einsatz</span>
        </div>
      </div>

      <!-- Spendenziel -->
      <div
        v-else-if="b.type === 'donations' && src.live.donations"
        class="flex flex-col gap-4 rounded-md border border-line bg-surface-200 px-6 py-5"
        data-testid="landing-donations"
      >
        <p
          v-if="f.text"
          class="m-0 max-w-[720px] text-ink-soft whitespace-pre-line"
        >
          {{ f.text }}
        </p>
        <div class="flex flex-wrap items-baseline justify-between gap-3">
          <span class="font-mono text-[12px] uppercase tracking-wider text-ink-muted">Spendenziel {{ src.live.donations.label }}</span>
          <span class="font-display text-[32px] font-bold leading-none">
            {{ formatEuro(src.live.donations.counted) }} <span class="text-[18px] font-normal text-ink-muted">von {{ formatEuro(src.live.donations.goal) }}</span>
          </span>
        </div>
        <div
          class="h-3 overflow-hidden rounded-full bg-bg-deep"
          role="progressbar"
          :aria-valuenow="Math.min(100, src.live.donations.pct)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="`Spendenziel zu ${src.live.donations.pct} % erreicht`"
        >
          <div
            class="h-full rounded-full"
            :class="src.live.donations.reached ? 'bg-ok-text' : 'bg-accent'"
            :style="{ width: `${Math.min(100, src.live.donations.pct)}%` }"
          />
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="text-[14px] text-ink-muted">{{ src.live.donations.reached ? 'Ziel erreicht. Danke!' : `${src.live.donations.pct} % erreicht` }}</span>
          <EuButton
            variant="primary"
            to="/portal/bibliothek?reiter=spenden"
          >
            {{ f.button || 'Im Portal spenden' }}
          </EuButton>
        </div>
      </div>
    </div>
  </section>
</template>
