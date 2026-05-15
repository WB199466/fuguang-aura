const fs = require('fs');
const path = require('path');

const IMAGES_DIR = path.join(__dirname, '..', 'public', 'images');
const DATA_DIR = path.join(__dirname, '..', 'data');

// 支持的图片格式
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

// 加载缩略图映射
function loadThumbnailMap() {
  const mapPath = path.join(DATA_DIR, 'thumbnail-map.json');
  if (fs.existsSync(mapPath)) {
    return JSON.parse(fs.readFileSync(mapPath, 'utf-8'));
  }
  return {};
}

function getImagesFromDir(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  return fs.readdirSync(dirPath)
    .filter(file => IMAGE_EXTS.includes(path.extname(file).toLowerCase()))
    .map(file => `/images/${path.basename(dirPath)}/${file}`);
}

// 获取缩略图路径
function getThumbnailPath(imagePath, thumbnailMap) {
  // 优先使用预生成的缩略图
  if (thumbnailMap[imagePath]) {
    return thumbnailMap[imagePath];
  }
  // 如果没有预生成，尝试构建缩略图路径
  const thumbPath = imagePath
    .replace('/images/', '/images/thumbs/')
    .replace(/\.[^.]+$/, '.webp');
  return thumbPath;
}

// 1. 生成轮播数据 - 分别处理 top 和 bottom
const carouselTopDir = path.join(IMAGES_DIR, 'carousel-top');
const carouselBottomDir = path.join(IMAGES_DIR, 'carousel-bottom');
const carouselTopImages = getImagesFromDir(carouselTopDir);
const carouselBottomImages = getImagesFromDir(carouselBottomDir);

const carouselTopData = carouselTopImages.map(img => ({ image: img }));
const carouselBottomData = carouselBottomImages.map(img => ({ image: img }));

fs.writeFileSync(
  path.join(DATA_DIR, 'carousel-top.json'),
  JSON.stringify(carouselTopData, null, 2)
);
console.log(`✅ carousel-top.json: ${carouselTopData.length} images`);

fs.writeFileSync(
  path.join(DATA_DIR, 'carousel-bottom.json'),
  JSON.stringify(carouselBottomData, null, 2)
);
console.log(`✅ carousel-bottom.json: ${carouselBottomImages.length} images`);

// 兼容旧版 - 合并两份数据生成旧的 carousel.json（可选）
const combinedCarousel = [...carouselTopData, ...carouselBottomData];
fs.writeFileSync(
  path.join(DATA_DIR, 'carousel.json'),
  JSON.stringify(combinedCarousel, null, 2)
);
console.log(`✅ carousel.json (combined): ${combinedCarousel.length} images`);

// 2. 生成分类封面
const categoriesData = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'categories.json'), 'utf-8'));
const thumbnailMap = loadThumbnailMap();
const coversDir = path.join(IMAGES_DIR, 'covers');
categoriesData.forEach(cat => {
  const coverPath = `/images/covers/${cat.slug}.jpg`;
  cat.coverImage = coverPath;
  cat.thumbnail = getThumbnailPath(coverPath, thumbnailMap);
});
fs.writeFileSync(
  path.join(DATA_DIR, 'categories.json'),
  JSON.stringify(categoriesData, null, 2)
);
console.log('✅ categories.json: coverImage and thumbnail fields updated');

// 3. 生成分类图片列表
const categories = ['landscape', 'anime', 'abstract', 'people', 'animals', 'tech', 'minimalist', 'art'];
const categoryImages = {};
categories.forEach(cat => {
  const catDir = path.join(IMAGES_DIR, cat);
  categoryImages[cat] = getImagesFromDir(catDir);
});
fs.writeFileSync(
  path.join(DATA_DIR, 'category-images.json'),
  JSON.stringify(categoryImages, null, 2)
);
console.log('✅ category-images.json generated');

// 4. 生成 wallpapers.json - 添加缩略图字段
const wallpapers = [];
categories.forEach(catSlug => {
  const catInfo = categoriesData.find(c => c.slug === catSlug);
  if (!catInfo) return;
  const images = categoryImages[catSlug] || [];
  images.forEach((img, index) => {
    const filename = path.basename(img);
    wallpapers.push({
      id: `${catSlug}-${String(index + 1).padStart(2, '0')}`,
      image: img,
      thumbnail: getThumbnailPath(img, thumbnailMap),
      category: catSlug,
      createdAt: new Date().toISOString().split('T')[0]
    });
  });
});
fs.writeFileSync(
  path.join(DATA_DIR, 'wallpapers.json'),
  JSON.stringify(wallpapers, null, 2)
);
console.log(`✅ wallpapers.json: ${wallpapers.length} wallpapers with thumbnail fields`);

// 5. 生成 category-images.json 各图片的缩略图路径
const categoryImagesWithThumbnails = {};
categories.forEach(cat => {
  categoryImagesWithThumbnails[cat] = categoryImages[cat].map(img => ({
    original: img,
    thumbnail: getThumbnailPath(img, thumbnailMap)
  }));
});
fs.writeFileSync(
  path.join(DATA_DIR, 'category-images.json'),
  JSON.stringify(categoryImagesWithThumbnails, null, 2)
);
console.log('✅ category-images.json: thumbnail fields added');
