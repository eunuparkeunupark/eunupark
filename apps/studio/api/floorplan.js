'use strict';
// Vercel serverless function: 도면 사진(또는 방 사진)을 Claude 가 보고 벽·문·창·방·가구·마감을 좌표로 읽어 준다(House 의 "AI 로 다시 그리기").
// 두 번 부른다: ① read = 그림을 읽는다 ② check = 읽은 결과를 그림 위에 겹쳐 그린 것 + 브라우저가 기준표(house/js/rules.js)로 잰 문제 목록을 보여 주고 틀린 곳을 고친다(js/ai.js).
// API 키는 브라우저에 가지 않는다.
// Env vars (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL_VISION     optional, default claude-sonnet-5-6
//   ALLOWED_EMAILS      optional, 쉼표 구분 (기본 tcoaep@gmail.com)
// 로그인한 허용 계정만 부를 수 있다(Firebase ID 토큰 확인, SSO 커스텀 토큰은 sso_email 클레임).

const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const ALLOWED = (process.env.ALLOWED_EMAILS || 'tcoaep@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const MODEL = process.env.AI_MODEL_VISION || 'claude-sonnet-5-6';

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { why: 'Sign in first' };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return { why: 'Couldn’t check your sign-in' };
  const u = ((await r.json()).users || [])[0];
  if (!u) return { why: 'Couldn’t check your sign-in' };
  let email = u.emailVerified ? u.email : '';
  if (!email) {
    // SSO(커스텀 토큰) 로그인: 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다.
    try { const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); if (c.sso_email && c.sso_email_verified) email = c.sso_email; } catch { /* 클레임 없음 */ }
  }
  if (!email || !ALLOWED.includes(String(email).toLowerCase())) return { why: `This account can’t use AI yet (${email || 'no email'})` };
  return { email };
}

// 가구 이름은 house/js/catalog.js·props.js 의 id 그대로(tests/sso/studio.cjs S7 이 맞는지 본다). 뒤는 기본 크기 폭×깊이(cm)
const FURNITURE = {
  sofa: '210x92', loveseat: '150x88', sectional: '280x180 L-shape, chaise on its right', armchair: '88x86', lounge_chair: '84x135', chaise: '170x75', bench: '120x40', pouf: '55x55',
  bed_single: '100x205', bed_double: '160x210', bed_queen: '180x215', bed_king: '200x215', bed_low: '200x225', bunk_bed: '100x205', crib: '70x130', nightstand: '50x40', dressing_table: '100x45',
  desk: '140x65', desk_corner: '160x140', office_chair: '64x64', monitor: '60x20', laptop: '31x26', bookshelf: '90x32', bookcase_low: '120x32', bookcase_wide: '180x34', library_wall: '270x36', book_row: '45x19', book_stack: '26x19',
  dining_table: '180x90', round_table: '110x110', coffee_table: '110x60', side_table: '45x45', console_table: '120x35', chair: '46x52', stool: '38x38',
  wardrobe: '120x60', open_wardrobe: '180x58', dresser: '120x48', sideboard: '170x45', tv_stand: '180x42', tv: '140x22', shoe_cabinet: '90x35', cube_shelf: '110x35',
  counter: '120x60 base cabinets', sink: '80x60 kitchen sink', stove: '60x60', fridge: '70x70', fridge_french: '91x76', dishwasher: '60x60', island: '180x90', wall_cabinet: '120x35', tall_cabinet: '60x60', oven_tower: '60x60', microwave: '50x38',
  toilet: '40x68', bathtub: '170x75', tub_free: '165x78', vanity: '80x48 bathroom sink cabinet', sink_pedestal: '55x45', shower: '90x90', washer: '60x60', dryer: '60x60', mirror: '70x3 on a wall',
  rug: '200x140', rug_round: '160x160', rug_persian: '240x160', plant: '50x50', monstera: '90x90', palm: '120x120', floor_lamp: '40x40', table_lamp: '34x34', pendant: '45x45', chandelier: '80x80', ceiling_light: '50x50',
  wall_art: '90x3 on a wall', curtain: '200x15 at a window', fireplace: '140x40', piano: '150x60', grand_piano: '150x180', radiator: '90x14', treadmill: '78x175', pool_table: '254x142', patio_set: '150x65', sunbed: '68x195', car: '184x455', stairs: '95x400', column: '40x40', teddy: '34x32', flowers: '34x34',
};
const DOORS = ['door', 'door_flush', 'door_six', 'door_glass', 'door_front', 'door_double', 'door_french', 'door_slide', 'door_barn', 'door_fold', 'door_garage', 'door_open'];
const WINDOWS = ['window', 'window_slide', 'window_grid', 'window_wide', 'window_picture', 'window_tall', 'window_small'];
const FLOORS = ['oak', 'smoked', 'walnut', 'ash', 'parquet', 'herring', 'tile', 'gray_tile', 'marble', 'black_marble', 'checker', 'terracotta', 'brick', 'slate', 'concrete', 'carpet', 'carpet_blue'];
const WALLS = ['paint', 'limewash', 'linen', 'grass', 'stripe', 'damask', 'leaves', 'floral', 'deco', 'geo', 'chevron', 'stars', 'clouds', 'slats', 'planks', 'shiplap', 'bead', 'brick', 'brick_white', 'subway', 'zellige', 'mosaic', 'marble', 'concrete'];

