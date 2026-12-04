import { twMerge, type ClassNameValue } from 'tailwind-merge'

/**
 * Für die Design-System-Komponenten (components/eu): Klassen des Aufrufers mit den Grundklassen
 * zusammenführen, sodass z. B. ein übergebenes `px-3` das eingebaute `px-2.5` ersetzt statt mit ihm zu konkurrieren.
 * Die Komponente setzt dazu `inheritAttrs: false` und bindet `rest` selbst.
 */
export function useEuAttrs(base: () => ClassNameValue) {
  const attrs = useAttrs()
  const rest = computed(() => {
    const { class: _c, ...r } = attrs
    return r
  })
  const cls = computed(() => twMerge(base(), attrs.class as ClassNameValue))
  return { rest, cls }
}
