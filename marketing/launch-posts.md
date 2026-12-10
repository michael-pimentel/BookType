# BookType launch posts

Link: https://book-type-phi.vercel.app

Order to post in: r/SideProject and Show HN first (most tolerant of self-promo, good for feedback), then r/typing and r/InternetIsBeautiful once a few strangers have used it without problems. Space posts a day or two apart so you can answer comments.

Before each post: read the subreddit's sidebar rules (they change), post from your own account, and reply to comments for the first couple of hours. That matters more than the wording.

**Skip:** r/books, r/suggestmeabook, r/booksuggestions. They ban self-promotion and will remove the post.

---

## r/SideProject

**Title:** I built BookType: type out entire classic novels and track your real WPM

Hey all. I wanted something between a typing test and reading, so I built BookType. You pick a book and type it start to finish, at your own pace.

- 353 public-domain books (Austen, Dickens, Doyle, Shelley…), plus you can import any Project Gutenberg book or paste your own text (private to you)
- Progress saves automatically, so you can type a chapter a day and pick up where you left off
- Stats aim to be honest: WPM only counts correctly typed text and only time you're actually typing, so going to get coffee doesn't wreck your average
- Profiles, friends, a leaderboard, and invite links
- You can try it without an account

Stack: Next.js 15, Supabase (Postgres + auth), Vercel.

It's free and I'd love feedback, especially on how the typing feels and anything that breaks. https://book-type-phi.vercel.app

---

## Show HN (news.ycombinator.com/submit)

**Title:** Show HN: BookType – Type out whole public-domain books, with honest WPM stats

**URL:** https://book-type-phi.vercel.app

**First comment (post right after submitting):**

I built this because typing tests are short and random, and I wanted to practice on something I'd actually read. BookType lets you type an entire book, a bit at a time, and keeps your place.

A few details that may interest HN:

- WPM = correctly typed characters / 5 / active minutes. Gaps between keystrokes are capped at 3 seconds, so pauses don't count, and accuracy is measured over every keystroke rather than the final text.
- You can't save a position past an uncorrected error, and the server rejects sessions that are physically implausible, so the leaderboard can't be faked by editing requests.
- Books are loaded in chunks and only a window of the text is in the DOM, so a 200k-word novel stays responsive.
- Text is normalized (curly quotes → straight, em dashes etc.) so you don't need special keys.

Next.js + Supabase with row-level security; all scoring happens in Postgres functions. You can try it without signing up. Feedback welcome.

---

## r/typing

**Title:** Made a site for typing entire books, with progress saving and pause-proof WPM

I got bored of 60-second tests, so I made BookType: you choose a book and type it from start to finish over as many sessions as you want.

What might matter to people here:
- Net WPM uses only correct characters and ignores pauses (anything over 3 s between keys isn't counted)
- Accuracy counts every keystroke, including ones you backspaced
- A rolling WPM for the last 10 seconds alongside your session average
- Mistakes must be fixed to move on (after 8 wrong characters it stops you), Ctrl/⌥+Backspace deletes a word
- Curly quotes and dashes are converted, so it's all standard keys
- 353 classics, or import any Gutenberg book / paste your own text

Free, no signup needed to try: https://book-type-phi.vercel.app

Curious how the WPM compares with what you get on Monkeytype.

---

## r/InternetIsBeautiful

(Their rules usually require that the site works without signing up — guest mode covers this. Keep it short and non-salesy; check the current rules first.)

**Title:** BookType – pick a classic novel and type it out word by word, at your own pace

**Link:** https://book-type-phi.vercel.app

---

## r/webdev (only on Showoff Saturday)

**Title:** [Showoff Saturday] BookType – a typing site for whole books (Next.js 15 + Supabase)

Built a site where you type out entire novels. The interesting technical bits:

- Only ~4,500 characters are rendered at a time, so even very long books stay at 60fps
- Books stream in 60k-character chunks from a Postgres function
- Typing input uses `beforeinput` on a hidden textarea (blocks paste, handles IME/dead keys)
- Progress saves are debounced, retried, and flushed with `sendBeacon` when you close the tab
- All scoring is done in Postgres with row-level security, so clients can't write stats directly

https://book-type-phi.vercel.app. Happy to answer questions about any of it.

---

## Short version (X/Twitter, Bluesky, Discord, group chats)

I made BookType: type out entire classic novels, at your own pace. Progress saves, WPM ignores your pauses, and you can race friends on the leaderboard. Free, no signup to try → https://book-type-phi.vercel.app

---

## Message to friends

Hey! I built a website where you type out whole books (Sherlock Holmes, Pride and Prejudice, etc.) and it tracks your speed and saves your place. Would love for you to try it and tell me what breaks: [your invite link from your profile page]
