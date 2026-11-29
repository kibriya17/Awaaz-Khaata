/**
 * Audit log — every create / edit / soft delete / restore is recorded under
 * shops/{uid}/auditLog. Entries are append-only (enforced by Firestore rules).
 */
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase'
import type { AuditAction, AuditTarget } from '../types'

export interface AuditPayload {
  action: AuditAction
  targetType: AuditTarget
  targetId: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

/** Shape written inside a Firestore transaction (rules require createdAt). */
export function auditData(payload: AuditPayload): Record<string, unknown> {
  return {
    action: payload.action,
    targetType: payload.targetType,
    targetId: payload.targetId,
    before: payload.before,
    after: payload.after,
    createdAt: serverTimestamp(),
  }
}

/** Standalone audit entry for operations that need no multi-document transaction. */
export async function writeAudit(uid: string, payload: AuditPayload): Promise<void> {
  await addDoc(collection(db, 'shops', uid, 'auditLog'), auditData(payload))
}
