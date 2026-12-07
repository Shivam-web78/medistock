import type { ReactNode } from 'react'
import PublicLayout from '../public/PublicLayout'

const P = ({ children }: { children: ReactNode }) => <p className="mb-3 text-stone-700">{children}</p>

export function Privacy() {
  return (
    <PublicLayout><h1 className="mb-4 font-display text-2xl font-bold text-forest-800">Privacy policy</h1>
      <P>This website lets you check whether a medicine is listed as available at this shop. We do not ask you to sign in, and we do not collect your name, phone number or prescription details through the search page.</P>
      <P>Your search text is sent to our database to return matching medicines. Standard technical logs (such as IP address and browser type) may be kept by our hosting and database providers for security and reliability.</P>
      <P>We do not sell personal information. For questions, contact the shop using the details on the Shop information page.</P>
      <P><em>Owner note: this is a general template. Have it reviewed against current Indian law (including the Digital Personal Data Protection Act, 2023) before relying on it.</em></P></PublicLayout>
  )
}
export function Terms() {
  return (
    <PublicLayout><h1 className="mb-4 font-display text-2xl font-bold text-forest-800">Terms of use</h1>
      <P>The availability shown on this website is a guide only. Stock changes during the day, so a listing is not a guarantee that a medicine can be supplied.</P>
      <P>Listing a medicine on this website does not authorise its sale. Prescription medicines are supplied only against a valid prescription from a registered medical practitioner, in the presence of a registered pharmacist.</P>
      <P>This website does not take orders and does not give medical advice. Ask a doctor or pharmacist before taking any medicine.</P>
      <P><em>Owner note: this is a general template. Have it reviewed before relying on it.</em></P></PublicLayout>
  )
}
