# Milestone 42: Search places as you type

## What's new

- **One Place box.** The "Find exact place" button is gone. Start typing and the
  list updates with every letter: "tower br" shows Tower Bridge.
- **Nearby places first.** Click the box before typing to see the landmarks close
  to that photo, with how far each one is.
- **Your own names still work.** If nothing matches, press Enter or click away,
  and "My balcony" is used as you typed it.

It works the same on Stamps and in the journal, for one photo or several.

## Try it

1. Tap a stamp, click **Place** and type "london e".
2. Pick London Eye with a click, or the arrow keys and Enter.

## Checked here

Tests, lint, types and build pass. I checked Wikipedia's real answers for
"tower br" and "london e". In Chromium, with sample answers and at computer and
phone sizes: the list changing while typing, choosing by click, tap and keys,
Escape, a name of your own, and clearing the place. Not tried: a real phone.
