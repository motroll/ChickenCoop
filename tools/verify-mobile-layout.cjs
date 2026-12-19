const assert = require('node:assert/strict');
const DESIGN = { w: 1280, h: 720 };
function layout(frameW, frameH, visibleW, visibleH) {
  const portrait = frameW < frameH;
  const designW = portrait ? DESIGN.h : DESIGN.w;
  const designH = portrait ? 1280 : DESIGN.h;
  const scale = Math.max(.25, Math.min((visibleW - 24) / designW, (visibleH - 24) / designH));
  return { portrait, scale, width: designW * scale, height: designH * scale };
}
const portrait = layout(375, 812, 720 * 375 / 812, 720);
const landscape = layout(812, 375, 720 * 812 / 375, 720);
assert.equal(portrait.portrait, true);
assert.ok(portrait.width <= 720 * 375 / 812 && portrait.height <= 720, JSON.stringify(portrait));
assert.ok(portrait.scale >= .4 && portrait.scale < .5, JSON.stringify(portrait));
assert.equal(landscape.portrait, false);
assert.ok(landscape.width <= 720 * 812 / 375 && landscape.height <= 720, JSON.stringify(landscape));
console.log(JSON.stringify({ portrait, landscape }, null, 2));
