# pungyman.github.io

Personal academic website. Plain HTML and CSS: no build step, no framework, no Jekyll (`.nojekyll`).

## Files

- `index.html`: all page content, one commented block per section (About, Research, Work at Motilal Oswal, Internships).
- `assets/css/style.css`: styling. Colors are CSS variables at the top; dark mode is automatic.
- `assets/img/profile.jpg`: portrait (640×800).
- `cv.pdf`: copied from `resume/variants/shaanil_resume_masters.pdf`.

## Preview locally

```bash
python3 -m http.server 4000
```

Then open http://localhost:4000.

## Deploy

GitHub Pages serves this repo at https://pungyman.github.io once it is pushed to
`github.com/pungyman/pungyman.github.io` (Settings → Pages → Deploy from branch → `main`, `/ (root)`).
Every push to `main` redeploys within a minute or two.

## Updating

- **New paper:** copy an existing `<article class="pub">` in `index.html` and edit it. Add a one-line summary in `.blurb`.
- **New CV:** rebuild the resume, then `cp ../resume/variants/shaanil_resume_masters.pdf cv.pdf`.
- **Last updated:** bump the date in the footer.

## Later

- "What I'm reading / building on" section: Müller et al., *Transformers Can Do Bayesian Inference*; TabPFN v2; drift-resilient PFN; TabDPT; working notes or a blog post.
- Blog post on weight-space programming, once the experiments are done.
- A blog post for each Motilal Oswal project, with good visual artwork.
- A blog post on the current tabular foundation model work.
