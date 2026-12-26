# Bunpro Pitch Accent on Reveal

> **This repository is archived. The script now lives in
> [bunpro-userscripts](https://github.com/twblamer/bunpro-userscripts).**
> Installed copies move there with their next update. For a new install, use
> [this link](https://raw.githubusercontent.com/twblamer/bunpro-userscripts/main/bunpro-pitch-accent.user.js).

A userscript for [Bunpro](https://bunpro.jp) that shows a vocab word's
pitch accent on the review screen as soon as the answer is revealed.
No more pressing `F` or "Show Info" and scrolling down to find it.

![The pitch accent card under a revealed answer](screenshots/card.jpg)

A line above a kana is high pitch, a line below is low, and the step
between them is where the pitch changes, as in Bunpro's own Details
panel. A few phrases also have a middle pitch, drawn as a line just under
the high one (Bunpro draws it through the kana).

![A phrase with a middle pitch on は](screenshots/middle.png)

![Close-up of the card](screenshots/card-closeup.png)

## Install

1. Install a userscript manager:
   [Tampermonkey](https://www.tampermonkey.net/) or
   [Violentmonkey](https://violentmonkey.github.io/).
   In Chrome, Brave and Edge, Tampermonkey also needs "Allow user
   scripts" switched on in the extension's details page.
2. Open
   [bunpro-pitch-accent.user.js](https://raw.githubusercontent.com/twblamer/bunpro-userscripts/main/bunpro-pitch-accent.user.js)
   and confirm the install.
3. Reload Bunpro.

## What it does

- Works in reviews, cram and any other Bunpro quiz that uses the same
  screen.
- Appears only once the answer is on screen, so it never gives the
  reading away. After a wrong answer that means when you press "See
  Answer", or straight away if Bunpro completes a partly right answer
  for you.
- Vocab only. Grammar points have no pitch accent on Bunpro, and the card
  stays hidden for them.
- Follows your Bunpro theme's colours.
- The card floats under the sentence and takes no room on the page, so
  nothing moves when the answer is revealed.

## Options

Click the gear on the card and tick "Show above the answer instead" to
get a small bubble over the answered word.

![The option under the gear](screenshots/options.png)

![The bubble above the answer](screenshots/floating-closeup.png)

The choice is remembered in your browser.

## How it works

Bunpro already sends each word's pitch pattern (for example `LHHL`) with
the quiz queue. The script reads it from those responses, so it normally
makes no requests of its own. If it missed the queue (installed in the
middle of a session), it asks Bunpro for that one word, the same request
"Show Info" makes. Nothing is sent anywhere else.

It finds the current word and whether the answer is revealed from the
`#quiz-metadata-element` that Bunpro's quiz page provides.

## Limits

- Where Bunpro lists two spellings for one pattern ("ちょっと, チョッと"
  with `HHLL`), the card shows the spelling the pattern fits. Data it
  cannot draw at all is shown as plain text, kana and letters.
- The pattern is Bunpro's data, shown as is. It cannot tell a flat word
  (heiban) from one that drops after its last kana (odaka): both are
  `LHH` in Bunpro's data.
- If Bunpro changes its quiz page, the script may stop showing the card
  until it is updated. It fails quietly and does not touch your reviews.

## License

MIT
