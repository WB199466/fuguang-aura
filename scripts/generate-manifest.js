const fs = require('fs');
const path = require('path');

const IMAGES_DIR = path.join(__dirname, '..', 'public', 'images');
const DATA_DIR = path.join(__dirname, '..', 'data');

// 支持的图片格式
const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

function getImagesFromDir(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  return fs.readdirSync(dirPath)
    .filter(file => IMAGE_EXTS.includes(path.extname(file).toLowerCase()))
    .map(file => `/images/${path.basename(dirPath)}/${file}`);
}

// 1. 生成轮播数据
const carouselDir = path.join(IMAGES_DIR, 'carousel');
const carouselImages = getImagesFromDir(carouselDir);
const carouselData = carouselImages.map(img => ({ image: img }));
fs.writeFileSync(
  path.join(DATA_DIR, 'carousel.json'),
  JSON.stringify(carouselData, null, 2)
);
console.log(`✅ carousel.json: ${carouselData.length} images`);

// 2. 生成分类封面
const categoriesData = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'categories.json'), 'utf-8'));
const coversDir = path.join(IMAGES_DIR, 'covers');
categoriesData.forEach(cat => {
  const coverPath = `/images/covers/${cat.slug}.jpg`;
  cat.coverImage = coverPath;
});
fs.writeFileSync(
  path.join(DATA_DIR, 'categories.json'),
  JSON.stringify(categoriesData, null, 2)
);
console.log('✅ categories.json: coverImage fields updated');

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

// 4. 生成 wallpapers.json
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
      category: catSlug,
      createdAt: new Date().toISOString().split('T')[0]
    });
  });
});
fs.writeFileSync(
  path.join(DATA_DIR, 'wallpapers.json'),
  JSON.stringify(wallpapers, null, 2)
);
console.log(`✅ wallpapers.json: ${wallpapers.length} wallpapers`);
