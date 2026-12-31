import { z } from "zod";

export const PhaseSchema = z.enum([
  "SURVEY",
  "PLOW",
  "SEED",
  "IRRIGATE",
  "FERTILIZE",
  "PESTICIDE",
  "COMPLETE",
]);
export type Phase = z.infer<typeof PhaseSchema>;

export const EventSchema = z.discriminatedUnion("event", [
  z.object({
    event: z.literal("deployed"),
    acres: z.number(),
    crop: z.string(),
    rows: z.number().int(),
    cols: z.number().int(),
    plants: z.number().int(),
    pest_traps: z.number().int(),
  }),
  z.object({ event: z.literal("phase"), phase: PhaseSchema }),
  z.object({ event: z.literal("cell_plowed"), r: z.number().int(), c: z.number().int() }),
  z.object({ event: z.literal("cell_seeded"), r: z.number().int(), c: z.number().int() }),
  z.object({
    event: z.literal("cell_irrigated"),
    r: z.number().int(),
    c: z.number().int(),
    liters: z.number(),
    total: z.number(),
  }),
  z.object({ event: z.literal("cell_fertilized"), r: z.number().int(), c: z.number().int() }),
  z.object({ event: z.literal("cell_sprayed"), r: z.number().int(), c: z.number().int() }),
  z.object({
    event: z.literal("complete"),
    water_l: z.number(),
    blanket_l: z.number(),
    saved_pct: z.number(),
  }),
]);
export type ValaEvent = z.infer<typeof EventSchema>;

export function parseEvent(raw: unknown): ValaEvent {
  return EventSchema.parse(raw);
}