// Each recipe combines damped resonances, a pitch gesture and a noise transient.
// Repeated attacks make rattles, crunches and calls without extra audio nodes.
function voice(id, match, tones, seconds, bend, hiss, cutoff, taps = 1, spacing = 0, wobble = 0) {
  return { id, match, tones, seconds, bend, hiss, cutoff, taps, spacing, wobble };
}

// Specific materials precede broader model families. Match the model basename
// first, then its collection (e.g. "car/" or "cube-pets/").
export const impactVoices = [
  voice("anvil", /anvil/, [434, 1120, 1934, 3020], .94, 1, .14, 4800),
  voice("tin", /^(soda-can|can$|can-|trashcan)|metal-panel|debris-plate/, [510, 839, 1366], .25, 1.09, .45, 5200, 2, .026),
  voice("pan", /frying-pan|^pan($|-stew)|^pot($|-lid|-stew)/, [302, 799, 1481], .55, 1.03, .36, 4100),
  voice("hardware", /toolbox|bolt|debris-nut|cog-|train-connector/, [693, 1623, 2495], .19, 1, .22, 4700, 3, .033),
  voice("cutlery", /utensil|cooking-(fork|spatula|knife|spoon)|whisk|slicer|pizza-cutter/, [1003, 1771, 3180], .35, .99, .2, 4100, 2, .052),
  voice("crystal", /crystal|glass-wine|wine-(red|white)/, [1090, 2891, 4552], .81, 1, .05, 6600),
  voice("glass", /glass|mirror|window|crate-bottles/, [774, 1925, 3070], .46, 1, .12, 5200),
  voice("china", /plate|saucer|mug|cup($|-coffee|-tea)|bowl|tajine/, [609, 1421, 2319], .28, 1.015, .19, 2500),
  voice("porcelain", /bathtub|bathroom-?sink|toilet|shower/, [271, 683, 1215], .31, 1, .28, 2150),
  voice("squeak", /cone($|-flat)|animal-(bunny|cat)|styrofoam/, [602, 1204], .19, 2.38, .08, 2900, 1, 0, .12),
  voice("rubber", /tire|tyre|^wheel-|^wheel$|buoy/, [74, 153], .31, 2.4, .12, 740, 1, 0, .27),
  voice("basketball", /basketball|^ball$/, [91, 217, 369], .16, 1.7, .44, 970),
  voice("penguin", /penguin/, [702, 1404, 2106], .108, .64, .08, 1800, 2, .103, .1),
  voice("tweet", /animal-(chick|parrot)|^bee$/, [1274, 2548], .075, 1.95, .05, 3600, 3, .073),
  voice("oink", /animal-(hog|pig|cow)/, [118, 236, 472], .16, .63, .51, 790, 2, .105, .21),
  voice("yip", /cube-pets\/|^animal-|reindeer/, [333, 666, 999], .15, 1.97, .22, 1450, 1, 0, .09),
  voice("fizz", /soda-bottle|frappe|^soda$/, [391, 833], .17, .58, 1.4, 6500, 3, .044),
  voice("squeeze", /bottle-(ketchup|musterd|oil)|peanut-butter|^honey$/, [184, 370], .18, 2.05, .21, 1150, 1, 0, .18),
  voice("bottle", /bottle|shaker/, [486, 1297], .29, 1.01, .25, 2700, 2, .044),
  voice("wrapper", /wrapper|^bag($|-)|shelf-bags/, [1150], .066, 1.41, 2.5, 6200, 4, .029),
  voice("egg", /^egg($|-half|-cooked)/, [490, 1349], .06, 1.3, 1.25, 5400, 3, .022),
  voice("cookie", /cookie|waffle|gingerbread|ginger-bread|croissant|candy|chocolate/, [360, 1030], .081, 1.13, 1.5, 3600, 3, .038),
  voice("coconut", /coconut|chopstic|rolling-?pin|pepper-mill/, [427, 682], .114, 1.04, .13, 1650, 2, .077),
  voice("lettuce", /cabbage|salad|broccoli|cauliflower|celery|leafs/, [252], .096, 1.45, 2.1, 2900, 3, .052),
  voice("apple", /apple|^pear|carrot|radish|beet|onion|pumpkin/, [207, 547], .11, 1.48, .73, 2300, 2, .031),
  voice("splat", /tomato|watermelon|strawberry|avocado|advocado|grapes|^fish|meat|sausage/, [96, 315], .16, 3.15, .81, 1460, 2, .04),
  voice("jelly", /pudding|ice-cream|whipped-cream|sundae|^eggplant/, [173, 346], .33, 1.67, .11, 850, 1, 0, .34),
  voice("bread", /bread|loaf|burger|sandwich|muffin|cake|donut|food\//, [112, 209], .12, 1.21, .53, 800),
  voice("paper", /cardboard|carton|pizza-box|^box($|-)|present-/, [146, 334], .13, 1.23, 1.1, 1730),
  voice("pages", /^books$|hay-bale/, [187], .083, 1.2, 1.7, 2100, 4, .032),
  voice("pillow", /pillow|cushion|sofa|lounge|bedroll|^bed|rug|snow-|snowman/, [67, 134], .16, 1.55, .88, 525),
  voice("keys", /keyboard|computer-mouse|cash-register/, [871, 1777], .047, 1.16, .7, 3500, 3, .039),
  voice("electronic", /screen|laptop|television|radio|speaker|arcade|pinball|radar|scanner|satellite/, [558, 1116], .13, .5, .14, 2800, 2, .096),
  voice("appliance", /washer|dryer|fridge|stove|toaster|microwave|blender|coffee-machine|freezer/, [96, 202, 436], .37, 1.04, .52, 1940, 2, .066),
  voice("drum", /barrel|^drum|hopper|bucket/, [120, 268, 501], .42, 1.2, .44, 2090),
  voice("heavy-steel", /cannon|cargo-container|locomotive|train\/|crane|machine-fortified/, [75, 184, 392, 731], .7, 1.02, .38, 1820),
  voice("rail", /rail|pole|metal|tool-|light-?post|scaffolding/, [385, 1021, 1844], .49, 1.01, .21, 3550),
  voice("vehicle", /car\/|race-car|racecar|rover|truck|tractor/, [87, 198, 455], .31, 1.19, .65, 2400, 2, .045),
  voice("hull", /boat|ship|canoe|watercraft\//, [105, 285, 501], .34, 1.06, .25, 1380),
  voice("pebbles", /rock-small|stone-small|rocks-small|gravel|flint-tool|bloodstone|velorite/, [585, 909], .087, 1.01, .65, 2790, 3, .046),
  voice("boulder", /stone|rock|cliff|barrier|concrete|bricks|statue|crypt|tower/, [68, 149, 237], .19, 1.11, .97, 1170),
  voice("brush", /tree|plant|bush|hedge|grass|pine|foliage|wreath/, [133], .18, 1.18, 2.0, 2670, 2, .047),
  voice("soil", /dirt|ground|terrain|sand|patch/, [73], .14, 1.5, 1.6, 920),
  voice("fabric", /flag|tent|cloth|awning|canvas|banner/, [111], .24, 1.84, 1.8, 1170),
  voice("timber", /log|trunk|stump|plank|wood|mast|pallet|workbench/, [143, 365, 592], .19, 1.04, .31, 1890),
  voice("crate", /crate|furniture\/|chair|table|bench|stool|cabinet|door|cart|chest/, [186, 417], .173, 1.09, .48, 1590, 2, .024),
  voice("spring", /piston|robot-arm|lever|prize-wheel/, [238, 581], .43, 1.4, .15, 2250, 1, 0, .32),
  voice("ghost", /ghost|alien/, [411, 822], .41, .55, .18, 1650, 1, 0, .08),
  voice("skate", /skateboard|shopping-cart|shopping-basket/, [329, 818], .117, 1.08, .8, 2950, 4, .04),
  voice("thump", /.*/, [91, 221], .16, 1.27, .47, 1430),
];

const specificVoices = impactVoices.slice(0, -1);
const byId = new Map(impactVoices.map(p => [p.id, p]));
const legacy = ["crate", "drum", "squeak", "rubber", "basketball", "boulder", "paper", "hardware"];
const cached = new WeakMap();

export function impactProfile(item) {
  if (typeof item === "number") return byId.get(legacy[item] ?? "thump");
  if (item && typeof item === "object" && cached.has(item)) return cached.get(item);
  const path = String(typeof item === "string" ? item : item?.path || item?.name || "")
    .split(/[?#]/)[0].replace(/\.(glb|usda|vox)$/i, "").replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();
  const parts = path.replaceAll("_", "-").split("/");
  const name = parts.pop();
  const category = parts.pop() || String(item?.category || "").toLowerCase();
  const profile = specificVoices.find(p => p.match.test(name))
    ?? specificVoices.find(p => p.match.test(category + "/"))
    ?? byId.get("thump");
  if (item && typeof item === "object") cached.set(item, profile);
  return profile;
}

// Pass the catalog (or the combined asset path manifests) to inspect coverage.
export function impactCoverage(items) {
  const counts = Object.fromEntries(impactVoices.map(p => [p.id, 0]));
  for (const item of items) counts[impactProfile(item).id]++;
  return counts;
}
