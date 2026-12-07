import type { InternalApi } from 'nitropack/types'

/** Antwort von /api/year-review (null = kein Rückblick) */
export type YearReviewPayload = NonNullable<InternalApi['/api/year-review']['get']>
export type YearReviewData = YearReviewPayload['review']
