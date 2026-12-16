import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { GlobalConfigProvider } from './context/GlobalConfigContext';
import { Suspense, lazy } from 'react';
import Loader from './components/Loader';
import Chatbot from './components/Chatbot';
import ProtectedRoute from './components/ProtectedRoute';
import ScrollToTop from './components/ScrollToTop';
import GlobalNavigationLoader from './components/GlobalNavigationLoader';
import PageBackground, { useHasPageBackground } from './components/PageBackground';

// Lazy Load Public Website Components (from components/)
const Home = lazy(() => import('./components/Home'));
const About = lazy(() => import('./components/About'));
const Passes = lazy(() => import('./components/Passes'));
const RegisterEvent = lazy(() => import('./components/RegisterEvent'));
const EventSelection = lazy(() => import('./components/EventSelection'));
const EventDetail = lazy(() => import('./components/EventDetail'));
const NotFound = lazy(() => import('./components/NotFound'));

// Lazy Load Admin Portal Modules (from admin/)
const AdminLogin = lazy(() => import('./admin/AdminLogin'));
const AdminSignup = lazy(() => import('./admin/AdminSignup'));
const AdminDashboard = lazy(() => import('./admin/AdminDashboard'));
const ManageEvents = lazy(() => import('./admin/ManageEvents'));
const ManageCategories = lazy(() => import('./admin/ManageCategories'));
const ManageImages = lazy(() => import('./admin/ManageImages'));
const ManagePasses = lazy(() => import('./admin/ManagePasses'));
const ManageContent = lazy(() => import('./admin/ManageContent'));
const ManageSheets = lazy(() => import('./admin/ManageSheets'));

function AppContent() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin') || location.pathname === '/login' || location.pathname === '/signup';
  const hasBg = useHasPageBackground();

  return (
    <div className={`min-h-screen ${!isAdminRoute && hasBg ? 'bg-transparent' : 'bg-[#14050E]'} text-white selection:bg-[#D62C76] selection:text-white font-body relative`}>
      {!isAdminRoute && <PageBackground />}
      <Suspense fallback={<Loader text={isAdminRoute ? 'Loading...' : 'DHRUVA 2027'} inline={isAdminRoute} />}>
        <Routes>
          {/* Public Routes - Single Page Continuous Scroll & Feature Views */}
          <Route path="/" element={<Home />} />
          <Route path="/index.html" element={<Navigate to="/" replace />} />
          <Route path="/events" element={<Home />} />
          <Route path="/events/:category" element={<Home />} />
          <Route path="/events/:category/:subcategory" element={<Home />} />
          <Route path="/events/:category/*" element={<Home />} />
          <Route path="/passes" element={<Passes embed={false} />} />
          <Route path="/about" element={<About embed={false} />} />
          <Route path="/event/:id" element={<EventDetail />} />
          <Route path="/register/:eventId" element={<RegisterEvent />} />
          <Route path="/select-events" element={<EventSelection />} />
          <Route path="/login" element={<AdminLogin />} />
          <Route path="/admin/login" element={<Navigate to="/login" replace />} />

          {/* Protected Admin Routes */}
          <Route path="/admin" element={<ProtectedRoute />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            {[
              { path: 'dashboard', element: <AdminDashboard /> },
              { path: 'events', element: <ManageEvents /> },
              { path: 'events/:category', element: <ManageEvents /> },
              { path: 'events/:category/:subcategory', element: <ManageEvents /> },
              { path: 'categories', element: <ManageCategories /> },
              { path: 'images', element: <ManageImages /> },
              { path: 'passes', element: <ManagePasses /> },
              { path: 'content', element: <ManageContent /> },
              { path: 'sheets', element: <ManageSheets /> },
            ].map((route, index) => (
              <Route key={index} path={route.path} element={route.element} />
            ))}
          </Route>

          {/* 404 Route */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <Chatbot />
    </div>
  );
}

function App() {
  return (
    <Router>
      <ScrollToTop />
      <GlobalConfigProvider>
        <GlobalNavigationLoader>
          <AppContent />
        </GlobalNavigationLoader>
      </GlobalConfigProvider>
    </Router>
  );
}

export default App;
