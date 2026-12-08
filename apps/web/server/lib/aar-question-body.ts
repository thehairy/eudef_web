/** Eingabe einer AAR-Frage aus dem Editor (Adminpanel › Missionen › AAR-Fragen) */
import { AAR_QUESTION_TYPES, AAR_RESPONDENTS, AAR_SECTION_KEYS, AAR_TARGETS, LEAD_LEVELS } from '@eudef/domain'
import { z } from 'zod'

export const AarQuestionBody = z.object({
  section: z.enum(AAR_SECTION_KEYS),
  label: z.string().max(255),
  hint: z.string().max(1000).default(''),
  type: z.enum(AAR_QUESTION_TYPES),
  target: z.enum(AAR_TARGETS).default('none'),
  required: z.boolean(),
  inStats: z.boolean(),
  restricted: z.boolean().default(false),
  options: z.array(z.string().max(120)).max(20).default([]),
  conditions: z.object({
    eventTypes: z.array(z.enum(['main_event', 'off_duty', 'drill', 'training'])).default([]),
    respondent: z.enum(AAR_RESPONDENTS).default('all'),
    roleIds: z.array(z.number().int().positive()).max(200).default([]),
    areaIds: z.array(z.number().int().positive()).max(50).default([]),
    ifAnswer: z.object({ questionId: z.number().int().positive(), values: z.array(z.union([z.number().int(), z.string().max(120)])).max(20) }).nullable().default(null),
    extraBlock: z.boolean().default(false),
    hasLead: z.boolean().default(false),
    leadLevels: z.array(z.enum(LEAD_LEVELS)).max(3).default([]),
    candidateForms: z.array(z.enum(['full', 'simple'])).max(2).default([]),
  }),
  active: z.boolean().default(true),
})