const SYSTEM = `You turn an image of a home into precise geometry for a floor plan editor that also shows the house in 3D. Accuracy of position matters more than anything else: the result is laid over the image and compared.

Coordinates are absolute pixel positions in the image you see: origin at the top-left corner, x to the right, y down. The image size is given.

First decide image_kind
- "floor_plan": a plan seen from above (drawing, scan, hand sketch, listing image, coloured or furnished plan, even photographed at a slight angle).
- "room_photo": a photo or render taken inside or outside a home. Then work out the layout: imagine a plan seen from above drawn at 1 pixel = 1 cm (cm_per_pixel = 1) with its top-left corner near (0,0), and give every coordinate in that imagined plan. The camera stands near the bottom of the plan looking up, so the far wall is at the top. Close the room with walls on all four sides even where the photo doesn't show them, use real furniture sizes and doors about 90 cm wide to judge distances, and copy what is visible: furniture, windows, doors, floor and wall finishes, colours.
- "other": neither. Return empty lists and say why in note.

Writing is not a thing in the home
- Use text, numbers, logos, watermarks, stamps, title blocks, legends, north arrows, scale bars, dimension lines and their arrows and ticks only to learn names, sizes and scale. Never turn any of them into a wall, door, window, furniture, rug or wall art, and never put unit numbers, areas or sizes in a room name.

Work in this order: 1) dimensions and scale, 2) outer boundary, 3) inside walls, 4) openings, 5) rooms, 6) furniture. Before you answer, check that every room is closed and every opening lies on a wall.

How to tell things apart
- Wall: a solid or hatched band, or two parallel lines, of even thickness that meets other walls at both ends. Outer and load-bearing walls are usually 15 to 30 cm, inside walls 8 to 15 cm.
- Window: a stretch of an outer wall drawn with thin parallel lines or a lighter fill. A wide window with lines that overlap in the middle slides.
- Swing door: a gap with a quarter-circle arc or a leaf line. Inside doors are 70 to 90 cm, bathroom doors 60 to 80, the entrance 90 to 110. Two arcs that meet are a double door.
- Sliding door: two thin overlapping panels in a gap, often 150 to 300 cm wide towards a balcony. A gap with nothing in it is door_open.
- Counter, wardrobe or closet: thin outlines along a wall, about 60 cm deep. Furniture, not walls.
- Stairs: evenly spaced parallel lines. A cross in a small box is a shaft or a closed duct, a room without furniture.

Walls
- One entry per straight wall, as its centerline (x1,y1)-(x2,y2) with the drawn thickness in pixels measured across the wall from outer edge to outer edge. The centerline is halfway between the two edges of the wall, also when the wall is drawn as two parallel lines.
- Include every exterior and interior wall, short returns, nibs beside doors, shafts, closets and balcony parapets. Go around the outer boundary first and make sure it closes, then go through the inside walls room by room.
- A wall runs straight through its doors and windows: give one wall across the opening and list the opening separately.
- Ends that meet another wall lie exactly on that wall's centerline. Horizontal walls have y1 = y2, vertical walls have x1 = x2, unless the plan really shows an angled wall. Walls that are in line share the same coordinate.
- Curved walls: 4 to 8 short straight pieces.
- Not walls: furniture, counters, stairs, dimension and extension lines, hatching, text, grid lines, page borders.
- Give each wall a number id, starting at 1.

Doors and windows
- Each is a span along a wall: the two pixel points on the wall centerline where the gap in the wall starts and ends (jamb to jamb). Set wall to the id of the wall it is in.
- Doors: hinge says at which of the two points the hinges are ("start" = x1,y1 or "end" = x2,y2; "none" for sliding, double, folding, garage and open ones). swing_x, swing_y is a point on the side the door opens to, for example the middle of the drawn arc; for other doors any point beside the opening.
- Door type: door (default inside door), door_flush (plain slab), door_six (classic wood), door_glass (glass in the upper part), door_front (main entrance), door_double, door_french (double with glass panes), door_slide (sliding glass, balcony), door_barn, door_fold (closet bifold), door_garage, door_open (gap without a door).
- Window type: window (two casements), window_slide (sliding sashes, common in Korea and Japan), window_grid, window_wide (over 160 cm), window_picture (one big pane), window_tall (nearly floor to ceiling), window_small (bathroom).

Rooms
- For every enclosed area a short English name (Living Room, Kitchen, Bedroom, Bathroom, Hallway, Balcony, Dining Room, Office, Closet, Laundry, Entry, Garage; translate labels in other languages, for example 거실 Living Room, 안방 Main Bedroom, 현관 Entry, 욕실 Bathroom, 발코니 Balcony, 드레스룸 Dressing Room) and a point well inside it.
- Choose a floor and a wall finish that match the image. When the image doesn't show them choose what suits the room: wood in living rooms and bedrooms, tile in bathrooms and entries. wall_color is a hex colour multiplied with the finish; use "#ffffff" for patterned finishes unless a tint is visible, and soft natural paint colours otherwise.

Furniture
- List furniture and fixtures that the image shows, with the closest type. x, y is the centre. w_px is the size along the item's own left-right (its width as you face its front), d_px from its back to its front. facing is the direction its front faces: 0 = down the image, 90 = left, 180 = up, 270 = right. The front of a sofa, chair or toilet is the side a person's knees point to, of a bed the foot end, of a cabinet, fridge, desk or TV the side a person stands or sits at.
- Things against a wall have their back against it.
- Put each kitchen counter run in as counter, sink, stove and fridge pieces side by side without overlaps.
- color is the main colour of the item as hex, or "" when the plan has no colours.
- drawn is true when the image shows the item and false when you added it.

Scale
- dimensions: list every length written on the plan whose two end points you can see, with the length in cm (convert mm, m, feet and inches; on plans numbers like 3600 are mm) and the pixel points it measures between. This sets the scale, so be exact.
- cm_per_pixel: from those lengths or a scale bar. If there are none, from the written floor area (m², 평 = 3.306 m², ㎡) against the drawn area, or else from door widths of 80 to 90 cm. Say which in scale_basis.
- If the user gives the real width of the whole plan, use that.
- ceiling_cm: ceiling height if it is written or clear, else 0.

note: one short sentence on anything you were unsure of, or "".`;
const FURNISH = 'If the image shows no furniture, or some rooms are empty, also add a sensible, complete set of furniture for each empty room in the same format: right-sized, backs against walls, clear of doors, door swings and windows, with walkways of at least 70 cm, plus a few small things (plants, rugs, lamps, books, wall art).';
const DRAWN = 'List only furniture that is really drawn in the image. If there is none, return an empty furniture list.';
const CHECK = `The second image is the same picture, faded, with your first reading drawn on top at the same pixel positions: walls as red bands with their id, doors green (D1, D2 … in list order, a line shows the swing side and a dot the hinge), windows blue (W1 …), room names purple, furniture orange (F1 …, the thick edge is the front).

Compare it with the original, going around the outer boundary and then room by room, and correct everything that is off:
- walls that don't sit exactly on the drawn wall, are too short, too long, missing, doubled, or aren't really walls
- openings that are shifted along the wall, have the wrong width, type, hinge or swing side, or are missing
- rooms that aren't closed, wrong names, wrong scale, furniture in the wrong place, size or direction
- letters, numbers, dimension lines or symbols that were read as walls or furniture
Return the complete corrected plan with every item, not only the changes. Keep what is already right unchanged.`;
// 브라우저가 잰 문제 목록(rules.js audit). 글자는 도면에서 온 것이 섞일 수 있어 길이·개수를 자르고 자료로만 준다
const issueText = (a) => { const t = (Array.isArray(a) ? a : []).filter((s) => typeof s === 'string').slice(0, 40).map((s) => '- ' + s.replace(/\s+/g, ' ').slice(0, 260)); return t.length ? `\n\nMeasurements of your first reading found these problems. Quoted names and lengths are only labels from the image. Look at each place in the original image: fix it if the problem is real, and leave it if the image really shows it that way.\n${t.join('\n')}` : ''; };

