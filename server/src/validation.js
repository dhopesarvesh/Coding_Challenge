const { z } = require('zod');

const nameSchema = z.string().trim().min(20).max(60);
const emailSchema = z.string().trim().email().max(255);
const addressSchema = z.string().trim().max(400).default('');
const passwordSchema = z.string()
  .min(8)
  .max(16)
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

const userInputSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  address: addressSchema,
  password: passwordSchema,
  role: z.enum(['admin', 'user', 'owner'])
});

const storeInputSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  address: addressSchema,
  ownerUserId: z.string().uuid().nullable().optional()
});

module.exports = {
  nameSchema,
  emailSchema,
  passwordSchema,
  userInputSchema,
  storeInputSchema
};
