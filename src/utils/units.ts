import type { TKey } from '../i18n'
import type { Unit } from '../types'

export const UNITS: Unit[] = ['kg', 'litre', 'piece', 'packet', 'dozen']

export const UNIT_LABEL_KEYS: Record<Unit, TKey> = {
  kg: 'unitKg',
  litre: 'unitLitre',
  piece: 'unitPiece',
  packet: 'unitPacket',
  dozen: 'unitDozen',
}
