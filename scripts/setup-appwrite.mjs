// One-time setup: creates the admin team, database, collections, attributes, indexes and permissions.
// Run on YOUR computer:  cp .env.example .env  (fill values)  then  npm run setup:appwrite
// The API key needs scopes: databases.read/write, collections.read/write, attributes.read/write, indexes.read/write, teams.read/write, buckets.read/write
import 'node:process'
import fs from 'node:fs'
import { Client, Databases, Teams, Storage, Permission, Role } from 'node-appwrite'

const env = Object.fromEntries(
  (fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '').split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] })
)
const get = (k) => process.env[k] || env[k]
const client = new Client().setEndpoint(get('VITE_APPWRITE_ENDPOINT')).setProject(get('VITE_APPWRITE_PROJECT_ID')).setKey(get('APPWRITE_API_KEY'))
const db = new Databases(client)
const teams = new Teams(client)
const storage = new Storage(client)
const DB = get('VITE_APPWRITE_DATABASE_ID') || 'medistock'
const TEAM = get('VITE_ADMIN_TEAM_ID') || 'admins'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const tolerate = async (fn) => { try { return await fn() } catch (e) { if (e.code === 409) return null; throw e } }

const admin = Role.team(TEAM)
const adminAll = [Permission.create(admin), Permission.read(admin), Permission.update(admin), Permission.delete(admin)]
const adminAppendOnly = [Permission.create(admin), Permission.read(admin)] // audit: no update, no delete

// [id, name, permissions, attributes, indexes]
const str = (k, size, req = false, arr = false) => ({ t: 's', k, size, req, arr })
const int = (k, req = false) => ({ t: 'i', k, req })
const flt = (k, req = false) => ({ t: 'f', k, req })
const dt = (k, req = false) => ({ t: 'd', k, req })
const bool = (k) => ({ t: 'b', k })

