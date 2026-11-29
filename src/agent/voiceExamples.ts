/**
 * Voice command fixtures used for manual QA (and asserted in
 * `voiceExamples.test.ts`). Each entry lists the tools Gemini is expected to
 * call for that command.
 */
export interface VoiceExample {
  id: string
  command: string
  expectedTools: string[]
  expected: string
}

export const VOICE_EXAMPLES: VoiceExample[] = [
  {
    id: 'credit-two-items',
    command: 'Aslam bhai ne 2 kilo cheeni aur ek litre doodh liya, udhaar likh do',
    expectedTools: ['find_customer', 'find_product', 'draft_credit'],
    expected: 'Credit draft with two item lines and a confirmation card',
  },
  {
    id: 'payment',
    command: 'Bilal ne 1500 rupay jama karwaye',
    expectedTools: ['find_customer', 'draft_payment'],
    expected: 'Payment draft of Rs 1,500',
  },
  {
    id: 'new-customer',
    command: 'Naya customer banao, Hamza, number 0300 1234567',
    expectedTools: ['draft_add_customer'],
    expected: 'New customer draft with +923001234567',
  },
  {
    id: 'update-price',
    command: 'Cheeni ka rate 160 kar do',
    expectedTools: ['find_product', 'draft_update_product'],
    expected: 'Price-change draft for cheeni',
  },
  {
    id: 'add-stock',
    command: 'Anday 5 darjan stock mein add karo',
    expectedTools: ['find_product', 'draft_update_product'],
    expected: 'Stock-change draft (5 dozen eggs)',
  },
  {
    id: 'open-ledger',
    command: 'Aslam ka hisaab dikhao',
    expectedTools: ['find_customer', 'navigate'],
    expected: 'Navigates to the matching customer detail',
  },
  {
    id: 'overdue-question',
    command: 'Kis kis par 15 din se udhaar hai?',
    expectedTools: ['list_overdue_customers'],
    expected: 'Read-only answer listing overdue customers',
  },
  {
    id: 'today-collection',
    command: 'Aaj kitna wasool hua?',
    expectedTools: ['get_report'],
    expected: "Read-only answer with today's payments",
  },
  {
    id: 'whatsapp-reminder',
    command: 'Aslam ko reminder bhejo',
    expectedTools: ['find_customer', 'draft_whatsapp_message'],
    expected: 'WhatsApp reminder draft (manual send)',
  },
  {
    id: 'navigation',
    command: 'Customers kholo',
    expectedTools: ['navigate'],
    expected: 'Opens the customers screen',
  },
  {
    id: 'ambiguous-name',
    command: 'Aslam ne 500 ka udhaar liya',
    expectedTools: ['find_customer', 'ask_clarification'],
    expected: 'Clarification with both Aslams + Create new customer',
  },
  {
    id: 'unknown-price',
    command: 'Naya customer Ali ko 2 kilo gur udhaar likh do',
    expectedTools: ['find_customer', 'draft_credit', 'ask_clarification'],
    expected: 'Asks for the price of the unknown item before drafting',
  },
]
