import "@fontsource-variable/newsreader";
import "./style.css";
import { CAMERA_HELP, CameraError } from "./ar/camera-errors";
import { ImageTracker, type Anchor } from "./ar/image-tracker";
import { WORLDS } from "./lib/worlds";
import { fetchWithProgress, loadWorld } from "./scene/assets";
import { Portal } from "./scene/portal";
import { Stage, hasWebGL } from "./scene/stage";
import { watchNetlifyBadge } from "./ui/badge";
import { $, isHandheld, show } from "./ui/dom";
import { renderQr } from "./ui/qr";

watchNetlifyBadge();

// ---------- intro ----------

const cards = document.querySelector<HTMLElement>(".cards")!;
WORLDS.forEach((world, i) => {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "card";
  button.innerHTML = `
    <img src="/targets/${world.id}.jpg" alt="${world.title}: ${world.note}" loading="lazy" width="1500" height="1000" />
    <span class="card-caption"><span class="card-title">${world.title}</span><span class="card-no">No. ${i + 1}</span></span>`;
  button.addEventListener("click", () => openViewer(i));
  cards.append(button);
});

if (!isHandheld()) {
  $("handoff").hidden = false;
  renderQr($("qr"), location.href);
}

// ---------- full-screen postcard, for scanning off another screen ----------

let viewerIndex = 0;
function openViewer(i: number) {
  viewerIndex = (i + WORLDS.length) % WORLDS.length;
  const world = WORLDS[viewerIndex]!;
  const img = $<HTMLImageElement>("viewer-img");
  img.src = `/targets/${world.id}.jpg`;
  img.alt = world.title;
  show("viewer");
}
$("viewer-prev").addEventListener("click", () => openViewer(viewerIndex - 1));
$("viewer-next").addEventListener("click", () => openViewer(viewerIndex + 1));
$("viewer-close").addEventListener("click", () => show("intro"));
$("viewer-img").addEventListener("click", () => document.fullscreenElement ? document.exitFullscreen() : $("viewer").requestFullscreen?.());
addEventListener("keydown", (e) => {
  if ($("viewer").hidden) return;
  if (e.key === "ArrowLeft") openViewer(viewerIndex - 1);
  if (e.key === "ArrowRight") openViewer(viewerIndex + 1);
  if (e.key === "Escape") show("intro");
});

// ---------- AR session ----------

function setProgress(label: string, fraction: number) {
  $("loading-label").textContent = label;
  $("loading-bar").style.width = `${Math.round(fraction * 100)}%`;
}

function showError(title: string, body: string) {
  $("error-title").textContent = title;
  $("error-body").textContent = body;
  show("error");
}

let session: { stop: () => void } | null = null;

