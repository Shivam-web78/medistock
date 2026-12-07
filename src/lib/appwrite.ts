import { Account, Client, Databases, ID, Query, Storage, Teams } from 'appwrite'

const env = import.meta.env
export const client = new Client().setEndpoint(env.VITE_APPWRITE_ENDPOINT).setProject(env.VITE_APPWRITE_PROJECT_ID)
export const account = new Account(client)
export const databases = new Databases(client)
export const teams = new Teams(client)
export const storage = new Storage(client)
export const BUCKET = { logo: 'shop_logo', licence: 'licence_docs' } as const
export { ID, Query }

export const DB = env.VITE_APPWRITE_DATABASE_ID || 'medistock'
export const ADMIN_TEAM = env.VITE_ADMIN_TEAM_ID || 'admins'
export const COL = { batches: 'medicine_batches', movements: 'stock_movements', audit: 'audit_logs', shop: 'shop_settings', publicCatalog: 'public_catalog', publicBatches: 'public_batches', imports: 'import_history', importErrors: 'import_error_rows', publicShop: 'public_shop' } as const

export type Batch = {
  $id: string; $createdAt: string; $updatedAt: string
  medicineName: string; genericName?: string; brandName?: string; category?: string; manufacturer?: string
  batchNo: string; sku?: string; quantity: number; purchasePrice?: number; ptr?: number; ptc?: number; mrp: number
  expiry: string; mfgDate?: string; supplier?: string; uniqueKey: string; medKey?: string; importId?: string
}
