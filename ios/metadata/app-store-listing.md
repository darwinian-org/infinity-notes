# App Store listing draft — Oh My Beliefs

Reviewable draft for the eventual App Store Connect submission. Every claim
here describes shipped behavior; nothing to configure in-app, no account,
no purchase.

## Identity

- **Name**: Oh My Beliefs
- **Subtitle**: Test your beliefs against great minds
- **Bundle ID**: com.darwinian.ohmybeliefs
- **Primary language**: English (U.S.)
- **Category**: Books (primary), Education (secondary)

## Description

Every belief you hold was borrowed from someone. Oh My Beliefs lets you
test yours against humanity's clearest thinkers — 145+ distilled books, each
unpacked into the arguments, evidence, limits, and connections the author
actually made.

• A daily perspective — one book's core belief, why it matters, and where it
  fails
• Browse by theme: power, mind, science, history, and more
• Read any book's full notes — concepts, threads, and reading paths
• Chat with the book: ask the material questions, get answers grounded in
  the source
• Multilingual editions where they exist
• No account. No tracking. Nothing to configure.

## Keywords

beliefs, philosophy, books, book notes, critical thinking, ideas, thinkers,
reading, synthesis, mental models

## Age rating questionnaire (draft answers)

- Unrestricted web access: **No** (the app reads only its own curated API)
- Gambling, alcohol, mature content, etc.: **No** to all
- AI-generated content: chat replies are generated server-side from the
  book's own material; no user-to-user content, no UGC feeds
- Cartoon/fantasy violence, etc.: **No**
- Expected rating: **4+**

## Privacy nutrition label (draft)

- Data **not collected**: identifiers, location, browsing history, contacts,
  etc. — the app sends only chat text and content requests to our own API
- Data **linked to you**: none (no accounts)
- Data **used to track you**: none
- Chat messages: processed server-side solely to answer the request; not
  stored beyond the session (Worker keeps no chat persistence)
- No third-party SDKs: no analytics, no ads, no crash reporters (v1)
- Privacy manifest: not required for the v1 dependency set (no flagged
  third-party SDKs — Tauri shell uses system frameworks only)

## Review notes

- Demo flow: open app → tap any book cover → drawer → "Read the Book" →
  notes render → "Chat" → ask a question; streaming replies
- The app serves the same public content as https://ohmybeliefs.com
- No sign-in, no paywall, no OTA code updates
- Universal links: ohmybeliefs.com/books/* open in-app (AASA at
  https://ohmybeliefs.com/.well-known/apple-app-site-association)