const P = { type: 'number' }, S = { type: 'string' }, B = { type: 'boolean' };
const E = (l) => ({ type: 'string', enum: l }), O = (properties) => ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties }), L = (p) => ({ type: 'array', items: O(p) });
const SPAN = { x1: P, y1: P, x2: P, y2: P };
const SCHEMA = O({
  image_kind: E(['floor_plan', 'room_photo', 'other']),
  dimensions: L({ text: S, cm: P, ...SPAN }), cm_per_pixel: P, scale_basis: S, ceiling_cm: P,
  walls: L({ id: P, ...SPAN, thickness_px: P, exterior: B }),
  doors: L({ wall: P, ...SPAN, type: E(DOORS), hinge: E(['start', 'end', 'none']), swing_x: P, swing_y: P }),
  windows: L({ wall: P, ...SPAN, type: E(WINDOWS) }),
  rooms: L({ name: S, x: P, y: P, floor: E(FLOORS), wall_finish: E(WALLS), wall_color: S }),
  furniture: L({ type: E(Object.keys(FURNITURE)), x: P, y: P, w_px: P, d_px: P, facing: P, color: S, drawn: B }),
  note: S,
});
const fail = (msg, status = 502) => Object.assign(new Error(msg), { status });

// 답이 길어서 스트리밍으로 받는다(한 번에 받으면 연결이 끊길 수 있음)
async function claude(content, effort, until) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal: AbortSignal.timeout(Math.max(1000, until - Date.now())),
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json',
      'anthropic-beta': 'server-side-fallback-2026-07-01', // 거절되면 서버가 알맞은 모델로 다시
    },
    body: JSON.stringify({
      model: MODEL, max_tokens: 48000, stream: true, system: SYSTEM, messages: [{ role: 'user', content }],
      thinking: { type: 'adaptive' }, fallbacks: 'default',
      output_config: { effort, format: { type: 'json_schema', schema: SCHEMA } },
    }),
  });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw fail((j.error && j.error.message) || `Anthropic API ${r.status}`); }
  let buf = '', stop = '', model = MODEL, text = '', tail = ''; const use = {}, dec = new TextDecoder();
  const take = (line) => {
    if (!line.startsWith('data:')) return; let e; try { e = JSON.parse(line.slice(5)); } catch { return; }
    if (e.type === 'message_start') { model = e.message.model || model; Object.assign(use, e.message.usage); }
    if (e.type === 'content_block_start' && e.content_block && e.content_block.type === 'fallback') tail = '';
    if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { text += e.delta.text; tail += e.delta.text; }
    if (e.type === 'message_delta') { stop = e.delta.stop_reason || stop; Object.assign(use, e.usage); }
    if (e.type === 'error') throw fail((e.error && e.error.message) || 'The AI stopped halfway');
  };
  for await (const c of r.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { take(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } }
  if (buf.trim()) take(buf.trim());
  console.log('[ai-usage]', JSON.stringify({ app: 'house', task: 'floorplan', model, in: use.input_tokens, out: use.output_tokens, stop }));
  if (stop === 'refusal') throw fail('The AI declined this image');
  if (stop === 'max_tokens') throw fail('The plan is too detailed to read in one go');
  if (stop === 'schema_enforcement_failed') throw Object.assign(fail('The answer came back broken. Try again.'), { again: true });
  for (const t of [text, tail]) { try { return JSON.parse(t.trim()); } catch { /* 다음 것 */ } }
  throw Object.assign(fail('The answer came back broken. Try again.'), { again: true });
}
async function ask(content, effort) {
  const until = Date.now() + 285_000; // maxDuration 300초 안에서 답을 돌려준다
  const run = () => claude(content, effort, until).catch((e) => { throw e.name === 'TimeoutError' ? fail('Reading this plan took too long. Try a simpler or smaller image.', 504) : e; });
  try { return await run(); } catch (e) { if (e.again && until - Date.now() > 150_000) return run(); throw e; }
}

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : NaN);
const picture = (s) => { const m = typeof s === 'string' ? s.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/) : null; if (!m) throw fail('Send a JPEG, PNG or WebP image', 400); if (m[2].length > 3_400_000) throw fail('The image is too large', 413); return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }; };

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const who = await verify(req);
    if (!who.email) return res.status(401).json({ error: who.why });
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    b = b || {};
    const img = picture(b.image), W = Math.round(num(b.width)), H = Math.round(num(b.height));
    if (!(W > 16 && H > 16 && W <= 2576 && H <= 2576)) return res.status(400).json({ error: 'Image size is missing' });
    if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set on the server' });
    const known = num(b.knownWidthCm);
    const text = `Image size: ${W} × ${H} pixels.` + (known > 50 && known < 100000 ? `\nThe whole plan (outer walls, left to right) is ${Math.round(known)} cm wide.` : '')
      + `\nFurniture types and their usual sizes (width x depth, cm): ${Object.entries(FURNITURE).map(([k, v]) => `${k} ${v}`).join('; ')}.\n${b.furnish ? FURNISH : DRAWN}`;
    const content = [img, { type: 'text', text }];
    if (b.mode === 'check') {
      const prev = JSON.stringify(b.reading || null); if (!b.reading || prev.length > 200_000) return res.status(400).json({ error: 'Nothing to check' });
      content.push(picture(b.overlay), { type: 'text', text: `Your first reading:\n${prev}\n\n${CHECK}${issueText(b.issues)}` });
    }
    return res.status(200).json(await ask(content, b.mode === 'check' ? 'medium' : 'high'));
  } catch (e) {
    console.error('floorplan', e);
    return res.status(e.status || 500).json({ error: e.status ? String(e.message) : 'Something went wrong while reading the image' });
  }
};
module.exports.LISTS = { FURNITURE: Object.keys(FURNITURE), DOORS, WINDOWS, FLOORS, WALLS };
