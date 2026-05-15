export interface Wallpaper {
  id: string;
  image: string;
  thumbnail?: string;
  category: string;
  tags?: string[];
  aspectRatio?: '9:16' | '16:9' | '1:1';
  prompt?: {
    positive: string;
    negative: string;
    model: string;
    params: string;
  };
  createdAt: string;
}

export interface Category {
  slug: string;
  name: string;
  nameEn: string;
  description: string;
  icon: string;
  color: string;
  coverImage: string;
  thumbnail?: string;
}

export interface CarouselItem {
  image: string;
  thumbnail?: string;
}
