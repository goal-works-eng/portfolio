# Contributing

Bug reports, fixes and small improvements are welcome.

## Before you start

- **Found a bug?** [Open an issue](https://github.com/goal-works-eng/portfolio/issues/new/choose) with the page, your browser and the steps to reproduce it.
- **Planning a larger change?** Open an issue first, so we can agree on it before you spend time on it.
- **Making your own portfolio?** You don't need a pull request. See [Use it for your own portfolio](../README.md#use-it-for-your-own-portfolio).

The text in `js/data.js`, the résumé and the images in `assets/` are my personal content, so please leave them as they are, apart from typo fixes.

## Set up

You need Node.js 22 or later, and Chrome, Chromium or Edge for the page tests.

```
npm ci
```

There's no build step: open `index.html` in a browser. The chat and AI samples use their offline modes, so you don't need an API key. To run the AI endpoints as well, see [Run locally](../README.md#run-locally).

## Make a change

1. Create a branch from `main`.
2. Keep to the existing style: plain HTML, CSS and JavaScript, with no framework or build step. Please ask before adding a dependency.
3. Run both test suites:

   ```
   npm test
   npm run test:pages
   ```

   The page tests open every page at phone and desktop widths and check for script errors, sideways scrolling and accessibility problems.
4. Open a pull request that says what changed and why. Add a screenshot if it changes how a page looks.

GitHub runs the same tests on every pull request.

## Security

Never put an API key in an issue, a commit or a screenshot. If you find a security problem, don't open a public issue; use the contact details on the [live site](https://portfolio.goal-works.workers.dev/#contact) instead.
