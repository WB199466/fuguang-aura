'use client';

import Link from 'next/link';
import { Category } from '@/lib/types';

interface CategoryCardProps {
  category: Category;
}

export default function CategoryCard({ category }: CategoryCardProps) {
  return (
    <Link href={`/category/${category.slug}`}>
      <article 
        className="group relative overflow-hidden rounded-2xl aspect-[4/3] cursor-pointer"
      >
        {/* Gradient Background */}
        <div 
          className="absolute inset-0 transition-transform duration-500 group-hover:scale-110"
          style={{
            background: `linear-gradient(135deg, ${category.color}20 0%, ${category.color}05 100%)`
          }}
        >
          {/* Decorative gradient overlay */}
          <div 
            className="absolute inset-0 opacity-50"
            style={{
              background: `radial-gradient(circle at 30% 30%, ${category.color}40 0%, transparent 50%)`
            }}
          />
        </div>

        {/* Border */}
        <div 
          className="absolute inset-0 rounded-2xl border transition-colors duration-300 group-hover:border-white/20"
          style={{ borderColor: `${category.color}30` }}
        />

        {/* Content */}
        <div className="absolute inset-0 flex flex-col justify-end p-6">
          <div className="transform transition-transform duration-300 group-hover:-translate-y-2">
            <h3 className="text-2xl font-bold text-[#f5f5f5] mb-1">
              {category.name}
            </h3>
            <p className="text-[#999999] text-sm mb-3">
              {category.nameEn}
            </p>
            <p className="text-[#666666] text-xs">
              {category.description}
            </p>
          </div>

          {/* Hover indicator */}
          <div className="flex items-center gap-2 mt-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <span className="text-[#c9a96e] text-sm font-medium">浏览全部</span>
            <svg className="w-4 h-4 text-[#c9a96e]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
            </svg>
          </div>
        </div>

        {/* Decorative element */}
        <div 
          className="absolute top-4 right-4 w-12 h-12 rounded-full opacity-20 group-hover:opacity-40 transition-opacity duration-300"
          style={{
            background: `radial-gradient(circle, ${category.color} 0%, transparent 70%)`
          }}
        />
      </article>
    </Link>
  );
}
