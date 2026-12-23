/**
 * Simulated neighbours for the demo.
 *
 * Visitors only ever see their own sandbox, so replies come from a small rule-based script
 * instead of other users. The shape (conversation -> messages) is what a real-time backend
 * would store too, so this module can be swapped for live delivery later.
 */

const pick = (list, turn) => list[turn % list.length]

const URGENT_FIRST = {
  owner: (c) =>
    `Oh my goodness, thank you for telling me right away! Is ${c.petName || 'my pet'} with you now and safe? Where exactly are you? I can leave straight away.`,
  finder: () => 'Thank you for flagging this urgently. Please stay where you are, I am on my way.',
  sitter: () => 'Got your urgent message. Let me check my schedule and I will come back to you within minutes.',
}

const KEYWORDS = [
  [/thank|danke|cheers/i, () => 'Thank you for caring, it really means a lot to me.'],
  [/where|address|street|location|corner|near/i, (c) => `I am around ${c.participant.neighborhood}. I can meet you at the nearest U-Bahn entrance. Just tell me what works for you.`],
  [/when|how long|what time|time/i, () => 'I can be there within 20 minutes, sooner if you say it is urgent.'],
  [/collar|tag|chip|harness|wearing/i, (c) => `${c.petName || 'The pet'} has a collar but no name tag, and is microchipped. A vet can scan the chip if needed.`],
  [/safe|ok|fine|hurt|injur|scared|calm/i, () => 'That is such a relief to hear. Please keep it calm and offer some water, I am coming.'],
  [/phone|call|number/i, () => 'Let us keep it in Cerca for now. I will see your messages straight away.'],
]

const FALLBACK = {
  owner: [
    'Thanks so much for getting in touch. Could you tell me a bit more about where and when?',
    'That helps a lot. I will check the area and write back shortly.',
    'Understood. Please keep me posted if you see anything else.',
  ],
  finder: [
    'Thanks for writing. Can you describe your pet, including collar and markings?',
    'That matches what I saw. Where could we meet to check?',
    'Great, thank you. I will keep them safe until we speak.',
  ],
  sitter: [
    'Hi! Thanks for reaching out. What dates are you looking at, and what is your pet like?',
    'That works for me. I usually do a short intro visit first so everyone is comfortable.',
    'Lovely. Send the request through the booking page and I will confirm it.',
  ],
}

/** Pick the neighbour's reply. Deterministic for a given conversation state. */
export function simulateReply({ conversation, text, urgent, turn }) {
  const role = conversation.participant.role
  if (urgent && turn === 0) return (URGENT_FIRST[role] || URGENT_FIRST.owner)(conversation)
  for (const [re, make] of KEYWORDS) if (re.test(text)) return make(conversation)
  return pick(FALLBACK[role] || FALLBACK.owner, turn)
}
