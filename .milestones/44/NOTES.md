# Milestone 44: Security settings

Nothing looks different. The live site now tells browsers what Momento is allowed
to do, and they block everything else.

## What changed

- **Only Momento's own code runs**, and it can contact only your site and Wikipedia.
  This also stops the usage logs that the photo recognition library was sending to
  Google.
- **Other sites can't show Momento inside their pages.**
- **Camera, microphone, location and payment are off.** Momento never used them.
- **File types are fixed**, and other sites learn less about a visit.
- **iPhone HEIC photos use a new converter.** The old one needs a permission the new
  rules forbid.
- **Returning visitors** get fresh copies of the code. The large models they already
  have are kept.
- Two warnings in tools used only while building are fixed.

The rules are in `public/_headers`. `npm run preview` uses them too, and a test fails
if one goes missing.

## Check it before it goes live

1. Apply it on a new branch and push that branch, not `Deploy`:

       git checkout -b m44-security
       bash .milestones/run.sh 44
       git push -u origin m44-security

2. Open a pull request into `Deploy`. If previews are on in Netlify, it adds a preview
   link to the pull request.
3. On that link, try face recognition, a cut-out, speech captions and an exact place.
   Those couldn't be tested here.
4. Merge when they work, then bring the change back to `main`.

If something breaks on the live site, open **Deploys** in Netlify, choose the previous
deploy and publish it again.

## Checked here

Tests, lint, types and build pass. In Chromium under the new rules: Make all six, every
kind of download, an iPhone photo, Find people, the AI engine with a tiny test model, the
backup video maker, offline use, and a visitor returning from milestone 43.
