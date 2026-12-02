import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportClientError } from '../../utils/clientErrorReporter';

interface ErrorBoundaryProps {
  children: ReactNode;
  language?: 'fa' | 'en';
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || '',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    reportClientError({
      source: 'error-boundary',
      name: error?.name || 'ReactErrorBoundary',
      message: error?.message || 'Unexpected React rendering error',
      stack: error?.stack,
      componentStack: errorInfo?.componentStack || undefined,
      url: typeof window !== 'undefined' ? window.location.href : undefined,
    });
  }

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  private handleResetHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isFa = this.props.language !== 'en';
    return (
      <div
        dir={isFa ? 'rtl' : 'ltr'}
        className="min-h-screen w-full bg-[#F7F4EE] text-[#2B2623] flex items-center justify-center p-6"
      >
        <div className="max-w-lg w-full bg-white border border-[#E6DFD3] rounded-2xl p-8 shadow-sm text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#14271E]/10 text-[#14271E] flex items-center justify-center text-2xl font-bold">
            !
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-[#14271E]">
              {isFa ? 'خطای غیرمنتظره در نمایش این بخش رخ داد' : 'Something went wrong while rendering this view'}
            </h1>
            <p className="text-sm text-[#6E675F] leading-relaxed">
              {isFa
                ? 'این خطا به‌صورت خودکار ثبت شد. می‌توانید صفحه را مجدداً بارگذاری کنید یا به صفحه اصلی بازگردید.'
                : 'The error has been automatically reported. You can reload the page or return to the gallery home.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-5 py-2.5 rounded-xl bg-[#14271E] text-[#F7F4EE] text-sm font-medium hover:bg-[#1e3a2d] transition-colors cursor-pointer"
            >
              {isFa ? 'بارگذاری مجدد صفحه' : 'Reload Page'}
            </button>
            <button
              type="button"
              onClick={this.handleResetHome}
              className="px-5 py-2.5 rounded-xl border border-[#D4C7B5] bg-[#FAF7F2] text-[#2B2623] text-sm font-medium hover:bg-[#EFE9DF] transition-colors cursor-pointer"
            >
              {isFa ? 'بازگشت به صفحه اصلی' : 'Back to Home'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
