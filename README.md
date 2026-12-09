# BajetBajetJe

A personal budget and ASB investment tracker. It uses React, Vite and Tailwind v4, has a dark theme, and its glass controls come from [Liquid Glass UI](https://liquidglass.onemorethink.dev) (MIT). The files in `src/components/liquid-glass/` are copied unchanged, so don't edit them. Your data lives in your own Google Sheet.

## Run locally

```powershell
npm install
npm run dev
```

## Connect your Google Sheet

1. Create a Google Sheet, then open **Extensions → Apps Script**. Paste in [`apps-script/Code.gs`](apps-script/Code.gs).
2. Open **Project Settings → Script properties** and add `TOKEN` with a long random value.
3. Choose **Deploy → New deployment → Web app**. Set *Execute as* to **Me** and *Who has access* to **Anyone**. Copy the `/exec` URL.
4. In the app, open **Settings → Google Sheets**, paste the URL and the token, then press **Connect**.

The `ASB` and `Settings` tabs are created on first use. Until you connect a sheet, data is saved in the browser on that device.

## Host on GitHub Pages

Push to `main`, then open **Settings → Pages → Source: GitHub Actions**. The workflow in `.github/workflows/deploy.yml` builds and deploys the site.