const collections = [
  ['medicine_batches', 'Medicine batches', adminAll, [
    str('medicineName', 255, true), str('genericName', 255), str('brandName', 255), str('category', 100), str('manufacturer', 255),
    str('batchNo', 100, true), str('sku', 100), int('quantity', true), flt('purchasePrice'), flt('ptr'), flt('ptc'), flt('mrp', true),
    dt('expiry', true), dt('mfgDate'), str('supplier', 255), str('uniqueKey', 255, true), str('medKey', 255), str('importId', 36),
  ], [
    ['ix_medkey', 'key', ['medKey']], ['ix_import', 'key', ['importId']],
    ['uq_batch', 'unique', ['uniqueKey']], ['ft_name', 'fulltext', ['medicineName']], ['ft_generic', 'fulltext', ['genericName']],
    ['ft_brand', 'fulltext', ['brandName']], ['ix_sku', 'key', ['sku']], ['ix_batch', 'key', ['batchNo']],
    ['ix_expiry', 'key', ['expiry']], ['ix_qty', 'key', ['quantity']], ['ix_cat', 'key', ['category']],
  ]],
  ['stock_movements', 'Stock movements', adminAppendOnly, [
    str('batchId', 36, true), str('medicineName', 255), int('delta', true), int('newQuantity', true), str('reason', 500, true), str('userId', 36, true), str('importId', 36),
  ], [['ix_batch', 'key', ['batchId']], ['ix_import', 'key', ['importId']]]],
  
['audit_logs', 'Audit logs', adminAppendOnly, [
  str('userId', 36, true),
  str('action', 60, true),
  str('recordId', 36),
  str('before', 500),
  str('after', 500),
  str('reason', 255),
], [['ix_action', 'key', ['action']], ['ix_record', 'key', ['recordId']]]],

  ['shop_settings', 'Shop settings', adminAll, [
    str('shopName', 255, true), str('address', 1000), str('state', 100), str('district', 100), str('pin', 10), str('phone', 20),
    str('drugLicenceNo', 255), str('licenceValidity', 100), str('pharmacistName', 255), str('pharmacistRegNo', 100), str('hours', 255),
    str('attachedHospital', 255), str('licenseeProprietor', 255), str('gstin', 30), str('foodLicenseFssai', 30),
    str('pharmacistDesignation', 255), str('dispensingSupervision', 500), str('stockUpdatePolicy', 255), str('regulatoryAuthority', 255), str('publicNotice', 500),
    int('lowStockThreshold'), bool('publishMrp'), bool('showLicence'), bool('showPharmacist'), str('logoFileId', 64),
  ], []],
  // Public-safe mirror. Contains NO purchase price, supplier or internal history. Filled by the app (Phase 4).
  ['public_catalog', 'Public catalog', [...adminAll, Permission.read(Role.any())], [
    str('medicineName', 255, true), str('genericName', 255), str('brandName', 255), str('category', 100), str('sku', 100),
    str('availability', 20, true), flt('mrp'), dt('liveUntil'),
  ], [['ix_cat', 'key', ['category']], ['ft_name', 'fulltext', ['medicineName']], ['ft_generic', 'fulltext', ['genericName']], ['ft_brand', 'fulltext', ['brandName']], ['ix_sku', 'key', ['sku']]]],
  // Public batch-level disclosure. Intentionally excludes quantity, supplier and purchase price.
  ['public_batches', 'Public batch disclosure', [...adminAll, Permission.read(Role.any())], [
    str('medicineId', 40, true), str('medicineName', 255, true), str('genericName', 255), str('brandName', 255), str('manufacturer', 255),
    str('batchNo', 100, true), str('category', 100), str('availability', 20, true), dt('expiry', true), flt('ptr'), flt('ptc'),
  ], [['ix_medicine', 'key', ['medicineId']], ['ix_cat', 'key', ['category']], ['ft_name', 'fulltext', ['medicineName']], ['ft_generic', 'fulltext', ['genericName']], ['ft_brand', 'fulltext', ['brandName']], ['ft_manufacturer', 'fulltext', ['manufacturer']], ['ft_batch', 'fulltext', ['batchNo']]]],
  ['import_history', 'Import history', adminAll, [
    str('fileName', 255, true), str('fileHash', 64, true), str('importKey', 64, true), str('sheet', 100), str('mode', 20, true), str('status', 20, true), str('userId', 36, true),
    int('total'), int('imported'), int('updated'), int('skipped'), int('failed'), int('duplicates'),
  ], [['ix_key', 'key', ['importKey']]]],
  ['import_error_rows', 'Import error rows', adminAll, [
    str('importId', 36, true), int('rowNo', true), str('reason', 500, true), str('data', 4000),
  ], [['ix_import', 'key', ['importId']]]],
  // Public-safe shop details. Only fields the owner approved for public display are written here.
  ['public_shop', 'Public shop', [...adminAll, Permission.read(Role.any())], [
    str('shopName', 255, true), str('address', 1000), str('state', 100), str('district', 100), str('pin', 10), str('phone', 20), str('hours', 255),
    str('drugLicenceNo', 255), str('licenceValidity', 100), str('pharmacistName', 255), str('logoFileId', 64),
    str('attachedHospital', 255), str('licenseeProprietor', 255), str('gstin', 30), str('foodLicenseFssai', 30),
    str('pharmacistRegNo', 100), str('pharmacistDesignation', 255), str('dispensingSupervision', 500),
    str('stockUpdatePolicy', 255), str('regulatoryAuthority', 255), str('publicNotice', 500),
    str('categories', 100, false, true), dt('catalogUpdatedAt'),
  ], []],
]

console.log('Creating team…')
await tolerate(() => teams.create(TEAM, 'Administrators'))
console.log('Creating database…')
try { await tolerate(() => db.create(DB, 'MediStock')) }
catch (e) {
  if (e.code !== 403) throw e
  try { await db.get(DB) } catch { throw e }
}

for (const [id, name, perms, attrs, idx] of collections) {
  console.log('Collection', id)
  await tolerate(() => db.createCollection(DB, id, name, perms, false))
  for (const a of attrs) {
    await tolerate(() => {
      if (a.t === 's') return db.createStringAttribute(DB, id, a.k, a.size, a.req, undefined, a.arr)
      if (a.t === 'i') return db.createIntegerAttribute(DB, id, a.k, a.req, 0)
      if (a.t === 'f') return db.createFloatAttribute(DB, id, a.k, a.req, 0)
      if (a.t === 'd') return db.createDatetimeAttribute(DB, id, a.k, a.req)
      if (a.t === 'b') return db.createBooleanAttribute(DB, id, a.k, false, false)
    })
  }
  console.log('  waiting for attributes…'); await sleep(6000)
  for (const [key, type, attributes] of idx) {
    for (let tries = 0; tries < 8; tries++) {
      try { await tolerate(() => db.createIndex(DB, id, key, type, attributes)); break }
      catch (e) { if (tries === 7) throw e; await sleep(4000) }
    }
  }
}

console.log('Skipping optional storage buckets (plan limit reached).')
console.log('Logo and licence-document uploads will remain unavailable until storage is configured.')

console.log('\nDone. Next: Appwrite Console → Auth → Teams → "Administrators" → add your user as a member.')
console.log('Also turn OFF public sign-ups: Auth → Security → "Sessions/Limit" and disable new user sign-up (see README).')
