import { z } from 'zod';
export const serviceSchema = z.object({
  id: z.uuid(), name: z.string().min(1), durationMinutes: z.number().int().positive(),
  priceCents: z.number().int().nonnegative(),
});
export const employeeSchema = z.object({ id: z.uuid(), name: z.string().min(1), serviceIds: z.array(z.uuid()) });
export const catalogSchema = z.object({
  business: z.object({ name: z.string().min(1), timezone: z.string(), currency: z.literal('EUR'), isDemo: z.boolean() }),
  services: z.array(serviceSchema), employees: z.array(employeeSchema),
});
export type Catalog = z.infer<typeof catalogSchema>;
