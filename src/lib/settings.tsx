import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { COL, DB, databases } from './appwrite'
import { LOW_STOCK_DEFAULT } from './stock'

export type Settings = {
  shopName: string; address?: string; state?: string; district?: string; pin?: string; phone?: string
  drugLicenceNo?: string; licenceValidity?: string; pharmacistName?: string; pharmacistRegNo?: string; hours?: string
  attachedHospital?: string; licenseeProprietor?: string; gstin?: string; foodLicenseFssai?: string
  pharmacistDesignation?: string; dispensingSupervision?: string; stockUpdatePolicy?: string; regulatoryAuthority?: string; publicNotice?: string
  lowStockThreshold: number; publishMrp: boolean; showLicence: boolean; showPharmacist: boolean; logoFileId?: string
}
export const DEFAULT_SETTINGS: Settings = { shopName: 'My Medical Store', lowStockThreshold: LOW_STOCK_DEFAULT, publishMrp: false, showLicence: false, showPharmacist: false }

type Ctx = { settings: Settings; loaded: boolean; reload: () => Promise<void> }
const SettingsCtx = createContext<Ctx>({ settings: DEFAULT_SETTINGS, loaded: false, reload: async () => {} })
export const useSettings = () => useContext(SettingsCtx)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const reload = useCallback(async () => {
    try {
      const d = await databases.getDocument(DB, COL.shop, 'main')
      setSettings({ ...DEFAULT_SETTINGS, ...(d as unknown as Settings), lowStockThreshold: (d.lowStockThreshold as number) || LOW_STOCK_DEFAULT })
    } catch { setSettings(DEFAULT_SETTINGS) }
    setLoaded(true)
  }, [])
  useEffect(() => { reload() }, [reload])
  return <SettingsCtx.Provider value={{ settings, loaded, reload }}>{children}</SettingsCtx.Provider>
}
