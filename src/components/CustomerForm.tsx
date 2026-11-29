import { useState, type FormEvent } from 'react'
import { useI18n } from '../hooks/useI18n'
import { isServiceError } from '../services/errors'
import type { CustomerInput } from '../services/customers'
import type { TKey } from '../i18n'
import type { Customer } from '../types'

interface Props {
  initial?: Customer | null
  /** Pre-fill for drafts that are not stored yet (voice agent). */
  initialValues?: { name?: string; nickname?: string; phone?: string }
  onSubmit: (input: CustomerInput) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
  busy?: boolean
}

/** Shared add/edit customer form (rendered inside a Sheet). */
export default function CustomerForm({
  initial,
  initialValues,
  onSubmit,
  onCancel,
  onDelete,
  busy,
}: Props) {
  const { t } = useI18n()
  const [name, setName] = useState(initial?.name ?? initialValues?.name ?? '')
  const [nickname, setNickname] = useState(initial?.nickname ?? initialValues?.nickname ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? initialValues?.phone ?? '')
  const [error, setError] = useState<TKey | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setError('requiredField')
      return
    }
    setError(null)
    try {
      await onSubmit({ name: name.trim(), nickname: nickname.trim(), phone: phone.trim() })
    } catch (caught) {
      if (isServiceError(caught)) {
        if (caught.code === 'PHONE_EXISTS') setError('phoneExists')
        else if (caught.code === 'PHONE_INVALID') setError('phoneInvalid')
        else if (caught.code === 'VALIDATION') setError('requiredField')
        else setError('saveFailed')
      } else {
        setError('saveFailed')
      }
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="customer-name" className="field-label">
          {t('name')}
        </label>
        <input
          id="customer-name"
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          placeholder="اسلم"
        />
      </div>

      <div>
        <label htmlFor="customer-nickname" className="field-label">
          {t('nickname')} <span className="font-normal text-slate-400">({t('optional')})</span>
        </label>
        <input
          id="customer-nickname"
          className="input"
          value={nickname}
          onChange={(event) => setNickname(event.target.value)}
          placeholder="دودھ والا"
          aria-describedby="nickname-help"
        />
        <p id="nickname-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t('nicknameHelp')}
        </p>
      </div>

      <div>
        <label htmlFor="customer-phone" className="field-label">
          {t('phone')} <span className="font-normal text-slate-400">({t('optional')})</span>
        </label>
        <input
          id="customer-phone"
          className="input"
          inputMode="tel"
          dir="ltr"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="0300 1234567"
          aria-describedby="phone-help"
        />
        <p id="phone-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t('phoneHelp')}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {t(error)}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <button type="submit" className="btn-primary flex-1" disabled={busy}>
          {busy ? t('saving') : t('save')}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary flex-1" disabled={busy}>
          {t('cancel')}
        </button>
      </div>

      {onDelete && (
        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[44px] text-sm font-semibold text-red-600 dark:text-red-400"
            >
              {t('deleteCustomer')}
            </button>
          ) : (
            <div className="space-y-2 rounded-xl bg-red-50 p-3 dark:bg-red-500/10">
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                {t('deleteCustomerWarning')}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-danger flex-1"
                  disabled={busy}
                  onClick={() => void onDelete()}
                >
                  {t('delete')}
                </button>
                <button
                  type="button"
                  className="btn-secondary flex-1"
                  onClick={() => setConfirmDelete(false)}
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  )
}
