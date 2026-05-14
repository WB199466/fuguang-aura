export interface Wallpaper {
  id: string;
  image: string;
  category: string;
  tags?: string[];
  aspectRatio?: '9:16' | '16:9';
  prompt: {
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
}
