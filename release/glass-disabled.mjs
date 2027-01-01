// Deliberately no Fancy Orb source, presets, thumbnails, derivatives or shader code in the disabled build.
export const FANCY_PRESETS=Object.freeze([]);
export const isCurrentGlassCapture=(revision,instance,generation,active)=>revision===generation&&instance===active;
export function renderFancyThumbnails(){return [];}
export function mountGlass(){throw Error('Glass collection unavailable');}
export function mountFancyGallery(){throw Error('Glass collection unavailable');}
