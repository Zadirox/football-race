'use client';

import { useEffect, useState } from 'react';
import manifest from '@/public/art/map/environment/chapter-02/hd/manifest.json';

const ART_ROOT = '/art/map/environment/chapter-02';
const WORLD_WIDTH = 4096;

const levels = manifest.levels.map((level) => ({
  ...level,
  tiles: Array.from({ length: level.cols * level.rows }, (_, index) => {
    const x = index % level.cols;
    const y = Math.floor(index / level.cols);
    const left = x * manifest.tileSize;
    const top = y * manifest.tileSize;
    const width = Math.min(manifest.tileSize, level.width - left);
    const height = Math.min(manifest.tileSize, level.height - top);
    return {
      path: level.url.replace('{x}', String(x)).replace('{y}', String(y)),
      left: left / level.width,
      top: top / level.height,
      width: width / level.width,
      height: height / level.height,
      imageWidth: (manifest.tileSize + manifest.gutter * 2) / width,
      imageHeight: (manifest.tileSize + manifest.gutter * 2) / height,
      cropLeft: manifest.gutter / width,
      cropTop: manifest.gutter / height,
    };
  }),
}));

export function WinterTerrain({ scale }: { scale: number }) {
  const [dpr, setDpr] = useState(1);
  useEffect(() => {
    const update = () => setDpr(Math.min(3, window.devicePixelRatio || 1));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const screenPixels = WORLD_WIDTH * scale * dpr;
  const detail = levels.find((level) => level.width >= screenPixels) ?? levels.at(-1)!;

  return (
    <div className="winter-terrain" aria-hidden="true">
      {detail.scale > 1 && detail.tiles.map((tile) => (
        <div
          key={tile.path}
          className="winter-terrain__tile"
          style={{
            left: `${tile.left * 100}%`,
            top: `${tile.top * 100}%`,
            width: `${tile.width * 100}%`,
            height: `${tile.height * 100}%`,
          }}
        >
          {/* The packaged tiles already contain the required resolution and seam padding. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            src={`${ART_ROOT}/hd/${tile.path}`}
            style={{
              left: `${-tile.cropLeft * 100}%`,
              top: `${-tile.cropTop * 100}%`,
              width: `${tile.imageWidth * 100}%`,
              height: `${tile.imageHeight * 100}%`,
            }}
          />
        </div>
      ))}
    </div>
  );
}
