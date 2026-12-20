# BLOKH.SYSTEMS — environment (sample build)

A real-time 3D landscape built with three.js and Vite. All terrain, regions, materials and
weather are generated in code, so there are no image or model files to download yet.

## What you need (Ubuntu on WSL2)

| Tool | Why | Install |
|---|---|---|
| WSL2 + Ubuntu | Linux environment on Windows | `wsl --install -d Ubuntu` (in Windows PowerShell) |
| Node.js 22 LTS (via nvm) | Runs Vite and npm | see step 1 below |
| git | Version control | `sudo apt install -y git` |
| unzip | Extract this project | `sudo apt install -y unzip` |
| VS Code + "WSL" extension (optional) | Edit the files inside WSL | `code .` from the project folder |

npm installs the project's own libraries for you:

- `three` **0.160.0**: the 3D engine. It's pinned exactly because the custom shaders hook into
  this version's shader code. Don't upgrade it without testing.
- `vite`: the dev server and build tool.

## 1. Install Node.js (once)

```bash
sudo apt update && sudo apt install -y curl git unzip
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.bashrc
nvm install 22
node -v   # should print v22.x
```

## 2. Get the project running

Keep the project inside the Linux file system (for example `~/projects`), **not** under `/mnt/c/...`.
File watching and installs are much slower on the Windows drive.

```bash
mkdir -p ~/projects && cd ~/projects
cp /mnt/c/Users/<you>/Downloads/blokh-site.zip .   # wherever you saved it
unzip blokh-site.zip && cd blokh-site
npm install
npm run dev
```

Open **http://localhost:5173** in your Windows browser (Chrome or Edge). WSL2 forwards localhost
to Windows automatically. Edits to files reload the page straight away.

If the page is slow or black, make sure hardware acceleration is on in the browser
(Chrome: Settings → System → "Use graphics acceleration when available").

## 3. Build for the web

```bash
npm run build     # outputs static files to dist/
npm run preview   # serves dist/ at http://localhost:4173 to check the build
```

`dist/` is plain static files (about 160 KB gzipped). It can be hosted anywhere: Vercel, Netlify,
Cloudflare Pages, or any web server.

## Project layout

```
blokh-site/
├── index.html        page markup and interface (header, panels, index, Libretto, controls)
├── src/
│   ├── main.js       the whole environment: territories, terrain, materials, weather,
│   │                 camera, inspection, KOBLIVRA, Libretto
│   └── style.css     interface styles (palette: Paper, Ink, Graphite, Oxblood)
├── public/           put static assets here later (models, scans); served from /
├── vite.config.js
└── package.json
```

## Where things are in `src/main.js`

Search for these comment headings:

- `content (sample)`: project names, descriptions and specs (`INFO`)
- `territories`: region layout (`SEEDS`), region heights (`hField`, `hSteppe`, `hMount`, `hSalt`, Cleft trench)
- `ground shader`: per-region colours from the palette and the GPU noise detail
- `addSite(...)`: where each object or building is placed (x, z in metres; the world wraps every 3200 m)
- `environment`: time-of-day palette (`KF`) and weather states (`WX`)
- `crossing between the worlds`: the fade to KOBLIVRA

## Later: adding real 3D assets

- Export from Rhino as `.glb` (File → Export → glTF Binary).
- Optimise it: `npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp`
- Put the file in `public/models/` and load it with three.js `GLTFLoader` (add it with
  `import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'`).

## Suggested first steps

```bash
git init && git add . && git commit -m "BLOKH environment sample"
```

Then split `main.js` into modules (terrain, materials, weather, ui) as the project grows.
