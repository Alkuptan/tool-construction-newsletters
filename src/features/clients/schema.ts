import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const clientInputSchema = z.object({
  unitCode: z.string().trim().min(1, "Enter the unit code.").max(80),
  name: z.string().trim().max(200),
  email,
  role: z.enum(["to", "cc"]),
});
export type ClientInput = z.input<typeof clientInputSchema>;

export const deleteClientSchema = z.object({ id: z.guid() });

export const importClientsSchema = z.object({
  rows: z.array(clientInputSchema).min(1, "The sheet has no client emails.").max(5000),
});
