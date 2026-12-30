export class ImageSource {
  readonly element: HTMLImageElement | HTMLCanvasElement;
  constructor(element: HTMLImageElement | HTMLCanvasElement) {
    this.element = element;
  }
}

export function loadImage(src: string, redKey = false): Promise<ImageSource> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (!redKey) {
        resolve(new ImageSource(img));
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] === 255 && px[i + 1] === 0 && px[i + 2] === 0) px[i + 3] = 0;
      }
      ctx.putImageData(data, 0, 0);
      resolve(new ImageSource(canvas));
    };
    img.onerror = () => reject(new Error('failed to load: ' + src));
    img.src = src;
  });
}

export class Renderer {
  private canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  private width: number;
  private height: number;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.width = width;
    this.height = height;
    canvas.width = width;
    canvas.height = height;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
  }

  fill(color: string, x: number, y: number, w: number, h: number): void {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, w, h);
  }

  clear(): void {
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  draw(
    img: ImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void {
    this.ctx.drawImage(img.element, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  clip(x: number, y: number, w: number, h: number): void {
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(x, y, w, h);
    this.ctx.clip();
  }

  restore(): void {
    this.ctx.restore();
  }
}
