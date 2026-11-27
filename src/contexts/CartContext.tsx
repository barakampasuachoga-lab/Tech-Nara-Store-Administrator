import React, { createContext, useContext, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, extractErrorMessage } from '../services/api';
import type { CartData } from '../types';
import { useToast } from './ToastContext';
import { useAuth } from './AuthContext';

interface CartContextValue {
  cart: CartData;
  isLoading: boolean;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addToCart: (productId: string, quantity?: number, openOnSuccess?: boolean) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  wishlistIds: Set<string>;
  toggleWishlist: (productId: string) => Promise<void>;
}

const emptyCart: CartData = {
  items: [],
  itemCount: 0,
  subtotal: 0,
  estimatedShipping: 0,
  freeShippingThreshold: 25000,
};

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { user } = useAuth();

  const cartQuery = useQuery({
    queryKey: ['cart'],
    queryFn: async (): Promise<CartData> => {
      const res = await api.get('/cart');
      return res.data.data;
    },
  });

  const wishlistQuery = useQuery({
    queryKey: ['wishlist', user?.id],
    enabled: Boolean(user),
    queryFn: async (): Promise<any[]> => {
      const res = await api.get('/wishlist');
      return res.data.data || [];
    },
  });

  const wishlistIds = new Set<string>((wishlistQuery.data || []).map((w: any) => w.id));

  const addMutation = useMutation({
    mutationFn: async ({ productId, quantity }: { productId: string; quantity: number }) => {
      const res = await api.post('/cart/items', { productId, quantity });
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData(['cart'], res.data);
      showToast(res.message || 'Added to cart', 'success');
    },
    onError: (err) => {
      showToast(extractErrorMessage(err, 'Could not add item to cart'), 'error');
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ itemId, quantity }: { itemId: string; quantity: number }) => {
      const res = await api.put(`/cart/items/${itemId}`, { quantity });
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData(['cart'], res.data);
    },
    onError: (err) => {
      showToast(extractErrorMessage(err, 'Unable to update quantity'), 'error');
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const res = await api.delete(`/cart/items/${itemId}`);
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData(['cart'], res.data);
      showToast('Removed from cart', 'info');
    },
    onError: (err) => {
      showToast(extractErrorMessage(err), 'error');
    },
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      const res = await api.delete('/cart');
      return res.data;
    },
    onSuccess: (res) => {
      queryClient.setQueryData(['cart'], res.data);
    },
  });

  const addToCart = async (productId: string, quantity = 1, openOnSuccess = true) => {
    await addMutation.mutateAsync({ productId, quantity });
    if (openOnSuccess) setIsDrawerOpen(true);
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    await updateMutation.mutateAsync({ itemId, quantity });
  };

  const removeItem = async (itemId: string) => {
    await removeMutation.mutateAsync(itemId);
  };

  const clearCart = async () => {
    await clearMutation.mutateAsync();
  };

  const toggleWishlist = async (productId: string) => {
    if (!user) {
      showToast('Please sign in to save items to your wishlist.', 'info');
      return;
    }
    try {
      if (wishlistIds.has(productId)) {
        await api.delete(`/wishlist/items/${productId}`);
        showToast('Removed from wishlist', 'info');
      } else {
        await api.post('/wishlist/items', { productId });
        showToast('Saved to wishlist', 'success');
      }
      queryClient.invalidateQueries({ queryKey: ['wishlist', user.id] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  return (
    <CartContext.Provider
      value={{
        cart: cartQuery.data || emptyCart,
        isLoading: cartQuery.isLoading,
        isDrawerOpen,
        openDrawer: () => setIsDrawerOpen(true),
        closeDrawer: () => setIsDrawerOpen(false),
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        wishlistIds,
        toggleWishlist,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
