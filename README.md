# MT Flix — Browser-Based FFmpeg.wasm HLS Studio (`mtflix-ffmpeg`)

`mtflix-ffmpeg` হলো কোনো Node.js সার্ভার, VPS, Cloud Run বা Cloudflare Worker ছাড়াই সম্পূর্ণ ব্রাউজারের ভেতরে **FFmpeg.wasm** ব্যবহার করে লোকাল MP4 ভিডিওকে **HLS (`master.m3u8`, `360p`, `480p`, `720p`) ও থাম্বনেইলে** রূপান্তর করার একটি প্রোডাকশন-রেডি GitHub Pages রিপোজিটরি।

এটি **Single-Thread FFmpeg Core (`@ffmpeg/core@0.12.10`)** ও Web Worker ব্যবহার করে, তাই `SharedArrayBuffer` বা COOP/COEP সার্ভার হেডার ছাড়াই **GitHub Pages** এবং **MT Flix Blogger XML**-এ সরাসরি কাজ করে।

---

## ১. প্রোজেক্ট ডাউনলোড করার নিয়ম (How to Download)

1. আপনার কম্পিউটারে পুরো `mtflix-ffmpeg` ফোল্ডারটি ডাউনলোড বা কপি করুন।
2. নিশ্চিত করুন ফোল্ডারের ভেতরে নিচের মূল ফাইলগুলো আছে:
   - `index.html`
   - `styles.css`
   - `config.js`
   - `app.js`
   - `blogger-integration.js`
   - `ffmpeg.js`, `814.ffmpeg.js`, `ffmpeg.worker.js`, `ffmpeg-util.js`
   - `ffmpeg-core.js`, `ffmpeg-core.esm.js`, `ffmpeg-core.wasm` (~30.7 MB)
   - `vendor/jszip.min.js`, `vendor/hls.min.js`
   - `.github/workflows/deploy-pages.yml`
   - `scripts/prepare-ffmpeg.mjs`, `scripts/verify-build.mjs`
3. আপনি চাইলে যেকোনো সময় অফিসিয়াল npm প্যাকেজ থেকে রিয়েল FFmpeg ফাইলগুলো পুনরায় তৈরি ও যাচাই করতে পারেন:
   ```bash
   npm install
   npm run build
   ```

---

## ২. GitHub-এ ফাইল আপলোড করার নিয়ম (Upload to GitHub)

