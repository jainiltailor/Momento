# Milestone 30: Make all four no longer restarts on phones

## What was wrong

On phones, pressing **Make all four** could make the page reload, as
if Momento had restarted. Phone browsers limit how much memory pictures
being drawn may use (iPhones most of all). Making four outputs draws
over 400 pictures in a few seconds, and Momento left each one for the
browser to clean up later. A phone could reach its limit first, and
the browser then reloads the page. Because Momento stores nothing, your
photos were gone too.

## What changed

- Each picture is freed the moment it is finished, so memory stays low
  however many photos you have.
- On phones, Make all four takes a short breath between the post, the
  album and the story image.
- If something does fail, you now see a note instead of nothing.

## Try it

On your phone, add 30 to 60 photos, then press **Make all four**. It
should finish without reloading. If it ever reloads again, please tell
me the phone model and browser, and how many photos you added.

## Checked here

318 tests, lint, types and build pass. With 40 phone-size photos, the
memory held by unfinished pictures at the peak went from 20 MB to 3 MB.
Post, album and story image look the same as before.
