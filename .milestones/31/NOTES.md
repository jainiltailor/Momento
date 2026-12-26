# Milestone 31: phones keep Momento when you pick a song

## What was wrong

When you tapped **Choose a song**, your phone opened its own file
picker. That sends Momento to the background, and phones close
background pages that use a lot of memory, then reload them when you
come back. Momento keeps nothing, so everything was gone. **Find a free
song** opens another tab, so the same could happen there.

## What changed

- Just before a picker or a new tab opens, and whenever Momento is
  hidden, it frees everything it can make again: the face and photo
  recognisers, their workers and decoded photos. They come back by
  themselves when needed, so nothing changes for you.
- Songs on phones can be up to 30 MB and 10 minutes long, so a long mix
  can't use up the memory while it's being read.
- If the page does reload, the start page says why that can happen and
  what helps.

## Try it

On your phone: add photos, **Make all four**, open **Story video**,
tap **Choose a song**, pick one, and come back. Momento should still
have everything. Also try **Find a free song**, open a link, then come
back.

## If it still reloads

Phones with little memory can still close a background page. Then:
choose the song **before** pressing Make all four, add fewer photos at
a time, and close other apps. Tell me the phone model and browser.

## Checked here

321 tests, lint, types and build pass. After Make all four with 40
phone-size photos, opening the song picker freed about 32 MB of the
page's own memory, and the story options and previews still worked.
