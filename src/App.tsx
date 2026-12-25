/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { HomeView } from './components/HomeView';
import { MarketplaceView } from './components/MarketplaceView';
import { ServiceDetailView } from './components/ServiceDetailView';
import { PricingView } from './components/PricingView';
import { AuthView } from './components/AuthView';
import { OrderCreateView } from './components/OrderCreateView';
import { DashboardView } from './components/DashboardView';
import { SupportView } from './components/SupportView';
import { LegalView } from './components/LegalView';
import { PublicPagesView } from './components/PublicPagesView';
import { AdminView } from './components/AdminView';
import { LiveChatWidget } from './components/LiveChatWidget';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h1 className="text-lg font-bold">Something went wrong</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-md cursor-pointer"
            >
              Reload application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppRouter() {
  const { view } = useApp();

  return (
    <Layout>
      {view === 'home' && <HomeView />}
      {view === 'marketplace' && <MarketplaceView />}
      {view === 'service-detail' && <ServiceDetailView />}
      {view === 'pricing' && <PricingView />}
      {view === 'auth' && <AuthView />}
      {view === 'order-create' && <OrderCreateView />}
      {view === 'dashboard' && <DashboardView />}
      {view === 'support' && <SupportView />}
      {view === 'admin' && <AdminView />}
      {(view === 'terms' || view === 'privacy' || view === 'refunds' || view === 'contact') && (
        <LegalView page={view} />
      )}
      {(view === 'how-it-works' || view === 'faq' || view === 'blog' || view === 'affiliate-disclosure') && (
        <PublicPagesView page={view} />
      )}
      <LiveChatWidget />
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
