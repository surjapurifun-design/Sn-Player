import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const androidAppDir = path.join(rootDir, 'android', 'app');
const androidResDir = path.join(androidAppDir, 'src', 'main', 'res');
const manifestPath = path.join(androidAppDir, 'src', 'main', 'AndroidManifest.xml');
const buildGradlePath = path.join(androidAppDir, 'build.gradle');
const stringsPath = path.join(androidResDir, 'values', 'strings.xml');

const logoCandidates = [
  path.join(rootDir, 'public', 'sn-player-logo.png'),
  path.join(
    rootDir,
    'public',
    'assets',
    'aistudio',
    'file_0000000048f082089442793975541808_ad3f03d8.png'
  ),
];

const logoSourcePath = logoCandidates.find((p) => fs.existsSync(p));
if (!logoSourcePath) {
  console.error('FATAL: Sn Player logo file not found! Checked:', logoCandidates);
  process.exit(1);
}
console.log('Using Sn Player logo:', logoSourcePath);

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

// 2. Bump versionCode and versionName in android/app/build.gradle
if (fs.existsSync(buildGradlePath)) {
  let gradle = fs.readFileSync(buildGradlePath, 'utf8');
  gradle = gradle
    .replace(/versionCode\s+\d+/, 'versionCode 2')
    .replace(/versionName\s+"[^"]+"/, 'versionName "1.0.1"');
  fs.writeFileSync(buildGradlePath, gradle, 'utf8');
  console.log('Updated android/app/build.gradle to versionCode 2 / versionName 1.0.1');
}

// 3. Add Storage & Media permissions + safe application attributes in AndroidManifest.xml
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
  console.log('Updated AndroidManifest.xml');
}

// 4. Remove ALL default Capacitor vector/drawable launcher icon overrides
const staleIconFiles = [
  path.join(androidResDir, 'drawable', 'ic_launcher_background.xml'),
  path.join(androidResDir, 'drawable-v24', 'ic_launcher_foreground.xml'),
  path.join(androidResDir, 'drawable-anydpi-v24', 'ic_launcher_foreground.xml'),
  path.join(androidResDir, 'drawable-anydpi-v24', '$ic_launcher_foreground__0.xml'),
];
for (const stale of staleIconFiles) {
  if (fs.existsSync(stale)) {
    fs.unlinkSync(stale);
    console.log('Removed default Capacitor icon file:', path.relative(rootDir, stale));
  }
}

// Check for ImageMagick convert
let hasConvert = false;
try {
  execFileSync('convert', ['-version'], { stdio: 'ignore' });
  hasConvert = true;
} catch {
  hasConvert = false;
}

// 5. Write Adaptive Icon background color (#000000 matches outer frame of Sn Player logo seamlessly)
const valuesDir = path.join(androidResDir, 'values');
if (!fs.existsSync(valuesDir)) fs.mkdirSync(valuesDir, { recursive: true });
fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#000000</color>
</resources>
`,
  'utf8'
);

// 6. Write Adaptive Icon XMLs (Android 8+ / ColorOS / OneUI / MIUI / Pixel)
const adaptiveDir = path.join(androidResDir, 'mipmap-anydpi-v26');
if (!fs.existsSync(adaptiveDir)) fs.mkdirSync(adaptiveDir, { recursive: true });

const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
fs.writeFileSync(path.join(adaptiveDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
fs.writeFileSync(path.join(adaptiveDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');

// 7. Generate crisp PNG launcher icons AND properly padded adaptive foreground icons across all DPIs
const mipmapTargets = [
  { dir: 'mipmap-mdpi', legacySize: 48, adaptiveSize: 108 },
  { dir: 'mipmap-hdpi', legacySize: 72, adaptiveSize: 162 },
  { dir: 'mipmap-xhdpi', legacySize: 96, adaptiveSize: 216 },
  { dir: 'mipmap-xxhdpi', legacySize: 144, adaptiveSize: 324 },
  { dir: 'mipmap-xxxhdpi', legacySize: 192, adaptiveSize: 432 },
];

for (const { dir, legacySize, adaptiveSize } of mipmapTargets) {
  const targetDir = path.join(androidResDir, dir);
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  const outLauncher = path.join(targetDir, 'ic_launcher.png');
  const outRound = path.join(targetDir, 'ic_launcher_round.png');
  const outForeground = path.join(targetDir, 'ic_launcher_foreground.png');

  if (hasConvert) {
    // Legacy icon (full square)
    execFileSync('convert', [
      logoSourcePath,
      '-filter',
      'Lanczos',
      '-resize',
      `${legacySize}x${legacySize}!`,
      outLauncher,
    ]);
    fs.copyFileSync(outLauncher, outRound);

    // Adaptive foreground icon: logo scaled cleanly to 74% safe zone centered on black/transparent canvas
    // so circular/squircle launcher masks never crop the face or "SN Player" text
    const innerSize = Math.round(adaptiveSize * 0.74);
    execFileSync('convert', [
      logoSourcePath,
      '-filter',
      'Lanczos',
      '-resize',
      `${innerSize}x${innerSize}!`,
      '-background',
      'none',
      '-gravity',
      'center',
      '-extent',
      `${adaptiveSize}x${adaptiveSize}`,
      outForeground,
    ]);
  } else {
    fs.copyFileSync(logoSourcePath, outLauncher);
    fs.copyFileSync(logoSourcePath, outRound);
    fs.copyFileSync(logoSourcePath, outForeground);
  }
}
console.log('Generated Sn Player legacy + adaptive launcher icons across all Android DPIs');

// 8. Replace all default Capacitor splash.png files with dark Sn Player branded splash
function findSplashFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findSplashFiles(full));
    } else if (entry.name === 'splash.png') {
      results.push(full);
    }
  }
  return results;
}

const splashFiles = findSplashFiles(androidResDir);
for (const splashPath of splashFiles) {
  if (hasConvert) {
    const isLand = splashPath.includes('-land-');
    const w = isLand ? 960 : 540;
    const h = isLand ? 540 : 960;
    const logoDim = 220;
    execFileSync('convert', [
      '-size',
      `${w}x${h}`,
      'xc:#080b12',
      '(',
      logoSourcePath,
      '-filter',
      'Lanczos',
      '-resize',
      `${logoDim}x${logoDim}!`,
      ')',
      '-gravity',
      'center',
      '-composite',
      splashPath,
    ]);
  } else {
    fs.copyFileSync(logoSourcePath, splashPath);
  }
}
console.log(`Replaced ${splashFiles.length} splash screen image(s) with Sn Player branding`);
