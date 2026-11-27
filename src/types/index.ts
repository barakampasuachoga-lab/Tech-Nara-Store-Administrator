export type UserRole = 'Customer' | 'Admin';

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  status: 'Active' | 'Suspended';
  emailVerified: boolean;
  avatarUrl?: string | null;
  createdAt?: string;
}

export interface ProductImage {
  id: string;
  url: string;
  altText?: string;
  isPrimary: boolean;
}

export interface ProductSpecification {
  id: string;
  key: string;
  value: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  shortDescription: string;
  description: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  brandId: string;
  brandName: string;
  brandSlug: string;
  price: number;
  discountPrice: number | null;
  effectivePrice: number;
  stockQuantity: number;
  stockThreshold: number;
  status: 'Active' | 'Draft' | 'Archived' | 'OutOfStock';
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  ratingAverage: number;
  reviewCount: number;
  salesCount: number;
  images: ProductImage[];
  specifications: ProductSpecification[];
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon_name: string;
  product_count?: number;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description: string;
  product_count?: number;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  slug: string;
  sku: string;
  price: number;
  discountPrice: number | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  stockQuantity: number;
  status: string;
  categoryId: string;
  imageUrl?: string;
}

export interface CartData {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  estimatedShipping: number;
  freeShippingThreshold: number;
}

export interface Address {
  id: string;
  label: string;
  full_name: string;
  phone: string;
  county: string;
  town: string;
  estate?: string | null;
  street: string;
  building?: string | null;
  instructions?: string | null;
  is_default: number;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  product_name: string;
  product_sku: string;
  product_image?: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface Order {
  id: string;
  order_number: string;
  user_id?: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  shipping_county: string;
  shipping_town: string;
  shipping_estate?: string | null;
  shipping_street: string;
  shipping_building?: string | null;
  shipping_instructions?: string | null;
  delivery_method: string;
  payment_method: string;
  payment_status: 'Pending' | 'Processing' | 'Paid' | 'Failed' | 'Cancelled' | 'Refunded';
  order_status: string;
  subtotal: number;
  discount_amount: number;
  coupon_code?: string | null;
  shipping_cost: number;
  tax_amount: number;
  total_amount: number;
  internal_notes?: string | null;
  created_at: string;
  updated_at: string;
  items?: OrderItem[];
  history?: { id: string; status: string; note: string; created_at: string }[];
  payment?: any;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  errors: Record<string, string[]> | null;
}
