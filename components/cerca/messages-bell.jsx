'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Header button: opens Messages and shows the unread count (red when something is urgent). */
export default function MessagesBell() {
  const [state, setState] = useState({ unread: 0, urgentUnread: 0 })

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const res = await fetch('/api/conversations')
        if (!res.ok) return
        const data = await res.json()
        if (alive) setState({ unread: data.unread || 0, urgentUnread: data.urgentUnread || 0 })
      } catch {}
    }
    load()
    const timer = setInterval(load, 20000)
    window.addEventListener('cerca:messages-changed', load)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('cerca:messages-changed', load)
    }
  }, [])

  const label = state.unread
    ? `Messages, ${state.unread} unread${state.urgentUnread ? `, ${state.urgentUnread} urgent` : ''}`
    : 'Messages'

  return (
    <Button asChild variant="ghost" size="icon" className="press relative rounded-full text-muted-foreground">
      <Link href="/messages" aria-label={label} data-testid="nav-messages-bell">
        <MessageCircle className="h-5 w-5" />
        {state.unread ? (
          <span
            className={cn(
              'absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white',
              state.urgentUnread ? 'bg-lost' : 'bg-primary'
            )}
          >
            {state.unread}
          </span>
        ) : null}
      </Link>
    </Button>
  )
}
