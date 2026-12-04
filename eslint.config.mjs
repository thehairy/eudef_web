// @ts-check
import { createConfigForNuxt } from '@nuxt/eslint-config/flat'

export default createConfigForNuxt({
  features: {
    stylistic: true,
    typescript: { strict: false },
  },
  dirs: {
    src: ['./apps/web', './apps/web/app'],
  },
}).append(
  {
    ignores: ['**/migrations/**', '**/.nuxt/**', '**/.output/**', 'packages/ui-tokens/src/theme.css'],
  },
)
