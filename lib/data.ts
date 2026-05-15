import { Wallpaper, Category } from './types';
import wallpapersData from '@/data/wallpapers.json';
import categoriesData from '@/data/categories.json';

export const wallpapers: Wallpaper[] = wallpapersData as Wallpaper[];
export const categories: Category[] = categoriesData as Category[];

export function getWallpaperById(id: string): Wallpaper | undefined {
  return wallpapers.find(w => w.id === id);
}

export function getWallpapersByCategory(categorySlug: string): Wallpaper[] {
  return wallpapers.filter(w => w.category === categorySlug);
}

export function getRelatedWallpapers(currentId: string, category: string, limit: number = 4): Wallpaper[] {
  return wallpapers
    .filter(w => w.id !== currentId && w.category === category)
    .slice(0, limit);
}

export function searchWallpapers(query: string): Wallpaper[] {
  const lowerQuery = query.toLowerCase();
  return wallpapers.filter(w => 
    w.category.toLowerCase().includes(lowerQuery) ||
    w.prompt?.positive.toLowerCase().includes(lowerQuery) ||
    w.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))
  );
}

// 按尺寸类型筛选壁纸
export function getWallpapersByAspectRatio(ratio: '9:16' | '16:9'): Wallpaper[] {
  return wallpapers.filter(w => w.aspectRatio === ratio);
}

// 获取所有标签并统计出现频率
export function getAllTags(): { tag: string; count: number }[] {
  const tagCount: Record<string, number> = {};
  wallpapers.forEach(w => {
    w.tags?.forEach(tag => {
      tagCount[tag] = (tagCount[tag] || 0) + 1;
    });
  });
  return Object.entries(tagCount)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

export function getCategoryBySlug(slug: string): Category | undefined {
  return categories.find(c => c.slug === slug);
}

// 获取分类对应的渐变色
export function getCategoryGradient(slug: string): string {
  const gradients: Record<string, string> = {
    'landscape': 'linear-gradient(135deg, #1a472a, #87CEEB)',
    'anime': 'linear-gradient(135deg, #E91E63, #9C27B0)',
    'abstract': 'linear-gradient(135deg, #9C27B0, #FF9800)',
    'people': 'linear-gradient(135deg, #8B0000, #DAA520)',
    'animals': 'linear-gradient(135deg, #1B5E20, #8BC34A)',
    'tech': 'linear-gradient(135deg, #0D1B2A, #00CED1)',
    'minimalist': 'linear-gradient(135deg, #37474F, #B0BEC5)',
    'art': 'linear-gradient(135deg, #BF360C, #FF6D00)',
  };
  return gradients[slug] || 'linear-gradient(135deg, #1a1a1a, #C9A96E)';
}
