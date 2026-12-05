import type { InternalApi } from 'nitropack/types'

/** Antwort von GET /api/members/:id, so wie sie im Browser ankommt */
export type DossierData = InternalApi['/api/members/:id']['get']
export type MatrixForm = InternalApi['/api/members/:id/matrix']['get']
