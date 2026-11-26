# Signal — Personal News Intelligence

A responsive, preference-driven news dashboard designed for GitHub + Vercel.

## Features
- User-selectable topics, geographic focus, impact focus and optional keywords.
- Live article retrieval through the public GDELT DOC API (no API key required for this starter).
- Estimated personal-relevance score based on headline, available publisher description, recency and selected topics.
- One-sentence purpose statement explaining why the selected feed is being shown.
- Publisher/source links on every result.
- Automatic refresh every five minutes and manual refresh.
- Preferences saved in the browser's local storage.

## Important notes
- GDELT is a public news monitoring service. Coverage, language, freshness and availability vary.
- The score is a lightweight heuristic for potential personal relevance, not a factual impact assessment or prediction.
- The purpose statement describes the user's selected feed, not the verified consequences of an individual story.
- Headlines are supplied by the news provider. Signal displays publisher-provided description metadata where available. It does not generate or invent article summaries. If a publisher description cannot be retrieved, the app clearly says so and links to the original article.
- This version does not provide AI-generated full-text summaries, user accounts, cross-device preference sync, push notifications or editorial fact-checking. Publisher descriptions may be unavailable on some sites.

## Run locally
1. Install Node.js (LTS).
2. Download and extract this project.
3. Open a terminal in the extracted folder.
4. Run:
   ```bash
   npm install
   npx vercel dev
   ```
5. Open the local URL shown by Vercel.

The API route is a Vercel serverless function, so opening `index.html` directly as a file will not load live news.

## Publish to GitHub
1. Create a new **public or private** GitHub repository.
2. Upload the contents of this extracted folder (upload the files and folders, not the ZIP itself).
3. Ensure `index.html`, `app.js`, `styles.css`, `package.json`, `vercel.json`, and the `api` folder are at the repository root.

## Deploy to Vercel
1. Sign in to Vercel and choose **Add New → Project**.
2. Import the GitHub repository.
3. Framework preset: **Other**.
4. Build command: leave blank.
5. Output directory: leave blank (or use `.` if prompted).
6. Deploy. Vercel will serve the static files and the `/api/news` serverless function.

## Customisation
Edit the topic labels and their query mappings in `index.html`, `app.js` and `api/news.js`. Keep the API function in `/api/news.js` so Vercel recognises it.

## Troubleshooting
- If news does not load locally, use `npx vercel dev` rather than opening the HTML file directly.
- If the provider returns an error or no results, retry or broaden the selected topics/region.
- If the Vercel deployment fails, check that the `api` folder is at the repository root and the project is imported with the correct root directory.
