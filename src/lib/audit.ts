import { COL, DB, ID, databases } from './appwrite'

export async function writeAudit(p: { userId: string; action: string; recordId?: string; before?: unknown; after?: unknown; reason?: string }) {
  const j = (v: unknown) => (v === undefined ? undefined : JSON.stringify(v).slice(0, 9990))
  await databases.createDocument(DB, COL.audit, ID.unique(), {
    userId: p.userId, action: p.action, recordId: p.recordId, before: j(p.before), after: j(p.after), reason: p.reason?.slice(0, 500),
  })
}

export async function writeMovement(p: { batchId: string; medicineName: string; delta: number; newQuantity: number; reason: string; userId: string }) {
  await databases.createDocument(DB, COL.movements, ID.unique(), p)
}
