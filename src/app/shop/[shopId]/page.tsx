'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Store, MapPin, Phone, Star, ShoppingCart, Plus, Search, Package, Sparkles } from 'lucide-react';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import Image from 'next/image';
import BottomNav from '@/components/bottom-nav';
import { cn } from '@/lib/utils';

type Shop = {
  id: string;
  shopName?: string;
  name?: string;
  shop_type?: string;
  shopType?: string;
  address?: string;
  city?: string;
  logoUrl?: string;
  bannerUrl?: string;
  photoUrl?: string;
  rating?: number;
  reviewCount?: number;
  isVerified?: boolean;
  status?: string;
  description?: string;
  phoneNumber?: string;
  openHours?: string;
};

type Product = {
  id: string;
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  categoryId?: string;
  category?: string;
  inStock?: boolean;
  shopId: string;
};

function ProductCard({ product }: { product: Product }) {
  const hasImage = product.imageUrl && product.imageUrl.startsWith('http');
  return (
    <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-md transition-all group">
      <div className="relative h-36 bg-gray-100">
        {hasImage ? (
          <Image src={product.imageUrl!} alt={product.name} fill className="object-cover" unoptimized />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center"><Package size={28} className="text-gray-300" /></div>
        )}
        {product.inStock === false && (
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
            <span className="text-white text-[10px] font-black uppercase tracking-widest bg-black/60 px-3 py-1 rounded-full">Out of Stock</span>
          </div>
        )}
      </div>
      <div className="p-3">
        <h4 className="font-bold text-sm truncate">{product.name}</h4>
        {product.description && <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{product.description}</p>}
        <div className="flex items-center justify-between mt-2">
          <span className="font-black text-primary text-sm">₣{product.price.toLocaleString()}</span>
          <Button size="sm" className="h-7 w-7 p-0 rounded-full bg-primary hover:bg-red-600" disabled={product.inStock === false}>
            <Plus size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ShopDetailPage() {
  const { shopId } = useParams<{ shopId: string }>();
  const firestore = useFirestore();
  const [shop, setShop] = useState<Shop | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [categories, setCategories] = useState<string[]>(['All']);

  useEffect(() => {
    if (!firestore || !shopId) return;
    (async () => {
      try {
        const shopDoc = await getDoc(doc(firestore, 'shops', shopId));
        if (shopDoc.exists()) setShop({ id: shopDoc.id, ...shopDoc.data() } as Shop);

        const pQuery = query(collection(firestore, 'shop_products'), where('shopId', '==', shopId));
        const pSnap = await getDocs(pQuery);
        const prods = pSnap.docs.map(d => ({ id: d.id, ...d.data() })) as Product[];
        setProducts(prods);
        setFilteredProducts(prods);

        const cats = ['All', ...Array.from(new Set(prods.map(p => p.category || 'Other').filter(Boolean)))];
        setCategories(cats);
      } finally {
        setLoading(false);
      }
    })();
  }, [firestore, shopId]);

  useEffect(() => {
    let result = products;
    if (activeCategory !== 'All') {
      result = result.filter(p => (p.category || 'Other') === activeCategory);
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(p => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q));
    }
    setFilteredProducts(result);
  }, [search, activeCategory, products]);

  if (loading) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: '#F6F6F8' }}>
        <div className="h-52 bg-gray-100 animate-pulse" />
        <div className="max-w-xl mx-auto px-5 pt-4 space-y-3">
          {[1,2,3].map(i => <div key={i} className="h-20 bg-white rounded-2xl animate-pulse" />)}
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#F6F6F8' }}>
        <div className="text-center p-8">
          <Store size={48} className="text-muted-foreground mx-auto mb-4" />
          <h2 className="font-black text-xl">Shop not found</h2>
          <Link href="/shop" className="mt-4 inline-block text-primary font-bold text-sm underline">Browse shops</Link>
        </div>
      </div>
    );
  }

  const name = shop.shopName || shop.name || 'Shop';
  const logo = shop.logoUrl || shop.photoUrl;
  const hasLogo = logo && logo.startsWith('http');
  const hasBanner = shop.bannerUrl && shop.bannerUrl.startsWith('http');

  return (
    <div className="min-h-screen pb-32" style={{ backgroundColor: '#F6F6F8' }}>
      <div className="relative">
        <div className="relative h-52 bg-gradient-to-br from-primary/20 to-primary/5 overflow-hidden">
          {hasBanner ? <Image src={shop.bannerUrl!} alt={name} fill className="object-cover" unoptimized /> : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <Link href="/shop" className="absolute top-4 left-4 size-10 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white z-10" style={{ marginTop: 'env(safe-area-inset-top, 0)' }}>
            <ArrowLeft size={18} />
          </Link>
        </div>

        <div className="max-w-xl mx-auto w-full px-5">
          <div className="flex items-end gap-4 -mt-8 relative z-10">
            <div className="size-16 rounded-2xl border-4 border-white shadow-xl overflow-hidden bg-white flex-shrink-0">
              {hasLogo ? (
                <Image src={logo!} alt={name} width={64} height={64} className="object-cover w-full h-full" unoptimized />
              ) : (
                <div className="w-full h-full bg-primary/10 flex items-center justify-center"><Store size={24} className="text-primary" /></div>
              )}
            </div>
            <div className="pb-2 flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black tracking-tight truncate">{name}</h1>
                {shop.isVerified && <Sparkles size={14} className="text-primary flex-shrink-0" />}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <Badge variant="secondary" className="text-[9px] font-black uppercase tracking-widest h-5 px-2">
                  {shop.shop_type || shop.shopType || 'Shop'}
                </Badge>
                {shop.rating && (
                  <div className="flex items-center gap-1">
                    <Star size={10} className="fill-amber-400 text-amber-400" />
                    <span className="text-xs font-bold text-muted-foreground">{shop.rating.toFixed(1)}</span>
                    {shop.reviewCount && <span className="text-[10px] text-muted-foreground">({shop.reviewCount})</span>}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {shop.description && <p className="text-sm text-muted-foreground font-medium">{shop.description}</p>}
            <div className="flex flex-wrap gap-3">
              {(shop.city || shop.address) && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <MapPin size={12} className="text-primary flex-shrink-0" />
                  <span>{shop.city || shop.address}</span>
                </div>
              )}
              {shop.phoneNumber && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Phone size={12} className="text-primary flex-shrink-0" />
                  <span>{shop.phoneNumber}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-xl mx-auto w-full px-5 mt-6 space-y-4">
        <div className="relative">
          <Search size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products…" className="pl-10 h-11 bg-white border-none rounded-2xl text-sm" />
        </div>

        {categories.length > 1 && (
          <div className="overflow-x-auto no-scrollbar">
            <div className="flex gap-2">
              {categories.map(cat => (
                <button key={cat} onClick={() => setActiveCategory(cat)} className={cn(
                  'flex-shrink-0 h-7 px-3.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all',
                  activeCategory === cat ? 'bg-primary text-white' : 'bg-white text-gray-500'
                )}>{cat}</button>
              ))}
            </div>
          </div>
        )}

        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center gap-3">
            <Package size={40} className="text-muted-foreground" />
            <div>
              <p className="font-black text-base">No products yet</p>
              <p className="text-sm text-muted-foreground">This shop hasn't added any products.</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {filteredProducts.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
