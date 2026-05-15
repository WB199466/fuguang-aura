/**
 * 缩略图生成脚本
 * 为所有壁纸图片生成缩略图版本，优先生成 webp 格式
 */

const fs = require('fs');
const path = require('path');

// 动态导入 sharp（仅在需要时）
let sharp;
try {
  sharp = require('sharp');
} catch (e) {
  console.warn('⚠️ sharp 未安装，跳过缩略图生成。请运行: npm install sharp');
  console.warn('⚠️ 网站将继续使用原图，图片加载可能较慢');
  process.exit(0);
}

const IMAGES_DIR = path.join(__dirname, '..', 'public', 'images');
const THUMBS_DIR = path.join(IMAGES_DIR, 'thumbs');

// 缩略图规格配置
const THUMBNAIL_SIZES = {
  // 列表/卡片用缩略图：宽度480px，质量75
  card: { width: 480, quality: 75, suffix: '' },
  // 轮播图用中等尺寸：宽度960px，质量80
  carousel: { width: 960, quality: 80, suffix: '-carousel' },
};

// 支持的图片格式
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];

// 需要处理的目录
const PROCESS_DIRS = [
  'carousel-top',
  'carousel-bottom',
  'landscape',
  'anime',
  'abstract',
  'people',
  'animals',
  'tech',
  'minimalist',
  'art',
  'wallpapers',
  'categories',
];

// 存储生成的缩略图路径映射
const thumbnailMap = {};

async function generateThumbnail(srcPath, destPath, width, quality) {
  // 确保目标目录存在
  const destDir = path.dirname(destPath);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  // 检查源文件是否存在
  if (!fs.existsSync(srcPath)) {
    return false;
  }

  try {
    // 优先生成 webp 格式
    const webpDest = destPath.replace(/\.[^.]+$/, '.webp');
    
    await sharp(srcPath)
      .resize(width, null, {
        withoutEnlargement: true,
        fit: 'inside',
      })
      .webp({ quality })
      .toFile(webpDest);
    
    // 如果原图是 webp，也复制一份 jpg 版本用于兼容性
    if (srcPath.toLowerCase().endsWith('.webp')) {
      const jpgDest = destPath.replace(/\.[^.]+$/, '.jpg');
      await sharp(srcPath)
        .resize(width, null, {
          withoutEnlargement: true,
          fit: 'inside',
        })
        .jpeg({ quality })
        .toFile(jpgDest);
    }
    
    return true;
  } catch (err) {
    console.warn(`  ⚠️ 处理失败: ${path.basename(srcPath)} - ${err.message}`);
    return false;
  }
}

async function processDirectory(dirName, sizeConfig, suffix) {
  const srcDir = path.join(IMAGES_DIR, dirName);
  const thumbDir = path.join(THUMBS_DIR, dirName);

  if (!fs.existsSync(srcDir)) {
    console.log(`📁 目录不存在: ${dirName}`);
    return;
  }

  const files = fs.readdirSync(srcDir)
    .filter(file => IMAGE_EXTS.includes(path.extname(file).toLowerCase()));

  if (files.length === 0) {
    console.log(`📭 目录为空: ${dirName}`);
    return;
  }

  console.log(`📂 处理目录: ${dirName} (${files.length} 张图片)`);

  let successCount = 0;
  for (const file of files) {
    const srcPath = path.join(srcDir, file);
    const baseName = path.basename(file, path.extname(file));
    const destName = suffix ? `${baseName}${suffix}.webp` : `${baseName}.webp`;
    const destPath = path.join(thumbDir, destName);

    const success = await generateThumbnail(srcPath, destPath, sizeConfig.width, sizeConfig.quality);
    if (success) {
      successCount++;
      // 记录缩略图路径映射（相对于 public）
      const srcRelative = `/images/${dirName}/${file}`;
      const thumbRelative = `/images/thumbs/${dirName}/${destName}`;
      thumbnailMap[srcRelative] = thumbRelative;
    }
  }

  console.log(`  ✅ 完成: ${successCount}/${files.length} 张`);
}

async function main() {
  console.log('🖼️  开始生成缩略图...\n');

  // 确保 thumbs 目录存在
  if (!fs.existsSync(THUMBS_DIR)) {
    fs.mkdirSync(THUMBS_DIR, { recursive: true });
  }

  // 处理卡片缩略图
  console.log('📐 生成卡片缩略图 (480px)...');
  for (const dir of PROCESS_DIRS) {
    await processDirectory(dir, THUMBNAIL_SIZES.card, '');
  }

  // 处理轮播图缩略图
  console.log('\n📐 生成轮播图缩略图 (960px)...');
  for (const dir of ['carousel-top', 'carousel-bottom']) {
    await processDirectory(dir, THUMBNAIL_SIZES.carousel, '-carousel');
  }

  // 保存缩略图映射到 JSON 文件，供其他脚本使用
  const mapPath = path.join(__dirname, '..', 'data', 'thumbnail-map.json');
  fs.writeFileSync(mapPath, JSON.stringify(thumbnailMap, null, 2));
  console.log(`\n💾 缩略图映射已保存: ${mapPath}`);

  console.log('\n✅ 缩略图生成完成!');
}

main().catch(console.error);
