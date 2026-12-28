import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { CHARACTERS } from "../shared/characters.js";
import { courtKartStyle, rearJerseyStrokes } from "../graphics/kart-style.js";

test("each existing character keeps a distinct stable kart paint and jersey", () => {
  const styles = CHARACTERS.map(courtKartStyle);
  assert.equal(new Set(styles.map((s) => s.key)).size, 13);
  for (let i = 0; i < CHARACTERS.length; i++) {
    assert.equal(styles[i].paint, CHARACTERS[i].accent);
    assert.equal(styles[i].jersey, CHARACTERS[i].number);
  }
  assert.deepEqual(courtKartStyle({ accent: "bogus", number: 101 }), courtKartStyle());
  assert.equal(courtKartStyle({ accent: "#ABCDEF" }).paint, "#abcdef");
});

test("rear jersey digits fit the plate and read left to right from the chase camera", () => {
  for (let i = 0; i < 100; i++) {
    const strokes = rearJerseyStrokes(i);
    assert.ok(strokes.length > 0);
    for (const [x, y, w, h] of strokes) {
      assert.ok(Math.abs(x) + w / 2 < 0.169, `width for ${i}`);
      assert.ok(Math.abs(y) + h / 2 < 0.117, `height for ${i}`);
    }
  }
  const twelve = rearJerseyStrokes(12);
  assert.ok(twelve.slice(0, 2).every(([x]) => x > 0));
  assert.ok(twelve.slice(2).every(([x]) => x < 0));
});

// The playable game gets Three r170 from its existing pinned browser import map.
// To run this browser-independent geometry regression, provide that exact module:
// LOLNBA_THREE_MODULE=/path/to/three-r170.mjs npm test
const threeFile = process.env.LOLNBA_THREE_MODULE;
test("real Three r170: one kart mesh, reused geometry, stable pivot and small bounds",
  { skip: !threeFile && "set LOLNBA_THREE_MODULE to the existing pinned Three artifact" },
  async () => {
    const source = `export function resolve(s,c,next){if(s==="three")return {url:${JSON.stringify(pathToFileURL(threeFile).href)},shortCircuit:true};return next(s,c)}`;
    register("data:text/javascript," + encodeURIComponent(source));
    const { REVISION } = await import("three");
    assert.equal(REVISION, "170");
    const { buildHead } = await import("../heads.js");
    const materials = new Set();
    for (const ch of CHARACTERS) {
      const rig = buildHead(ch);
      const kart = rig.getObjectByName("court-kart");
      const copy = buildHead(ch).getObjectByName("court-kart");
      assert.ok(kart.isMesh);
      assert.equal(kart.children.length, 0);
      assert.equal(rig.children.filter((o) => o.name === "court-kart").length, 1);
      assert.equal(kart.geometry, copy.geometry);
      assert.equal(kart.material, copy.material);
      materials.add(kart.material);
      assert.equal(rig.userData.headY, ch.feature === "tall-head" ? 2.35 : 2);
      assert.ok(kart.geometry.attributes.position.count / 3 < 2100);
      const { min, max } = kart.geometry.boundingBox;
      assert.ok(min.y > 0 && max.y < 1);
      assert.ok(min.x > -0.9 && max.x < 0.9);
      assert.ok(min.z > -1.3 && max.z < 1.2);
    }
    assert.equal(materials.size, 1);
  }
);
