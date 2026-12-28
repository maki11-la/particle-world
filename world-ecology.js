(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WorldEcology = api;
})(globalThis, function () {
  'use strict';

  function knot(seed, x, y) {
    let h = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x51ed270b);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // Bilinear fields in global coordinates, continuous across negative chunk edges.
  function field(seed, x, y, size) {
    const i = Math.floor(x / size), j = Math.floor(y / size);
    const u = x / size - i, v = y / size - j;
    const a = knot(seed, i, j) * (1 - u) + knot(seed, i + 1, j) * u;
    const b = knot(seed, i, j + 1) * (1 - u) + knot(seed, i + 1, j + 1) * u;
    return a * (1 - v) + b * v;
  }

  const temperature = (seed, x, y) => field(seed ^ 101, x, y, 64);
  const moisture = (seed, x, y) => field(seed ^ 211, x, y, 48);
  const geology = (seed, x, y) => field(seed ^ 307, x, y, 16);

  function climate(seed, x, y) {
    return {
      temperature: temperature(seed, x, y),
      moisture: moisture(seed, x, y),
      geothermal: field(seed ^ 401, x, y, 40),
      organic: field(seed ^ 503, x, y, 32),
      geology: geology(seed, x, y),
      // WorldStream surface spans rows 105..120.
      light: Math.max(0, Math.min(1, (144 - y) / 32))
    };
  }

  function strata(seed, x, y, surface) {
    const depth = y - surface;
    // Sample the thin cap at the surface so its columns stay cohesive.
    if (depth < 3) {
      if (temperature(seed, x, surface) < 0.29) return 11;
      if (moisture(seed, x, surface) < 0.32) return 3;
      return geology(seed, x, surface) > 0.72 ? 2 : 1;
    }
    // Continuous supporting rock before the first possible ore vein.
    return depth >= 8 && geology(seed, x, y) > 0.78 ? 6 : 2;
  }

  // Chunk fills visit consecutive rows of one column. Reuse exactly the
  // horizontal interpolants of the current geology band; do not change
  // the arithmetic order, field threshold, or seed mapping.
  function strataColumn(seed, x, surface) {
    const cap = strata(seed, x, surface, surface);
    const salt = seed ^ 307, i = Math.floor(x / 16), u = x / 16 - i;
    let band = NaN, a = 0, b = 0;
    return y => {
      const depth = y - surface;
      if (depth < 3) return cap;
      if (depth < 8) return 2;
      const j = Math.floor(y / 16), v = y / 16 - j;
      if (j !== band) {
        band = j;
        a = knot(salt, i, j) * (1 - u) + knot(salt, i + 1, j) * u;
        b = knot(salt, i, j + 1) * (1 - u) + knot(salt, i + 1, j + 1) * u;
      }
      return a * (1 - v) + b * v > 0.78 ? 6 : 2;
    };
  }

  // Generation 3 only. The old strata/strataColumn remain byte-for-byte
  // compatible with generation 1/2 saves (those saves store only edits).
  // Bed thickness and dip vary in world space. A horizontal field of
  // sedimentary beds (long in X, short in Y) forms continuous seams rather
  // than independently sampling a material for every particle.
  function bedFieldColumn(seed, x, width, height) {
    const i = Math.floor(x / width), u = x / width - i;
    let band = NaN, a = 0, b = 0;
    return y => {
      const j = Math.floor(y / height), v = y / height - j;
      if (j !== band) {
        band = j;
        a = knot(seed, i, j) * (1 - u) + knot(seed, i + 1, j) * u;
        b = knot(seed, i, j + 1) * (1 - u) + knot(seed, i + 1, j + 1) * u;
      }
      return a * (1 - v) + b * v;
    };
  }

  function naturalStrataColumn(seed, x, surface) {
    const wet = moisture(seed, x, surface);
    const temp = temperature(seed, x, surface), cold = temp < 0.29;
    const rockiness = field(seed ^ 911, x, surface, 96);
    const capDepth = 4 + Math.floor((1 - rockiness) * 12 + wet * 5);
    const subsoilDepth = capDepth + 6 + Math.floor((1 - rockiness) * 16);
    const cap = cold && wet > 0.30 ? 11 : wet < 0.33 ? 3 : rockiness > 0.82 ? 2 : 1;
    // Valley/lowland sediments may accumulate far deeper than the ordinary
    // weathering zone. Elevated/rocky regions are much thinner. The cell
    // material palette represents compacted rock (including sandstone) as
    // stone; only unconsolidated deposits remain earth or sand.
    const basin = Math.max(0, Math.min(1, (field(seed ^ 943, x, surface, 360) - .49) * 2.8 + (surface - 112) / 60));
    const weatheredDepth = subsoilDepth + 28 + Math.round((1-rockiness)*54);
    const sedimentDepth = weatheredDepth + Math.round(basin*420);
    const frostDepth = Math.round(30 + (0.29-temp)*240);
    const dip = Math.round((field(seed ^ 977, x, surface, 240) - 0.5) * 44);
    const beds = bedFieldColumn(seed ^ 1039, x, 128, 24);
    const sediment = bedFieldColumn(seed ^ 1091, x, 88, 32);
    const ore = bedFieldColumn(seed ^ 1151, x, 72, 14);
    const frost = cold ? bedFieldColumn(seed ^ 1201, x, 96, 26) : null;
    return y => {
      const depth = y - surface;
      if (depth < capDepth) return cap;
      if (depth < subsoilDepth) return wet < 0.38 ? 3 : 1;
      const level = y + dip;
      // Beyond the unconsolidated/weathering zone lies competent bedrock.
      // Deep rock still exposes narrow ore-bearing seams.
      if (depth >= sedimentDepth) return ore(level) > .78 ? 6 : 2;
      const bed = beds(level);
      // Permafrost/ice stays near cold, sufficiently moist surfaces. The
      // colder the climate, the thicker the frozen zone can become.
      if (frost && wet > .30 && depth < frostDepth && frost(level) > .51 && bed < .70) return 11;
      let looseThreshold;
      if(depth < weatheredDepth){
        const t=(depth-subsoilDepth)/(weatheredDepth-subsoilDepth);
        looseThreshold=.50+(.32+.22*basin-.50)*t;
      }else{
        // Compaction reduces loose beds with depth; a thick sedimentary
        // basin is the local exception, not an infinite repeating band.
        const t=(depth-weatheredDepth)/(sedimentDepth-weatheredDepth);
        looseThreshold=(.32+.22*basin)*Math.sqrt(1-t);
      }
      if (bed < looseThreshold) {
        const composition=sediment(level);
        // Brown earth stands in for cohesive soil/clay, not deep topsoil.
        return composition < (depth < weatheredDepth ? .48 : .70) ? 3 : 1;
      }
      // Iron veins are confined to rock beds, unlike per-cell ore noise.
      if (ore(level) > .78 && bed > .51) return 6;
      return 2;
    };
  }

  // Generation 4: a temperate urban region, not a random combination
  // of the natural world's climatic endmembers. Road grading/foundations
  // replace its surface in WorldCity; underground voids are carved as
  // before. A thick cohesive weathered cover overlies competent rock.
  // Lowlands alone can carry a buried sediment lens, tapering to zero
  // with the broad world-space basin field. Ordinary ground never
  // becomes ice; discrete resources and generation 3 remain untouched.
  // Generation 7: connected sediment basins and rocky uplifts are
  // geological provinces, not random substitutions for individual cells.
  // Clay/earth and bedded sand use the existing physical materials.
  function biomeStrataColumn(seed,x,surface){
    const natural=naturalStrataColumn(seed,x,surface);
    const frozen=field(seed^101,x,surface,192)<.25&&
      field(seed^101,x-48,surface,192)<.32&&field(seed^101,x+48,surface,192)<.32;
    const upland=field(seed^2331,x,surface,660);
    const dip=Math.round((field(seed^2333,x,surface,420)-.5)*62);
    const basin=bedFieldColumn(seed^2337,x,530,240);
    const wet=bedFieldColumn(seed^2341,x,330,135);
    const bedding=bedFieldColumn(seed^2347,x,210,22);
    const grain=bedFieldColumn(seed^2351,x,170,11);
    const fracture=bedFieldColumn(seed^2357,x,215,45);
    const geothermal=bedFieldColumn(seed^401,x,40,40);
    const ore=bedFieldColumn(seed^1151,x,72,14),oreDip=Math.round((field(seed^977,x,surface,240)-.5)*44);
    return y=>{
      const depth=y-surface;
      // The old generator is only needed near the seasonal surface.
      // Deep strata use these facies directly instead of calculating the
      // complete obsolete stratigraphy for every material cell.
      const shallow=depth<68?natural(y):0;
      if(shallow===11)return frozen&&geothermal(y)<.45?11:(depth<18?1:2);
      if(depth<19)return shallow;
      const m=depth<68?shallow:(ore(y+oreDip)>.78?6:2);
      const level=y+dip,heat=geothermal(y),water=wet(level),deposit=basin(level);
      // Hot igneous zones retain hard host rock around lava. Metallic
      // seams belong to the mineralized beds, not unconsolidated deposits.
      const volcanic=heat>.73&&deposit<.56;
      if(volcanic)return m===6?6:2;
      const province=deposit*.68+(1-upland)*.32;
      const bed=bedding(level);
      // Wet/lowland basins contain thick cohesive clay and silty earth.
      // Even deeper formations can expose these beds while crystalline
      // uplifts remain competent rock, a mixed rather than global palette.
      const clayLimit=.38+.24*province+.14*water;
      if(bed<clayLimit&&province>.36){
        // Dry basins may include narrow, continuous granular deposits.
        // Restrict sand to a distinct bedding horizon and dry climates.
        if(water<.47&&bed<.49&&grain(level)>.50&&province>.43)return 3;
        return 1;
      }
      // Water infiltration weathering follows fracture zones. Retain
      // existing exposed ore in hard host-rock, and its actual hardness.
      if(water>.59&&fracture(level)>.62&&heat<.64&&province>.27)return 1;
      return m===6||m===2?m:water<.39&&grain(level)>.72&&bed<.45?3:2;
    };
  }

  // Gen10: buried sediments compact into rock; loose weathered cover
  // tapers with overburden, except in broad sedimentary basins. USGS:
  // https://www.usgs.gov/faqs/what-are-sedimentary-rocks
  // USDA: https://www.nrcs.usda.gov/resources/education-and-teaching-materials/a-soil-profile
  // Noita's official terrain screenshots show small irregular streaks
  // and patches within a broader, readable cave silhouette:
  // https://noitagame.com/press/
  // Natural analogues: thin interbeds and fracture-hosted mineral veins:
  // https://www.nps.gov/maca/learn/nature/rocks-of-mammoth-cave.htm
  // https://www.usgs.gov/media/images/quartz-veins-across-outcrops-granitic-gneiss-divide-mt-alaska
  function depthStrataColumn(seed,x,surface,detail=true){
    let legacy=null;
    const province=field(seed^6041,x,surface,760);
    const rock=field(seed^6043,x,surface,330);
    const parentEnd=35+Math.round((1-rock)*40+province*25);
    const buriedEnd=parentEnd+Math.round(30+province*province*240);
    const dip=Math.round((field(seed^6051,x,surface,420)-.5)*65);
    const beds=bedFieldColumn(seed^6053,x,300,28);
    const carbonate=bedFieldColumn(seed^6059,x,960,310);
    const saturation=bedFieldColumn(seed^6067,x,260,45);
    const thermal=bedFieldColumn(seed^401,x,40,40);
    const ore=bedFieldColumn(seed^1151,x,72,14);
    const oreDip=Math.round((field(seed^977,x,surface,240)-.5)*44);
    // Coherent, anisotropic microstrata, never per-cell random noise.
    const edge=bedFieldColumn(seed^6073,x,19,6);
    const lamina=bedFieldColumn(seed^6079,x,34,8);
    const fissure=bedFieldColumn(seed^6089,x,67,5);
    const veinShift=Math.round((field(seed^6091,x,surface,65)-.5)*28);
    return y=>{
      const d=y-surface;
      if(d<35)return (legacy||(legacy=biomeStrataColumn(seed,x,surface)))(y);
      const v=y+dip,b=beds(v);
      const heat=thermal(y);
      const rich=ore(y+oreDip),mineral=rich>.78?6:2;
      if(heat>.73)return mineral;
      // Weathering is transitional, not a horizontal material boundary.
      if(d<buriedEnd){
        const loose=Math.max(0,Math.min(1,(buriedEnd-d)/(buriedEnd-35)));
        const boundary=loose*(.26+.35*province);
        // Mix neighbouring soil/gravel/bedrock over a thin weathering
        // contact, not across the whole formation. Discontinuous lenses
        // of gravel and wet fines mark the parent material transition.
        if(detail?(b<boundary-0.055 || Math.abs(b-boundary)<=.055&&b+(edge(v)-.5)*.11<boundary):b<boundary){
          if(d<parentEnd && (b>.22||detail&&lamina(v)>.79))return 13;
          return saturation(v)>.68&&d<parentEnd?12:saturation(v)<.30&&province>.57?3:1;
        }
      }
      // Carbonate-bearing sedimentary rock forms coherent beds, not
      // uniformly whitened caves. Narrow iron veins remain mineral rock.
      if(mineral===6)return 6;
      if(!detail)return carbonate(v)>.55&&b<.61?15:2;
      // Narrow iron-bearing stringers extend from existing mineralized
      // zones; hosts remain competent and no empty/passable cell changes.
      if(rich>.67&&rich<.78&&fissure(v+veinShift)>.80)return 6;
      const chalk=carbonate(v);
      // Thin interbeds are restricted to carbonate-bearing provinces.
      // A rough few-cell contact, and small pinching laminae, breaks the
      // artificially smooth boundary of the wide native bedding field.
      if(chalk>.55){
        if(b<.57)return b>.22&&b<.48&&lamina(v)>.83?2:15;
        if(b<.65)return b+(edge(v)-.5)*.12<.61?15:2;
        if(chalk>.64&&b<.79&&lamina(v)>.85)return 15;
      }
      if(chalk>.51&&chalk<=.55&&b<.59&&edge(v)>.84)return 15;
      return 2;
    };
  }

  // Gen15: mineral-bearing host rocks are distinct from manufactured
  // iron (6). Ore bodies are global continuous fields confined to solid
  // suitable host strata, not randomly painted cells or extra particles.
  // Banded iron: https://pubs.usgs.gov/bul/b1693/html/bull971h.htm
  // Hydrothermal copper and gold-bearing quartz:
  // https://www.usgs.gov/publications/porphyry-and-epithermal-mineral-deposits
  // Coal in sedimentary beds: https://www.usgs.gov/faqs/what-coal
  function oreStrataColumn(seed,x,surface){
    const legacy=depthStrataColumn(seed,x,surface);
    const province=field(seed^6041,x,surface,760);
    const dip=Math.round((field(seed^6051,x,surface,420)-.5)*65);
    // Distinct scales produce common broad sedimentary seams, lenticular
    // copper districts and sparse cross-cutting quartz veins.
    const coalBed=bedFieldColumn(seed^7331,x,158,11);
    const coalBasin=bedFieldColumn(seed^7333,x,480,160);
    const thermal=bedFieldColumn(seed^401,x,40,40);
    const copperDistrict=bedFieldColumn(seed^7341,x,360,150);
    const copperStringer=bedFieldColumn(seed^7343,x,44,19);
    const goldDistrict=bedFieldColumn(seed^7351,x,440,190);
    const goldStringer=bedFieldColumn(seed^7353,x,18,48);
    const fractureOffset=Math.round((field(seed^7355,x,surface,92)-.5)*46);
    return y=>{
      const m=legacy(y),depth=y-surface;
      if(m===6)return 19;
      if(depth<42||m!==2&&m!==15)return m;
      const level=y+dip;
      // A basin and a thin broad bed must both be present. Carbonate
      // and sedimentary rock can host seams; hot crystalline zones do not.
      if(depth<390&&coalBasin(level)>.44+.10*(1-province)&&coalBed(level)>.76&&
        thermal(y)<.64)return 21;
      if(depth>=70&&m===2&&copperDistrict(y)>.54&&copperStringer(y+fractureOffset)>.72)return 20;
      if(depth>=190&&m===2&&goldDistrict(y)>.60&&goldStringer(y+fractureOffset)>.83)return 22;
      return m;
    };
  }

  function urbanStrataColumn(seed, x, surface) {
    const relief = field(seed ^ 2201, x, 0, 216);
    const basin = Math.max(0, Math.min(1, (field(seed ^ 2213, x, 0, 384) - .60) * 3 + (surface - 116) / 28));
    const soilDepth = 17 + Math.round(relief * 15);
    const sandTop = soilDepth + 3 + Math.round(field(seed ^ 2221, x, 0, 176) * 6);
    const sandDepth = Math.round(14 * basin * basin);
    const rockDepth = soilDepth + 13 + Math.round(relief * 7) + sandDepth;
    const ore = bedFieldColumn(seed ^ 1151, x, 72, 14);
    return y => {
      const depth = y - surface;
      if (sandDepth && depth >= sandTop && depth < sandTop + sandDepth) return 3;
      if (depth < rockDepth) return 1;
      return depth >= rockDepth + 8 && ore(y) > .78 ? 6 : 2;
    };
  }

  function resource(seed, x, y) {
    const c = climate(seed, x, y);
    if (y >= 144 && c.geothermal > 0.69) return 'lava';
    if (c.temperature < 0.32) return 'ice';
    if (c.geology > 0.63 && c.moisture > 0.35) return 'acid';
    if (c.organic > 0.57 && c.moisture < 0.62) return 'oil';
    return 'water';
  }

  function vegetation(seed, x, y) {
    const c = climate(seed, x, y);
    if (c.light < 0.4 || c.temperature < 0.29 || c.moisture < 0.25) return 'none';
    if (c.moisture > 0.56 && c.organic > 0.48) return 'tree';
    return c.moisture < 0.43 || c.organic < 0.35 ? 'shrub' : 'grass';
  }

  return Object.freeze({ climate, strata, strataColumn, naturalStrataColumn, biomeStrataColumn, depthStrataColumn, oreStrataColumn, urbanStrataColumn, resource, vegetation });
});
