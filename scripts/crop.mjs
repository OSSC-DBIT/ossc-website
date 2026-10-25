// Splits a tall PNG into viewable segments. Usage: node scripts/crop.mjs <in.png> <segmentHeight> [maxSegments]
// Writes <in>-1.png, <in>-2.png ... using PowerShell's System.Drawing (Windows only, dev helper).
import { execFileSync } from 'node:child_process';

const [input, seg = '1800', max = '8'] = process.argv.slice(2);
const ps = `
Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile('${input.replace(/'/g, "''")}')
$h = ${Number(seg)}; $n = [Math]::Min(${Number(max)}, [Math]::Ceiling($img.Height / $h))
for ($i = 0; $i -lt $n; $i++) {
  $y = $i * $h; $hh = [Math]::Min($h, $img.Height - $y)
  $bmp = New-Object System.Drawing.Bitmap $img.Width, $hh
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.DrawImage($img, (New-Object System.Drawing.Rectangle 0, 0, $img.Width, $hh), (New-Object System.Drawing.Rectangle 0, $y, $img.Width, $hh), [System.Drawing.GraphicsUnit]::Pixel)
  $out = '${input.replace(/\.png$/, '').replace(/'/g, "''")}-' + ($i + 1) + '.png'
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose(); $out
}
$img.Dispose()
`;
console.log(execFileSync('pwsh', ['-NoProfile', '-Command', ps]).toString().trim());
