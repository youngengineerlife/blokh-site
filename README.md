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

## Controls

| | Phone | Trackpad | Mouse |
|---|---|---|---|
| Forward, back | Swipe down, up | Slide two fingers down, up | Drag |
| Rise, descend | Swipe right, left | Slide two fingers right, left | Wheel |
| Zoom to a spot | Spread, pinch | Spread, pinch | Ctrl + wheel |
| Look around | Hold, then drag | Click and hold, then drag | Hold, then drag, or right-drag |
| Select | Tap | Click | Click |

`SIDEWAYS` in the input section of `src/main.js` decides what a sideways swipe does: `'height'` or `'move'`.

## Placing models: the Field editor

Open **http://localhost:5173/blokhadm** while `npm run dev` is running.

- **Add a GLB** picks files from your computer, or drop them on the map.
- Drag a model to move it. Arrow keys nudge it 1 m, Shift+arrow 10 m, Delete removes it.
- The panel on the right sets size, turn, which side rests on the ground, and the details visitors read.
- The ground levels itself under every model, so its lowest side always sits exactly on the surface.
- **Save** writes `public/scene.json` and `public/models/`. Then commit and push to put it live.

The same page exists on the live site at `/blokhadm/`. Nothing links to it, and it opens only with a GitHub
token for this repository (fine-grained, Contents: Read and write). Saving there commits for you, so run
`git pull` before you next work locally. The repository name is set at the top of `src/storage.js`.

## Project layout

```
blokh-site/
├── index.html            the public page
├── blokhadm/index.html   the editor page
├── public/
│   ├── scene.json        every placed model: position, size, turn, details
│   └── models/           the .glb files
├── src/
│   ├── main.js           the environment: materials, weather, camera, inspection, KOBLIVRA, Libretto
│   ├── terrain.js        the land and its regions, and the level ground under each model (shared)
│   ├── models.js         loading GLB files (shared)
│   ├── admin.js          the editor
│   ├── storage.js        where the editor saves
│   └── style.css, admin.css
└── vite.config.js        build settings, and saving from the editor during npm run dev
```

## How the ground is made

- `src/ground.js`: the surface. Scanned rock, soil and snow (`public/textures/`), tinted to the palette and mixed with noise.
  In the maps a value of 0.5 means "exactly the palette colour", so colours are changed in the code, not in the images.
- `src/shade.js`: the sharp and wide sun shadows, and the corner shading.
- `src/land.js`: builds the drawn land in a background worker, out to 2.8 km. `src/quality.js`: the quality levels.

## Snow, rain and stones

- Snow piles up while it falls and stops at `SNOWMAX` (0.55 m, `src/main.js`); it melts into puddles. Rain fills hollows in about
  80 seconds and they dry again. The Environment panel shows the current depth. `src/cover.js` decides what stays dry: it looks at
  the scene from straight above, so nothing lands under a roof.
- `src/mirror.js`: reflections in water (High and Max). `src/stones.js`: boulders. Grass thickness per level: `GRASS` in `src/main.js`.
- Scans come in 512, 1024 and 2048 px (`src/scan.js` unpacks them). 2048 is used on Max only. From 1024 up they carry height,
  which gives cracks real depth close by.

## Night

The moon rises as the sun sets and crosses low over the hills (`moonV` in `src/main.js`), lights the land and throws shadows.
`NIGHT` holds the night colours; `si` is the strength of the moonlight and `hi` that of the night sky.

## How the sky is made

`src/clouds.js` traces a real 3D cloud layer (620 to 1080 m up) into one round picture of the whole sky, a slice per frame,
and fades each finished picture over the last. It needs no downloads. A second small picture is the shadow the clouds throw
on the land; `lit(material)` makes a material receive it. `src/shade.js` holds the low valley haze and the light rays
(High and Max only). For each weather in `WX` (`src/main.js`): `cov` is cloud cover, `gloom` how dark the undersides are,
`low` how thick the valley haze is, `veil` how much the air hides the clouds. Cloud sharpness per level is in `src/quality.js`.

## What loads when

- **Ground scans** are fetched only when ground that uses them is within 600 m. The 512 px version comes first (0.6 MB for
  all five), the 1024 px version (2.8 MB) follows on High and Max. Visitors with data saver on stay on the small ones.
- **Models** within 600 m load whichever way the visitor looks. Further ones load once they are in view.
- **Land, stones and grass** outside the view are not drawn.
- **Quality** (Low, Medium, High, Max) adjusts itself every few seconds to how smoothly the site runs. It can be set by hand
  under Environment, which also shows the frame rate. The choice is remembered on that device.

The scans are CC0, free for commercial use, no credit required: `sandstone_cracks`, `forrest_ground_03`, `mossy_rock` and
`aerial_grass_rock` from Poly Haven, `Snow003` from ambientCG.

## Keeping models light

Visitors download every model, so aim for a few MB each. To shrink one before adding it:

```bash
npx @gltf-transform/cli optimize in.glb out.glb --compress draco --texture-compress webp
```
