/*
 * Additional material and contact definitions for the natural generation.
 *
 * Soil is stratified: organic litter and decomposed organic matter over
 * mineral topsoil, subsoil and parent material (USDA NRCS, A Soil Profile).
 * Saturated shoreline substrates differ from dry soil (NPS Yosemite,
 * Wetland Vegetation). Carbonate rock can dissolve in weakly acidic
 * groundwater and accumulate mineral deposits in karst caves (NPS, Solution
 * Caves). Snow and water are two states; exposed iron changes slowly when
 * wet. These are visual, game-scale material transitions, not chemical
 * recipes or laboratory measurements. Gas is the existing visual gas
 * particle representation, not a new chemical transport simulation.
 *
 * https://www.nrcs.usda.gov/resources/education-and-teaching-materials/a-soil-profile
 * https://www.nps.gov/yose/learn/nature/wetlands.htm
 * https://www.nps.gov/subjects/caves/solution-caves.htm
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.NaturalMaterials=api;
})(globalThis,function(){
 'use strict';
 const ids=Object.freeze({MUD:12,GRAVEL:13,HUMUS:14,LIMESTONE:15,SNOW:16,ASH:17,RUST:18,HEMATITE:19,COPPER_ORE:20,COAL:21,GOLD_ORE:22,BAKED:23,OBSIDIAN:24});
 const {MUD,GRAVEL,HUMUS,LIMESTONE,SNOW,ASH,RUST,HEMATITE,COPPER_ORE,COAL,GOLD_ORE,BAKED,OBSIDIAN}=ids;
 const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const v of Object.values(value))freeze(v);Object.freeze(value)}
  return value;
 };
 // Relative game attributes only. Each solid cell still owns the same
 // material ID and ordinary collision/connection/damage machinery.
 // mud represents one soil parcel plus absorbed water; ash/mud are
 // simplified density classes rather than element-by-element masses.
 const solids=freeze({
  [MUD]:{id:MUD,name:'泥',color:[83,65,49],mass:2.6,resistance:1,hard:1,tough:2.5,rebound:.01,compression:21,bending:37,bond:[1.6,4,1.1,.48],heatFlow:.092,heatSoftening:.4,expansion:.008,fractureSpeed:1.2,friction:.085},
  [GRAVEL]:{id:GRAVEL,name:'礫',color:[132,130,118],mass:2.9,resistance:3,hard:4,tough:1.6,rebound:.09,compression:36,bending:31,bond:[1.3,2.6,1.4,.38],heatFlow:.08,heatSoftening:.25,expansion:.016,fractureSpeed:1.3,friction:.075},
  [HUMUS]:{id:HUMUS,name:'腐葉土',color:[72,52,35],mass:1.1,resistance:1,hard:1,tough:2,rebound:.02,compression:16,bending:30,bond:[1.1,3.8,1.5,.48],heatFlow:.048,heatSoftening:.75,expansion:.012,fractureSpeed:1.1,friction:.06,burnTicks:30,ignitionHeat:.45},
  [LIMESTONE]:{id:LIMESTONE,name:'石灰岩',color:[177,171,150],mass:4.2,resistance:7,hard:6,tough:2.8,rebound:.07,compression:124,bending:250,bond:[7,17,5,.8],heatFlow:.092,heatSoftening:.38,expansion:.018,fractureSpeed:1.45,friction:.035},
  [SNOW]:{id:SNOW,name:'雪',color:[231,239,242],mass:.55,resistance:1,hard:.7,tough:1.1,rebound:.01,compression:9,bending:12,bond:[.8,1.7,.9,.34],heatFlow:.046,heatSoftening:.9,expansion:.005,fractureSpeed:1,friction:.045},
  [ASH]:{id:ASH,name:'灰',color:[116,110,103],mass:.42,resistance:0,hard:.5,tough:.8,rebound:.01,compression:5,bending:6,bond:[.5,1,.6,.28],heatFlow:.035,heatSoftening:.15,expansion:.009,fractureSpeed:.9,friction:.05},
  [RUST]:{id:RUST,name:'錆',color:[159,75,41],mass:3.8,resistance:5,hard:4.5,tough:1.5,rebound:.04,compression:56,bending:96,bond:[4,8,3,.56],heatFlow:.085,heatSoftening:.45,expansion:.027,fractureSpeed:1.6,friction:.055},
  // Ore cells are mineral-bearing host rock, not refined metal. Distinct
  // mass, brittleness, bond strength and thermal response persist after
  // they are detached. Coal can actually burn into the existing ash ID.
  [HEMATITE]:{id:HEMATITE,name:'赤鉄鉱',color:[153,75,58],mass:5.8,resistance:11,hard:10,tough:2.7,rebound:.11,compression:198,bending:220,bond:[12,30,8,.76],heatFlow:.105,heatSoftening:.30,expansion:.022,fractureSpeed:1.55,friction:.048},
  [COPPER_ORE]:{id:COPPER_ORE,name:'銅鉱石',color:[65,145,114],mass:5.1,resistance:8,hard:7.5,tough:2.4,rebound:.085,compression:139,bending:185,bond:[8,20,6,.70],heatFlow:.13,heatSoftening:.35,expansion:.027,fractureSpeed:1.35,friction:.045},
  [COAL]:{id:COAL,name:'石炭',color:[45,49,53],mass:1.9,resistance:4,hard:3,tough:1.7,rebound:.035,compression:48,bending:69,bond:[3.5,7,2.4,.55],heatFlow:.05,heatSoftening:.55,expansion:.012,fractureSpeed:1.06,friction:.065,burnTicks:62,ignitionHeat:.58},
  [GOLD_ORE]:{id:GOLD_ORE,name:'含金石英',color:[211,179,101],mass:4.6,resistance:12,hard:10.5,tough:2.2,rebound:.12,compression:215,bending:230,bond:[12.5,31,7.8,.74],heatFlow:.095,heatSoftening:.26,expansion:.019,fractureSpeed:1.4,friction:.04},
  // Country rock and sediment altered by prolonged heat beside lava: dark,
  // hard but brittle, like a contact aureole. It conducts and retains heat,
  // so the altered zone itself carries heat further. Never generated.
  [BAKED]:{id:BAKED,name:'焼け岩',color:[124,66,46],mass:4.3,resistance:8,hard:8.5,tough:1.9,rebound:.08,compression:135,bending:190,bond:[7.5,16,5,.68],heatFlow:.17,heatSoftening:.32,expansion:.014,heatRetention:.10,fractureSpeed:1.5,friction:.042},
  // Lava quenched by water or ice: near-black volcanic glass, so the cooled
  // part is told apart from country rock. Hard and brittle. Never generated.
  [OBSIDIAN]:{id:OBSIDIAN,name:'黒曜石',color:[38,28,58],mass:4.2,resistance:8,hard:8,tough:1.5,rebound:.08,compression:140,bending:170,bond:[7,15,4,.62],heatFlow:.09,heatSoftening:.35,expansion:.014,fractureSpeed:1.6,friction:.035}
 });
 // Direct additions to the native contact table. Only consume a liquid
 // once; a wet cell already represented as mud cannot absorb a second
 // parcel. The dissolved mineral becomes a visual gas/solute abstraction.
 // The engine applies these by its existing real contact, reservation and
 // owner/bond updates. 'bubbles' uses the normal light gas visual.
 const liquidContact=freeze({
  water:{
   1:{product:0,other:MUD},
   [ASH]:{product:0,other:MUD}
  },
  9:{
   [SNOW]:{product:OBSIDIAN,other:'water',gas:'steam'},
   [HUMUS]:{heat:1},
   [MUD]:{other:1,gas:'steam'}
  },
  10:{
   [LIMESTONE]:{product:'water',other:0,gas:'bubbles'},
   [RUST]:{product:'water',other:0,gas:'bubbles'}
  }
 });
 // Melting and drying use an actual changed solid, not a paint effect.
 // Thresholds are normalized game heat states only.
 const heatSolid=freeze({
  [SNOW]:{threshold:.12,product:'water'},
  [MUD]:{threshold:.56,product:1,gas:'steam'}
 });
 // Lava-side contact alteration (gen16+): occupancy is unchanged.
 const bakeable=freeze([1,2,3,GRAVEL,LIMESTONE]);
 const burnProducts=freeze({[HUMUS]:ASH,[COAL]:ASH});
 // Call once per touched iron cell per thermal cadence, never per adjacent
 // water drop. Dry/nonexposed time does not fabricate or roll back corrosion.
 // Completed rust is an ordinary persistent solid; partial progress is a
 // sparse engine-owned map and need not allocate one object per terrain cell.
 const wetIronSteps=36;
 function advanceWetIron(previous,wet,exposed){
  let progress=Number.isFinite(previous)?Math.max(0,Math.min(wetIronSteps,Math.floor(previous))):0;
  if(wet&&exposed&&progress<wetIronSteps)progress++;
  return {progress,product:progress===wetIronSteps?RUST:undefined};
 }
 return Object.freeze({ids,solids,liquidContact,heatSolid,bakeable,burnProducts,wetIronSteps,advanceWetIron});
});
