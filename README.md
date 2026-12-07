# Members bundle
Built output only (no data, no secrets). Run: node server.mjs

> **Not the production source.** This repo holds compiled files produced by the Black Label Ai build automation. It feeds the Render backup (`bla-members-backup`) only.
> The live members site (blacklabelai-members.netlify.app) is deployed separately and runs its own `/api` function, which this repo does not contain. **Never deploy this folder to Netlify**: members would lose sign-in and data.
> Make product changes in the source repo and rebuild. Hand edits here are overwritten by the next automated build.
