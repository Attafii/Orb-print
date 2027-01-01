# Orbprint

**Your code has a signature.** Turn a public GitHub profile into a piece of generative artwork for the profile README you already have.

**[Create your orb at orbprint.vercel.app](https://orbprint.vercel.app/)** · Free public pilot for noncommercial use.

No account or GitHub sign-in. No private repository access. Nothing is posted to GitHub for you.

[See it on GitHub](#github-profile-preview) · [See the live demo](#live-demo) · [Add an orb to GitHub](#add-it-to-your-github-profile) · [Gallery](#gallery) · [Privacy & support](#privacy-and-support) · [Developer setup](#developer-setup)

![Orbprint landing page with a luminous blue orb and a GitHub profile input](docs/media/orbprint-landing.webp)

## GitHub profile preview

Here is how Orbprint could fit into [Ahmed's existing GitHub profile](https://github.com/Attafii) above its original hero artwork and other links.

![Local mockup of the Attafii GitHub profile README with an Orbprint developer orb above the existing purple hero banner](docs/media/orbprint-github-profile-preview.png)

**Local visual mockup only.** This shows a proposed placement using the public profile and existing static hero fallback. The live GitHub profile README has not been edited.

## Live demo

Both artworks below are served directly from the live Orbprint website. They are **fictional demo artwork**, not changes to Ahmed's profile.

<p align="center">
  <a href="https://orbprint.vercel.app/orb/WzQsIjQyOCIsIm5vdmEtbGFicyIsdHJ1ZSxbIlR5cGVTY3JpcHQiLCJSdXN0IiwiVHlwZVNjcmlwdCIsIkphdmFTY3JpcHQiLCJQeXRob24iXSx7ImJ1aWxkIjoiaW50ZXJmYWNlcyIsImF0bW9zcGhlcmUiOiJhdXRvIiwiZmxvdyI6ImZsdWlkIiwicHJlc2VuY2UiOiJiYWxhbmNlZCJ9LGZhbHNlLGZhbHNlXQ.svg"><img src="https://orbprint.vercel.app/orb/WzQsIjQyOCIsIm5vdmEtbGFicyIsdHJ1ZSxbIlR5cGVTY3JpcHQiLCJSdXN0IiwiVHlwZVNjcmlwdCIsIkphdmFTY3JpcHQiLCJQeXRob24iXSx7ImJ1aWxkIjoiaW50ZXJmYWNlcyIsImF0bW9zcGhlcmUiOiJhdXRvIiwiZmxvdyI6ImZsdWlkIiwicHJlc2VuY2UiOiJiYWxhbmNlZCJ9LGZhbHNlLGZhbHNlXQ.svg" width="245" alt="Hosted fictional Orbprint vector SVG artwork"></a>
  <a href="https://orbprint.vercel.app/glass/8adc10c562df572b3acddb214ccb776cf62c1315aff3e87a71ea6084a03a9e46.png"><img src="https://orbprint.vercel.app/glass/8adc10c562df572b3acddb214ccb776cf62c1315aff3e87a71ea6084a03a9e46.png" width="245" alt="Hosted fictional Fancy Orb glass PNG artwork"></a>
</p>

<p align="center"><strong>Orbprint vector (SVG)</strong> · <strong>Fancy Orb glass (PNG)</strong></p>

[Create a fictional orb yourself](https://orbprint.vercel.app/). Click **Try a fictional example**, then **Generate for me**. Orbprint creates an orb for the fictional profile `@nova-labs`. Try **Change orb** to choose another style, then switch between **Dark Card** and **Transparent Card**. Fancy Orb also offers **Transparent Orb**: the artwork keeps its original shader inside the sphere and the space outside is truly transparent.

![Orbprint's fictional demo showing a gold orb, style controls, and PNG and SVG export options](docs/media/orbprint-demo.webp)

The interface screenshots show the actual local preview build. The hosted pilot has been tested signed out for generation, vector SVG delivery, public Glass PNG publishing and retrieval. Static images are recommended; animated SVG rendering in GitHub is experimental and not promised.

## Make it yours

1. **Start with a profile.** Enter your public GitHub username or profile URL. Orbprint uses your public account ID and a limited sample of repository languages.
2. **Choose an approach.** **Generate for me** picks a starting style from that sample. **Make it my own** lets you choose the style and creative settings.
3. **Keep the artwork.** Copy a hosted README embed or download your artwork. The orb is a visual signature, not a score, personality profile, or verified identity.

## Add it to your GitHub profile

For an Orbprint vector, copy the hosted Markdown. For a Fancy Orb glass design, select **Publish publicly** to create the hosted PNG link; a managed Cloudflare Turnstile check is used only when publishing a public Glass image. Paste the Markdown into the profile repository whose name matches your GitHub username.

For example, this is the fictional hosted SVG above:

```markdown
<p align="center">
  <img src="https://orbprint.vercel.app/orb/WzQsIjQyOCIsIm5vdmEtbGFicyIsdHJ1ZSxbIlR5cGVTY3JpcHQiLCJSdXN0IiwiVHlwZVNjcmlwdCIsIkphdmFTY3JpcHQiLCJQeXRob24iXSx7ImJ1aWxkIjoiaW50ZXJmYWNlcyIsImF0bW9zcGhlcmUiOiJhdXRvIiwiZmxvdyI6ImZsdWlkIiwicHJlc2VuY2UiOiJiYWxhbmNlZCJ9LGZhbHNlLGZhbHNlXQ.svg" alt="My developer orb">
</p>
```

And the hosted fictional Glass PNG:

```markdown
<p align="center">
  <img src="https://orbprint.vercel.app/glass/8adc10c562df572b3acddb214ccb776cf62c1315aff3e87a71ea6084a03a9e46.png" alt="My glass orb">
</p>
```

Replace the example links with your own generated links. New artwork has a compact designed “Made with Orbprint” badge inside dark cards and beneath transparent vector orbs. The badge is part of the image, not a separate link. Earlier hosted artwork remains unchanged. Alternatively, download a static image and commit it alongside your README:

```markdown
<p align="center">
  <img src="./assets/my-orb.png" alt="My developer orb">
</p>
```

The repo-owned file option does not depend on Orbprint hosting. See [GitHub's profile README guide](https://docs.github.com/en/account-and-profile/how-tos/profile-customization/managing-your-profile-readme).

## Animated README exports (release candidate)

The opt-in animation release adds a one-turn or looping vector SVG and genuine 36-frame, 4.32-second Fancy Orb GIF (8.33 fps). Choose **Publish GIF for GitHub** and complete verification, then use **Copy hosted GIF Markdown**. For a local-file alternative, open **Download GIF instead (local file)**, download and commit `orbprint.gif` beside `README.md`, then use the local-file markup. The local file must exist in that folder before it appears on GitHub. If an upload response is lost, Orbprint checks the exact GIF digest without repeating the upload. Use **Check hosted link** after capturing the same image to verify an existing public link without a new upload or verification challenge. Generated README markup is horizontally centered wherever pasted and links to the exact interactive snapshot. The looping SVG uses a GitHub-supported HTML picture with a static default and animation for viewers that indicate no reduced-motion preference. Direct image URLs remain available, but can animate even when reduced motion is enabled. Animated GIFs may loop in viewers without an automatic static fallback; choose PNG for static artwork. Transparent Fancy Orb PNGs preserve soft alpha edges; transparent animated GIFs preserve binary transparency (GIF cannot represent semi-transparent pixels). GitHub playback can vary. See [animation verification and storage](docs/ANIMATED_STORAGE.md).

<p align="center"><img src="docs/media/orbprint-animated-demo.gif" width="245" alt="Locally captured animated Lumen Fancy Orb for the fictional nova-labs profile"></p>

This actual local GIF demonstrates the animated candidate; the existing hosted demo above is unchanged.

## Gallery

The live pilot offers two collections: **26 original Orbprint vector styles** and **11 Fancy Orb glass presets**. The default source build omits Fancy Orb; see [attribution](ATTRIBUTION.md).

![Orbprint's style gallery with blue, gold, and violet orb examples](docs/media/orbprint-gallery.webp)

## Privacy and support

- Orbprint uses public GitHub account and sampled repository-language metadata. SVG links encode the public snapshot and selected style.
- Glass artwork stays on your device until you explicitly publish it. Published PNGs are available to anyone with the link. Do not publish private or unauthorized material.
- The managed Turnstile check is loaded only when publishing Glass PNGs. The free pilot caps accepted Glass uploads at **20 per day globally** and **200 distinct stored PNGs** (100 MiB total), with additional per-address and abuse-prevention limits. Available capacity, delivery and retention are not guaranteed.
- Images may be removed for abuse or when a removal request is approved. Previously downloaded and cached copies cannot be recalled.

See the site's [public artwork and privacy information](https://orbprint.vercel.app/#hosting-privacy). Questions, abuse reports or removal requests: [hi@attafii.dev](mailto:hi@attafii.dev).

## Developer setup

Use **Node.js 24.x**:

```sh
npm ci
npm test
npm run build
```

The default build creates `dist-vector/`, without the optional Fancy Orb shader or its derivative assets. Deploy only the reviewed release artifact, not this source tree. Read the [launch runbook](LAUNCH.md) for protected preview setup and the [public launch procedure](docs/PUBLIC_LAUNCH.md) for the reviewed public deployment, security limits, and operator controls.

The live public pilot is distinct from authenticated staging and preview deployments. Its source repository remains private. Animated SVG playback in GitHub is experimental; static exports and links are recommended.

---

[Made by Attafi](https://attafii.dev/)
