import { loadImage, type ImageSource } from './render';

export const imagePaths: Record<string, string> = {
  player: '/app/katsu/assets/images/bmp_103.png',
  ball: '/app/katsu/assets/images/bmp_104.png',
  court: '/app/katsu/assets/images/bmp_106.png',
  smallPlayer: '/app/katsu/assets/images/bmp_113.png',
  shadow: '/app/katsu/assets/images/bmp_114.png',
  player2: '/app/katsu/assets/images/bmp_115.png',
  wave: '/app/katsu/assets/images/bmp_119.png',
  bg2: '/app/katsu/assets/images/bmp_120.png',
  bg3: '/app/katsu/assets/images/bmp_121.png',
  logo: '/app/katsu/assets/images/bmp_122.png',
  digits: '/app/katsu/assets/images/bmp_123.png',
  powerBar: '/app/katsu/assets/images/bmp_124.png',
  cursor: '/app/katsu/assets/images/bmp_125.png',
  menuFooter: '/app/katsu/assets/images/bmp_126.png',
  vshape: '/app/katsu/assets/images/bmp_131.png',
};

let images = new Map<string, ImageSource>();
let ready = Promise.resolve();

export async function init(): Promise<void> {
  ready = (async () => {
    const keys = Object.keys(imagePaths);
    const promises = keys.map((k) => loadImage(imagePaths[k]).then((img) => images.set(k, img)));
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
