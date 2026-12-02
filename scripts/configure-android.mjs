import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
const stringsPath = path.join(androidResDir, 'values', 'strings.xml');
const logoSourcePath = path.join(
  rootDir,
  'public',
  'assets',
  'aistudio',
  'file_0000000048f082089442793975541808_ad3f03d8.png'
);

// 1. Update App Name in strings.xml to "Sn Player"
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml
    .replace(/<string name="app_name">[^<]*<\/string>/g, '<string name="app_name">Sn Player</string>')
    .replace(
      /<string name="title_activity_main">[^<]*<\/string>/g,
      '<string name="title_activity_main">Sn Player</string>'
    );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log('Updated strings.xml with app name: Sn Player');
}

// 2. Add Storage & Media permissions + safe application attributes in AndroidManifest.xml
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  const permissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-permission android:name="android.permission.WAKE_LOCK" />',
  ];

  const missingPermissions = permissions.filter((perm) => {
    const nameMatch = perm.match(/android:name="([^"]+)"/);
    return nameMatch && !manifest.includes(nameMatch[1]);
  });

  if (missingPermissions.length > 0) {
    manifest = manifest.replace(
      /<application\b/,
      `${missingPermissions.join('\n    ')}\n\n    <application`
    );
  }

  // Safely add each <application> attribute only if not already present (prevents duplicate XML attribute errors)
  const appTagMatch = manifest.match(/<application\b[^>]*>/);
  if (appTagMatch) {
    let appTag = appTagMatch[0];
    const attrs = [
      ['android:hardwareAccelerated', 'true'],
      ['android:requestLegacyExternalStorage', 'true'],
      ['android:usesCleartextTraffic', 'true'],
    ];
    for (const [attrName, attrVal] of attrs) {
      if (!appTag.includes(`${attrName}=`)) {
        appTag = appTag.replace('<application', `<application\n        ${attrName}="${attrVal}"`);
      }
    }
    manifest = manifest.replace(appTagMatch[0], appTag);
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Updated AndroidManifest.xml with media permissions and hardware acceleration');
}

// 3. Apply uploaded Sn Player logo cleanly to Android launcher icons (resized per DPI to keep APK small & crisp)
if (fs.existsSync(logoSourcePath) && fs.existsSync(androidResDir)) {
  // Remove adaptive icon XMLs so Android renders the exact uploaded Sn Player PNG logo
  const adaptiveDir = path.join(androidResDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(adaptiveDir)) {
    fs.rmSync(adaptiveDir, { recursive: true, force: true });
  }

  let hasImageMagick = false;
  try {
    execFileSync('convert', ['-version'], { stdio: 'ignore' });
    hasImageMagick = true;
  } catch {
    hasImageMagick = false;
  }

  const mipmapTargets = [
    { dir: 'mipmap-mdpi', size: 48 },
    { dir: 'mipmap-hdpi', size: 72 },
    { dir: 'mipmap-xhdpi', size: 96 },
    { dir: 'mipmap-xxhdpi', size: 144 },
    { dir: 'mipmap-xxxhdpi', size: 192 },
  ];

  for (const { dir, size } of mipmapTargets) {
    const targetDir = path.join(androidResDir, dir);
    if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

    const outLauncher = path.join(targetDir, 'ic_launcher.png');
    const outRound = path.join(targetDir, 'ic_launcher_round.png');
    const outForeground = path.join(targetDir, 'ic_launcher_foreground.png');

    if (hasImageMagick) {
      execFileSync('convert', [logoSourcePath, '-resize', `${size}x${size}!`, outLauncher]);
      fs.copyFileSync(outLauncher, outRound);
      fs.copyFileSync(outLauncher, outForeground);
    } else if (dir === 'mipmap-xxxhdpi') {
      fs.copyFileSync(logoSourcePath, outLauncher);
      fs.copyFileSync(logoSourcePath, outRound);
      fs.copyFileSync(logoSourcePath, outForeground);
    } else {
      // Remove default Capacitor icons from lower-DPI folders so Android scales down our xxxhdpi logo cleanly
      for (const f of [outLauncher, outRound, outForeground]) {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
    }
  }
  console.log(
    hasImageMagick
      ? 'Resized and applied Sn Player logo across all Android mipmap densities'
      : 'Applied Sn Player logo to mipmap-xxxhdpi'
  );
} else {
  console.warn('Warning: Uploaded logo file not found at', logoSourcePath);
}
