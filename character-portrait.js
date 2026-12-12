/* Color and composite pre-rendered character art in the browser. */
window.createCharacterPortrait = function (container) {
 const {width, height, bodies, accessories} = CharacterArt;
 const canvas = document.createElement('canvas');
 canvas.width = width;
 canvas.height = height;
 canvas.setAttribute('role', 'img');
 canvas.setAttribute('aria-label', '探索者の立ち絵');
 const status = document.createElement('p');
 status.className = 'portraitStatus';
 status.setAttribute('role', 'status');
 container.replaceChildren(canvas, status);

 const ctx = canvas.getContext('2d');
 const buffer = document.createElement('canvas');
 buffer.width = width;
 buffer.height = height;
 const scratch = buffer.getContext('2d', {willReadFrequently:true});
 const images = new Map();
 const tinted = new Map();
 const midtones = {skin:.65, hairColor:.25, eyeColor:.42, clothColor:.48, accent:.55};
 let version = 0;

 function load(file) {
  if (!images.has(file)) {
   const img = new Image();
   const ready = new Promise((resolve, reject) => {
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(file));
    img.src = 'assets/characters/' + file + '.webp';
   });
   images.set(file, ready);
   ready.catch(() => images.delete(file));
  }
  return images.get(file);
 }

 function layer(file, channels, appearance) {
  const colors = channels.map(key => appearance[key]);
  const cacheKey = [file, ...colors].join('/');
  if (tinted.has(cacheKey)) return tinted.get(cacheKey);
  const ready = Promise.all([load(file), channels.length ? load(file + '-mask') : null]).then(([image, mask]) => {
   if (!mask) return image;
   scratch.clearRect(0, 0, width, height);
   scratch.drawImage(mask, 0, 0);
   const weights = scratch.getImageData(0, 0, width, height).data;
   scratch.clearRect(0, 0, width, height);
   scratch.drawImage(image, 0, 0);
   const pixels = scratch.getImageData(0, 0, width, height);
   const raw = pixels.data;
   const rgb = colors.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
   for (let i = 0; i < raw.length; i += 4) {
    if (!raw[i + 3]) continue;
    const shade = (raw[i]*.2126 + raw[i+1]*.7152 + raw[i+2]*.0722) / 255;
    for (let channel = 0; channel < rgb.length; channel++) {
     const strength = weights[i + channel] / 255;
     if (!strength) continue;
     for (let c = 0; c < 3; c++) {
      const pivot = midtones[channels[channel]];
      const target = shade < pivot ? rgb[channel][c] * shade / pivot :
       rgb[channel][c] + (255 - rgb[channel][c]) * (shade - pivot) / (1 - pivot);
      raw[i+c] += (target - raw[i+c]) * strength;
     }
    }
   }
   const result = document.createElement('canvas');
   result.width = width;
   result.height = height;
   result.getContext('2d').putImageData(pixels, 0, 0);
   return result;
  });
  if (tinted.size >= 24) tinted.delete(tinted.keys().next().value);
  tinted.set(cacheKey, ready);
  ready.catch(() => tinted.delete(cacheKey));
  return ready;
 }

 return async function draw(appearance) {
  const ticket = ++version;
  const {sex, body, clothing, face, eyes, brows, hair, accessory} = appearance;
  const art = bodies[sex];
  const part = (name, index, colors = []) => art[name][index] && layer(art[name][index], colors, appearance);
  const item = accessories[accessory];
  try {
   if (!container.dataset.ready) status.textContent = '立ち絵を読み込み中…';
   const [base, jacket, features, gaze, brow, hairstyle, ornament] = await Promise.all([
    layer(art.base, ['skin', 'clothColor', 'accent'], appearance),
    part('clothing', clothing, ['clothColor', 'accent']), part('face', face, ['skin']),
    part('eyes', eyes, ['skin', 'eyeColor']), part('brows', brows, ['skin', 'hairColor']),
    part('hair', hair, ['hairColor']), item && layer(item.file, ['accent'], appearance)
   ]);
   if (ticket !== version) return;
   ctx.clearRect(0, 0, width, height);
   ctx.save();
   const physique = [.94, 1, 1.06][body];
   ctx.translate(width/2, 0);
   ctx.scale(physique, 1);
   ctx.translate(-width/2, 0);
   for (const image of [base, jacket, features, gaze, brow, hairstyle]) {
    if (image) ctx.drawImage(image, 0, 0);
   }
   if (ornament) {
    const [x, y, scale] = art.mounts[accessory];
    ctx.translate(x + appearance.accessoryX * 2, y + appearance.accessoryY * 2);
    ctx.rotate(appearance.accessoryRotation * Math.PI / 180);
    ctx.scale(scale * appearance.accessoryScale, scale * appearance.accessoryScale);
    ctx.drawImage(ornament, -item.anchor[0], -item.anchor[1]);
   }
   ctx.restore();
   container.dataset.ready = 'true';
   status.textContent = '';
  } catch (error) {
   if (ticket !== version) return;
   delete container.dataset.ready;
   status.textContent = '立ち絵を表示できません。選び直すと再試行します。';
   console.error('Character art:', error);
  }
 };
};
