'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { PlaceholderRows } from '@/components/cerca/ui-kit'
import { MessageBubble, PersonAvatar, UrgentBadge, roleLabel } from '@/components/cerca/chat'
import { ArrowLeft, Send } from 'lucide-react'

const TYPING_MS = 1400

export default function ConversationPage() {
  const { id } = useParams()
  const [conversation, setConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const bottom = useRef(null)

  const notify = () => window.dispatchEvent(new Event('cerca:messages-changed'))

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/conversations/${id}`)
      if (res.status === 404) return setNotFound(true)
      const data = await res.json()
      setConversation(data.conversation)
      setMessages(data.messages)
      if (data.conversation.unread) {
        await fetch(`/api/conversations/${id}/read`, { method: 'POST' })
        notify()
      }
    } catch {
      setError('Could not load this conversation')
    }
  }, [id])

  useEffect(() => { load() }, [load])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, typing])

  const send = async (e) => {
    e?.preventDefault()
    const text = draft.trim()
    if (text.length < 2 || sending) return
    setSending(true)
    setError('')
    try {
      const res = await fetch(`/api/conversations/${id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not send')
      setDraft('')
      setMessages((m) => [...m, data.message])
      setTyping(true)
      // Show the neighbour "typing" briefly, then reveal the stored reply.
      setTimeout(async () => {
        setMessages((m) => [...m, data.reply])
        setTyping(false)
        await fetch(`/api/conversations/${id}/read`, { method: 'POST' }).catch(() => {})
        notify()
      }, TYPING_MS)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  if (notFound) {
    return (
      <div className="space-y-4 py-10 text-center">
        <p className="font-semibold">Conversation not found.</p>
        <Button asChild variant="secondary" className="press rounded-full"><Link href="/messages">Back to messages</Link></Button>
      </div>
    )
  }
  if (!conversation) return <PlaceholderRows rows={3} />

  const { participant } = conversation
  return (
    <div className="animate-fade-up mx-auto flex max-w-2xl flex-col" data-testid="conversation-thread">
      <Link href="/messages" className="press mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground" data-testid="back-to-messages">
        <ArrowLeft className="h-4 w-4" /> Messages
      </Link>

      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-soft">
        <PersonAvatar person={participant} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{participant.name} <span className="text-xs font-medium text-muted-foreground">· {roleLabel(participant.role)} · {participant.neighborhood}</span></p>
          <p className="truncate text-sm text-muted-foreground">{conversation.subject}</p>
        </div>
        {conversation.priority === 'urgent' ? <UrgentBadge reason={conversation.reason} /> : null}
      </div>

      <div className="min-h-[40vh] space-y-3 pb-4" aria-live="polite">
        {messages.map((m) => <MessageBubble key={m.id} message={m} />)}
        {typing ? <p className="px-2 text-xs italic text-muted-foreground" data-testid="typing">{participant.name} is typing…</p> : null}
        <div ref={bottom} />
      </div>

      <form onSubmit={send} className="sticky bottom-20 space-y-2 rounded-2xl border border-border bg-card p-3 shadow-lift lg:bottom-4">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e) }}
          rows={2}
          maxLength={1000}
          placeholder={`Message ${participant.name}…`}
          aria-label={`Message ${participant.name}`}
          className="rounded-xl"
          data-testid="chat-input"
        />
        {error ? <p className="text-sm font-medium text-lost" role="alert">{error}</p> : null}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Demo: {participant.name} is a simulated neighbour.</p>
          <Button type="submit" className="press rounded-full" disabled={sending || draft.trim().length < 2} data-testid="chat-send">
            <Send className="mr-1.5 h-4 w-4" /> Send
          </Button>
        </div>
      </form>
    </div>
  )
}
