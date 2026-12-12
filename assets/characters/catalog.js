/* Slot indices match Expedition appearance saves. Every portrait layer uses the same canvas. */
window.CharacterArt = {
 width: 464,
 height: 640,
 labels: {
  hair: ['ショート', 'ウェーブ', 'ハイライトショート'],
  face: ['穏やか', '標準', '引き締め'],
  eyes: ['細め', '標準', '見開き'],
  brows: ['上がり', '標準', '下がり'],
  clothing: ['探査スーツ', 'フィールドジャケット', '補強ハーネス'],
  accessory: ['なし', '隊章', 'ゴーグル']
 },
 bodies: ['male', 'female'].map((folder, index) => {
  const files = (...names) => names.map(name => name && folder + '/' + name);
  return {
   base: files('base')[0],
   hair: files('hair-short', 'hair-wave', 'hair-swept'),
   face: files('face-soft', null, 'face-firm'),
   eyes: files('eyes-narrow', 'eyes-natural', 'eyes-wide'),
   brows: files('brows-up', null, 'brows-down'),
   clothing: files(null, 'jacket', 'harness'),
   mounts: [null, [index ? 336 : 353, 446, .13], [232, 182, .41]]
  };
 }),
 accessories: [null, {file:'pin', anchor:[232,320]}, {file:'goggles', anchor:[232,320]}]
};
