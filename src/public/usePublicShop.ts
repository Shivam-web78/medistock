import { useEffect, useState } from 'react'
import { BUCKET, COL, DB, databases, storage } from '../lib/appwrite'

export type PublicShop = {
  shopName: string; address?: string; state?: string; district?: string; pin?: string; phone?: string; hours?: string
  drugLicenceNo?: string; licenceValidity?: string; attachedHospital?: string; licenseeProprietor?: string; gstin?: string; foodLicenseFssai?: string
  pharmacistName?: string; pharmacistRegNo?: string; pharmacistDesignation?: string; dispensingSupervision?: string
  stockUpdatePolicy?: string; regulatoryAuthority?: string; publicNotice?: string
  logoFileId?: string; categories?: string[]; catalogUpdatedAt?: string
}
export function usePublicShop() {
  const [shop, setShop] = useState<PublicShop | null>(null)
  const [done, setDone] = useState(false)
  useEffect(() => { databases.getDocument(DB, COL.publicShop, 'main').then((d) => setShop(d as unknown as PublicShop)).catch(() => {}).finally(() => setDone(true)) }, [])
  return { shop, done }
}
export const logoUrl = (id?: string) => (id ? String(storage.getFileView(BUCKET.logo, id)) : '')
