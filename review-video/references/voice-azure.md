# Voice-over with Azure Speech

The voice is the only paid step. The rule: **estimate, show the figure, wait for the user's agreement, then synthesize.**

## Resource

Laizy's shared resource is the default in the template's config:

| Setting | Value |
|---|---|
| Resource | `speech-laizy-dev-swc` (SpeechServices, S0: no fixed cost, billed per character) |
| Resource group | `rg-laizy-dev-ai` |
| Region | `swedencentral` |
| Voice | `fr-FR-Vivienne:DragonHDLatestNeural` (HD, female); `fr-FR-Remy:DragonHDLatestNeural` (HD, male) |
| Price | about 19.75 € excl. tax per million characters (HD); 13.47 € for standard neural voices |

For another organization, point `voix` in `video.config.json` at its own Speech resource. Do not create a resource, and do not use a resource that belongs to a client project, without asking.

## Access

Authentication uses the Azure CLI session (`az login`): no key is read or stored. The signed-in user needs the role **Cognitive Services Speech User** on the resource.

Two facts that cost time when unknown:

- The token is accepted on the **regional** endpoint, in the form `Authorization: Bearer aad#<resource id>#<token>`. On the resource's own endpoint (`<name>.cognitiveservices.azure.com`) the same token is refused with `PermissionDenied`, even with the right role.
- In Git Bash on Windows, a resource id starting with `/subscriptions/…` is rewritten into a file path. The scripts set `MSYS_NO_PATHCONV=1`; do the same in any manual `az` command.

Listing the voices of a region is free and is a good access test:

```bash
curl -s "https://swedencentral.tts.speech.microsoft.com/cognitiveservices/voices/list" -H "Authorization: Bearer aad#$RID#$TOKEN"
```

## Cost

```bash
node scripts/estimate-cost.mjs --live     # reads the current public price, writes script/cout-estime.md
node scripts/synthesize.mjs               # prints what would be sent and its cost; sends nothing
node scripts/synthesize.mjs --yes         # sends
```

Billing is per character of the text sent (the text of each scene, XML-escaped). A 9-minute video is about 8,500 characters, around 0.17 € excl. tax per full synthesis in HD. Give the user the cost of one synthesis and a ceiling for retakes (three syntheses is a reasonable ceiling), and stay under it.

Only scenes whose text changed are sent again, so fixing one sentence costs a fraction of a cent. After synthesis, report the real figure printed by the script.

## Pronunciation

You cannot hear the result. List for the user the words at risk (product names, acronyms, English terms, numbers) so they can listen for them. To fix one, respell it in the `texte` of the scene the way it sounds, re-synthesize that scene, and film it again (its length changed).
