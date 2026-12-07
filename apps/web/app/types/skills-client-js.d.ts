/** Minimale Typen für @skilltree/skills-client-js (das Paket bringt keine mit); nur was 05.2 › Lernansicht nutzt. */
declare module '@skilltree/skills-client-js' {
  export interface SkillsDisplayOptions {
    serviceUrl: string
    projectId: string
    /** URL, die per GET `{ access_token }` liefert */
    authenticator: string
    updateHistory?: boolean
    internalBackButton?: boolean
    isSummaryOnly?: boolean
  }
  /** Globale Einrichtung; ohne sie hängt SkillsDisplayJS.attachTo gar nichts ein (gilt als „disabled“) */
  export const SkillsConfiguration: {
    configure(args: { serviceUrl: string, projectId: string, authenticator: string }): Promise<void> | undefined
    isInitialized(): boolean
  }
  export class SkillsDisplayJS {
    constructor(args: { options: SkillsDisplayOptions, theme?: Record<string, unknown>, version?: number })
    attachTo(selectorOrElement: string | HTMLElement): void
    destroy(): void
  }
}
