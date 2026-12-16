/** Setzt früh die Klasse `eu-inactive` an <html>, solange das Portal nicht vorne ist (usePageActive, main.css) */
export default defineNuxtPlugin(() => {
  isPageActive()
})
