import { openDb, seedAll } from './support/seed.ts'

/** Erfundene Testdaten einspielen; ohne Datenbank laufen nur die Tests, die keine brauchen. */
export default async function globalSetup() {
  const url = process.env.DATABASE_URL ?? process.env.NUXT_DATABASE_URL
  if (!url) return
  const { db, pool } = openDb(url)
  try {
    await seedAll(db)
  }
  finally {
    await pool.end()
  }
}
