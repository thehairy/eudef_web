export default defineAppConfig({
  ui: {
    colors: {
      primary: 'blue',
      neutral: 'slate',
    },
    button: {
      slots: {
        base: 'font-semibold',
      },
    },
    card: {
      slots: {
        root: 'bg-surface-200 ring-0 border border-line rounded-md shadow-none',
      },
    },
  },
})
