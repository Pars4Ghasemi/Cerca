'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Card } from '@/components/ui/card'
import { PageHeader, EmptyState, PlaceholderRows } from '@/components/cerca/ui-kit'
import { UrgentBadge, PersonAvatar, roleLabel, ago } from '@/components/cerca/chat'
import { MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export default function MessagesPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/conversations')
      if (!res.ok) throw new Error((await res.json()).error || 'Could not load messages')
      setData(await res.json())
      setError('')
    } catch (e) {
      setError(e.message)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [load])

  return (
    <div className="animate-fade-up mx-auto max-w-2xl">
      <PageHeader
        eyebrow="Neighbours"
        title="Messages"
        subtitle="Talk to pet owners, finders and sitters near you. Urgent messages, like having found someone's pet, are pinned to the top."
      />

      {error ? <p className="rounded-xl bg-lost-soft px-3 py-2 text-sm font-medium text-lost" role="alert">{error}</p> : null}
      {!data && !error ? <PlaceholderRows rows={3} /> : null}
      {data && data.conversations.length === 0 ? (
        <EmptyState icon={MessageCircle} title="No conversations yet" description="Open a lost or found report on the map and send a message to start one." />
      ) : null}

      <ul className="space-y-3" data-testid="conversation-list">
        {(data?.conversations || []).map((c) => {
          const urgent = c.priority === 'urgent'
          return (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} data-testid={`conversation-${c.id}`} className="press block">
                <Card className={cn('flex items-start gap-3 rounded-2xl border-border p-4 shadow-soft transition-shadow hover:shadow-lift', urgent && 'border-lost/40 bg-lost-soft/40')}>
                  <PersonAvatar person={c.participant} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-bold">{c.participant.name} <span className="text-xs font-medium text-muted-foreground">· {roleLabel(c.participant.role)}</span></p>
                      <span className="shrink-0 text-xs text-muted-foreground">{ago(c.lastMessageAt)}</span>
                    </div>
                    <p className="truncate text-xs font-semibold text-muted-foreground">{c.subject}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <p className={cn('line-clamp-2 flex-1 text-sm', c.unread ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{c.lastMessage}</p>
                      {c.unread ? <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-primary-foreground" aria-label={`${c.unread} unread`}>{c.unread}</span> : null}
                    </div>
                    {urgent ? <UrgentBadge reason={c.reason} className="mt-2" /> : null}
                  </div>
                </Card>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
