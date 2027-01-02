import { loadImage, type ImageSource } from './render';

export const imagePaths: Record<string, string> = {
  player: '/app/katsu/images/bmp_103.png',
  ball: '/app/katsu/images/bmp_104.png',
  sky: '/app/katsu/images/bmp_106.png',
  ready: '/app/katsu/images/bmp_113.png',
  shadow: '/app/katsu/images/bmp_114.png',
  title: '/app/katsu/images/bmp_115.png',
  beachTitle: '/app/katsu/images/bmp_119.png',
  tile: '/app/katsu/images/bmp_120.png',
  menuChar2: '/app/katsu/images/bmp_121.png',
  menuItem: '/app/katsu/images/bmp_122.png',
  digits: '/app/katsu/images/bmp_123.png',
  menuText1: '/app/katsu/images/bmp_124.png',
  cursor: '/app/katsu/images/bmp_125.png',
  menuFooter: '/app/katsu/images/bmp_126.png',
  vshape: '/app/katsu/images/bmp_131.png',
};

const redKeyImages = new Set(['beachTitle']);

let images = new Map<string, ImageSource>();
let ready = Promise.resolve();

export async function init(): Promise<void> {
  ready = (async () => {
    const keys = Object.keys(imagePaths);
    const promises = keys.map((k) =>
      loadImage(imagePaths[k], redKeyImages.has(k)).then((img) => images.set(k, img)),
    );
    await Promise.all(promises);
  })();
  await ready;
}

export function get(key: keyof typeof imagePaths): ImageSource {
  const img = images.get(key);
  if (!img) throw new Error('missing image: ' + key);
  return img;
}

export function all(): Map<string, ImageSource> {
  return new Map(images);
}
