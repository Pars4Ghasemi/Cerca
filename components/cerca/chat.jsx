'use client'

import { formatDistanceToNowStrict } from 'date-fns'
import { Siren } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

export const ago = (iso) => {
  try { return formatDistanceToNowStrict(new Date(iso), { addSuffix: true }) } catch { return '' }
}

const REASONS = { 'found-pet': 'Found a pet' }

/** Urgent marker. Never colour alone: it always carries an icon and the word "Urgent". */
export function UrgentBadge({ reason, className }) {
  return (
    <span
      data-testid="urgent-badge"
      className={cn('inline-flex items-center gap-1 rounded-full border border-lost/25 bg-lost-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-lost', className)}
    >
      <Siren className="h-3 w-3" aria-hidden="true" />
      Urgent{reason && REASONS[reason] ? ` · ${REASONS[reason]}` : ''}
    </span>
  )
}

export function PersonAvatar({ person, className }) {
  return (
    <Avatar className={cn('h-11 w-11 border border-border', className)}>
      <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{person.initials}</AvatarFallback>
    </Avatar>
  )
}

const ROLE = { owner: 'Pet owner', finder: 'Finder', sitter: 'Pet sitter' }
export const roleLabel = (role) => ROLE[role] || 'Neighbour'

export function MessageBubble({ message }) {
  const mine = message.from === 'me'
  const urgent = message.priority === 'urgent'
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')} data-testid={mine ? 'msg-mine' : 'msg-theirs'}>
      <div
        className={cn(
          'max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-soft',
          mine ? 'rounded-br-md bg-primary text-primary-foreground' : 'rounded-bl-md border border-border bg-card',
          urgent && mine && 'ring-2 ring-lost/60'
        )}
      >
        {urgent ? (
          <p className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide opacity-90">
            <Siren className="h-3 w-3" aria-hidden="true" /> Urgent
          </p>
        ) : null}
        <p className="whitespace-pre-wrap break-words">{message.text}</p>
        <p className={cn('mt-1 text-[10px]', mine ? 'text-primary-foreground/70' : 'text-muted-foreground')}>{ago(message.createdAt)}</p>
      </div>
    </div>
  )
}
