# Google sign-in and Google Docs: one-time setup (about 15 minutes, you do it once)

After this, your users do nothing to install. They open your site, click Sign in with Google, and choose a document.
Everything uses the lightest Google permission ("drive.file": only the documents a person chooses). It does not need Google's app verification and it is not listed anywhere.

## 1. Create the Google Cloud project
1. Go to https://console.cloud.google.com and sign in with the Google account that should own this.
2. Create a new project called "Content Quality Checker".
3. On the project's Dashboard, find "Project number" (a long number). You need it in step 6.

## 2. Turn on two APIs
APIs & Services > Library. Search for and enable:
- Google Docs API
- Google Picker API

## 3. Set up the consent screen
APIs & Services > OAuth consent screen (it may be called Google Auth Platform).
1. App name: Content Quality Checker. Support email: yours. User type / Audience: External.
2. Add these permissions (scopes): `openid`, `email`, `profile` and `https://www.googleapis.com/auth/drive.file`. All four are "non-sensitive".
3. Publish the app (move it from "Testing" to "In production"). With only non-sensitive scopes Google normally does not ask for a review. If Google does ask, send me the message.

## 4. Create the sign-in key (OAuth client)
APIs & Services > Credentials > Create credentials > OAuth client ID > Web application.
Under "Authorized JavaScript origins" add your site address, for example `https://your-site.netlify.app` (add your own domain too if you use one). No redirect address is needed. Copy the Client ID.

## 5. Create the Picker key
Credentials > Create credentials > API key. Click the new key and set:
- Application restrictions: Websites, add `https://your-site.netlify.app/*`
- API restrictions: Restrict key, choose Google Picker API
Copy the key.

## 6. Add the settings in Netlify
Site configuration > Environment variables:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | the Client ID from step 4 |
| `GOOGLE_API_KEY` | the key from step 5 |
| `GOOGLE_APP_ID` | the Project number from step 1 |

Optional:

| Name | What it does | Default |
|---|---|---|
| `DAILY_CHECKS` | full checks per person per day | 6 |
| `DAILY_FIXES` | AI "Do it for me" rewrites per person per day | 25 |
| `GLOBAL_DAILY_CHECKS` | checks per day for everyone together, so the free AI allowance cannot run out | 40 |
| `GLOBAL_DAILY_FIXES` | AI rewrites per day for everyone together | 150 |
| `ALLOWED_DOMAINS` | only these e-mail domains may sign in, for example `yourcompany.com` | anyone |
| `UNLIMITED_EMAILS` | e-mail addresses with no daily limit (yours), separated by commas | none |
| `ADDON_KEY` | only if you still use the old Apps Script add-on: a long random password, also put in `Code.gs` | none |

Then redeploy. The left panel of your tool now shows "Sign in with Google".

## How your users use it
1. Open your site and click Sign in with Google.
2. Click Connect to Google Docs, or paste a Google Doc link into the Page URL tab. The first time for each document, Google asks them to choose it. That is the permission step.
3. Read the results. Do it for me changes the real document. It shows up in the open document straight away, and File > Version history can go back.

## How it saves your free AI credits
- Each person has a daily limit, and there is a daily limit for everyone together.
- A check on text that has not changed is answered from a 24 hour memory and costs nothing.
- Grammar and spelling fixes from LanguageTool are applied directly, with no AI call.
- Failed or refused requests are not counted.
- If you have not set `GOOGLE_CLIENT_ID`, nothing is checked or limited, as before.