async function startSession() {
  if (!hasWebGL()) {
    showError("WebGL isn't available", "This browser can't draw 3D graphics. Try an up-to-date Chrome or Safari.");
    return;
  }
  show("loading");
  setProgress("Opening the camera…", 0.02);

  const stageEl = $("stage");
  let tracker: ImageTracker | null = null;
  let stage: Stage | null = null;
  try {
    const targetsPromise = fetchWithProgress("/targets/targets.mind", (f) =>
      setProgress("Loading tracking data…", 0.1 + 0.6 * (f ?? 0.5)),
    );
    // Ask for the camera straight away so the permission prompt isn't
    // waiting behind a download.
    tracker = new ImageTracker({
      container: stageEl,
      filterMinCF: 0.0005,
      filterBeta: 0.003,
      warmupTolerance: 4,
      missTolerance: 6,
      onFound: (a) => onFound(a),
      onLost: (a) => onLost(a),
    });
    await tracker.openCamera();
    const targets = await targetsPromise;

    setProgress("Starting the tracker…", 0.75);
    stage = new Stage(stageEl);
    const portals = WORLDS.map((w, i) => new Portal(w, i));
    for (const [i, portal] of portals.entries()) {
      const anchor = tracker.addAnchor(i);
      anchor.group.add(portal.root);
      stage.scene.add(anchor.group);
    }
    await tracker.start(targets);
    setProgress("Ready", 1);
    show("ar");

    // ----- state -----
    let current: Portal | null = null;
    let night = 0;
    let nightTarget = 0;
    let lostTimer = 0;
    let tapHintShown = false;
    const s = stage;
    const t = tracker;

    const attach = (portal: Portal) => {
      loadWorld(portal.world, s.maxAnisotropy).then((assets) => {
        if (!portal.isReady) portal.setAssets(assets.panorama, assets.card, assets.props);
        if (current === portal) {
          s.useEnvironment(assets.panorama, 1 - 0.8 * night);
          $("wait-hint").hidden = true;
        }
      });
    };

    function onFound(anchor: Anchor) {
      const portal = portals[anchor.targetIndex]!;
      clearTimeout(lostTimer);
      current = portal;
      $("scan").hidden = true;
      $("found").hidden = false;
      $("found-title").textContent = portal.world.title;
      $("found-note").textContent = portal.world.note;
      $("found-credit").textContent = `Panorama by ${portal.world.author} · Poly Haven`;
      $("wait-hint").hidden = portal.isReady;
      if (!tapHintShown) {
        tapHintShown = true;
        setTimeout(() => ($("tap-hint").hidden = !$("wait-hint").hidden), 1400);
        setTimeout(() => ($("tap-hint").hidden = true), 5200);
      }
      attach(portal);
      portal.open();
    }

    function onLost(anchor: Anchor) {
      const portal = portals[anchor.targetIndex]!;
      // Brief dropouts happen when the phone moves fast; don't flash the UI for them.
      lostTimer = window.setTimeout(() => {
        if (current !== portal) return;
        current = null;
        portal.close();
        $("found").hidden = true;
        $("wait-hint").hidden = true;
        $("scan").hidden = false;
      }, 500);
    }

    const toggleNight = () => {
      nightTarget = nightTarget > 0.5 ? 0 : 1;
      $("night").setAttribute("aria-pressed", String(nightTarget === 1));
      $("night").textContent = nightTarget === 1 ? "Day" : "Night";
      $("tap-hint").hidden = true;
    };
    $("night").onclick = (e) => {
      e.stopPropagation();
      toggleNight();
    };
    stageEl.onclick = () => current && toggleNight();

    // Preload the rest in the background, one at a time.
    (async () => {
      for (const w of WORLDS) await loadWorld(w, s.maxAnisotropy).catch(() => undefined);
    })();

    s.start((dt, time) => {
      night += (nightTarget - night) * Math.min(1, dt * 2.2);
      const eye = s.cameraWorld(t.camera);
      for (const p of portals) {
        if (p.root.parent?.visible) p.update(dt, time, night, eye, s.drawingHeight);
      }
      if (current?.isReady) s.scene.environmentIntensity = 1 - 0.8 * night;
    }, t.camera);

    session = {
      stop: () => {
        s.stop();
        t.stop();
        s.renderer.dispose();
        s.renderer.domElement.remove();
        t.video.remove();
      },
    };
  } catch (err) {
    stage?.stop();
    stage?.renderer.domElement.remove();
    tracker?.stop();
    tracker?.video.remove();
    if (err instanceof CameraError) {
      const help = CAMERA_HELP[err.problem];
      showError(help.title, help.body);
    } else {
      console.error(err);
      showError("Something went wrong", err instanceof Error ? err.message : String(err));
    }
  }
}

function endSession() {
  session?.stop();
  session = null;
  $("found").hidden = true;
  $("scan").hidden = false;
  show("intro");
}

$("start").addEventListener("click", () => void startSession());
$("error-retry").addEventListener("click", () => void startSession());
$("close").addEventListener("click", endSession);
