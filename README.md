# Orbprint

**Your code has a signature.** Turn a public GitHub profile into a piece of generative artwork for the profile README you already have.

No GitHub sign-in. No private repository access. Nothing is posted to GitHub for you.

**[Open the hosted preview](https://orbprint.vercel.app)** · Protected staged beta. Authentication is required; this is not a public launch.

[See it on GitHub](#github-profile-preview) · [See the demo](#demo) · [Add an orb to GitHub](#add-it-to-your-github-profile) · [Gallery](#gallery) · [Developer setup](#developer-setup)

![Orbprint landing page with a luminous blue orb and a GitHub profile input](docs/media/orbprint-landing.webp)

## GitHub profile preview

Here is how Orbprint could fit into [Ahmed's existing GitHub profile](https://github.com/Attafii) above its original hero artwork and other links.

![Local mockup of the Attafii GitHub profile README with an Orbprint developer orb above the existing purple hero banner](docs/media/orbprint-github-profile-preview.png)

**Local visual mockup only.** This shows a proposed placement using the public profile and existing static hero fallback. The live GitHub profile README has not been edited.

## Demo

In the preview, click **Try a fictional example**, then **Generate for me**. Orbprint creates an orb for the fictional profile `@nova-labs`. Try **Change orb** to choose another style, then switch between **Dark Card** and **Transparent Card** to see how the artwork looks before downloading.

![Orbprint's fictional demo showing a gold orb, style controls, and PNG and SVG export options](docs/media/orbprint-demo.webp)

Screenshots show the actual local preview build. The hosted beta has been verified for protected vector image links, synthetic PNG storage and retrieval, and a blocked cross-origin upload. Public access and GitHub image-proxy rendering are not yet verified.

## Make it yours

1. **Start with a profile.** Enter your public GitHub username or profile URL. Orbprint uses your public account ID and a limited sample of repository languages.
2. **Choose an approach.** **Generate for me** picks a starting style from that sample. **Make it my own** lets you choose the style and creative settings.
3. **Keep the artwork.** Export a static image. The orb is a visual signature, not a score, personality profile, or verified identity.

## Add it to your GitHub profile

Download your image and commit it to the repository whose name matches your GitHub username. Reference the file from that repo's `README.md`:

```markdown
![My developer orb](./assets/my-orb.png)
```

Use your actual filename and path. This method doesn't depend on Orbprint hosting or GitHub fetching an authenticated preview. See [GitHub's profile README guide](https://docs.github.com/en/account-and-profile/how-tos/profile-customization/managing-your-profile-readme).

## Gallery

The default build includes **26 original vector styles**. The optional **Fancy Orb** collection includes 11 glass presets and is enabled only in an explicitly authorized build. See [attribution](ATTRIBUTION.md).

![Orbprint's style gallery with blue, gold, and violet orb examples](docs/media/orbprint-gallery.webp)

## Developer setup

Use **Node.js 24.x**:

```sh
npm ci
npm test
npm run build
```

The default build creates `dist-vector/`, without the optional Fancy Orb shader or its derivative assets. Deploy only the reviewed release artifact, not this source tree. See the [launch runbook](LAUNCH.md) for protected preview setup, isolated database configuration, and release checks.

### Preview limits

- The protected visual-only preview generates downloads locally. It does not publish image links or upload artwork.
- The database-backed staging preview has passed SVG link and synthetic PNG storage checks. Its staging database is scheduled to expire January 8, 2027. Preview URLs require authentication and cannot serve images to a public GitHub profile.
- Static exports are recommended. Animated SVG is experimental; GitHub image-proxy playback has not been verified.
