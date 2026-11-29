/**
 * Shop profile service — one shop document per authenticated user,
 * stored at shops/{uid}.
 */
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type DocumentData,
} from 'firebase/firestore'
import { db } from './firebase'
import type { Lang, Shop, ShopTemplates, Theme } from '../types'

export const DEFAULT_TEMPLATES: ShopTemplates = {
  receipt:
    'السلام علیکم {name} صاحب،\nآپ کا {shop} سے حساب:\n{items}\nآج کا ادھار: Rs {amount}\nکل بیلنس: Rs {balance}\nشکریہ!',
  reminder:
    'السلام علیکم {name} صاحب،\n{shop} کی طرف سے یاد دہانی: آپ کا بقایا Rs {balance} ہے۔\nبراہِ کرم سہولت کے مطابق ادائیگی فرما دیں۔ شکریہ!',
  payment:
    'شکریہ {name} صاحب!\nآپ نے Rs {amount} ادا کیے۔\nباقی بیلنس: Rs {balance}\n— {shop}',
}

export const DEFAULT_REMINDER_DAYS = 15

function toShop(id: string, data: DocumentData): Shop {
  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    ownerName: typeof data.ownerName === 'string' ? data.ownerName : '',
    language: data.language === 'en' ? 'en' : 'ur',
    theme:
      data.theme === 'dark' || data.theme === 'light' || data.theme === 'system'
        ? (data.theme as Theme)
        : 'system',
    voiceReplies: data.voiceReplies !== false,
    reminderDays:
      typeof data.reminderDays === 'number' && data.reminderDays > 0
        ? data.reminderDays
        : DEFAULT_REMINDER_DAYS,
    templates: {
      receipt: data?.templates?.receipt ?? DEFAULT_TEMPLATES.receipt,
      reminder: data?.templates?.reminder ?? DEFAULT_TEMPLATES.reminder,
      payment: data?.templates?.payment ?? DEFAULT_TEMPLATES.payment,
    },
    onboardingComplete: data.onboardingComplete === true,
    createdAt: data.createdAt ?? null,
  }
}

/** Live subscription to the signed-in shop. `null` means no shop doc yet. */
export function subscribeShop(
  uid: string,
  onData: (shop: Shop | null) => void,
  onError?: (error: Error) => void,
): () => void {
  return onSnapshot(
    doc(db, 'shops', uid),
    (snap) => onData(snap.exists() ? toShop(snap.id, snap.data()) : null),
    (error) => onError?.(error),
  )
}

export async function getShop(uid: string): Promise<Shop | null> {
  const snap = await getDoc(doc(db, 'shops', uid))
  return snap.exists() ? toShop(snap.id, snap.data()) : null
}

export interface ShopProfileInput {
  name: string
  ownerName: string
  language: Lang
  theme?: Theme
  voiceReplies?: boolean
  reminderDays?: number
  templates?: ShopTemplates
  onboardingComplete: boolean
}

/**
 * Creates or merges the shop profile. Used by signup, onboarding and settings.
 * `createdAt` is only written on the first save so rules can pin it forever.
 */
export async function saveShopProfile(uid: string, input: ShopProfileInput): Promise<void> {
  const ref = doc(db, 'shops', uid)
  const snap = await getDoc(ref)
  const payload: Record<string, unknown> = {
    name: input.name.trim(),
    ownerName: input.ownerName.trim(),
    language: input.language,
    theme: input.theme ?? 'system',
    voiceReplies: input.voiceReplies ?? true,
    reminderDays: input.reminderDays ?? DEFAULT_REMINDER_DAYS,
    templates: input.templates ?? DEFAULT_TEMPLATES,
    onboardingComplete: input.onboardingComplete,
  }
  if (!snap.exists()) {
    payload.createdAt = serverTimestamp()
  }
  await setDoc(ref, payload, { merge: true })
}
