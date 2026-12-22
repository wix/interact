import ammonite from './assets/ammonite-fossil.jpg';
import conch from './assets/conch-shell.jpg';
import desertPool from './assets/desert-mirror-pool.jpg';
import dolmen from './assets/dolmen-stones.jpg';
import fern from './assets/fern-fiddlehead.jpg';
import horse from './assets/folk-horse-figurine.jpg';
import leafVeins from './assets/leaf-veins.jpg';
import lily from './assets/lily-flower.jpg';
import moon from './assets/moon-surface.jpg';
import scallop from './assets/scallop-shell.jpg';
import snail from './assets/snail-shell.jpg';
import petroglyph from './assets/spiral-petroglyph.jpg';
import stoneMask from './assets/stone-mask.jpg';
import pendant from './assets/stone-pendant.jpg';
import tallGrass from './assets/tall-grass.jpg';
import topoMap from './assets/topographic-map.jpg';
import ripples from './assets/water-ripples.jpg';

export interface Photo {
  src: string;
  width: number;
  height: number;
}

const photo = (src: string, width: number, height: number): Photo => ({ src, width, height });

export const photos = {
  ammonite: photo(ammonite, 578, 417),
  conch: photo(conch, 414, 419),
  desertPool: photo(desertPool, 413, 420),
  dolmen: photo(dolmen, 278, 280),
  fern: photo(fern, 207, 280),
  horse: photo(horse, 416, 420),
  leafVeins: photo(leafVeins, 403, 417),
  lily: photo(lily, 762, 417),
  moon: photo(moon, 415, 419),
  scallop: photo(scallop, 390, 407),
  snail: photo(snail, 419, 407),
  petroglyph: photo(petroglyph, 404, 407),
  stoneMask: photo(stoneMask, 414, 417),
  pendant: photo(pendant, 479, 416),
  tallGrass: photo(tallGrass, 274, 280),
  topoMap: photo(topoMap, 276, 280),
  ripples: photo(ripples, 854, 419),
};

export interface MediaOptions {
  /** Class of the outer clipping layer. */
  clip: string;
  /** Extra classes for the moving layer. */
  wrapper?: string;
  /** Empty for decorative images. */
  alt: string;
}

/**
 * An image in clip, wrapper and media layers marked with `data-motion-part`, the structure
 * background-scroll presets animate.
 */
export function media(image: Photo, { clip, wrapper, alt }: MediaOptions): string {
  return `<div class="${clip}" data-motion-part="MEDIA_CLIP"><div class="media-wrapper${wrapper ? ` ${wrapper}` : ''}" data-motion-part="MEDIA_WRAPPER"><img class="media" data-motion-part="MEDIA" src="${image.src}" width="${image.width}" height="${image.height}" alt="${alt}" decoding="async"></div></div>`;
}
