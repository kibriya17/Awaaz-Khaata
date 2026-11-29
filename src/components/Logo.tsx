/** App logo: a green ledger book with a microphone, matching the PWA icon. */
export default function Logo({ className = 'h-14 w-14' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Dukaan Udhaar Agent">
      <rect x="1" y="1" width="62" height="62" rx="16" fill="#16a34a" />
      <path d="M18 15h22a4 4 0 0 1 4 4v27a4 4 0 0 0-4-4H18V15Z" fill="#ffffff" fillOpacity="0.96" />
      <path d="M18 15v31h22a4 4 0 0 1 4 4V19a4 4 0 0 0-4-4H18Z" fill="#dcfce7" fillOpacity="0.35" />
      <path d="M23 23h12M23 29h12M23 35h7" stroke="#15803d" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="44" cy="42" r="12" fill="#15803d" />
      <rect x="41.6" y="35.5" width="4.8" height="9" rx="2.4" fill="#ffffff" />
      <path d="M38.8 43.2a5.5 5.5 0 0 0 10.4 0" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" fill="none" />
      <path d="M44 48.8v3" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  )
}
