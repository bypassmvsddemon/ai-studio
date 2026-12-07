# Studio — your own AI site

Chat (streaming), voice in and out, image generation, and saved chat history.
Built with Next.js (App Router) + a Postgres database (Neon). Hosted on Vercel.

## What each piece uses
| Feature | Provider | Cost |
|---|---|---|
| Chat | Groq (Llama 3.3 70B, 8B), Google Gemini, OpenRouter `:free` models | free tiers |
| Voice in | Groq Whisper (`whisper-large-v3-turbo`) | free tier |
| Voice out | Your browser's built-in speech | free |
| Images | Together FLUX.1-schnell-Free (with key) or Pollinations (no key) | free |
| History | Neon Postgres, tied to an anonymous cookie | free tier |

The site only shows chat providers whose API key you've set, so start with just `GROQ_API_KEY`.

## Run locally
```bash
npm install
cp .env.example .env.local     # fill in DATABASE_URL and GROQ_API_KEY at minimum
npm run dev                    # tables are created automatically on first request
```

## Publish (about 5 minutes)
1. Push this folder to a new GitHub repo.
2. On vercel.com, **Add New → Project**, import the repo. Framework is detected as Next.js.
3. In the project, **Storage → Create → Neon Postgres**. This sets `DATABASE_URL` for you.
4. **Settings → Environment Variables**: add `GROQ_API_KEY` (and optionally `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `TOGETHER_API_KEY`).
5. **Deploy**. You get a live `*.vercel.app` URL, and every `git push` redeploys.

Or from a terminal: `npm i -g vercel && vercel --prod`.

## Notes
- History is per browser (anonymous cookie). To let people sign in and keep chats across devices, add an auth provider and swap the cookie id for the user id in `lib/user.ts`.
- Free tiers have rate limits and providers change terms. If one stops working, edit `lib/providers.ts` or `app/api/image/route.ts`.
- Anyone with your URL can spend your free quota. Before sharing widely, add rate limiting or sign-in.
