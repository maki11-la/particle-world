/*
 * Generation 9 landform and soil provinces. All fields use absolute world
 * coordinates, so a province does not restart at every streamed chunk.
 *
 * USGS, Desert Features — dunes coexist with wind-exposed gravel pavements,
 * alluvial sediments and bedrock, rather than a continuous sheet of sand:
 * https://pubs.usgs.gov/gip/deserts/features/
 * NPS, Alpine Tundra Ecosystem — windblown snow, rocky ridges, patchy
 * permafrost, and low vegetation above the treeline:
 * https://www.nps.gov/romo/learn/nature/alpine_tundra_ecosystem.htm
 * USDA NRCS, A Soil Profile — organic surface horizons, mineral topsoil,
 * subsoil, less-weathered parent material and bedrock:
 * https://www.nrcs.usda.gov/resources/education-and-teaching-materials/a-soil-profile
 * NPS, Wetland Vegetation — moisture transitions from deep water through
 * saturated soil and rooted plants into uplands:
 * https://www.nps.gov/yose/learn/nature/wetlands.htm
 *
 * A game-scale cross-section model, not a climate or soil prediction. The
 * existing lake, crater, settlement and cave masks are applied by the caller.
 */
(function(root, factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NaturalRegions=api;
})(globalThis,function(){
  'use strict';

  const MATERIAL=Object.freeze({
    soil:1,rock:2,sand:3,ice:11,mud:12,gravel:13,humus:14,limestone:15,snow:16
  });
  const names=Object.freeze(['forest','boreal','grassland','desert','tundra','wetland']);
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const ease=t=>t*t*t*(t*(t*6-15)+10);
  const smooth=(a,b,x)=>ease(clamp((x-a)/(b-a)));
  function knot(seed,x,salt){
    let h=(seed|0)^Math.imul(x,0x9e3779b1)^Math.imul(salt,0x85ebca6b);
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function noise(seed,x,spacing,salt){
    const u=x/spacing,i=Math.floor(u),t=ease(u-i);
    return knot(seed,i,salt)*(1-t)+knot(seed,i+1,salt)*t;
  }
  function expanded(v){return clamp(.5+(v-.5)*1.28);}
  function zone(seed,x,eco){
    // Broad continental belts with secondary local gradients; neither field
    // contains a random per-cell component. Widths are intentionally larger
    // than the 248-cell cave/site spacing.
    const temperature=expanded(.69*noise(seed,x,1320,5101)+.31*noise(seed,x,680,5107));
    const moisture=expanded(.72*noise(seed,x,1560,5113)+.28*noise(seed,x,740,5119));
    const rockiness=noise(seed,x,470,5123);
    const lowland=noise(seed,x,660,5129);
    const wetness=clamp(.82*moisture+.18*lowland);
    const tundra=1-smooth(.245,.39,temperature);
    const boreal=(1-tundra)*(1-smooth(.39,.54,temperature));
    const temperate=Math.max(0,1-tundra-boreal);
    const dry=1-smooth(.265,.445,moisture);
    const wet=smooth(.64,.83,wetness);
    const wooded=smooth(.43,.62,moisture);
    const desert=temperate*dry;
    const wetland=temperate*(1-dry)*wet;
    const forest=temperate*(1-dry)*(1-wet)*wooded;
    const grassland=temperate*(1-dry)*(1-wet)*(1-wooded);
    const weights={forest,boreal,grassland,desert,tundra,wetland};
    let name=names[0];
    for(const n of names)if(weights[n]>weights[name])name=n;
    return {name,temperature,moisture,rockiness,wetness,weights};
  }

  function dunes(seed,x){
    // A field of asymmetric dune crests in suitable sedimentary districts,
    // with smooth windward approach and a shorter lee slope. Vary amplitude,
    // sand availability and phase over much wider intervals; no stamped
    // identical hills. A pavement district has nearly no dune relief.
    const sand=smooth(.34,.69,noise(seed,x,260,5141));
    const amplitude=(6+12*noise(seed,x,320,5143))*sand;
    const phase=x/74+1.6*(noise(seed,x,540,5147)-.5);
    const u=phase-Math.floor(phase),crest=.69;
    const h=u<crest?smooth(0,crest,u):1-smooth(crest,1,u);
    return {sand,raise:amplitude*h};
  }
  function heightDelta(seed,x,base,eco){
    const z=zone(seed,x,eco),w=z.weights,d=dunes(seed,x);
    const talus=(3+9*z.rockiness)*noise(seed,x,170,5153);
    const meadow=(noise(seed,x,390,5157)-.5)*7;
    // Snow and talus soften the crest of suitable cold uplands; the humid
    // lowland factor gently reduces slope rather than filling arbitrary dry
    // depressions with water. Positive y is down in the existing world.
    const raised=-w.desert*d.raise-(w.tundra+.35*w.boreal)*talus;
    const flatten=(112-base)*.24*w.wetland;
    return Math.round(clamp(raised+flatten+meadow*(1-w.desert),-22,12));
  }

  function profile(seed,x,eco){
    const z=zone(seed,x,eco),n=(spacing,salt)=>noise(seed,x,spacing,salt);
    const j=n(160,5161),k=n(350,5167),grain=n(200,5171);
    // The carbonate host bed is a regional deposit, not white crystals
    // sprinkled into unrelated rock. Ore hosts may override this deep layer.
    const bedrock=n(900,5179)>.53?MATERIAL.limestone:MATERIAL.rock;
    const d=dunes(seed,x);
    const cover=Math.round(2+4*j);
    let p;
    switch(z.name){
      case 'desert': {
        // A drier basin has broad sand sheets and their dunes, but exposed
        // stony pavement and parent gravel remain in other parts of the basin.
        const sand=d.sand>.38;
        const surface=sand?MATERIAL.sand:MATERIAL.gravel;
        const cap=sand?Math.round(3+16*d.sand+4*j):Math.round(2+4*j);
        p={surface,cap,second:MATERIAL.gravel,secondEnd:cap+7+Math.round(12*k),
           parent:MATERIAL.rock,parentEnd:cap+16+Math.round(12*k),bedrock};
        break;
      }
      case 'tundra': {
        // Moist, sufficiently cold landscapes accumulate snow/drift and a
        // buried frozen lens; wind-exposed ridges instead reveal angular
        // gravel. Ice never appears in warm profiles.
        const snowFactor=(1-smooth(.28,.44,z.temperature))*smooth(.30,.55,z.moisture)*smooth(.23,.65,n(135,5183));
        const snowDepth=snowFactor>.16?Math.round(1+8*snowFactor):0;
        const surface=snowDepth?MATERIAL.snow:MATERIAL.gravel;
        const cap=snowDepth||Math.round(2+3*j);
        const parentEnd=cap+13+Math.round(12*k);
        const frost=(z.temperature<.29&&z.moisture>.42&&n(280,5189)>.43);
        const frostStart=cap+5+Math.round(5*j),frostEnd=frostStart+5+Math.round(10*k);
        p={surface,cap,second:MATERIAL.gravel,secondEnd:cap+Math.round(4+7*j),
           parent:MATERIAL.soil,parentEnd,bedrock,frost,frostStart,frostEnd};
        break;
      }
      case 'boreal': {
        // Thin organic forest floor, mineral horizon, weathered parent.
        // Snow occurs only at the cool, moist end of the boreal transition.
        const snowFactor=(1-smooth(.30,.44,z.temperature))*smooth(.36,.66,z.moisture)*smooth(.38,.70,n(150,5191));
        const snowDepth=snowFactor>.25?Math.round(1+5*snowFactor):0;
        const organic=cover;
        p={surface:snowDepth?MATERIAL.snow:MATERIAL.humus,cap:snowDepth||organic,
          second:snowDepth?MATERIAL.humus:MATERIAL.soil,
          secondEnd:snowDepth+organic+(snowDepth?0:Math.round(7+7*k)),
          third:MATERIAL.soil,thirdEnd:snowDepth+organic+Math.round(7+7*k),
          parent:MATERIAL.gravel,parentEnd:snowDepth+organic+Math.round(20+14*k),bedrock};
        break;
      }
      case 'wetland': {
        // Organic accumulation / fine wet sediment over mineral subsoil;
        // real shallow water and saturated shoreline are resolved by the
        // explicit hydrology module, not inferred solely from this province.
        const peat=n(170,5197)>.51,cap=peat?cover:Math.round(3+8*z.wetness);
        p={surface:peat?MATERIAL.humus:MATERIAL.mud,cap,second:MATERIAL.mud,
          secondEnd:cap+6+Math.round(10*k),third:MATERIAL.soil,thirdEnd:cap+14+Math.round(12*k),
          parent:MATERIAL.gravel,parentEnd:cap+24+Math.round(16*k),bedrock};
        break;
      }
      case 'grassland': {
        // A thinner litter layer, thicker rooted mineral horizon than
        // boreal forest, and weathered parent sediment.
        const organic=1+Math.round(2*j),sub=organic+12+Math.round(11*k);
        p={surface:MATERIAL.humus,cap:organic,second:MATERIAL.soil,secondEnd:sub,
          parent:grain>.58?MATERIAL.gravel:MATERIAL.soil,parentEnd:sub+8+Math.round(12*j),bedrock};
        break;
      }
      default: {
        // Ordinary moist forest: litter / humus, rooted mineral topsoil,
        // weathered parent material, consolidated rock.
        const organic=cover,sub=organic+8+Math.round(10*k);
        p={surface:MATERIAL.humus,cap:organic,second:MATERIAL.soil,secondEnd:sub,
          parent:grain>.32?MATERIAL.gravel:MATERIAL.soil,parentEnd:sub+10+Math.round(12*j),bedrock};
      }
    }
    return {zone:z,...p};
  }
  function materialFor(p,depth,oldMaterial){
    if(depth<0)return 0;
    // Preserve a buried natural ore-bearing seam if the caller supplies its
    // prior native material. Never overwrite a cave void via this helper.
    if(oldMaterial===0)return 0;
    if(depth>=p.parentEnd&&oldMaterial===6)return 6;
    if(p.frost&&depth>=p.frostStart&&depth<p.frostEnd)return MATERIAL.ice;
    if(depth<p.cap)return p.surface;
    if(depth<p.secondEnd)return p.second;
    if(p.third&&depth<p.thirdEnd)return p.third;
    if(depth<p.parentEnd)return p.parent;
    return p.bedrock;
  }
  function column(seed,x,eco){
    const p=profile(seed,x,eco);
    return (depth,oldMaterial)=>materialFor(p,depth,oldMaterial);
  }
  function surfaceMaterial(seed,x,depth,eco,oldMaterial){
    return materialFor(profile(seed,x,eco),depth,oldMaterial);
  }
  // Approximate cave light and organic inputs by depth and proximity
  // to a real entrance. This is generation-time ecology, not ray tracing.
  // NPS: https://www.nps.gov/orca/learn/nature/naturalfeaturesandecosystems.htm
  // NPS: https://www.nps.gov/grba/learn/nature/cave-life.htm?fullweb=1
  function caveLife(x,y,surface,cl,entrances,wet=false){
    const d=y-surface;
    let portal=Infinity;
    if(d<90)for(const e of entrances)portal=Math.min(portal,Math.abs(e.x-x)+Math.abs(e.y-y)*1.15);
    const green=d<65&&portal<98&&cl.moisture>=.40;
    const roots=d<82&&cl.organic>.34;
    // Nutrients from shallow roots and washed-in organic matter around
    // wet passages. Deep, dry rock cannot sprout giant green colonies.
    const food=cl.organic*(1-smooth(40,235,d))+(wet?.21:0);
    const fungi=cl.moisture>.53&&cl.geothermal<.58?clamp((food-.12)*2.2):0;
    return {green,roots,fungi,depth:d};
  }
  return Object.freeze({MATERIAL,names,zone,heightDelta,profile,column,surfaceMaterial,caveLife});
});
