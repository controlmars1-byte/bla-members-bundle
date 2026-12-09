const KEY = "lolnba.music.enabled.v1";

export function bindRaceMusic({ button, audio, storage, document, available = true }) {
  let preferred = false, active = false, visible = true;
  try { preferred = storage()?.getItem(KEY) === "1"; } catch {}
  const sync = () => {
    button.setAttribute("aria-pressed", String(preferred));
    button.textContent = preferred ? "♫ Music on" : "♫ Music off";
    if (!available || !preferred || !active || !visible) {
      audio.pause();
    } else {
      try { Promise.resolve(audio.play()).catch(() => {}); } catch {}
    }
  };
  audio.loop = true;
  audio.volume = .24;
  button.hidden = !available;
  button.addEventListener("click", () => {
    preferred = !preferred;
    try { storage()?.setItem(KEY, preferred ? "1" : "0"); } catch {}
    sync();
  });
  document.addEventListener("visibilitychange", () => {
    visible = !document.hidden;
    sync();
  });
  visible = !document.hidden;
  sync();
  return {
    start() { active = true; sync(); },
    stop() { active = false; sync(); },
  };
}
