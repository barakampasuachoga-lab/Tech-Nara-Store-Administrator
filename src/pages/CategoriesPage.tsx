import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import type { Brand, Category } from '../types';

export function CategoriesPage() {
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: async (): Promise<Category[]> => (await api.get('/categories')).data.data,
  });

  const brandsQuery = useQuery({
    queryKey: ['brands'],
    queryFn: async (): Promise<Brand[]> => (await api.get('/brands')).data.data,
  });

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 space-y-12">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Hardware Categories</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Browse Tech-Nara departments across computing, mobile, smart displays, and networking.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {(categoriesQuery.data || []).map((cat) => (
          <Link
            key={cat.id}
            to={`/products?category=${cat.slug}`}
            className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4 hover:border-blue-600 transition-colors"
          >
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{cat.name}</h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">{cat.product_count ?? 0} products</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{cat.description}</p>
            </div>
            <span className="text-xs font-semibold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1 group-hover:underline">
              <span>Explore {cat.name}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        ))}
      </div>

      <section className="space-y-5 pt-6 border-t border-slate-200 dark:border-slate-800">
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Authorized Brands</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
          {(brandsQuery.data || []).map((brand) => (
            <Link
              key={brand.id}
              to={`/products?brand=${brand.slug}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-blue-600 transition-colors"
            >
              <p className="font-display font-bold text-slate-900 dark:text-white">{brand.name}</p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">{brand.product_count ?? 0} items</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
