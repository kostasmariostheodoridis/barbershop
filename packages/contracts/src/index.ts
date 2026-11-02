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

export const sessionUserSchema = z.object({ id: z.uuid(), username: z.string(), role: z.enum(['owner', 'employee']) });
export type SessionUser = z.infer<typeof sessionUserSchema>;
export const loginSchema = z.object({ username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,64}$/), password: z.string().min(1).max(256) });

export const serviceInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  durationMinutes: z.number().int().min(1).max(1440),
  priceCents: z.number().int().min(0).max(100000000),
  active: z.boolean(),
}).strict();
export const serviceUpdateSchema = serviceInputSchema.extend({ version: z.number().int().positive() });
export const adminServiceSchema = serviceSchema.extend({ active: z.boolean(), version: z.number().int().positive() });
export const serviceIdSchema = z.uuid();
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type AdminService = z.infer<typeof adminServiceSchema>;

export const employeeInputSchema = z.object({
  name: z.string().trim().min(1).max(120), active: z.boolean(),
  serviceIds: z.array(z.uuid()).max(100).refine(ids => new Set(ids).size === ids.length, 'Duplicate services'),
}).strict();
export const employeeUpdateSchema = employeeInputSchema.extend({ version: z.number().int().positive() });
export const adminEmployeeSchema = employeeSchema.extend({ active: z.boolean(), version: z.number().int().positive() });
export type EmployeeInput = z.infer<typeof employeeInputSchema>;
export type AdminEmployee = z.infer<typeof adminEmployeeSchema>;