1. [GitHub](https://github.com)-এ লগইন করে **`mtflix-ffmpeg`** নামে একটি নতুন Public রিপোজিটরি তৈরি করুন।
2. আপনার কম্পিউটারের টার্মিনালে `mtflix-ffmpeg` ফোল্ডারের ভেতর গিয়ে নিচের কমান্ডগুলো চালান:
   ```bash
   git init
   git add .
   git commit -m "Initial MT Flix FFmpeg.wasm GitHub Pages setup"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/mtflix-ffmpeg.git
   git push -u origin main
   ```
   *(নোট: `ffmpeg-core.wasm` প্রায় ৩১ MB হওয়ায় এটি GitHub-এর ১০০ MB ফাইল লিমিটের ভেতরেই থাকে এবং সরাসরি পুশ হবে।)*

---

## ৩. GitHub Pages চালু করার নিয়ম (Enable GitHub Pages)

এই রিপোজিটরিতে দুটি পদ্ধতিতেই GitHub Pages কাজ করে:

### পদ্ধতি ক (সুপারিশকৃত): GitHub Actions Workflow
1. GitHub রিপোজিটরির **Settings → Pages** এ যান।
2. **Build and deployment → Source** থেকে **GitHub Actions** সিলেক্ট করুন।
3. `main` ব্রাঞ্চে কোড পুশ করার সাথে সাথেই `.github/workflows/deploy-pages.yml` অটোমেটিক `npm ci` এবং `npm run build` চালিয়ে সমস্ত `.wasm` ও `.js` ফাইল যাচাই করে পাবলিশ করবে।

### পদ্ধতি খ: Direct Branch Deploy
1. **Settings → Pages → Source** থেকে **Deploy from a branch** বেছে নিন।
2. Branch হিসেবে `main` এবং Folder হিসেবে `/ (root)` সিলেক্ট করে **Save** করুন।

---

## ৪. FFmpeg Core ফাইল যাচাই করার নিয়ম (Verify Core Files)

1. স্থানীয়ভাবে যাচাই করতে টার্মিনালে চালান:
   ```bash
   npm run verify
   ```
   এটি `ffmpeg-core.wasm`-এর WebAssembly ম্যাজিক হেডার (`0x0061736d`) এবং সবকটি JS ফাইলের সাইজ চেক করবে।
2. লাইভ হওয়ার পর ব্রাউজারে নিচের লিংকগুলো খুলে চেক করুন কোনো `404` আসে কি না:
   - `https://YOUR_USERNAME.github.io/mtflix-ffmpeg/ffmpeg.js`
   - `https://YOUR_USERNAME.github.io/mtflix-ffmpeg/ffmpeg.worker.js`
   - `https://YOUR_USERNAME.github.io/mtflix-ffmpeg/ffmpeg-core.wasm`

---

## ৫. GitHub Pages URL পাওয়ার নিয়ম

GitHub Actions ডিপ্লয়মেন্ট শেষ হওয়ার পর **Settings → Pages** পাতায় অথবা **Actions → Deploy MT Flix FFmpeg.wasm to GitHub Pages** লগে আপনার লাইভ URL দেখতে পাবেন:
```text
https://YOUR_USERNAME.github.io/mtflix-ffmpeg/
```

---

## ৬. MT Flix Blogger XML-এর সাথে সংযুক্ত করার নিয়ম

আপনার existing MT Flix সাইটের ডিজাইন, প্লেয়ার, লগইন, অ্যাড বা কমেন্ট পরিবর্তন না করেই শুধুমাত্র অ্যাডমিন প্যানেলে `blogger-integration.js` যুক্ত করুন:

1. আপনার **MT Flix Blogger XML** খুলে শুধুমাত্র **Admin Panel** সেকশনের ভেতরে `examples/blogger-admin-snippet.html` কোডটি বসান।
2. `YOUR_USERNAME` পরিবর্তন করে আপনার নিজের GitHub ইউজারনেম দিন:
   ```html
   <script src='https://YOUR_USERNAME.github.io/mtflix-ffmpeg/blogger-integration.js'></script>
   ```
3. এই লাইব্রেরিটি Blogger অ্যাডমিন প্যানেলে নিচের ফাংশনগুলো দেয়:
   - `MTFlixFFmpeg.init({ baseUrl, onStatus, onLog })` — GitHub Pages থেকে ক্রস-অরিজিন সেফ Web Worker ও WASM লোড করে।
   - `MTFlixFFmpeg.checkEnvironment(file)` — ব্রাউজার মেমোরি ও ফাইল সাইজ যাচাই করে।
   - `MTFlixFFmpeg.processVideo(file, { qualities, onProgress, onLog })` — `360p`, `480p`, `720p` HLS ও থাম্বনেইল তৈরি করে।
   - `MTFlixFFmpeg.cancel()` — তাৎক্ষণিক Web Worker বন্ধ করে এবং মেমোরি পরিষ্কার করে।
   - `MTFlixFFmpeg.generateMasterPlaylist(variants)` — `master.m3u8` তৈরি করে।

### নিরাপত্তা ও স্টোরেজ (Cloudflare R2 ও Firebase RTDB)
- **Cloudflare R2:** ব্রাউজার কোডে বা Blogger XML-এ কখনোই R2 Secret Key রাখবেন না। সরাসরি ব্রাউজার থেকে R2-তে আপলোডের জন্য একটি বিশ্বস্ত অথরাইজড সার্ভিস থেকে স্বল্পমেয়াদি (short-lived), সীমাবদ্ধ **Pre-Signed PUT URL** নিয়ে `examples/storage-firebase-r2.js` ব্যবহার করুন। অ্যাডমিন স্পষ্টভাবে অনুমোদন (Approve) না করা পর্যন্ত অটোমেটিক কোনো ফাইল আপলোড হবে না।
- **Firebase Realtime Database:** শুধুমাত্র লগইন করা অ্যাডমিনের **Firebase Auth ID Token** ও RTDB Security Rules দিয়েই মেটাডাটা ও `master.m3u8` লিংক সেভ করুন।

---

## ৭. ভিডিও কনভার্সন টেস্ট করার নিয়ম

1. আপনার GitHub Pages লিংক `https://YOUR_USERNAME.github.io/mtflix-ffmpeg/` ব্রাউজারে খুলুন।
2. **Initialize FFmpeg.wasm** বাটনে ক্লিক করে ~31 MB কোর লোড হওয়া পর্যন্ত অপেক্ষা করুন।
3. একটি ছোট (১০–৫০ MB) লোকাল `.mp4` ভিডিও ফাইল সিলেক্ট করুন।
4. সোর্স রেজুলেশন অনুযায়ী চালু হওয়া কোয়ালিটি (`360p`, `480p`, `720p`) দেখে **Convert to HLS + Thumbnails** চাপুন।
5. কনভার্সন শেষে থাম্বনেইল, `master.m3u8` প্রিভিউ এবং **HLS.js প্লেয়ারে** ভিডিও চালিয়ে দেখুন, তারপর **Download HLS Package (.zip)** দিয়ে ডাউনলোড করুন।

---

## ৮. সমস্যা ও এরর সমাধান (Troubleshooting)

- **বড় ভিডিওতে ব্রাউজার ক্র্যাশ বা Out of Memory এরর:**
  ব্রাউজারের WebAssembly (32-bit) ২ GB-র বেশি মেমোরি একসাথে ব্যবহার করতে পারে না। তাই ফাইল **২৫০ MB-র নিচে** রাখুন এবং মোবাইল বা কম RAM-এর ডিভাইসে কেবল `360p` বা `480p` সিলেক্ট করুন।
- **Google Drive লিংক কাজ করছে না কেন?**
  Google Drive লিংকগুলোতে CORS হেডার ও অথরাইজেশন ব্লক থাকে, তাই কোনো সার্ভার ছাড়া ব্রাউজার সরাসরি বড় Drive ফাইল ফেচ করে FFmpeg.wasm-এ প্রসেস করতে পারে না। ডিভাইস থেকে **লোকাল MP4** ফাইল ব্যবহার করুন।
- **Blogger থেকে Cross-Origin Worker এরর এলে:**
  নিশ্চিত করুন `blogger-integration.js`-এ আপনার সম্পূর্ণ `https://YOUR_USERNAME.github.io/mtflix-ffmpeg` `baseUrl` দেওয়া আছে এবং সবকটি ফাইল (`ffmpeg.worker.js`, `ffmpeg-core.esm.js`, `ffmpeg-core.wasm`) GitHub Pages-এ আপলোড হয়েছে।
- **প্রসেসিং ধীরগতি মনে হলে:**
  Single-thread FFmpeg.wasm CPU-র একটি থ্রেডে এনকোড করে (GitHub Pages ও Blogger-এর সীমাবদ্ধতার কারণে)। প্রোডাকশনে দ্রুত এনকোডিংয়ের জন্য ছোট ক্লিপ বা কেবল `360p` + `480p` ব্যবহার করুন এবং অপ্রয়োজনীয় ব্রাউজার ট্যাব বন্ধ রাখুন।
