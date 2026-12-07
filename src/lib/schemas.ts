import { z } from 'zod'

const optText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''))
const optPrice = z.preprocess((v) => v === '' || v === undefined || v === null ? undefined : v, z.coerce.number().min(0, 'Cannot be negative').optional())

export const batchSchema = z.object({
  medicineName: z.string().trim().min(2, 'Enter the medicine name').max(255),
  genericName: optText(255), brandName: optText(255), category: optText(100), manufacturer: optText(255),
  batchNo: z.string().trim().min(1, 'Enter the batch number').max(100),
  sku: optText(100),
  quantity: z.coerce.number({ invalid_type_error: 'Enter a number' }).int('Whole units only').min(0, 'Quantity cannot be negative').max(1_000_000),
  purchasePrice: optPrice,
  ptr: optPrice,
  ptc: optPrice,
  mrp: z.coerce.number({ invalid_type_error: 'Enter the MRP' }).min(0, 'Cannot be negative'),
  expiry: z.string().min(1, 'Choose the expiry date').refine((v) => !isNaN(Date.parse(v)), 'Invalid date'),
  mfgDate: optText(10),
  supplier: optText(255),
  reason: optText(500),
}).superRefine((v, ctx) => {
  if (v.mfgDate && v.expiry && new Date(v.mfgDate) > new Date(v.expiry)) {
    ctx.addIssue({ code: 'custom', path: ['mfgDate'], message: 'Manufacturing date must be before expiry' })
  }
})
export type BatchForm = z.infer<typeof batchSchema>
