export type Category = 'Compute' | 'Storage' | 'Network' | 'Security';

export interface Product {
  id: number;
  name: string;
  category: Category;
  price: number;
}

export const CATEGORIES: Category[] = [
  'Compute',
  'Storage',
  'Network',
  'Security',
];

export const PRODUCTS: Product[] = Array.from({ length: 48 }, (_, i) => {
  const id = i + 1;
  const category = CATEGORIES[i % CATEGORIES.length];
  return {
    id,
    name: `${category} Node #${String(id).padStart(2, '0')}`,
    category,
    price: 20 + (id % 10) * 15,
  };
});
