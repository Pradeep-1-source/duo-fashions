import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import { CartProvider } from './context/CartContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { CartDrawer } from './components/cart/CartDrawer';
import { WhatsAppButton } from './components/layout/WhatsAppButton';
import { SeasonalOfferPopup } from './components/common/SeasonalOfferPopup';
import { RecentPurchaseToast } from './components/common/RecentPurchaseToast';
import { BrandSplashLoader } from './components/common/BrandSplashLoader';
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { PayOrderPage } from './pages/PayOrderPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import {
  ContactPage,
  PrivacyPolicyPage,
  RefundReturnPolicyPage,
  ShippingPolicyPage,
  TermsPage,
} from './pages/PolicyPages';

const ProductDetailPage = lazy(() =>
  import('./pages/ProductDetailPage').then((m) => ({ default: m.ProductDetailPage }))
);
const CustomizePage = lazy(() =>
  import('./pages/CustomizePage').then((m) => ({ default: m.CustomizePage }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-[#FBF8F3]">
      <div className="text-center space-y-2">
        <div className="w-7 h-7 border-2 border-[#A68555] border-t-[#141414] rounded-full animate-spin mx-auto" />
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8C6B3F]">
          Loading 3D Studio...
        </p>
      </div>
    </div>
  );
}

function AppShell() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F3] text-[#141414]">
      {!isAdminRoute && <BrandSplashLoader />}
      {!isAdminRoute && <Navbar />}
      {!isAdminRoute && <CartDrawer />}

      <main className="flex-1">
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/shop/:categorySlug" element={<ShopPage />} />
            <Route path="/product/:slug" element={<ProductDetailPage />} />
            <Route path="/customize" element={<CustomizePage />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route
              path="/order-confirmation/:orderNumber"
              element={<OrderConfirmationPage />}
            />
            <Route path="/pay-order/:orderNumber" element={<PayOrderPage />} />
            <Route path="/terms-and-conditions" element={<TermsPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/refund-policy" element={<RefundReturnPolicyPage />} />
            <Route path="/return-policy" element={<RefundReturnPolicyPage />} />
            <Route path="/cancellations" element={<RefundReturnPolicyPage />} />
            <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="/admin/" element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
            <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
          </Routes>
        </Suspense>
      </main>

      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <SeasonalOfferPopup />}
      {!isAdminRoute && <RecentPurchaseToast />}
      {!isAdminRoute && <WhatsAppButton />}
    </div>
  );
}

export function App() {
  return (
    <StoreProvider>
      <CartProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </CartProvider>
    </StoreProvider>
  );
}

export default App;
