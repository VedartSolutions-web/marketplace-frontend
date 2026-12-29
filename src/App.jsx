import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import ProfileWizard from './pages/ProfileWizard.jsx';
import Products from './pages/Products.jsx';
import ProductForm from './pages/ProductForm.jsx';
import BulkUpload from './pages/BulkUpload.jsx';
import Orders from './pages/Orders.jsx';
import Payouts from './pages/Payouts.jsx';
import SellerSettings from './pages/SellerSettings.jsx';
import AdminProducts from './pages/AdminProducts.jsx';
import AdminOrders from './pages/AdminOrders.jsx';
import AdminSellers from './pages/AdminSellers.jsx';
import AdminCustomers from './pages/AdminCustomers.jsx';
import AdminBanners from './pages/AdminBanners.jsx';
import AdminPackingKits from './pages/AdminPackingKits.jsx';
import AdminHsn from './pages/AdminHsn.jsx';
import AdminProductTypes from './pages/AdminProductTypes.jsx';
import AdminPayouts from './pages/AdminPayouts.jsx';
import AdminSettings from './pages/AdminSettings.jsx';
import AdminShopify from './pages/AdminShopify.jsx';
import TrackOrder from './pages/TrackOrder.jsx';
import Landing from './pages/Landing.jsx';
import Policy from './pages/Policy.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      {/* Public: buyers track orders here (linked from mechitrakar.com). */}
      <Route path="/track" element={<TrackOrder />} />
      {/* Public: seller landing page and policies. */}
      <Route path="/" element={<Landing />} />
      <Route path="/policies" element={<Navigate to="/policies/seller-terms" replace />} />
      <Route path="/policies/:slug" element={<Policy />} />

      <Route element={<Layout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/profile" element={<ProfileWizard />} />
        <Route path="/products" element={<Products />} />
        <Route path="/products/new" element={<ProductForm />} />
        <Route path="/products/:id/edit" element={<ProductForm />} />
        <Route path="/products/bulk" element={<BulkUpload />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/payouts" element={<Payouts />} />
        <Route path="/settings" element={<SellerSettings />} />
        <Route path="/admin/products" element={<AdminProducts />} />
        <Route path="/admin/orders" element={<AdminOrders />} />
        <Route path="/admin/sellers" element={<AdminSellers />} />
        <Route path="/admin/customers" element={<AdminCustomers />} />
        <Route path="/admin/banners" element={<AdminBanners />} />
        <Route path="/admin/packing-kits" element={<AdminPackingKits />} />
        <Route path="/admin/hsn" element={<AdminHsn />} />
        <Route path="/admin/product-types" element={<AdminProductTypes />} />
        <Route path="/admin/payouts" element={<AdminPayouts />} />
        <Route path="/admin/settings" element={<AdminSettings />} />
        <Route path="/admin/shopify" element={<AdminShopify />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}