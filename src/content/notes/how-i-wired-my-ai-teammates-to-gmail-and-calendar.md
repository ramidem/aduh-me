---
id: "MA-4"
title: "How I wired my AI teammates to Gmail and Calendar"
date: 2026-12-10T00:00:00+08:00
description: "n8n in the middle, so my AI teammates stop fumbling Google"
category: "automation"
pinned: false
source: writing/how-i-wired-my-ai-teammates-to-gmail-and-calendar.md
---

I run a small team of AI teammates on my Mac. Each one has its own job. The problem: they kept fumbling Google. Sign-ins, token refreshes, polling. So I stopped making the AI deal with it.

I put n8n in the middle. It handles Google once, and the teammates just send simple requests.

**What it does**
- **Calendar:** a teammate sends a small signed request (list, create, update, delete) and n8n does it on my Google Calendar. Kids' events go on the shared family calendar.
- **Inbox watch:** every minute n8n checks my 3 Gmail inboxes, drops sign-in and code emails, signs the rest and sends them to OpenBot. OpenBot writes a short note into my notes vault. Repeats get dropped by a delivery id.

<figure class="note-figure note-media"><img src="/images/notes/how-i-wired-my-ai-teammates-to-gmail-and-calendar/inbox-watch-grook-light.webp" alt="The inbox watch workflow in n8n" class="img-light"><img src="/images/notes/how-i-wired-my-ai-teammates-to-gmail-and-calendar/inbox-watch-grook-dark.webp" alt="The inbox watch workflow in n8n" class="img-dark"></figure>

**Why n8n and not the Apple Calendar app**
Calling Apple Calendar directly froze on me. The webhook was fast. Done.

**Safety, by design**
- Gmail is read-only.
- Every message is signed.
- The calendar webhook needs a shared key.
- Nothing is exposed to the public internet.
- Teammates draft first and only act with my yes. Calendar events are the one exception.

**Two things that bit me**
- Google test-mode tokens expire every 7 days until you publish the app.
- Two systems doing the same mail job overlapped, so I paused one.

Tailscale sits beside all this as a private network between my own devices.
