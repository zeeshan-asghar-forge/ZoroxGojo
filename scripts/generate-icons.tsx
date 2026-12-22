/**
 * Generates the PWA PNG icons into public/icons/ using next/og ImageResponse.
 * Run with: npx tsx scripts/generate-icons.mts
 */
import { ImageResponse } from 'next/og';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

function iconElement(size: number) {
  const half = size / 2;
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: '#000000',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          width: size * 0.62,
          height: size * 0.62,
          borderRadius: half * 0.62,
          background: '#1C1C1E',
          display: 'flex',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: '50%',
            background: '#FF9F0A',
            borderRadius: `${half * 0.62}px 0 0 ${half * 0.62}px`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: '50%',
            background: '#0A84FF',
            borderRadius: `0 ${half * 0.62}px ${half * 0.62}px 0`,
          }}
        />
      </div>
    </div>
  );
}

async function render(size: number): Promise<Buffer> {
  const res = new ImageResponse(iconElement(size), {
    width: size,
    height: size,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  return buf;
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'public/icons');
  await mkdir(outDir, { recursive: true });

  const targets: [string, number][] = [
    ['icon-192.png', 192],
    ['icon-512.png', 512],
    ['icon-maskable.png', 512],
    ['apple-touch-icon.png', 180],
  ];

  for (const [name, size] of targets) {
    const buf = await render(size);
    await writeFile(path.join(outDir, name), buf);
    console.log(`wrote public/icons/${name} (${buf.length} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
